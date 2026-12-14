import { describe, expect, it, vi } from 'vitest';
import ts from 'typescript';
import { InputConsumptionSchema, PreparedRunSchema, SessionInputSchema, sessionControlLimits, type ModelRequest, type ModelResponse, type SessionInput, type ToolRequest } from '@agent-learning/contracts';
import { compile, createProjectionHelpers } from '../../authoring/src';
import { fixtureRules } from '../../authoring/fixtures';
import { sessionFixtureInput, sessionKernelFixture } from '../../authoring/fixtures/session';
import { createCapabilityRegistry } from '../../capabilities/src';
import { fixturePreparedRun } from '../../contracts/fixtures';
import { createRuntimeService } from '../src';
import { MemorySessionPort } from '../testing';
import { dependencies, deferred, flush, record } from './fixtures';

const registry = createCapabilityRegistry();
const time = '2026-10-02T12:00:00.000Z';
const identity = { workspaceId: 'workspace', agentSessionId: 'session-a', runChainId: 'chain', runLeaseFence: 7, configurationFingerprint: 'a'.repeat(64) };
function input(id = 'initial', kind: SessionInput['kind'] = 'initial', runId: string | null = null, text = id): SessionInput { return SessionInputSchema.parse({ inputId: id, commandId: `command-${id}`, workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, kind, source: 'manual', text, revision: 0, sequence: 1, state: 'pending', acceptedAt: time, runId, consumedByRunId: null, effectiveCallId: null }); }
const tool = (id: string): ToolRequest => ({ id, type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://docs.python.org/3/tutorial/introduction.html"}' } });
const response = (id: string, calls?: ToolRequest[]): ModelResponse => ({ callId: id, completion: 'complete', finishReason: calls ? 'tool_calls' : 'stop', usage: null, message: { role: 'assistant', content: calls ? 'reading' : `answer-${id}`, ...(calls ? { tool_calls: calls } : {}) } });
function prepare(options: Parameters<typeof sessionKernelFixture>[0] = {}, maxCalls = 6) {
  const spec = sessionKernelFixture(options), rules = fixtureRules(true);
  rules.availableCapabilities = registry.listDefinitions().map(definition => ({ id: definition.id, version: definition.version }));
  rules.limits = sessionControlLimits(maxCalls);
  const compiled = compile(spec, rules, registry, { fixedInput: sessionFixtureInput });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return { compiled, prepared: PreparedRunSchema.parse({ ...fixturePreparedRun, input: sessionFixtureInput, program: compiled.program, bindings: spec.bindings, limits: rules.limits, contextMeasurement: 'wireMessages' }) };
}
async function setup(options: { port?: MemorySessionPort; flow?: Parameters<typeof sessionKernelFixture>[0]; responses?: ModelResponse[]; onModel?: (index: number, runId: string) => void | Promise<void>; onTool?: (request: ToolRequest) => Promise<void>; maxCalls?: number; projected?: boolean; maxDurationMs?: number } = {}) {
  const built = prepare(options.flow, options.maxCalls);
  if (options.maxDurationMs !== undefined) built.prepared.limits.maxDurationMs = options.maxDurationMs;
  const port = options.port ?? new MemorySessionPort({ identity, initial: input() });
  const runtime = createRuntimeService();
  const requests: ModelRequest[] = [], order: string[] = [];
  const responses = options.responses ?? [response('m1')];
  const projected = options.projected ? await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(ts.transpileModule(built.compiled.code, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText).toString('base64')}`) : undefined;
  const deps = dependencies({}, { sessionPort: port, capabilities: projected ? projected.projectedCapabilities(createProjectionHelpers(registry)) : registry,
    model: { origin: 'test', describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }), async callModel(_binding, request, context) { const index = requests.length; requests.push(structuredClone(request)); order.push('model'); const output = responses.shift()!; record(context, output.callId, 'sent'); await options.onModel?.(index, context.runId); record(context, output.callId, 'completed'); return output; } },
    tools: { origin: 'test', async invokeTool(_binding, request) { order.push(request.request.id); await options.onTool?.(request.request); return { status: 'success', tool_call_id: request.request.id, callId: `tool-${request.request.id}`, value: { body: request.request.id } }; } } });
  const started = runtime.start(built.prepared, deps); if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
  return { port, runtime, runId: started.value.runId, requests, order };
}

describe('explicit controlled session execution', () => {
  it('does not save/load/take/continue capabilities that are absent', async () => {
    const observed = await setup({ flow: { load: false, save: false, take: false, next: false }, onModel: (_index, runId) => { observed.port.submit(input('late', 'supplement', runId)); } });
    const report = await observed.runtime.wait(observed.runId);
    expect(report.status).toBe('completed'); expect(observed.requests).toHaveLength(1); expect(observed.port.readHistory().groups).toEqual([]); expect(observed.port.inputs.get('late')?.state).toBe('paused');
  });
  it('saves complete tools before consuming three supplements, keeps independent users and actual call association', async () => {
    const port = new MemorySessionPort({ identity, initial: input() });
    const observed = await setup({ port, responses: [response('m1', [tool('t1'), tool('t2')]), response('m2')], onModel: (index, runId) => { if (index === 0) for (let i = 1; i <= 3; i++) port.submit(input(`s${i}`, 'supplement', runId)); } });
    const report = await observed.runtime.wait(observed.runId);
    expect(report.status).toBe('completed'); expect(observed.order).toEqual(['model', 't1', 't2', 'model']);
    expect(observed.requests[1]!.messages.slice(-3).map(message => message.content)).toEqual(['s1', 's2', 's3']);
    expect(port.readHistory().groups.map(group => group.inputIds)).toEqual([['initial'], ['s1', 's2', 's3']]);
    expect(port.readHistory().groups[0]!.messages.map(message => message.role)).toEqual(['user', 'assistant', 'tool', 'tool']);
    expect(port.inputs.get('s1')?.effectiveCallId).toBe('m2');
  });
  it('saves an ordinary answer then continues on pending supplements without a new budget', async () => {
    const port = new MemorySessionPort({ identity, initial: input() });
    const observed = await setup({ port, maxCalls: 2, responses: [response('m1'), response('m2')], onModel: (index, runId) => { if (!index) port.submit(input('s1', 'supplement', runId)); } });
    const report = await observed.runtime.wait(observed.runId);
    expect(report.status).toBe('completed'); expect(report.budget.modelCalls).toBe(2);
    expect(observed.requests[1]!.messages.slice(-2)).toEqual([response('m1').message, { role: 'user', content: 's1' }]);
    expect(port.readHistory().groups).toHaveLength(2);
  });
  it.each([2, 6, 8])('allows final success at %i calls and rejects required next dispatch at original quota', async maxCalls => {
    const port = new MemorySessionPort({ identity, initial: input() });
    const observed = await setup({ port, maxCalls, responses: Array.from({ length: maxCalls }, (_unused, i) => response(`m${i}`)), onModel: (index, runId) => { if (index < maxCalls - 1) port.submit(input(`s${index}`, 'supplement', runId)); } });
    expect((await observed.runtime.wait(observed.runId)).status).toBe('completed'); expect(observed.requests).toHaveLength(maxCalls);
    const failedPort = new MemorySessionPort({ identity, initial: input() });
    const failed = await setup({ port: failedPort, maxCalls, responses: Array.from({ length: maxCalls }, (_unused, i) => response(`m${i}`)), onModel: (index, runId) => { failedPort.submit(input(`s${index}`, 'supplement', runId)); } });
    const report = await failed.runtime.wait(failed.runId); expect(report.diagnostics.at(-1)?.code).toBe('MODEL_CALL_LIMIT'); expect(failed.requests).toHaveLength(maxCalls);
  });
  it('only produces nextTask through the wired primitive after saved complete answer', async () => {
    const port = new MemorySessionPort({ identity, initial: input() });
    const next = input('next', 'followUp'); port.submit(next);
    const observed = await setup({ port }); await observed.runtime.wait(observed.runId);
    const intent = await port.nextTask({ ...identity, runId: observed.runId }, 'm1', 1, new AbortController().signal).catch(() => null);
    // end has already latched, but runtime node output retains the explicit intent.
    expect(intent).toBeNull();
    const events = observed.runtime.observe(observed.runId, 0)!.events;
    expect(events.find(event => event.nodeId === 'next' && event.type === 'node.completed')?.payload).toMatchObject({ exit: 'task', outputs: { intent: { input: { inputId: 'next' } } } });
    expect(observed.requests).toHaveLength(1);
  });
  it('fails missing save before nextTask rather than silently saving', async () => {
    const observed = await setup({ flow: { save: false } }); const report = await observed.runtime.wait(observed.runId);
    expect(report.diagnostics.at(-1)?.code).toBe('SESSION_NOT_SAVED'); expect(observed.port.readHistory().groups).toHaveLength(0);
  });
  it('holds the same checkpoint across disconnect/ack loss, rejects old generation and resumes same Run once', async () => {
    const port = new MemorySessionPort({ identity, initial: input(), autoAcknowledge: false, confirmationTimeoutMs: 2000 });
    const observed = await setup({ port });
    await vi.waitFor(() => expect(port.checkpoints).toHaveLength(1));
    const checkpoint = port.checkpoints[0]!; port.disconnect(); const connection = port.reconnect();
    expect(connection.runLeaseFence).toBe(7); expect(connection.connectionGeneration).toBe(2);
    expect(() => port.acknowledge(checkpoint.checkpointId, 1)).toThrow(); port.acknowledge(checkpoint.checkpointId, 2);
    expect((await observed.runtime.wait(observed.runId)).status).toBe('completed');
    expect(observed.requests).toHaveLength(1); expect(port.readHistory().groups).toHaveLength(1); expect(port.checkpoints[0]!.checkpointId).toBe(checkpoint.checkpointId);
  });
  it('save rejection stops all later model/tools and retrying storage never starts dispatch', async () => {
    const port = new MemorySessionPort({ identity, initial: input(), autoAcknowledge: false });
    const observed = await setup({ port, responses: [response('m1', [tool('t1')]), response('m2')] });
    await vi.waitFor(() => expect(port.checkpoints).toHaveLength(1)); port.failPersistence();
    const report = await observed.runtime.wait(observed.runId);
    expect(report.status).toBe('interrupted'); expect(report.diagnostics.at(-1)?.code).toBe('SESSION_SAVE_FAILED'); expect(observed.requests).toHaveLength(1); expect(() => port.acknowledge(port.checkpoints[0]!.checkpointId)).toThrow();
  });
  it('cancel during save does not save a half batch or continue', async () => {
    const port = new MemorySessionPort({ identity, initial: input(), autoAcknowledge: false });
    const observed = await setup({ port }); await vi.waitFor(() => expect(port.checkpoints).toHaveLength(1)); observed.runtime.cancel(observed.runId);
    expect((await observed.runtime.wait(observed.runId)).status).toBe('cancelled'); expect(port.readHistory().groups).toEqual([]); expect(observed.requests).toHaveLength(1);
  });
  it('input ledger confirmation precedes the first dispatch independently of history save wiring', async () => {
    const port = new MemorySessionPort({ identity, initial: input(), autoConfirmConsumption: false });
    const observed = await setup({ port, flow: { save: false, load: false, take: false, next: false } }); await flush();
    expect(observed.requests).toHaveLength(0); const consumption = port.consumptions[0]!; expect(InputConsumptionSchema.safeParse(consumption).success).toBe(true);
    port.confirmConsumption(consumption.consumptionId, consumption.digest); await observed.runtime.wait(observed.runId); expect(observed.requests).toHaveLength(1); expect(port.readHistory().groups).toEqual([]);
  });
  it('declarative composite and generated projection retain primitive behavior/source locations', async () => {
    const direct = await setup(), composite = await setup({ flow: { composite: true }, projected: true });
    expect((await direct.runtime.wait(direct.runId)).status).toBe('completed'); expect((await composite.runtime.wait(composite.runId)).status).toBe('completed');
    expect(composite.requests).toEqual(direct.requests); expect(composite.port.readHistory().messages).toEqual(direct.port.readHistory().messages);
    expect(prepare({ composite: true }).compiled.sourceMap.entries.filter(location => location.componentPath.length).every(location => location.userNodeId === 'control' && location.code)).toBe(true);
  });
  it('loads same-session complete history and never repeats its input in the next saved group', async () => {
    const first = await setup(); await first.runtime.wait(first.runId);
    const history = first.port.readHistory();
    const port = new MemorySessionPort({ identity, initial: input('second', 'initial', null, 'initial'), history });
    const second = await setup({ port }); expect((await second.runtime.wait(second.runId)).status).toBe('completed');
    expect(second.requests[0]!.messages).toEqual([...history.messages, { role: 'user', content: 'initial' }]);
    expect(port.requests[0]!.groupIds).toEqual([history.groups[0]!.messageGroupId]);
    expect(port.readHistory().groups[1]!.inputIds).toEqual(['second']); expect(port.readHistory().groups[1]!.messageGroupId).not.toBe(history.groups[0]!.messageGroupId);
    const unloaded = await setup({ port: new MemorySessionPort({ identity, initial: input('third', 'initial', null, 'initial'), history }), flow: { load: false } }); await unloaded.runtime.wait(unloaded.runId); expect(unloaded.requests[0]!.messages).toEqual(sessionFixtureInput.messages);
  });
  it('reconnect preserves the original duration deadline and never restarts its clock', async () => {
    vi.useFakeTimers();
    try {
      const port = new MemorySessionPort({ identity, initial: input(), autoAcknowledge: false, confirmationTimeoutMs: 1000 });
      const observed = await setup({ port, maxDurationMs: 60, responses: [response('m1'), response('m2')], onModel: async (index, runId) => { if (!index) port.submit(input('s', 'supplement', runId)); else await new Promise(resolve => setTimeout(resolve, 40)); } });
      vi.runAllTicks(); await flush(); await flush(); await flush(); expect(port.checkpoints).toHaveLength(1); port.disconnect(); await vi.advanceTimersByTimeAsync(40); port.reconnect(); port.acknowledge(port.checkpoints[0]!.checkpointId); await flush(); await flush(); await flush(); expect(observed.requests).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(20); const report = await observed.runtime.wait(observed.runId); expect(report.diagnostics.at(-1)?.code).toBe('DURATION_LIMIT'); expect(report.budget.elapsedMs).toBe(60); expect(port.readHistory().groups).toHaveLength(1);
    } finally { vi.useRealTimers(); }
  });
  it('does not consume preaccepted input until durable acceptance, and preserves CAS edit/withdraw winners', async () => {
    const port = new MemorySessionPort({ identity, initial: input() });
    const observed = await setup({ port, onModel: (index, runId) => { if (index) return; const unconfirmed = input('unconfirmed', 'supplement', runId); port.submit(unconfirmed, false); port.submit(input('edited', 'supplement', runId)); port.edit('edited', 0, 'edited-text'); port.submit(input('withdrawn', 'supplement', runId)); port.withdraw('withdrawn', 0); }, responses: [response('m1'), response('m2')] });
    expect((await observed.runtime.wait(observed.runId)).status).toBe('completed'); expect(observed.requests[1]!.messages.at(-1)?.content).toBe('edited-text'); expect(port.inputs.get('unconfirmed')?.state).toBe('pendingSubmit'); expect(port.inputs.get('withdrawn')?.state).toBe('withdrawn'); expect(() => port.edit('edited', 1, 'too late')).toThrow();
  });
  it('a pending supplement winning the finish race cannot become a follow-up', async () => {
    const port = new MemorySessionPort({ identity, initial: input() }); const observed = await setup({ port });
    await observed.runtime.wait(observed.runId); expect(() => port.submit(input('late', 'supplement', observed.runId))).toThrow(); expect(port.inputs.has('late')).toBe(false);
  });
  it('a duplicate explicit save returns the same checkpoint and adds the user/group once', async () => {
    const observed = await setup({ flow: { duplicateSave: true } }); expect((await observed.runtime.wait(observed.runId)).status).toBe('completed'); expect(observed.port.checkpoints).toHaveLength(1); expect(observed.port.readHistory().messages.map(message => message.role)).toEqual(['user', 'assistant']);
  });
  it('consuming supplements then bypassing their model/save continuation cannot claim a next task', async () => {
    const port = new MemorySessionPort({ identity, initial: input() }); port.submit(input('follow', 'followUp'));
    const observed = await setup({ port, flow: { skipSupplementContinuation: true }, onModel: (_index, runId) => { port.submit(input('s', 'supplement', runId)); } });
    const report = await observed.runtime.wait(observed.runId); expect(report.diagnostics.at(-1)?.code).toBe('SESSION_PENDING_SUPPLEMENTS'); expect(observed.requests).toHaveLength(1); expect(port.inputs.get('follow')?.state).toBe('paused');
  });
  it('cancellation during the first tool cannot persist a partial group or invoke its sibling', async () => {
    const hold = deferred<void>(); const observed = await setup({ responses: [response('m1', [tool('t1'), tool('t2')])], onTool: async () => hold.promise });
    await vi.waitFor(() => expect(observed.order).toEqual(['model', 't1'])); observed.runtime.cancel(observed.runId); hold.resolve(); expect((await observed.runtime.wait(observed.runId)).status).toBe('cancelled'); expect(observed.port.checkpoints).toEqual([]); expect(observed.port.readHistory().groups).toEqual([]); expect(observed.order).toEqual(['model', 't1']);
  });
  it('wrong-session loaded history is rejected before any model dispatch', async () => {
    const port = new MemorySessionPort({ identity, initial: input(), history: { workspaceId: 'workspace', agentSessionId: 'b', revision: 0, groups: [], messages: [], unverifiableGroupIds: [] } });
    const observed = await setup({ port }); const report = await observed.runtime.wait(observed.runId); expect(report.diagnostics.at(-1)?.code).toBe('SESSION_SCOPE'); expect(observed.requests).toHaveLength(0);
  });
  it('chain limit pauses remaining tasks and a reconnect keeps pending follow-ups paused', async () => {
    const port = new MemorySessionPort({ identity, initial: input(), automaticTasksStarted: 3 }); for (let i = 0; i < 3; i++) port.submit(input(`follow${i}`, 'followUp'));
    expect(() => port.submit(input('full', 'followUp'))).toThrow(); port.withdraw('follow2', 0); port.submit(input('replacement', 'followUp'));
    const observed = await setup({ port }); expect((await observed.runtime.wait(observed.runId)).status).toBe('completed'); expect(port.inputs.get('follow0')?.state).toBe('paused'); expect(observed.requests).toHaveLength(1);
    const reconnectPort = new MemorySessionPort({ identity, initial: input(), autoAcknowledge: false }); reconnectPort.submit(input('follow', 'followUp')); const reconnected = await setup({ port: reconnectPort }); await vi.waitFor(() => expect(reconnectPort.checkpoints).toHaveLength(1)); reconnectPort.disconnect(); reconnectPort.reconnect(); reconnectPort.acknowledge(reconnectPort.checkpoints[0]!.checkpointId); expect((await reconnected.runtime.wait(reconnected.runId)).status).toBe('completed'); expect(reconnectPort.inputs.get('follow')?.state).toBe('paused');
  });
  it('does not dispatch next tools when the connection fails after an already sent tool', async () => {
    const held = deferred<ModelResponse>(); const port = new MemorySessionPort({ identity, initial: input(), confirmationTimeoutMs: 30 });
    const observed = await setup({ port, onModel: async () => { port.disconnect(); await held.promise; }, responses: [response('m1', [tool('t1'), tool('t2')])] });
    await flush(); held.resolve(response('unused')); const report = await observed.runtime.wait(observed.runId);
    expect(report.diagnostics.at(-1)?.code).toBe('SESSION_CONNECTION_TIMEOUT'); expect(observed.order).toEqual(['model']);
  });
});
