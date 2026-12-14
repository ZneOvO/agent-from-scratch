import { vi } from 'vitest';
import { NonSensitiveJsonSchema, type CasePlan, type EvaluationStartRequest, type ExecutionProfile, type Judge, type RuntimeDependencies, type SolutionSpec, type TaskEnvironment } from '@agent-learning/contracts';
import { connectModelFixture, fixtureInput, fixtureRules } from '../../authoring/fixtures';
import { createCapabilityRegistry } from '../../capabilities/src';
import { createRuntimeService } from '../../runtime/src';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations, type WireRequest, type WireResponse } from '../../integrations/testing';
import { createEnvironmentRegistry, createTaskAttemptRunner } from '../../environments/src';
import { createFixtureEnvironment } from '../../environments/testing';
import { prepareEvaluation, createJudgeRegistry } from '../src';
import { createTestEvaluationService } from '../testing';

export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(accept => { resolve = accept; }); return { promise, resolve };
}
export function response(text = 'pass', complete = true): WireResponse {
  const content = `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: complete ? 'stop' : null }] })}\n\ndata: [DONE]\n\n`;
  return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(content); } }, close: vi.fn(async () => {}) };
}
export function profile(trials: 1 | 5 = 1, origin: 'production' | 'test' = 'test'): ExecutionProfile {
  const cases: CasePlan[] = Array.from({ length: trials }, (_, index) => ({ caseId: `case-${index + 1}`, slotId: `slot-${index + 1}`, seed: `seed-${index + 1}`, input: { ...structuredClone(fixtureInput), task: { prompt: `case-${index + 1}` }, messages: [{ role: 'user', content: `case-${index + 1}` }], conversationRevisionId: `revision-${index + 1}`, conversationGeneration: 0 }, scenarioConfig: { expected: 'pass', privateReference: `reference-${index + 1}` } }));
  return { level: { id: 'test-evaluation', version: '1.0.0' }, origin, scenario: { id: 'model-input', version: '1.0.0' }, evaluator: { id: 'test-text', version: '1.0.0' }, scenarioConfig: {}, evaluatorConfig: {}, cases, evaluation: trials === 1 ? { trials: 1, requiredSuccesses: 1 } : { trials: 5, requiredSuccesses: 4 }, limits: fixtureRules().limits, allowedPurposes: ['evaluation', 'teaching', 'free'], requiredEvidenceOrigin: origin === 'test' ? 'test' : 'real', dependencies: [
    { kind: 'course', id: 'test-course', version: '1.0.0', digest: 'fixture-course-content', content: { title: 'Explicit internal test course' } },
    { kind: 'level', id: 'test-evaluation', version: '1.0.0', digest: 'fixture-level-content', content: { title: 'Test evaluation', rules: NonSensitiveJsonSchema.parse(fixtureRules()) } },
    { kind: 'scenario', id: 'model-input', version: '1.0.0', digest: 'fixture-scenario-content', content: { kind: 'fixed-input' } },
    { kind: 'evaluator', id: 'test-text', version: '1.0.0', digest: 'fixture-judge-content', content: { rule: 'Compare complete test text with private scenario expected.' } }
  ] };
}
export const textJudge: Judge = { id: 'test-text', version: '1.0.0', judge(report, evidence, scenario) {
  const complete = report.status === 'completed' && evidence.modelResponses.length === 1 && evidence.modelResponses[0]!.completion === 'complete';
  return { outcome: !complete ? 'inconclusive' : evidence.modelResponses[0]!.message.content === scenario.scenarioConfig.expected ? 'success' : 'failure', summary: complete ? 'Compared the fixed test target.' : 'The service did not complete.', diagnostics: [], evidenceRefs: evidence.artifacts };
} };
export function harness(handler: (request: WireRequest, index: number) => WireResponse | Promise<WireResponse> = () => response(), options: { environment?: TaskEnvironment; judge?: Judge; solution?: SolutionSpec } = {}) {
  const vault = createCredentialVault(), sessionId = 'n05-test-session';
  const baseline = options.solution ?? connectModelFixture(), modelBinding = baseline.bindings.find(binding => binding.kind === 'model')!;
  const bound = vault.service.bind({ sessionId, bindingId: modelBinding.bindingId, endpoint: modelBinding.endpoint, secret: 'n05-explicit-fixture-secret-123456', expiresAt: new Date(Date.now() + 120_000).toISOString() });
  if (!bound.ok) throw new Error('Fixture credential binding failed.');
  const authorized = vault.service.authorize(sessionId, modelBinding.bindingId, new URL(modelBinding.endpoint).origin); if (!authorized.ok) throw new Error('Fixture authorization failed.');
  const dispatch = vi.fn(async (request: WireRequest) => { request.onSent(); return handler(request, dispatch.mock.calls.length - 1); });
  const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch });
  const adapters = host.forRun(sessionId, [authorized.value]), capabilities = createCapabilityRegistry();
  const dependencies: RuntimeDependencies = { sessionId, capabilities, ...adapters, redact: value => vault.transport.redactor(sessionId).redact(value) };
  const evidenceSource = host.evidence.forSession(sessionId), runtime = createRuntimeService(), runner = createTaskAttemptRunner({ runtime });
  const fixture = createFixtureEnvironment(), environment = options.environment ?? fixture.environment;
  const environments = createEnvironmentRegistry([environment]), judges = createJudgeRegistry([options.judge ?? textJudge]);
  const service = createTestEvaluationService({ runner, environments, judges });
  function prepare(requestId: string, fixedProfile = profile(), solution: SolutionSpec = baseline): EvaluationStartRequest {
    const result = prepareEvaluation({ solution, baseline, rules: fixtureRules(), capabilities, profile: fixedProfile, fixedInput: fixedProfile.cases[0]!.input, bindingDescriptions: solution.bindings.flatMap(binding => binding.kind === 'model' ? [adapters.model.describeBinding(binding)] : []) });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    return { requestId, ...result.value, dependencies, evidenceSource };
  }
  return { vault, host, dependencies, evidenceSource, runtime, runner, fixture, environment, environments, judges, service, dispatch, prepare };
}
export async function settle(check: () => boolean) {
  for (let index = 0; index < 200 && !check(); index++) await new Promise(resolve => setTimeout(resolve, 2));
  if (!check()) throw new Error('Expected asynchronous fixture progress.');
}
