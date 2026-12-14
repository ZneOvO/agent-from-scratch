import type { CallRecord, CanvasNode, ContentRef, ExecutionEvidence, JsonValue, RunReceipt } from '@agent-learning/contracts';
import type { CanvasAttemptScope, CanvasEvidenceView, CanvasLatestAttemptRequest, CanvasRunView } from '../canvas-api';
import type { CanvasDocument } from '../../editor/sharedcanvas/state';
import { stableJson } from '../../../../../packages/capabilities/src';

export type DetailScope = CanvasLatestAttemptRequest & { origin: 'real' | 'test' };
export type EvidenceState = 'loading' | 'available' | 'missing' | 'error' | 'mismatch';
export interface DetailReadState {
  scope: DetailScope | null;
  phase: 'idle' | 'loading' | 'ready' | 'error';
  run: CanvasRunView | null;
  evidence: ExecutionEvidence | null;
  evidenceState: EvidenceState;
  message: string | null;
}
export const scopeKey = (scope: DetailScope) => stableJson(scope);
export function attemptScope(target: CanvasRunView['target']): CanvasAttemptScope {
  return target.kind === 'teaching' ? { kind: 'teaching', round: target.round } : { kind: 'case', taskSetVersion: target.taskSetVersion, caseId: target.caseId };
}
export function runMatchesScope(run: CanvasRunView, scope: DetailScope) {
  return run.workspaceId === scope.workspaceId && run.levelId === scope.levelId && run.origin === scope.origin && stableJson(attemptScope(run.target)) === stableJson(scope.scope);
}
export function sameRunSnapshot(a: CanvasRunView, b: CanvasRunView) {
  return a.runId === b.runId && a.workspaceId === b.workspaceId && a.levelId === b.levelId && a.origin === b.origin && a.createdAt === b.createdAt && stableJson(a.method) === stableJson(b.method) && stableJson(a.target) === stableJson(b.target) && stableJson(a.input) === stableJson(b.input) && stableJson(a.sourceMap) === stableJson(b.sourceMap) && stableJson(a.editorState) === stableJson(b.editorState);
}
/** Display-only defence. API evidence is already redacted by the service. No credentials,
 * authentication headers, or private receipt authentication tags are accepted by this reader. */
export const isPrivateDetailField = (key: string) => /^(?:secret|api[_-]?key|authorization|proxy-authorization|cookie|set-cookie|password|access[_-]?token|refresh[_-]?token|receipt[_-]?key|receipt[_-]?tag|snapshot[_-]?tag|tag)$/i.test(key);
export function safeDetailValue(value: unknown): JsonValue {
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(safeDetailValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([key]) => !isPrivateDetailField(key)).map(([key, child]) => [key, safeDetailValue(child)]));
  return null;
}
export function visibleBinding(binding: unknown): JsonValue {
  const clean = safeDetailValue(binding);
  if (clean && typeof clean === 'object' && !Array.isArray(clean) && typeof clean.endpoint === 'string') {
    try { const url = new URL(clean.endpoint); url.username = ''; url.password = ''; url.search = ''; url.hash = ''; clean.endpoint = url.href; } catch { clean.endpoint = '地址不可用'; }
  }
  return clean;
}
type Activation = ExecutionEvidence['activations'][number];
export interface DetailActivation {
  activationId: string; runtimeNodeId: string; ordinal: number; sequence: number; role: string;
  status: 'completed' | 'running' | 'failed' | 'cancelled' | 'interrupted' | 'partial';
  inputs: Activation['inputs']; outputs: Activation['outputs']; sources: Activation['sources'];
  exit: string | null; regionIterations: Activation['regionIterations'];
  ports: CanvasRunView['sourceMap']['ports'];
  modelCalls: ExecutionEvidence['modelCalls'];
  toolCalls: { invocation: ExecutionEvidence['toolCalls'][number]['invocation']; result: ExecutionEvidence['toolCalls'][number]['result'] | null; identityError: boolean }[];
  records: CallRecord[];
}
export interface RunDetailModel {
  status: 'no-run' | 'loading' | 'unavailable' | 'not-executed' | 'not-yet-executed' | 'node-absent' | 'executed';
  message: string; run: CanvasRunView | null; activations: DetailActivation[];
  configuration: { node: CanvasNode | null; bindings: JsonValue[]; limits: JsonValue; shared: JsonValue; target: JsonValue } | null;
  difference: 'same' | 'different' | 'unknown';
}
export interface RunDetailInput {
  nodeId: string; document: CanvasDocument; scope: DetailScope; read: DetailReadState;
  /** Set by the workbench only after compiling the CURRENT document. Never reuse a previous hash. */
  currentMethodHash?: string | null;
  currentInput?: RunReceipt['input'] | null;
  currentTarget?: CanvasRunView['target'] | null;
}
export function buildRunDetailModel(input: RunDetailInput): RunDetailModel {
  const empty: RunDetailModel = { status: 'no-run', message: '尚未运行。运行后可在这里查看本组件的真实输入、输出和配置快照。', run: null, activations: [], configuration: null, difference: 'unknown' };
  const { read, scope, nodeId } = input;
  if (!read.scope || scopeKey(read.scope) !== scopeKey(scope)) return { ...empty, status: 'loading', message: '正在读取当前任务的最近尝试。' };
  if (read.phase === 'error') return { ...empty, status: 'unavailable', message: read.message ?? '最近尝试读取失败，未显示其他任务或更早运行。' };
  if (!read.run) return read.phase === 'loading' ? { ...empty, status: 'loading', message: '正在读取当前任务的最近尝试。' } : empty;
  if (!runMatchesScope(read.run, scope)) return { ...empty, status: 'unavailable', message: '运行不属于当前任务范围，已拒绝显示。' };
  const run = structuredClone(read.run), node = run.method.canonicalSolution.nodes.find(n => n.id === nodeId) ?? null;
  const current = input.document.graph.nodes.find(n => n.id === nodeId);
  const config: NonNullable<RunDetailModel['configuration']> = {
    node: node ? structuredClone(node) : null,
    bindings: run.method.modelBindingConfig.filter(binding => node?.config.bindingId === binding.bindingId || Array.isArray(node?.config.bindings) && node.config.bindings.some(b => b && typeof b === 'object' && !Array.isArray(b) && b.bindingId === binding.bindingId)).map(visibleBinding),
    limits: safeDetailValue(run.method.limits), shared: safeDetailValue(run.method.sharedConfig), target: safeDetailValue(run.target),
  };
  const graphChanged = stableJson(semanticGraph(input.document.graph)) !== stableJson(semanticGraph(run.method.canonicalSolution));
  const methodChanged = input.currentMethodHash !== undefined && input.currentMethodHash !== null && input.currentMethodHash !== run.method.methodHash;
  // A compiled input identity takes precedence: L4 source history is resolved by the server,
  // so an empty browser history with the same sourceRunId is not proof of changed input.
  const inputChanged = input.currentInput != null ? stableJson(input.currentInput) !== stableJson(run.input) : input.currentTarget != null && targetChanged(input.currentTarget, run.target);
  const difference = graphChanged || methodChanged || inputChanged || !current ? 'different' : input.currentMethodHash && input.currentInput ? 'same' : 'unknown';
  const base = { ...empty, run, configuration: config, difference } as RunDetailModel;
  if (!node) return { ...base, status: 'node-absent', message: '本轮未执行：该实例不在本次运行的图中。同类型的新组件不会继承旧结果。' };
  if (read.evidenceState === 'loading') return { ...base, status: 'loading', message: '正在读取此 Run 的执行证据。' };
  if (!read.evidence || read.evidenceState !== 'available' || read.evidence.runId !== run.runId || run.report && run.report.runId !== run.runId) {
    return { ...base, status: 'unavailable', message: read.evidenceState === 'mismatch' || read.evidence?.runId !== undefined && read.evidence.runId !== run.runId ? '证据与所选 Run 不符，已拒绝拼接输入输出。' : run.status === 'interrupted' ? '运行被中断；未保存的执行证据不可用，无法确认本组件是否执行。' : '执行证据不可用，不能据此断言组件未执行。配置仍来自本次运行的冻结快照。' };
  }
  const evidence = read.evidence, mapped = run.sourceMap.nodes.filter(n => n.userNodeId === nodeId);
  if (!mapped.length) return { ...base, status: 'unavailable', message: '本次快照缺少该组件的运行节点映射，无法确认执行状态。' };
  const activations = evidence.activations.flatMap((a, sequence): DetailActivation[] => {
    const mapping = mapped.find(n => n.runtimeNodeId === a.nodeId);
    if (!mapping) return [];
    const calls = evidence.modelCalls.filter(c => c.activationId === a.activationId);
    const tools = evidence.toolCalls.filter(c => c.activationId === a.activationId).map(c => ({ invocation: c.invocation, result: c.invocation.request.id === c.result.tool_call_id ? c.result : null, identityError: c.invocation.request.id !== c.result.tool_call_id }));
    return [{ activationId: a.activationId, runtimeNodeId: a.nodeId, ordinal: 0, sequence, role: mapping.role,
      status: a.outputs !== null ? 'completed' : run.status === 'queued' ? 'running' : run.status === 'completed' ? 'partial' : run.status,
      inputs: a.inputs, outputs: a.outputs, sources: a.sources, exit: a.exit, regionIterations: a.regionIterations,
      ports: run.sourceMap.ports.filter(p => p.runtimeNodeId === a.nodeId), modelCalls: calls, toolCalls: tools,
      records: (run.report?.calls ?? []).filter(c => c.runId === run.runId && c.activationId === a.activationId),
    }];
  }).map((a, index) => ({ ...structuredClone(a), ordinal: index + 1 }));
  if (!activations.length && run.persistence !== 'durable' && run.status !== 'running' && run.status !== 'queued') return { ...base, status: 'unavailable', message: '仅有未完整保存的部分证据，无法确认本组件是否执行。' };
  if (!activations.length) return { ...base, status: run.status === 'running' || run.status === 'queued' ? 'not-yet-executed' : 'not-executed', message: run.status === 'running' || run.status === 'queued' ? '本轮尚未执行到此组件。' : '本轮未执行：完整的本次证据中没有该组件的执行记录。' };
  return { ...base, status: 'executed', message: '仅展示本次 Run 的真实执行记录。', activations };
}
function semanticGraph(graph: CanvasDocument['graph']) {
  return { ...graph, nodes: [...graph.nodes].sort((a, b) => a.id.localeCompare(b.id)), edges: graph.edges.map(({ id: _id, ...edge }) => edge).sort((a, b) => stableJson(a).localeCompare(stableJson(b))), bindings: [...graph.bindings].sort((a, b) => a.bindingId.localeCompare(b.bindingId)) };
}
export function targetChanged(current: CanvasRunView['target'], frozen: CanvasRunView['target']) {
  if (stableJson(attemptScope(current)) !== stableJson(attemptScope(frozen))) return true;
  if (current.kind !== 'teaching' || frozen.kind !== 'teaching') return false;
  return current.currentInput !== frozen.currentInput || current.sourceRunId !== frozen.sourceRunId || (!current.sourceRunId || current.history.length > 0) && stableJson(current.history) !== stableJson(frozen.history);
}
export type DetailContentResponse = { runId: string; contentRef: ContentRef; content: JsonValue };
export interface DetailReadApi {
  latestAttempt(request: CanvasLatestAttemptRequest): Promise<{ run: CanvasRunView | null }>;
  evidence(runId: string): Promise<CanvasEvidenceView>;
  content(runId: string, contentId: string): Promise<DetailContentResponse>;
}
