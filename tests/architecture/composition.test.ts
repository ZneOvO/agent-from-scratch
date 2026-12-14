import { afterAll, describe, expect, it } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { renderCode } from '../../packages/authoring/src';
import { JsonObjectSchema } from '@agent-learning/contracts';
import type { CapabilityRegistry } from '@agent-learning/contracts';
import { builtinRegistrations, StaticCapabilityRegistry } from '../../packages/capabilities/src';
import { chain, compositeFixture, connectModelFixture, fixtureRules, node, solution, toolLoopFixture } from '../../packages/authoring/fixtures';
import { createCourseRegistration } from '../../packages/levels/server';
import { createEvaluationService } from '../../packages/evaluation/src';
import { verifyRealSessionSources } from '../../packages/integrations/src';
import { deferred, settle } from '../../packages/evaluation/tests/fixtures';
import { addDeterministicTool, capture, createProjectionHelpers, expectedPrivateText, extendedCapabilities, localPackage, observations, projected, registeredHarness, response, streamTool, unwrap } from './fixtures';

function loopSpec() {
  const spec = toolLoopFixture(); Object.assign(spec.bindings[0]!, { endpoint: 'https://api.deepseek.com', model: 'deepseek-flash' }); return spec;
}
function loopHarness(spec = loopSpec(), rules = fixtureRules(true), repeatForever = false, capabilities?: CapabilityRegistry) {
  const modelInputs: unknown[] = [], order: string[] = []; let models = 0, pages = 0;
  const h = registeredHarness({ solution: spec, rules, ...(capabilities ? { capabilities } : {}), wire(request) {
    if (request.method === 'GET') { pages++; order.push(`tool-${pages}`); return { status: 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(`<html><title>Iteration ${pages}</title><body><article><h1>Iteration ${pages}</h1><p>${(`Distinct result ${pages}. `).repeat(30)}</p></article></body></html>`); } }, async close() {} }; }
    models++; order.push(`model-${models}`); modelInputs.push(JSON.parse(String(request.body)).messages);
    return models <= 2 || repeatForever ? streamTool(models) : response('done');
  } });
  return { ...h, modelInputs, order };
}
async function execute(h: ReturnType<typeof registeredHarness>, viaProjection = false) {
  const request = h.prepare();
  const module = viaProjection ? await projected(compileCode(h, request)) : undefined;
  if (module) expect(module.program).toEqual(request.preparedRun.program);
  const handle = viaProjection
    ? unwrap(module!.start(request.preparedRun, h.runtime, h.dependencies, createProjectionHelpers(h.dependencies.capabilities)))
    : unwrap(h.runtime.start(request.preparedRun, h.dependencies));
  const report = await h.runtime.wait(handle.runId); return { request, report, events: h.runtime.observe(handle.runId, 0)!.events };
}
function compileCode(h: ReturnType<typeof registeredHarness>, request: ReturnType<typeof h.prepare>) {
  return unwrap(renderCode(request.preparedRun.program, h.dependencies.capabilities)).code;
}
function normalizeInstanceMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeInstanceMetadata);
  if (!value || typeof value !== 'object') return value;
  const item = value as Record<string, unknown>;
  if (item.role === 'tool' && typeof item.content === 'string') {
    const content = JSON.parse(item.content) as Record<string, unknown>;
    expect(typeof content.callId).toBe('string'); expect(Number.isNaN(Date.parse(String(content.fetchedAt)))).toBe(false);
    return { ...item, content: { ...content, callId: '<independent call identity>', fetchedAt: '<independent fetch time>' } };
  }
  return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, normalizeInstanceMetadata(child)]));
}

afterAll(async () => {
  if (process.env.G02_CAPTURE_EVIDENCE === '1') {
    const dir = 'docs/work-products/v0.1-local-first-three/G02'; await mkdir(dir, { recursive: true });
    await writeFile(`${dir}/observations.json`, `${JSON.stringify({ candidate: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), capturedAt: new Date().toISOString(), origin: 'test', paidRequests: 0, observations }, null, 2)}\n`);
  }
});

describe('G02 registered compiler / one runtime architecture', () => {
  it('executes two explicit tool iterations with matching IDs and maps every activation to code/user location', async () => {
    const h = loopHarness(), { report, events, request } = await execute(h);
    expect(report.status).toBe('completed'); expect(report.outputs).toEqual({ result: 'done' }); expect(h.order).toEqual(['model-1', 'tool-1', 'model-2', 'tool-2', 'model-3']);
    const messages = h.modelInputs as { role: string; content: string; tool_call_id?: string; tool_calls?: { id: string }[] }[][];
    expect(messages[0]).toHaveLength(1); expect(messages[1]).toHaveLength(3); expect(messages[2]).toHaveLength(5);
    expect(messages[2]![1]!.tool_calls![0]!.id).toBe(messages[2]![2]!.tool_call_id); expect(messages[2]![3]!.tool_calls![0]!.id).toBe(messages[2]![4]!.tool_call_id);
    expect(messages[2]![2]!.content).toContain('Distinct result 1'); expect(messages[2]![4]!.content).toContain('Distinct result 2');
    const starts = events.filter(event => event.type === 'node.started');
    expect(new Set(starts.map(event => event.activationId)).size).toBe(starts.length);
    for (const event of starts) expect(request.snapshot.sourceMap.entries.some(entry => entry.nodeId === event.nodeId && entry.userNodeId && entry.code?.startLine)).toBe(true);
    expect(starts.filter(event => event.nodeId === 'call').map(event => JsonObjectSchema.parse(event.payload).regionIterations)).toEqual([{ 'main/loop/call': 0 }, { 'main/loop/call': 1 }, { 'main/loop/call': 2 }]);
    capture('explicit-loop', { order: h.order, inputs: h.modelInputs, report: { status: report.status, outputs: report.outputs, budget: report.budget, agentStates: report.agentStates }, activations: starts, sourceMap: request.snapshot.sourceMap });
  });

  it('removing append really removes later tool messages; removing the back-edge really prevents the next model call', async () => {
    const missingAppend = loopSpec(), flow = missingAppend.agents[0]!.flow;
    flow.nodes = flow.nodes.filter(item => !['append', 'write'].includes(item.id)); flow.edges = flow.edges.filter(edge => !['append', 'write'].includes(edge.from) && !['append', 'write'].includes(edge.to)); flow.edges.push({ from: 'execute', exit: 'next', to: 'call' });
    const without = loopHarness(missingAppend); expect((await execute(without)).report.status).toBe('completed');
    expect(without.modelInputs).toEqual(Array.from({ length: 3 }, () => [{ role: 'user', content: 'case-1' }]));
    const noBack = loopSpec(); noBack.agents[0]!.flow.edges.find(edge => edge.from === 'write')!.to = 'finish';
    const stopped = loopHarness(noBack), result = await execute(stopped); expect(result.report.status).toBe('completed'); expect(stopped.order).toEqual(['model-1', 'tool-1']);
    expect(result.request.preparedRun.program.loopRegions).toEqual([]);
    capture('negative-explicit-edges', { noAppend: { order: without.order, inputs: without.modelInputs }, noBackEdge: { order: stopped.order, budget: result.report.budget } });
  });

  it('rejects unchosen branch output and stops unbounded registered loops on shared model/step budgets', async () => {
    const invalid = loopSpec(); invalid.agents[0]!.flow.nodes.find(item => item.id === 'finish')!.inputs.value = { kind: 'output', nodeId: 'execute', port: 'results' };
    const h = loopHarness(invalid); expect(() => h.prepare()).toThrow(/INPUT_NOT_AVAILABLE|INPUT_UNAVAILABLE|INPUT_AVAILABILITY/); expect(h.dispatch).not.toHaveBeenCalled();
    const budgets = [];
    for (const limits of [{ maxModelCalls: 2 }, { maxSteps: 10 }]) {
      const rules = fixtureRules(true); Object.assign(rules.limits, limits); const looping = loopHarness(loopSpec(), rules, true), result = await execute(looping);
      expect(result.report.status).toBe('failed'); expect(result.report.diagnostics.some(item => item.source === 'limit')).toBe(true);
      if ('maxModelCalls' in limits) expect(result.report.budget.modelCalls).toBe(2); else expect(result.report.budget.steps).toBe(10);
      budgets.push({ limits, order: looping.order, report: result.report });
    }
    capture('compile-and-budget-boundaries', budgets);
  });

  it('manual, composite and actual generated helper share runtime behavior and preserve independent Agent state', async () => {
    const results: unknown[] = [];
    for (const spec of [connectModelFixture(), compositeFixture()]) for (const useProjection of [false, true]) {
      const h = registeredHarness({ solution: spec }), result = await execute(h, useProjection);
      expect(result.report.status).toBe('completed');
      results.push({ inputs: h.dispatch.mock.calls.map(([request]) => JSON.parse(String(request.body)).messages), outputs: result.report.outputs, states: Object.values(result.report.agentStates), calls: result.report.calls.map(call => call.kind), steps: result.report.budget.steps });
      const codeEntries = result.request.snapshot.sourceMap.entries;
      if (spec.agents[0]!.flow.nodes[0]!.kind === 'conversation.call') expect(codeEntries.filter(entry => entry.nodeId.startsWith('conversation/')).every(entry => entry.userNodeId === 'conversation' && entry.componentPath.length > 0 && entry.code?.startLine)).toBe(true);
    }
    expect(results).toEqual(Array.from({ length: 4 }, () => results[0]));
    // A loop uses state, tool calls, branches and actual helper callbacks under the same runtime.
    const normal = loopHarness(), projectedLoop = loopHarness(); const a = await execute(normal), b = await execute(projectedLoop, true);
    expect(projectedLoop.order).toEqual(normal.order); expect(normalizeInstanceMetadata(projectedLoop.modelInputs)).toEqual(normalizeInstanceMetadata(normal.modelInputs)); expect(b.report.outputs).toEqual(a.report.outputs); expect(normalizeInstanceMetadata(Object.values(b.report.agentStates))).toEqual(normalizeInstanceMetadata(Object.values(a.report.agentStates)));
    // Wrap the complete loop as one user component, then run both expansion and its generated code.
    const wrapped = loopSpec(), template = structuredClone(wrapped.agents[0]!.flow); template.nodes.find(item => item.id === 'init')!.inputs = {};
    const builtins = builtinRegistrations(), finish = builtins.find(item => item.definition.id === 'finish')!, messages = builtins.find(item => item.definition.id === 'messages.build')!;
    const composite = { definition: { ...finish.definition, id: 'g02.loop', kind: 'composite' as const, inputs: [messages.definition.outputs[0]!] }, configValidator: finish.configValidator, inputValidators: { messages: messages.outputValidators.messages! }, outputValidators: finish.outputValidators, projectNode: finish.projectNode, expand: () => ({ flow: template, inputTargets: { messages: [{ nodeId: 'init', port: 'value' }] }, outputSources: { result: { nodeId: 'finish', port: 'result' } }, exitSources: { done: [{ nodeId: 'finish', exit: 'done' }] } }) };
    const capabilities = new StaticCapabilityRegistry([...builtins, composite]), rules = fixtureRules(true); rules.availableCapabilities.push({ id: 'g02.loop', version: '1.0.0' });
    wrapped.agents[0]!.flow = { entryNodeId: 'user-loop', nodes: [node('user-loop', 'g02.loop', {}, { messages: { kind: 'input', path: ['messages'] } })], edges: [] };
    const compositeLoopResults = [];
    for (const useProjection of [false, true]) {
      const h = loopHarness(wrapped, rules, false, capabilities), result = await execute(h, useProjection);
      expect(result.report.status).toBe('completed'); expect(h.order).toEqual(normal.order); expect(normalizeInstanceMetadata(h.modelInputs)).toEqual(normalizeInstanceMetadata(normal.modelInputs)); expect(result.report.outputs).toEqual(a.report.outputs); expect(normalizeInstanceMetadata(Object.values(result.report.agentStates))).toEqual(normalizeInstanceMetadata(Object.values(a.report.agentStates)));
      expect(result.request.snapshot.sourceMap.entries.every(entry => entry.userNodeId === 'user-loop' && entry.code?.startLine && entry.componentPath.length > 0)).toBe(true);
      compositeLoopResults.push({ useProjection, order: h.order, output: result.report.outputs, states: normalizeInstanceMetadata(Object.values(result.report.agentStates)), sourceMap: result.request.snapshot.sourceMap });
    }
    const reuse = registeredHarness({ solution: solution(chain([node('write', 'state.write', { key: 'text', operation: 'set' }, { value: { kind: 'input', path: ['task', 'prompt'] } }), node('finish', 'finish', {}, { value: { kind: 'state', key: 'text' } })])) });
    const first = reuse.prepare(), secondProfile = structuredClone(first.profile); secondProfile.cases[0]!.input.task.prompt = 'isolated second';
    const second = reuse.prepare(undefined, { profile: secondProfile });
    const ids = [unwrap(reuse.runtime.start(first.preparedRun, reuse.dependencies)).runId, unwrap(reuse.runtime.start(second.preparedRun, reuse.dependencies)).runId];
    const reports = await Promise.all(ids.map(id => reuse.runtime.wait(id)));
    expect(reports.map(report => report.outputs.result)).toEqual(['case-1', 'isolated second']); expect(Object.keys(reports[0]!.agentStates)).not.toEqual(Object.keys(reports[1]!.agentStates));
    capture('equivalence-and-agent-isolation', { fourRepresentations: results, loopOrder: projectedLoop.order, loopStates: Object.values(b.report.agentStates), compositeLoopResults, independentReports: reports, comparisonNormalization: 'Only independently generated webpage callId and fetchedAt are replaced after checking type/time validity. Tool-call IDs, arguments, order, complete page content and state are compared.' });
  });

  it('registered five-slot package preserves incomplete/valid failure, deduplicates acceptance and creates fresh case environments', async () => {
    const h = registeredHarness({ trials: 5, wire: (_request, index) => response(index === 5 ? 'wrong' : 'pass', index !== 4) });
    const request = h.prepare('five-fixed'), handle = unwrap(h.service.startEvaluation(request));
    expect(unwrap(h.service.startEvaluation(request)).evaluationId).toBe(handle.evaluationId);
    const incomplete = (await h.service.waitEvaluation(handle.evaluationId))!;
    expect(incomplete.status).toBe('incomplete'); expect(incomplete.conclusion).toBeNull(); expect(incomplete.slots.map(slot => slot.acceptedResult?.outcome ?? null)).toEqual(['success', 'success', 'success', 'success', null]);
    unwrap(h.service.resumeEvaluation(handle.evaluationId, 'explicit-last', ['slot-5'])); unwrap(h.service.resumeEvaluation(handle.evaluationId, 'explicit-last', ['slot-5']));
    const complete = (await h.service.waitEvaluation(handle.evaluationId))!;
    expect(complete.status).toBe('completed'); expect(complete.conclusion).toBe('passed'); expect(complete.slots.map(slot => slot.acceptedResult?.outcome)).toEqual(['success', 'success', 'success', 'success', 'failure']);
    expect(h.service.resumeEvaluation(handle.evaluationId, 'wash-failure', ['slot-5']).ok).toBe(false); expect(h.dispatch).toHaveBeenCalledTimes(6);
    expect(complete.slots[4]!.attempts).toHaveLength(2); expect(new Set(h.fixture.prepared.map(item => item.environment.environmentId)).size).toBe(6); expect(h.fixture.prepared[4]!.scenario).toEqual(h.fixture.prepared[5]!.scenario);
    expect(h.fixture.released).toHaveLength(6); expect(h.fixture.disposed).toHaveLength(6);
    const requests = h.dispatch.mock.calls.map(([request]) => JSON.parse(String(request.body)).messages);
    expect(requests).toEqual(['case-1', 'case-2', 'case-3', 'case-4', 'case-5', 'case-5'].map(content => [{ role: 'user', content }]));
    expect(JSON.stringify(requests)).not.toContain(expectedPrivateText); expect(JSON.stringify(complete.snapshot)).not.toContain(expectedPrivateText);
    capture('five-slot-formal-registration', { incomplete: { status: incomplete.status, conclusion: incomplete.conclusion, slots: incomplete.slots.map(slot => ({ accepted: slot.acceptedResult, attempts: slot.attempts.length })) }, complete: { status: complete.status, conclusion: complete.conclusion, slots: complete.slots.map(slot => ({ accepted: slot.acceptedResult, attempts: slot.attempts.length })) }, requests, environments: h.fixture.prepared, cleanup: { disposed: h.fixture.disposed, released: h.fixture.released }, catalog: h.registration.catalog.getCourse('1.1.0') });
  });

  it('freezes a registered round, ignores stopped late work and runs non-scoring attempts with the same lifecycle', async () => {
    const pending = deferred<ReturnType<typeof response>>(), h = registeredHarness({ wire: (_request, index) => index === 0 ? pending.promise : response() });
    const original = h.prepare('original'), frozen = JSON.stringify(original.snapshot); const first = unwrap(h.service.startEvaluation(original));
    await settle(() => h.dispatch.mock.calls.length === 1);
    const changedSolution = structuredClone(original.snapshot.solution); Object.assign(changedSolution.bindings[0]!, { model: 'changed-test-only-model' });
    const changed = h.prepare('changed', { solution: changedSolution }); expect(changed.snapshot.bindings).not.toEqual(original.snapshot.bindings); expect(JSON.stringify(original.snapshot)).toBe(frozen);
    h.service.cancelEvaluation(first.evaluationId); const cancelled = (await h.service.waitEvaluation(first.evaluationId))!; expect(cancelled.conclusion).toBeNull();
    const next = unwrap(h.service.startEvaluation(changed)); const complete = (await h.service.waitEvaluation(next.evaluationId))!; expect(complete.conclusion).toBe('passed');
    pending.resolve(response('late wrong')); await new Promise(resolve => setTimeout(resolve, 5));
    expect(h.service.getEvaluation(first.evaluationId)?.conclusion).toBeNull(); expect(h.service.getEvaluation(next.evaluationId)?.conclusion).toBe('passed');
    const practice = h.prepare('practice'), result = await h.runner.executeAttempt({ attemptId: 'g02-nonscoring', preparedRun: practice.preparedRun, scenario: practice.profile.cases[0]!, environment: h.entry.environment, dependencies: h.dependencies, evidenceSource: h.evidenceSource, signal: new AbortController().signal });
    expect(result.report?.status).toBe('completed'); expect(result.cleanup.disposed).toBe(true); expect(result).not.toHaveProperty('conclusion'); expect(result).not.toHaveProperty('evaluationId'); expect(h.service.getEvaluation('practice')).toBeUndefined();
    expect(h.dispatch).toHaveBeenCalledTimes(3); expect(h.fixture.released).toHaveLength(3); expect(JSON.stringify(original.snapshot)).toBe(frozen);
    capture('freeze-stop-nonscoring', { frozenSnapshotId: original.snapshot.snapshotId, changedSnapshotId: changed.snapshot.snapshotId, cancelled: cancelled.status, next: complete.conclusion, practice: { report: result.report, cleanup: result.cleanup, keys: Object.keys(result) }, cleanup: h.fixture.released });
  });

  it('registers a pure text capability and deterministic tool with schemas/version/projection/error paths without changing the kernel', async () => {
    const capabilities = extendedCapabilities(), rules = fixtureRules(true); rules.availableCapabilities.push({ id: 'g02.text', version: '1.0.0' }); rules.allowedTools.push({ id: 'g02.decorate', version: '1.0.0' });
    const spec = solution(chain([node('text', 'g02.text', { prefix: 'prefix:' }, { text: { kind: 'input', path: ['task', 'prompt'] } }), node('save', 'state.write', { key: 'transformed', operation: 'set' }, { value: { kind: 'output', nodeId: 'text', port: 'text' } }), node('execute', 'tools.execute', { bindings: [{ name: 'g02.decorate', bindingId: 'local-tool', parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false } }], maxRequests: 1 }, { requests: { kind: 'constant', value: [{ id: 'local-request', type: 'function', function: { name: 'g02.decorate', arguments: '{"text":"payload"}' } }] } }), node('finish', 'finish', {}, { value: { kind: 'output', nodeId: 'execute', port: 'results' } })]));
    spec.agents[0]!.flow.edges.push({ from: 'text', exit: 'error', to: 'finish' });
    // Both branch paths must have defined finish data; success artifact is also available via the trace.
    spec.agents[0]!.flow.nodes.find(item => item.id === 'finish')!.inputs.value = { kind: 'output', nodeId: 'text', port: 'text' };
    spec.bindings.push({ bindingId: 'local-tool', kind: 'tool', tool: 'g02.decorate', version: '1.0.0', schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false } });
    const h = registeredHarness({ solution: spec, rules, capabilities, tools: [{ id: 'read_webpage', version: '1.0.0' }, { id: 'g02.decorate', version: '1.0.0' }] }), tool = addDeterministicTool(h), request = h.prepare(); request.evidenceSource = tool.source;
    const handle = unwrap(h.service.startEvaluation(request)), complete = (await h.service.waitEvaluation(handle.evaluationId))!;
    expect(complete.conclusion).toBe('passed'); expect(tool.records).toHaveLength(1); expect(complete.slots[0]!.attempts[0]!.evidence?.toolResults).toContainEqual(expect.objectContaining({ status: 'success', tool_call_id: 'local-request', value: { decorated: '[payload]' } })); expect(h.dispatch).not.toHaveBeenCalled();
    const projection = await projected(compileCode(h, request)), projectedHandle = unwrap(projection.start(request.preparedRun, h.runtime, h.dependencies, createProjectionHelpers(capabilities))), projectedReport = await h.runtime.wait(projectedHandle.runId);
    expect(projectedReport.outputs.result).toBe('prefix:CASE-1'); expect(Object.values(projectedReport.agentStates)).toEqual([{ transformed: 'prefix:CASE-1' }]); expect(projectedReport.budget.toolCalls).toBe(1);
    const emptyProfile = structuredClone(request.profile); emptyProfile.cases[0]!.input.task.prompt = ''; const empty = h.prepare(undefined, { profile: emptyProfile }), emptyRun = unwrap(h.runtime.start(empty.preparedRun, h.dependencies)), errorPath = await h.runtime.wait(emptyRun.runId);
    expect(errorPath.outputs.result).toBe('empty input'); expect(errorPath.budget.toolCalls).toBe(0);
    const badVersion = structuredClone(spec); badVersion.agents[0]!.flow.nodes[0]!.version = '2.0.0'; expect(() => h.prepare(undefined, { solution: badVersion })).toThrow();
    const badConfig = structuredClone(spec); badConfig.agents[0]!.flow.nodes[0]!.config.prefix = 42; expect(() => h.prepare(undefined, { solution: badConfig })).toThrow();
    const badArgs = structuredClone(spec); badArgs.agents[0]!.flow.nodes.find(item => item.id === 'execute')!.inputs.requests = { kind: 'constant', value: [{ id: 'bad-args', type: 'function', function: { name: 'g02.decorate', arguments: '{"text":42}' } }] };
    const bad = h.prepare(undefined, { solution: badArgs }); const badRun = unwrap(h.runtime.start(bad.preparedRun, h.dependencies)); const badReport = await h.runtime.wait(badRun.runId); expect(badReport.budget.toolCalls).toBe(0);
    const errorEvent = h.runtime.observe(badRun.runId, 0)!.events.find(event => event.type === 'node.completed' && event.nodeId === 'execute')!;
    expect(JsonObjectSchema.parse(errorEvent.payload).outputs).toMatchObject({ results: [{ status: 'error', tool_call_id: 'bad-args' }] });
    expect(createCourseRegistration().catalog.getLevel('g02-architecture-only', '1.0.0')).toBeUndefined();
    capture('extension-seams', { registered: h.registration.catalog.getCourse('1.1.0'), completed: complete.conclusion, toolResult: complete.slots[0]!.attempts[0]!.evidence?.toolResults, projected: { outputs: projectedReport.outputs, state: projectedReport.agentStates, budget: projectedReport.budget }, errorPath: { outputs: errorPath.outputs, budget: errorPath.budget }, invalidArgsBudget: badReport.budget, capabilityVersion: capabilities.getDefinition('g02.text', '1.0.0')?.version, privateCodeInSnapshot: JSON.stringify(complete.snapshot).includes(expectedPrivateText) });
  });

  it('rejects test and forged real authority after formal registration and rejects unknown executable versions before calls', () => {
    const h = registeredHarness(), production = createEvaluationService({ runner: h.runner, environments: h.registration.environments, judges: h.registration.judges, verifyRealSessionSources });
    expect(production.startEvaluation(h.prepare()).ok).toBe(false);
    const { entry } = localPackage({ origin: 'production' }), fixed = { ...entry.profile, dependencies: h.prepare().profile.dependencies }; const request = h.prepare(undefined, { profile: fixed });
    const forged = { ...request, dependencies: { ...h.dependencies, model: { ...h.dependencies.model, origin: 'real' as const }, tools: { ...h.dependencies.tools, origin: 'real' as const } } };
    const rejection = production.startEvaluation(forged); expect(rejection).toMatchObject({ ok: false, diagnostics: [{ code: 'UNTRUSTED_EVIDENCE_SOURCE' }] });
    const unknown = structuredClone(h.prepare().preparedRun); Reflect.set(unknown.program, 'programVersion', '99.0.0'); const version = h.runtime.start(unknown, h.dependencies); expect(version.ok).toBe(false); expect(h.dispatch).not.toHaveBeenCalled();
    const course = h.registration.catalog.getCourse('1.2.0'); expect(course).toBeDefined();
    const catalog = JSON.stringify(course); expect(catalog).not.toContain(expectedPrivateText);
    capture('formal-registration-authority-rejections', { forged: rejection, unknownProgram: version, externalRequests: h.dispatch.mock.calls.length });
  });

  it('cannot bypass revocation or redirect destination checks from a registered explicit loop', async () => {
    const revoked = loopHarness(); let cut = false;
    const runtime = revoked.runtime, ready = revoked.prepare();
    const originalTool = revoked.dependencies.tools;
    // Delegation stays permanently test-origin and does not alter a real-factory source.
    revoked.dependencies.tools = { origin: 'test', async invokeTool(...args) {
      const result = await originalTool.invokeTool(...args);
      revoked.vault.service.revoke(revoked.dependencies.sessionId, 'model'); cut = true; return result;
    } };
    const id = unwrap(runtime.start(ready.preparedRun, revoked.dependencies)).runId, stopped = await runtime.wait(id);
    expect(cut).toBe(true); expect(stopped.status).toBe('failed'); expect(revoked.order).toEqual(['model-1', 'tool-1']); expect(stopped.budget.modelCalls).toBe(1);
    const requests: string[] = []; let models = 0;
    const redirect = registeredHarness({ solution: loopSpec(), rules: fixtureRules(true), wire(request) {
      requests.push(`${request.method} ${request.url.href}`);
      if (request.method === 'POST') return ++models === 1 ? streamTool(1) : response('done');
      return { status: 302, headers: { location: 'http://127.0.0.1/private' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(''); } }, async close() {} };
    } });
    const result = await execute(redirect); expect(result.report.status).toBe('completed'); expect(requests.filter(item => item.startsWith('GET'))).toEqual(['GET https://example.com/iteration-1']); expect(requests.some(item => item.includes('127.0.0.1'))).toBe(false);
    const toolCall = result.report.calls.find(call => call.kind === 'tool')!; expect(toolCall.status).not.toBe('completed'); expect(toolCall.error).not.toBeNull();
    const leaked = JSON.stringify([stopped, result.report, runtime.observe(id, 0)]); expect(leaked).not.toContain('n05-explicit-fixture-secret-123456');
    capture('registered-loop-security', { revoked: { status: stopped.status, order: revoked.order, budget: stopped.budget, diagnostics: stopped.diagnostics }, redirect: { requests, status: result.report.status, diagnostics: result.report.diagnostics }, rawPseudoKeyPresent: false });
  });
});
