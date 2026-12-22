import { describe, expect, it, vi } from 'vitest';
import { RunObservationSchema, RunReportSchema } from '@agent-learning/contracts';
import type { CapabilityContext, ExternalCallContext, ModelResponse, PreparedRun, RuntimeDependencies, StepResult } from '@agent-learning/contracts';
import { createRuntimeService, RuntimeFault } from '../src';
import { deferred, dependencies, flush, modelRequest, modelResponse, node, prepared, record, result, toolRequest } from './fixtures';

function start(runtime: ReturnType<typeof createRuntimeService>, input: PreparedRun, deps: RuntimeDependencies): string {
  const response = runtime.start(input, deps);
  if (!response.ok) throw new Error(JSON.stringify(response.diagnostics));
  expect(response.value.status).toBe('queued');
  return response.value.runId;
}

describe('single-Agent execution and activation visibility', () => {
  it('starts asynchronously, resolves typed refs and follows only the chosen branch', async () => {
    const runtime = createRuntimeService();
    const order: string[] = [];
    const input = prepared([node('write', { value: { kind: 'input', path: ['task', 'number'] } }), node('branch', { value: { kind: 'state', key: 'count' } }), node('chosen', { value: { kind: 'output', nodeId: 'write', port: 'value' } }), node('other')], [
      { from: 'write', exit: 'next', to: 'branch' }, { from: 'branch', exit: 'next', to: 'chosen' }, { from: 'branch', exit: 'skip', to: 'other' }
    ]);
    input.input.task['number'] = 7;
    const id = start(runtime, input, dependencies({
      write: (_config, inputs) => { order.push('write'); return result(inputs['value']!, 'next', [{ operation: 'set', key: 'count', value: inputs['value']! }]); },
      branch: (_config, inputs) => { order.push('branch'); return result(inputs['value']!, inputs['value'] === 7 ? 'next' : 'skip'); },
      chosen: (_config, inputs) => { order.push('chosen'); return result(inputs['value']!); }, other: () => { order.push('other'); return result(); }
    }));
    expect(order).toEqual([]);
    input.input.task['number'] = 999;
    const report = await runtime.wait(id);
    expect(report.status).toBe('completed');
    expect(report.outputs).toEqual({ value: 7 });
    expect(Object.values(report.agentStates)).toEqual([{ count: 7 }]);
    expect(order).toEqual(['write', 'branch', 'chosen']);
    expect(report.budget.steps).toBe(3);
    const events = runtime.observe(id, 0)!;
    const activated = events.events.filter(event => event.type === 'node.started');
    expect(new Set(activated.map(event => event.activationId)).size).toBe(3);
    expect(new Set(activated.map(event => event.agentId)).size).toBe(1);
    expect(activated.every(event => event.agentSpecId === 'main')).toBe(true);
    expect(RunReportSchema.safeParse(report).success).toBe(true);
    expect(RunObservationSchema.safeParse(events).success).toBe(true);
  });

  it('uses a new output each loop iteration and preserves an outside dominating output', async () => {
    const runtime = createRuntimeService();
    const observed: unknown[] = [];
    const input = prepared([node('outside'), node('header'), node('body', { value: { kind: 'output', nodeId: 'outside', port: 'value' } }), node('tail', { value: { kind: 'output', nodeId: 'body', port: 'value' } }), node('end')], [
      { from: 'outside', exit: 'next', to: 'header' }, { from: 'header', exit: 'next', to: 'body' }, { from: 'body', exit: 'next', to: 'tail' },
      { from: 'tail', exit: 'again', to: 'header' }, { from: 'tail', exit: 'next', to: 'end' }
    ]);
    input.program.loopRegions = [{ regionId: 'loop', agentSpecId: 'main', headerNodeId: 'header', nodeIds: ['header', 'body', 'tail'], backEdges: [{ from: 'tail', exit: 'again', to: 'header' }], parentRegionId: null }];
    const id = start(runtime, input, dependencies({
      outside: () => result('outer'), header: () => result(),
      body: (_config, inputs, context) => {
        expect(inputs['value']).toBe('outer');
        const iteration = Number(context.readState('iteration') ?? 0) + 1;
        return result(iteration, 'next', [{ operation: 'set', key: 'iteration', value: iteration }]);
      },
      tail: (_config, inputs) => { observed.push(inputs['value']); return result(inputs['value']!, inputs['value'] === 1 ? 'again' : 'next'); },
      end: () => result('done')
    }));
    expect((await runtime.wait(id)).status).toBe('completed');
    expect(observed).toEqual([1, 2]);
    const bodyStarts = runtime.observe(id, 0)!.events.filter(event => event.type === 'node.started' && event.nodeId === 'body');
    expect(bodyStarts.map(event => event.payload)).toEqual([
      { kind: 'test.body', regionIterations: { loop: 0 } }, { kind: 'test.body', regionIterations: { loop: 1 } }
    ]);
  });

  it('接在后面：前面存着一串才能接；没有存过、存的不是一串都报错，不当成空的', async () => {
    const run = async (first: StepResult['stateChanges']) => {
      const runtime = createRuntimeService(), input = prepared([node('first'), node('second')], [{ from: 'first', exit: 'next', to: 'second' }]);
      const id = start(runtime, input, dependencies({ first: () => result(null, 'next', first), second: () => result(null, 'next', [{ operation: 'append', key: 'messages', value: ['新的一条', '又一条'] }]) }));
      return await runtime.wait(id);
    };
    const appended = await run([{ operation: 'set', key: 'messages', value: ['原来的'] }]);
    expect(appended.status).toBe('completed'); expect(Object.values(appended.agentStates)).toEqual([{ messages: ['原来的', '新的一条', '又一条'] }]);
    for (const before of [[], [{ operation: 'set' as const, key: 'messages', value: '一段文字' }]]) {
      const failed = await run(before); expect(failed.status).toBe('failed'); expect(failed.diagnostics.at(-1)?.code).toBe('STATE_APPEND');
    }
  });

  it('rejects stale branch output in the next iteration, even if given a false availability proof', async () => {
    const runtime = createRuntimeService();
    const input = prepared([node('head'), node('producer'), node('read', { value: { kind: 'output', nodeId: 'producer', port: 'value' } })], [
      { from: 'head', exit: 'next', to: 'producer' }, { from: 'head', exit: 'skip', to: 'read' },
      { from: 'producer', exit: 'next', to: 'read' }, { from: 'read', exit: 'again', to: 'head' }
    ]);
    input.program.loopRegions = [{ regionId: 'loop', agentSpecId: 'main', headerNodeId: 'head', nodeIds: ['head', 'producer', 'read'], backEdges: [{ from: 'read', exit: 'again', to: 'head' }], parentRegionId: null }];
    const read = vi.fn(() => result(null, 'again', [{ operation: 'set', key: 'seen', value: true }]));
    const id = start(runtime, input, dependencies({ head: (_config, _inputs, context) => result(null, context.readState('seen') ? 'skip' : 'next'), producer: () => result('first'), read }));
    const report = await runtime.wait(id);
    expect(report.status).toBe('failed');
    expect(report.diagnostics.at(-1)?.code).toBe('INPUT_UNAVAILABLE');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('invalidates nested loop descendants when the enclosing loop restarts', async () => {
    const runtime = createRuntimeService();
    const input = prepared([node('outer'), node('inner'), node('tail'), node('outerTail')], [
      { from: 'outer', exit: 'next', to: 'inner' }, { from: 'inner', exit: 'next', to: 'tail' },
      { from: 'tail', exit: 'again', to: 'inner' }, { from: 'tail', exit: 'next', to: 'outerTail' }, { from: 'outerTail', exit: 'again', to: 'outer' }
    ]);
    input.program.loopRegions = [
      { regionId: 'outer', agentSpecId: 'main', headerNodeId: 'outer', nodeIds: ['outer', 'inner', 'tail', 'outerTail'], backEdges: [{ from: 'outerTail', exit: 'again', to: 'outer' }], parentRegionId: null },
      { regionId: 'inner', agentSpecId: 'main', headerNodeId: 'inner', nodeIds: ['inner', 'tail'], backEdges: [{ from: 'tail', exit: 'again', to: 'inner' }], parentRegionId: 'outer' }
    ];
    const id = start(runtime, input, dependencies({
      outer: (_c, _i, context) => result(null, 'next', [{ operation: 'set', key: 'round', value: Number(context.readState('round') ?? 0) + 1 }, { operation: 'set', key: 'innerRound', value: 0 }]),
      inner: () => result(),
      tail: (_c, _i, context) => {
        const round = Number(context.readState('innerRound') ?? 0) + 1;
        return result(round, round === 1 ? 'again' : 'next', [{ operation: 'set', key: 'innerRound', value: round }]);
      },
      outerTail: (_c, _i, context) => result(null, context.readState('round') === 1 ? 'again' : 'next')
    }));
    expect((await runtime.wait(id)).status).toBe('completed');
    const starts = runtime.observe(id, 0)!.events.filter(event => event.type === 'node.started' && event.nodeId === 'inner');
    expect(starts.map(event => event.payload)).toEqual([
      { kind: 'test.inner', regionIterations: { outer: 0, inner: 0 } }, { kind: 'test.inner', regionIterations: { outer: 0, inner: 1 } },
      { kind: 'test.inner', regionIterations: { outer: 1, inner: 0 } }, { kind: 'test.inner', regionIterations: { outer: 1, inner: 1 } }
    ]);
  });

  it('keeps state and mutable input copies isolated across simultaneous runs', async () => {
    const runtime = createRuntimeService();
    const gate = deferred<void>();
    const executors = {
      first: (_c: unknown, _i: unknown, context: CapabilityContext) => result(context.runId, 'next', [{ operation: 'set', key: 'messages', value: [context.runId] }]),
      second: async (_c: unknown, _i: unknown, context: CapabilityContext) => {
        await gate.promise;
        const messages = context.readState('messages');
        if (!Array.isArray(messages)) throw new Error('missing state');
        messages.push('local mutation');
        expect(context.readState('messages')).toEqual([context.runId]);
        return result(context.readState('messages')!);
      }
    };
    const input = prepared([node('first'), node('second')], [{ from: 'first', exit: 'next', to: 'second' }]);
    const first = start(runtime, input, dependencies(executors, { sessionId: 'session-one' }));
    const second = start(runtime, input, dependencies(executors, { sessionId: 'session-two' }));
    await flush();
    gate.resolve();
    const reports = await Promise.all([runtime.wait(first), runtime.wait(second)]);
    expect(reports.map(report => report.outputs['value'])).toEqual([[first], [second]]);
    expect(Object.keys(reports[0]!.agentStates)).not.toEqual(Object.keys(reports[1]!.agentStates));
    reports[0]!.outputs['value'] = 'caller mutation';
    expect(runtime.getReport(first)!.outputs['value']).toEqual([first]);
  });

  it('routes an explicit recoverable error exit and rejects invalid results before atomic state commit', async () => {
    const runtime = createRuntimeService();
    const input = prepared([node('recover'), node('fallback')], [{ from: 'recover', exit: 'error', to: 'fallback' }]);
    const id = start(runtime, input, dependencies({ recover: () => result({ status: 'error' }, 'error'), fallback: () => result('recovered') }));
    expect((await runtime.wait(id)).outputs['value']).toBe('recovered');
    const bad = start(runtime, prepared([node('bad')]), dependencies({ bad: () => result('bad', 'undeclared', [{ operation: 'set', key: 'poison', value: true }]) }));
    const report = await runtime.wait(bad);
    expect(report.status).toBe('failed');
    expect(Object.values(report.agentStates)).toEqual([{}]);
    expect(runtime.observe(bad, 0)!.events.some(event => event.type === 'state.changed')).toBe(false);
  });

  it('rejects unsupported Program versions, absent capabilities, ambiguous edges and missing output proofs before starting', () => {
    const runtime = createRuntimeService();
    const deps = dependencies({ once: () => result() });
    const valid = prepared([node('once')]);
    const invalids: unknown[] = [
      { ...valid, program: { ...valid.program, programVersion: '99.0.0' } },
      prepared([node('missing')]),
      prepared([node('once')], [{ from: 'once', exit: 'next', to: 'once' }, { from: 'once', exit: 'next', to: 'once' }]),
      { ...valid, program: { ...valid.program, agents: [{ id: 'main', role: 'main', flow: { entryNodeId: 'once', nodes: [node('once', { value: { kind: 'output', nodeId: 'once', port: 'value' } })], edges: [] } }] } }
    ];
    for (const invalid of invalids) {
      // Deliberately exercise the runtime schema boundary as an untyped caller would.
      const response = runtime.start(invalid as PreparedRun, deps);
      expect(response.ok).toBe(false);
    }
  });
});

describe('queue and irreversible terminal latch', () => {
  it('enforces one active plus two queued per session, process capacity, queue cancellation and continued draining', async () => {
    const runtime = createRuntimeService();
    const gates = new Map<string, ReturnType<typeof deferred<void>>>();
    const activated: string[] = [];
    const makeDeps = (sessionId: string) => dependencies({ block: async (_c, _i, context) => { activated.push(context.runId); const gate = deferred<void>(); gates.set(context.runId, gate); await gate.promise; return result(context.runId); } }, { sessionId });
    const input = prepared([node('block')]);
    const one = start(runtime, input, makeDeps('session-one'));
    const queuedOne = start(runtime, input, makeDeps('session-one'));
    const queuedTwo = start(runtime, input, makeDeps('session-one'));
    const over = runtime.start(input, makeDeps('session-one'));
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.diagnostics[0]).toMatchObject({ code: 'RUN_CAPACITY', retryable: true });
    const two = start(runtime, input, makeDeps('session-two'));
    const three = start(runtime, input, makeDeps('session-three'));
    await flush();
    expect(activated).toEqual([one, two]);
    expect(runtime.cancel(queuedOne)).toBe('cancelled');
    expect((await runtime.wait(queuedOne)).budget.steps).toBe(0);
    gates.get(one)!.resolve();
    await runtime.wait(one);
    await flush();
    expect(activated).toEqual([one, two, queuedTwo]);
    gates.get(two)!.resolve();
    await runtime.wait(two);
    await flush();
    expect(activated).toEqual([one, two, queuedTwo, three]);
    gates.get(queuedTwo)!.resolve();
    gates.get(three)!.resolve();
    await Promise.all([runtime.wait(queuedTwo), runtime.wait(three)]);
  });

  it('cancels synchronously before first activation and finalizes only once', async () => {
    const runtime = createRuntimeService();
    const execute = vi.fn(() => result());
    const id = start(runtime, prepared([node('once')]), dependencies({ once: execute }));
    expect(runtime.cancel(id)).toBe('cancelled');
    expect(runtime.cancel(id)).toBe('cancelled');
    expect((await runtime.wait(id)).status).toBe('cancelled');
    await flush();
    expect(execute).not.toHaveBeenCalled();
    expect(runtime.observe(id, 0)!.events.filter(event => event.type === 'run.completed')).toHaveLength(1);
  });

  it('releases an active slot on cancellation while its old capability is still unresolved', async () => {
    const runtime = createRuntimeService();
    const never = deferred<void>();
    const activated: string[] = [];
    let first = '';
    const deps = dependencies({ wait: async (_c, _i, context) => {
      activated.push(context.runId);
      if (context.runId === first) await never.promise;
      return result(context.runId);
    } });
    first = start(runtime, prepared([node('wait')]), deps);
    const second = start(runtime, prepared([node('wait')]), deps);
    await flush();
    expect(activated).toEqual([first]);
    runtime.cancel(first);
    expect((await runtime.wait(first)).status).toBe('cancelled');
    expect((await runtime.wait(second)).status).toBe('completed');
    expect(activated).toEqual([first, second]);
    never.resolve();
    await flush();
    expect(runtime.getReport(first)!.outputs).toEqual({});
  });

  it('aborts external waits immediately and stores late diagnostics without changing the finalized report or starting a successor', async () => {
    const runtime = createRuntimeService();
    const pending = deferred<ModelResponse>();
    let external: ExternalCallContext | undefined;
    const deps = dependencies({
      call: async (_c, _i, context) => { await context.model.callModel(modelRequest); return result('late', 'next', [{ operation: 'set', key: 'late', value: true }]); },
      successor: vi.fn(() => result('never'))
    });
    deps.model.callModel = async (_binding, _request, context) => { external = context; record(context, 'call-late', 'sent'); return pending.promise; };
    const id = start(runtime, prepared([node('call'), node('successor')], [{ from: 'call', exit: 'next', to: 'successor' }]), deps);
    await flush();
    expect(external).toBeDefined();
    runtime.cancel(id);
    const finalized = await runtime.wait(id);
    expect(external!.signal.aborted).toBe(true);
    expect(finalized.calls[0]).toMatchObject({ status: 'incomplete', origin: 'test' });
    expect(finalized.budget.modelCalls).toBe(1);
    record(external!, 'call-late', 'completed');
    external!.emitDelta('call-late', { kind: 'text', text: 'late delta' });
    pending.resolve(modelResponse('call-late'));
    await flush();
    expect(runtime.getReport(id)).toEqual(finalized);
    expect(Object.values(finalized.agentStates)).toEqual([{}]);
    expect(runtime.observe(id, 0)!.events.filter(event => event.type === 'node.started').map(event => event.nodeId)).toEqual(['call']);
    expect(runtime.observe(id, finalized.lastSeq)!.events.some(event => event.type === 'diagnostic' && typeof event.payload === 'object' && event.payload !== null && !Array.isArray(event.payload) && event.payload['code'] === 'LATE_CALL_RESULT')).toBe(true);
    expect(runtime.observe(id, 0)!.events.filter(event => event.type === 'run.completed')).toHaveLength(1);
  });

  it('rejects retained capability handles after activation closure and makes waiter cancellation independent', async () => {
    const runtime = createRuntimeService();
    let saved: CapabilityContext | undefined;
    const gate = deferred<void>();
    const id = start(runtime, prepared([node('first'), node('block')], [{ from: 'first', exit: 'next', to: 'block' }]), dependencies({
      first: (_c, _i, context) => { saved = context; return result(); }, block: async () => { await gate.promise; return result(); }
    }));
    await flush();
    await expect(saved!.model.callModel(modelRequest)).rejects.toMatchObject({ diagnostic: { code: 'ACTIVATION_CLOSED' } });
    const waiter = new AbortController();
    const wait = runtime.wait(id, waiter.signal);
    waiter.abort(new Error('stop observing'));
    await expect(wait).rejects.toThrow('stop observing');
    expect(runtime.getReport(id)!.status).toBe('running');
    gate.resolve();
    expect((await runtime.wait(id)).status).toBe('completed');
    expect(runtime.cancel(id)).toBe('completed');
  });

  it('stops all session runs and treats host interruption as a distinct terminal state', async () => {
    const runtime = createRuntimeService();
    const never = deferred<void>();
    const deps = dependencies({ wait: async () => { await never.promise; return result(); } });
    const first = start(runtime, prepared([node('wait')]), deps);
    const second = start(runtime, prepared([node('wait')]), deps);
    runtime.cancelSession('session-test');
    expect((await runtime.wait(first)).status).toBe('cancelled');
    expect((await runtime.wait(second)).status).toBe('cancelled');
    const third = start(runtime, prepared([node('wait')]), deps);
    expect(runtime.interrupt(third)).toBe('interrupted');
    expect((await runtime.wait(third)).status).toBe('interrupted');
  });
});

describe('shared pre-dispatch budget, authorization and cancellation', () => {
  it('enforces shared model and tool reservations, refuses later calls and never refunds a sent request', async () => {
    const runtime = createRuntimeService();
    const deps = dependencies({
      calls: async (_c, _i, context) => {
        await context.model.callModel(modelRequest);
        await context.tools.invokeTool(toolRequest);
        try { await context.model.callModel(modelRequest); } catch { /* A capability cannot swallow the hard limit. */ }
        return result('must not commit', 'next', [{ operation: 'set', key: 'bypass', value: true }]);
      }
    });
    deps.model.callModel = vi.fn(async (_b, _r, context) => { record(context, 'call-1', 'completed'); return modelResponse('call-1'); });
    deps.tools.invokeTool = vi.fn<RuntimeDependencies['tools']['invokeTool']>(async (_b, request, context) => {
      record(context, 'tool-1', 'completed', 'tool');
      return { status: 'success', tool_call_id: request.request.id, callId: 'tool-1', value: 'tool output' };
    });
    const id = start(runtime, prepared([node('calls')], [], { maxToolCalls: 1 }), deps);
    const report = await runtime.wait(id);
    expect(report.status).toBe('failed');
    expect(report.budget).toMatchObject({ modelCalls: 1, toolCalls: 1, steps: 1, contextCodePoints: 7 });
    expect(report.calls).toHaveLength(2);
    expect(Object.values(report.agentStates)).toEqual([{}]);
    expect(deps.model.callModel).toHaveBeenCalledTimes(1);
    expect(deps.tools.invokeTool).toHaveBeenCalledTimes(1);
  });

  it('enforces authorization on every call before reservations, including generation revocation between calls', async () => {
    const runtime = createRuntimeService();
    let authorized = true;
    const deps = dependencies({ calls: async (_c, _i, context) => { await context.model.callModel(modelRequest); await context.model.callModel(modelRequest); return result(); } });
    deps.authorize = vi.fn<RuntimeDependencies['authorize']>(() => authorized ? { ok: true, value: null } : { ok: false, diagnostics: [{ code: 'CREDENTIAL_REVOKED', source: 'cancellation', message: 'Binding generation is no longer authorized.', severity: 'error', path: [], retryable: false }] });
    deps.model.callModel = vi.fn(async (_b, _r, context) => { authorized = false; record(context, 'first', 'completed'); return modelResponse('first'); });
    const id = start(runtime, prepared([node('calls')], [], { maxModelCalls: 2 }), deps);
    const report = await runtime.wait(id);
    expect(report.status).toBe('cancelled');
    expect(report.budget.modelCalls).toBe(1);
    expect(deps.authorize).toHaveBeenCalledTimes(2);
    expect(deps.model.callModel).toHaveBeenCalledTimes(1);
  });

  it('fails infinite loops at the configured activation limit', async () => {
    const runtime = createRuntimeService();
    const input = prepared([node('loop')], [{ from: 'loop', exit: 'again', to: 'loop' }], { maxSteps: 3 });
    input.program.loopRegions = [{ regionId: 'loop', agentSpecId: 'main', headerNodeId: 'loop', nodeIds: ['loop'], backEdges: input.program.agents[0]!.flow.edges, parentRegionId: null }];
    const id = start(runtime, input, dependencies({ loop: () => result(null, 'again') }));
    const report = await runtime.wait(id);
    expect(report.status).toBe('failed');
    expect(report.budget.steps).toBe(3);
    expect(report.diagnostics.at(-1)?.code).toBe('STEP_LIMIT');
  });

  it('rejects context and output limits with zero adapter calls and counts Unicode code points', async () => {
    const runtime = createRuntimeService();
    const adapter = vi.fn(async () => modelResponse('allowed'));
    const makeDeps = (request = modelRequest) => {
      const deps = dependencies({ call: async (_c, _i, context) => { await context.model.callModel(request); return result(); } });
      deps.model.callModel = adapter;
      return deps;
    };
    const tooLong = start(runtime, prepared([node('call')], [], { maxContextCodePoints: 6 }), makeDeps());
    expect((await runtime.wait(tooLong)).diagnostics.at(-1)?.code).toBe('CONTEXT_LIMIT');
    // 超过这次运行的上限就不发：默认的上限和更小的上限都一样。
    expect(prepared([node('call')]).limits.maxOutputTokens).toBe(131072);
    for (const cap of [131072, 512]) {
      const tooManyTokens = start(runtime, prepared([node('call')], [], { maxOutputTokens: cap }), makeDeps({ ...modelRequest, maxOutputTokens: cap + 1 }));
      expect((await runtime.wait(tooManyTokens)).diagnostics.at(-1)?.code).toBe('OUTPUT_LIMIT');
      expect(runtime.getReport(tooManyTokens)!.budget.modelCalls).toBe(0);
    }
    expect(adapter).not.toHaveBeenCalled();
    expect(runtime.getReport(tooLong)!.budget.modelCalls).toBe(0);
    const allowed = start(runtime, prepared([node('call')], [], { maxContextCodePoints: 7 }), makeDeps({ ...modelRequest, maxOutputTokens: 8192 }));
    expect((await runtime.wait(allowed)).status).toBe('completed');
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it('refuses unsupported binding capabilities before dispatch without probing a model', async () => {
    const runtime = createRuntimeService();
    const deps = dependencies({ call: async (_c, _i, context) => { await context.model.callModel({ ...modelRequest, requiredCapabilities: ['toolCalls'] }); return result(); } });
    deps.model.describeBinding = binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'unsupported', jsonOutput: 'unknown' }, diagnostics: [] });
    deps.model.callModel = vi.fn();
    const id = start(runtime, prepared([node('call')]), deps);
    const report = await runtime.wait(id);
    expect(report.status).toBe('failed');
    expect(report.diagnostics.at(-1)?.source).toBe('unsupported_capability');
    expect(report.budget.modelCalls).toBe(0);
    expect(deps.model.callModel).not.toHaveBeenCalled();
  });

  it('never presents known usage from only one call as the total when another call omitted usage', async () => {
    const runtime = createRuntimeService();
    for (const missingFirst of [true, false]) {
      const deps = dependencies({ calls: async (_c, _i, context) => {
        await context.model.callModel(modelRequest);
        await context.model.callModel(modelRequest);
        return result();
      } });
      let count = 0;
      deps.model.callModel = async () => {
        count++;
        return { ...modelResponse(`usage-${count}`), usage: (count === 1) === missingFirst ? null : { inputTokens: 10, outputTokens: 5, totalTokens: 15 } };
      };
      const id = start(runtime, prepared([node('calls')], [], { maxModelCalls: 2 }), deps);
      expect((await runtime.wait(id)).usage).toBeNull();
    }
  });

  it('assigns trusted call provenance from the backend adapter rather than the record payload', async () => {
    const runtime = createRuntimeService();
    const deps = dependencies({ call: async (_c, _i, context) => { await context.model.callModel(modelRequest); return result(); } });
    deps.model.callModel = async (_binding, _request, context) => {
      record({ ...context, recordCall: call => context.recordCall({ ...call, origin: 'real', runId: 'forged-run', agentId: 'forged-agent', bindingId: 'forged-binding' }) }, 'identity-call', 'completed');
      return modelResponse('identity-call');
    };
    const id = start(runtime, prepared([node('call')]), deps);
    const report = await runtime.wait(id);
    expect(report.calls[0]).toMatchObject({ origin: 'test', runId: id, agentId: Object.keys(report.agentStates)[0], bindingId: 'model-main' });
  });

  it('keeps total usage unknown when a later admitted model call never completed', async () => {
    const runtime = createRuntimeService();
    const deps = dependencies({ calls: async (_c, _i, context) => {
      await context.model.callModel(modelRequest);
      await context.model.callModel(modelRequest);
      return result();
    } });
    let count = 0;
    deps.model.callModel = async () => {
      if (++count === 1) return { ...modelResponse('known'), usage: { inputTokens: 1, outputTokens: 2, totalTokens: 3 } };
      return deferred<ModelResponse>().promise;
    };
    const id = start(runtime, prepared([node('calls')], [], { maxModelCalls: 2 }), deps);
    await flush();
    expect(count).toBe(2);
    runtime.cancel(id);
    expect((await runtime.wait(id)).usage).toBeNull();
  });

  it('propagates total-duration cancellation and per-call timeout even for abort-ignoring adapters', async () => {
    vi.useFakeTimers();
    try {
      const runtime = createRuntimeService();
      const contexts: ExternalCallContext[] = [];
      const deps = dependencies({ call: async (_c, _i, context) => { await context.model.callModel(modelRequest); return result(); } });
      deps.model.callModel = async (_b, _r, context) => { contexts.push(context); record(context, `timeout-${contexts.length}`, 'sent'); return deferred<ModelResponse>().promise; };
      const total = start(runtime, prepared([node('call')], [], { maxDurationMs: 100, modelTimeoutMs: 500 }), deps);
      await flush();
      await vi.advanceTimersByTimeAsync(101);
      const totalReport = await runtime.wait(total);
      expect(totalReport.status).toBe('failed');
      expect(totalReport.diagnostics.at(-1)?.code).toBe('DURATION_LIMIT');
      expect(contexts[0]!.signal.aborted).toBe(true);
      const call = start(runtime, prepared([node('call')], [], { maxDurationMs: 500, modelTimeoutMs: 100 }), deps);
      await flush();
      await vi.advanceTimersByTimeAsync(101);
      const callReport = await runtime.wait(call);
      expect(callReport.status).toBe('interrupted');
      expect(callReport.diagnostics.at(-1)).toMatchObject({ code: 'CALL_TIMEOUT', source: 'network' });
      expect(callReport.budget.modelCalls).toBe(1);
      expect(callReport.calls[0]?.status).toBe('incomplete');
      expect(contexts[1]!.signal.aborted).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('模型一直有新内容就不算超时，停下来才算；整次运行的时间照样管着', async () => {
    vi.useFakeTimers();
    try {
      const runtime = createRuntimeService(), contexts: ExternalCallContext[] = [];
      const deps = dependencies({ call: async (_c, _i, context) => { await context.model.callModel(modelRequest); return result(); } });
      deps.model.callModel = async (_b, _r, context) => { contexts.push(context); record(context, `progress-${contexts.length}`, 'sent'); return deferred<ModelResponse>().promise; };
      const writing = start(runtime, prepared([node('call')], [], { maxDurationMs: 1000, modelTimeoutMs: 100 }), deps); await flush();
      for (let i = 0; i < 5; i++) { await vi.advanceTimersByTimeAsync(80); contexts[0]!.progress!(); }
      expect(runtime.getReport(writing)!.status).toBe('running');
      await vi.advanceTimersByTimeAsync(101);
      expect((await runtime.wait(writing)).diagnostics.at(-1)?.code).toBe('CALL_TIMEOUT');
      contexts[0]!.progress!(); // 已经结束的调用再报动静，什么都不做。
      const endless = start(runtime, prepared([node('call')], [], { maxDurationMs: 300, modelTimeoutMs: 100 }), deps); await flush();
      for (let i = 0; i < 4; i++) { await vi.advanceTimersByTimeAsync(80); contexts[1]!.progress!(); }
      expect((await runtime.wait(endless)).diagnostics.at(-1)?.code).toBe('DURATION_LIMIT');
    } finally { vi.useRealTimers(); }
  });

  it('preserves structured adapter facts and redacts errors before retaining them', async () => {
    const runtime = createRuntimeService();
    const deps = dependencies({ fail: () => { throw new RuntimeFault({ code: 'PROVIDER_STATUS', source: 'provider', message: 'HTTP 429 private-value', providerStatus: 429, severity: 'error', path: [], retryable: true }); } });
    deps.redact = value => JSON.parse(JSON.stringify(value).replaceAll('private-value', '[redacted]'));
    const id = start(runtime, prepared([node('fail')]), deps);
    const report = await runtime.wait(id);
    expect(report.status).toBe('interrupted');
    expect(report.diagnostics[0]).toMatchObject({ source: 'provider', providerStatus: 429, retryable: true });
    expect(JSON.stringify(report)).not.toContain('private-value');
    expect(JSON.stringify(runtime.observe(id, 0))).not.toContain('private-value');
  });
});
