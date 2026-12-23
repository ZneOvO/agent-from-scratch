import { createHash, randomUUID } from 'node:crypto';
import ts from 'typescript';
import { z } from 'zod';
import { JsonObjectSchema, JsonValueSchema, NonSensitiveJsonSchema } from '@agent-learning/contracts';
import type { BuildRules, CapabilityRegistration, CapabilityRegistry, ContentRef, EvaluationStartRequest, ExecutionProfile, JsonValue, Judge, PreparedRun, Program, Result, RuntimeDependencies, RuntimeService, SolutionSpec, ToolResult } from '@agent-learning/contracts';
import { createConnectModelPackage, createCourseRegistration } from '../../packages/levels/server';
import type { BackendLevelPackage } from '../../packages/levels/server';
import { builtinRegistrations, createCapabilityRegistry, StaticCapabilityRegistry } from '../../packages/capabilities/src';
import { createProjectionHelpers } from '../../packages/authoring/src';
import type { ProjectionHelpers } from '../../packages/authoring/src';
import { connectModelFixture, fixtureRules } from '../../packages/authoring/fixtures';
import { createFixtureEnvironment } from '../../packages/environments/testing';
import { prepareEvaluation } from '../../packages/evaluation/src';
import { createTestEvaluationService } from '../../packages/evaluation/testing';
import { harness as adapterHarness, profile as fixtureProfile, response } from '../../packages/evaluation/tests/fixtures';
import type { WireRequest, WireResponse } from '../../packages/integrations/testing';

export { response };
export function unwrap<T>(value: Result<T>): T { if (!value.ok) throw new Error(JSON.stringify(value.diagnostics)); return value.value; }
export const observations: Record<string, unknown> = {};
export function capture(name: string, value: unknown) { observations[name] = structuredClone(value); }

export const expectedPrivateText = 'G02_PRIVATE_JUDGE_SENTINEL';
export function localPackage(options: { solution?: SolutionSpec; rules?: BuildRules; trials?: 1 | 5; judge?: Judge; id?: string; origin?: 'production' | 'test' } = {}) {
  const entry = createConnectModelPackage(), fixture = createFixtureEnvironment();
  const id = options.id ?? 'g02-architecture-only', rules = options.rules ?? fixtureRules(true), fixed = fixtureProfile(options.trials ?? 1, options.origin ?? 'test');
  const judge: Judge = options.judge ?? { id: 'g02-text-judge', version: '1.0.0', judge(report, evidence) {
    // This private rule is executable server-side only; no hidden answer is stored in snapshots.
    void expectedPrivateText;
    const complete = report.status === 'completed' && evidence.modelResponses.every(item => item.completion === 'complete');
    return { outcome: !complete ? 'inconclusive' : evidence.modelResponses.at(-1)?.message.content === 'wrong' ? 'failure' : 'success', summary: 'Explicit deterministic architecture judgement.', diagnostics: [], evidenceRefs: evidence.artifacts };
  } };
  const level = entry.public.level;
  level.id = id; level.title = 'G02 isolated architecture package'; level.prerequisites = []; level.starter.imports = [];
  level.starter.template = options.solution ?? connectModelFixture(); level.authoring.rules = rules; level.challenge.limits = rules.limits;
  level.authoring.view = { kind: 'g02-inspector', version: '1.0.0' }; level.scenario = { id: 'g02-independent-environment', version: '1.0.0' }; level.evaluator = { id: judge.id, version: judge.version };
  level.evaluation = fixed.evaluation; level.allowedPurposes = ['evaluation', 'teaching'];
  const environment = { ...fixture.environment, ...level.scenario };
  const cases = fixed.cases.map(item => ({ ...item, scenarioConfig: {} }));
  const profile: ExecutionProfile = { ...fixed, level: { id, version: level.version }, scenario: level.scenario, evaluator: level.evaluator, cases, limits: rules.limits, allowedPurposes: level.allowedPurposes, dependencies: [
    { kind: 'level', id, version: '1.0.0', digest: 'g02-level', content: NonSensitiveJsonSchema.parse(level) },
    { kind: 'scenario', ...level.scenario, digest: 'g02-environment', content: { isolation: 'fresh fixed input per case' } },
    { kind: 'evaluator', ...level.evaluator, digest: 'g02-evaluator', content: { disclosedRule: 'Completed deterministic result; explicit wrong is a valid failure.' } }
  ] };
  return { entry: { public: entry.public, profile, environment, judge, resolveCases: () => ({ ok: true as const, value: structuredClone(cases) }) } satisfies BackendLevelPackage, fixture };
}

export function registeredHarness(options: Parameters<typeof localPackage>[0] & { capabilities?: CapabilityRegistry; tools?: { id: string; version: string }[]; wire?: (request: WireRequest, index: number) => WireResponse | Promise<WireResponse> } = {}) {
  const { entry, fixture } = localPackage(options), capabilities = options.capabilities ?? createCapabilityRegistry();
  const registration = createCourseRegistration({ packages: [entry], capabilities, views: [{ id: 'g02-inspector', version: '1.0.0' }], ...(options.tools ? { tools: options.tools } : {}) });
  const h = adapterHarness(options.wire ?? (() => response()), { solution: entry.public.level.starter.template, environment: entry.environment, judge: entry.judge });
  const dependencies = { ...h.dependencies, capabilities };
  const service = createTestEvaluationService({ runner: h.runner, environments: registration.environments, judges: registration.judges });
  function prepare(requestId: string = randomUUID(), overrides: { solution?: typeof entry.public.level.starter.template; profile?: ExecutionProfile } = {}): EvaluationStartRequest {
    const level = registration.catalog.getLevel(entry.public.level.id, '1.0.0')!;
    const profile = overrides.profile ?? unwrap(registration.resolveProfile(level, entry.profile.cases[0]!.input, 'evaluation'));
    const solution = overrides.solution ?? level.starter.template;
    const ready = unwrap(prepareEvaluation({ solution, baseline: level.starter.template, rules: level.authoring.rules, capabilities, profile, fixedInput: profile.cases[0]!.input, bindingDescriptions: solution.bindings.flatMap(binding => binding.kind === 'model' ? [dependencies.model.describeBinding(binding)] : []) }));
    return { requestId, ...ready, dependencies, evidenceSource: h.evidenceSource };
  }
  return { ...h, entry, fixture, registration, dependencies, service, prepare };
}

export function streamTool(index: number, tool = 'read_webpage', args: Record<string, string | number> = { url: `https://example.com/iteration-${index}` }): WireResponse {
  const data = { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `request-${index}`, type: 'function', function: { name: tool, arguments: JSON.stringify(args) } }] }, finish_reason: 'tool_calls' }] };
  return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(`data: ${JSON.stringify(data)}\n\ndata: [DONE]\n\n`); } }, async close() {} };
}

export function textCapability(): CapabilityRegistration {
  const text = z.string(), config = z.strictObject({ prefix: z.string() });
  return { definition: { id: 'g02.text', version: '1.0.0', kind: 'primitive', title: 'Local text transformation', description: 'Explicit extension fixture', configSchema: { type: 'object', properties: { prefix: { type: 'string' } }, required: ['prefix'], additionalProperties: false }, inputs: [{ name: 'text', dataType: 'string', required: true, schema: { type: 'string' } }], outputs: [{ name: 'text', dataType: 'string', required: true, schema: { type: 'string' } }], exits: ['next', 'error'], requiredModelCapabilities: [], presentation: { fields: [{ path: 'prefix', label: 'Prefix', help: 'Pure string prefix', control: 'text' }] } }, configValidator: config, inputValidators: { text }, outputValidators: { text },
    execute(raw, inputs) { const value = text.parse(inputs.text), prefix = config.parse(raw).prefix; return { outputs: { text: value ? `${prefix}${value.toUpperCase()}` : 'empty input' }, exit: value ? 'next' : 'error', stateChanges: [] }; },
    projectNode(node, context) { return { code: `return await helpers.step(${JSON.stringify(node.kind)}, ${JSON.stringify(node.version)}, ${JSON.stringify(node.config)}, { text: ${context.inputExpressions.text} }, context);`, outputExpressions: { text: 'result.outputs.text' } }; }
  };
}
export const extendedCapabilities = () => new StaticCapabilityRegistry([...builtinRegistrations(), textCapability()]);

export async function projected(code: string): Promise<{ program: Program; start(prepared: PreparedRun, runtime: RuntimeService, dependencies: RuntimeDependencies, helpers: ProjectionHelpers): ReturnType<RuntimeService['start']> }> {
  const compiled = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext }, reportDiagnostics: true });
  if (compiled.diagnostics?.length) throw new Error('Projection transpilation failed.');
  return import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(compiled.outputText).toString('base64')}`);
}
export { createProjectionHelpers };

/** Versioned deterministic ToolAdapter, explicitly test origin. No network or real-factory bypass. */
export function addDeterministicTool(h: ReturnType<typeof registeredHarness>) {
  const records: import('@agent-learning/contracts').CallRecord[] = [], content = new Map<string, JsonValue>();
  const put = (value: unknown): ContentRef => { const json = JsonValueSchema.parse(value), text = JSON.stringify(json), contentId = randomUUID(); content.set(contentId, json); return { contentId, digest: createHash('sha256').update(text).digest('hex'), byteLength: Buffer.byteLength(text), mediaType: 'application/json' }; };
  const invoke = z.strictObject({ text: z.string() });
  h.dependencies.tools = { origin: 'test', async invokeTool(binding, request, context) {
    if (binding.tool !== 'g02.decorate' || binding.version !== '1.0.0') throw new Error('Unsupported deterministic tool version.');
    const args = invoke.parse(JSON.parse(request.request.function.arguments));
    const callId = randomUUID(), requestedAt = new Date().toISOString(), requestRef = put({ binding, request });
    context.recordCall({ callId, runId: context.runId, agentId: context.agentId, activationId: context.activationId, bindingId: binding.bindingId, kind: 'tool', origin: 'test', requestedAt, completedAt: null, requestRef, resultRef: null, status: 'sent', finishReason: null, error: null });
    const result: ToolResult = { status: 'success', callId, tool_call_id: request.request.id, value: { decorated: `[${args.text}]` } };
    const record = { callId, runId: context.runId, agentId: context.agentId, activationId: context.activationId, bindingId: binding.bindingId, kind: 'tool' as const, origin: 'test' as const, requestedAt, completedAt: new Date().toISOString(), requestRef, resultRef: put(result), status: 'completed' as const, finishReason: 'stop', error: null };
    records.push(record); context.recordCall(record); return result;
  } };
  const source = h.evidenceSource;
  return { records, source: { getCallRecords: (runId: string) => [...source.getCallRecords(runId), ...records.filter(item => item.runId === runId)], readContent: (ref: ContentRef) => content.get(ref.contentId) ?? source.readContent(ref) }, schema: JsonObjectSchema.parse({ type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false }) };
}
