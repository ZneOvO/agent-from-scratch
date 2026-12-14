// 阶段 0 技术验证：在浏览器里把一张画布走完"编译 → 运行 → 取证据 → 判分"。
// 步骤照 apps/server/src/canvas/service.ts 的 compileCore 和 startRun 写，去掉了存储、会话和并发控制。
import { sha256Hex } from '../../../packages/contracts/src/sha256';
import { PreparedRunSchema, PLATFORM_DEFAULTS, CANVAS_CURRENT_BUDGET } from '@agent-learning/contracts';
import type { BuildRules, CanvasGraph, CredentialAuthorization, DependencySnapshot, Diagnostic, FixedInput, JsonValue, Result, RunReport, RuntimeDependencies } from '@agent-learning/contracts';
import { canvasInputDigest, compileCanvasForExecution, createMethodRevision } from '../../../packages/authoring/src';
import { createCapabilityRegistry, teachingComponentsForLevel, teachingQuantityDiagnostics } from '../../../packages/capabilities/src';
import { createRuntimeService } from '../../../packages/runtime/src';
import { createHost } from '../../../packages/integrations/src/host';
import { serializeChatRequestBody } from '../../../packages/integrations/src/model';
import { createRedactor } from '../../../packages/integrations/src/redaction';
import type { TransportCredentials } from '../../../packages/integrations/src/credential-access';
import type { PublicTransport } from '../../../packages/integrations/src/transport';
import { createSnapshotWebpageSource, type WebpageLibrary } from '../../../packages/integrations/src/webpage-library';
import { canvasLevelNumber, getCanvasTask, getCanvasTaskSet, CANVAS_EVALUATOR_VERSION } from '../../../packages/levels/src/canvas-tasks';
import { canvasBudgetLimits } from '../../../packages/levels/src/canvas-budget';
import { gradeCanvasRun, type CanvasGrade, type CanvasGradePayload } from '../../../packages/evaluation/src/canvas';

const failure = (code: string, message: string): Diagnostic => ({ code, message, severity: 'error', source: 'platform', path: [], retryable: false });
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(Reflect.get(value, key))}`).join(',')}}`;
  return JSON.stringify(value);
}
// 和 packages/levels/server/index.ts 的 dependency() 相同。那个文件还引用了服务端类型，所以这里抄一份。
function dependency(kind: DependencySnapshot['kind'], ref: { id: string; version: string }, content: unknown): DependencySnapshot {
  return { kind, id: ref.id, version: ref.version, digest: sha256Hex(JSON.stringify(content)), content: JSON.parse(JSON.stringify(content)) as JsonValue };
}

/** key 只放在内存里的这个闭包中，不写入任何存储。 */
export function createMemoryCredentials(): TransportCredentials & { bind(sessionId: string, bindingId: string, origin: string, secret: string): CredentialAuthorization } {
  const secrets = new Map<string, { secret: string; authorization: CredentialAuthorization; controller: AbortController }>();
  const key = (a: { sessionId: string; bindingId: string }) => `${a.sessionId}\n${a.bindingId}`;
  const find = (a: CredentialAuthorization): Result<{ secret: string; signal: AbortSignal }> => {
    const item = secrets.get(key(a));
    if (!item || item.authorization.origin !== a.origin || item.authorization.generation !== a.generation) return { ok: false, diagnostics: [{ ...failure('CREDENTIAL_NOT_FIXED', '本次运行没有该凭据的固定授权。'), source: 'configuration', path: ['secret'] }] };
    return { ok: true, value: { secret: item.secret, signal: item.controller.signal } };
  };
  return {
    bind(sessionId, bindingId, origin, secret) {
      const authorization: CredentialAuthorization = { sessionId, bindingId, origin, generation: 1, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      secrets.set(key(authorization), { secret, authorization, controller: new AbortController() });
      return structuredClone(authorization);
    },
    resolve(authorization) { const found = find(authorization); return found.ok ? { ok: true, value: found.value.secret } : found; },
    validate(authorization) { const found = find(authorization); return found.ok ? { ok: true, value: null } : found; },
    acquire: find,
    redactor(sessionId) { return createRedactor(() => [...secrets.values()].filter(item => item.authorization.sessionId === sessionId).map(item => item.secret)); }
  };
}

export interface CanvasRunInput {
  levelId: string; graph: CanvasGraph; input: FixedInput;
  /** 正式题填 caseId，教学轮填 null。 */
  caseId: string | null;
  origin: 'real' | 'test'; transport: PublicTransport; webpages: WebpageLibrary; secret: string;
}
export interface CanvasRunResult {
  stage: 'compile' | 'start' | 'evidence' | 'graded';
  diagnostics: Diagnostic[]; methodHash: string | null; inputDigest: string | null;
  report: RunReport | null; grade: CanvasGrade | null;
  calls: { kind: string; status: string; finishReason: string | null; requestBytes: number; responseBytes: number | null }[];
}

export async function runCanvas(options: CanvasRunInput): Promise<CanvasRunResult> {
  const empty = { methodHash: null, inputDigest: null, report: null, grade: null, calls: [] };
  const number = canvasLevelNumber(options.levelId), set = getCanvasTaskSet(options.levelId);
  if (!number || !set) return { stage: 'compile', diagnostics: [failure('CANVAS_LEVEL', '没有此画布关卡。')], ...empty };
  const quantity = teachingQuantityDiagnostics(options.graph);
  if (quantity.length) return { stage: 'compile', diagnostics: quantity, ...empty };

  const capabilities = createCapabilityRegistry();
  const limits = canvasBudgetLimits(options.levelId, 4, CANVAS_CURRENT_BUDGET);
  const rules: BuildRules = { availableCapabilities: teachingComponentsForLevel(number).map(c => ({ id: c.kind, version: c.version })), editableSlots: [], limits, allowedBindingKinds: number >= 3 ? ['model', 'tool'] : ['model'], allowedTools: number >= 3 ? [{ id: 'read_webpage', version: '1.0.0' }] : [], maxAgents: 1 };
  const dependencies = [
    dependency('course', { id: 'canvas-first-four', version: '2.0.0' }, { levels: ['connect-model', 'compose-messages', 'call-tools', 'build-loop'] }),
    dependency('level', { id: options.levelId, version: '2.0.0' }, { levelId: options.levelId, components: rules.availableCapabilities }),
    dependency('scenario', { id: set.taskSetId, version: set.taskSetVersion }, set),
    dependency('evaluator', { id: 'canvas-mechanism', version: CANVAS_EVALUATOR_VERSION }, { version: CANVAS_EVALUATOR_VERSION, requiredCaseIds: set.cases.map(c => c.caseId) })
  ];
  const sessionId = crypto.randomUUID();
  const credentials = createMemoryCredentials();
  const host = createHost(options.origin, credentials, options.transport, createSnapshotWebpageSource(options.webpages));
  const graph = options.graph;
  const ordered = { ...graph, nodes: [...graph.nodes].sort((a, b) => compare(a.id, b.id)), edges: [...graph.edges].sort((a, b) => compare(canonical([a.kind, a.from, a.to]), canonical([b.kind, b.from, b.to]))), bindings: [...graph.bindings].sort((a, b) => compare(a.bindingId, b.bindingId)) };
  const local = host.forRun(sessionId, []);
  const compiled = compileCanvasForExecution(ordered, rules, capabilities, { fixedInput: options.input, bindingDescriptions: graph.bindings.flatMap(b => b.kind === 'model' ? [local.model.describeBinding(b)] : []), dependencies });
  if (!compiled.ok) return { stage: 'compile', diagnostics: compiled.diagnostics, ...empty };
  const method = await createMethodRevision(options.levelId, compiled.graph, compiled.program.dependencies, {}, limits);
  const inputDigest = await canvasInputDigest(options.input);
  const identity = { methodHash: method.methodHash, inputDigest };

  const prepared = PreparedRunSchema.parse({ preparedRunId: crypto.randomUUID(), program: compiled.program, bindings: compiled.program.bindings, input: options.input, limits: method.limits, contextMeasurement: 'wireMessages', environmentId: crypto.randomUUID(), evidenceOrigin: options.origin });
  const authorizations = graph.bindings.flatMap(binding => binding.kind === 'model' ? [credentials.bind(sessionId, binding.bindingId, new URL(binding.endpoint).origin, options.secret)] : []);
  const adapters = host.forRun(sessionId, authorizations), evidenceSource = host.evidence.forSession(sessionId);
  const runtime = createRuntimeService();
  const runtimeDependencies: RuntimeDependencies = {
    sessionId, capabilities, model: adapters.model, tools: adapters.tools,
    authorize: (id, kind) => adapters.authorize(id, kind),
    redact: value => credentials.redactor(sessionId).redact(value),
    validateModelContext: (binding, request) => new TextEncoder().encode(serializeChatRequestBody(binding, request)).length <= PLATFORM_DEFAULTS.jsonBodyBytes ? { ok: true, value: null } : { ok: false, diagnostics: [failure('MODEL_REQUEST_BODY_LIMIT', '完整模型请求体超过 512 KiB；不会裁剪或外发。')] }
  };
  const started = runtime.start(prepared, runtimeDependencies);
  if (!started.ok) return { stage: 'start', diagnostics: started.diagnostics, ...empty, ...identity };
  const runId = started.value.runId;
  const report = await runtime.wait(runId);
  const evidence = runtime.getExecutionEvidence(runId);
  if (!evidence) return { stage: 'evidence', diagnostics: [failure('EVIDENCE_MISSING', '运行缺少完整执行证据。')], ...empty, ...identity, report };
  const calls: CanvasGradePayload['calls'] = [];
  for (const record of evidenceSource.getCallRecords(runId)) {
    const request = evidenceSource.readContent(record.requestRef), response = record.resultRef ? evidenceSource.readContent(record.resultRef) : null;
    if (request === undefined || (record.resultRef && response === undefined)) return { stage: 'evidence', diagnostics: [failure('CALL_CONTENT_MISSING', '完整传输内容缺失。')], ...empty, ...identity, report };
    calls.push({ record, request, response: response ?? null });
  }
  const payload: CanvasGradePayload = { snapshot: { levelId: options.levelId, origin: options.origin, method, input: options.input, sourceMap: compiled.sourceMap, prepared, target: options.caseId ? { kind: 'case' } : { kind: 'teaching', round: 1 } }, report, evidence, calls };
  const grade = gradeCanvasRun(payload, options.caseId ? getCanvasTask(options.levelId, options.caseId) ?? null : null);
  return { stage: 'graded', diagnostics: report.diagnostics, ...identity, report, grade,
    calls: calls.map(call => ({ kind: call.record.kind, status: call.record.status, finishReason: call.record.finishReason, requestBytes: call.record.requestRef.byteLength, responseBytes: call.record.resultRef?.byteLength ?? null })) };
}
