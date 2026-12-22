import { describe, expect, it } from 'vitest';
import { DEFAULT_PERMISSION_SETTINGS, DELEGATED_REWARD, INITIAL_LEVEL_LIMITS, JsonObjectSchema, memoryText, PERMISSION_EXAMPLE_RULE, ROSTER_COMPONENT, rosterText, TOOL_USE_DELEGATE_VERSION, TOOL_USE_PERMISSION_VERSION, skillListText, validateCapabilityRegistration } from '@agent-learning/contracts';
import type { CapabilityContext, JsonObject, ModelRequest, ModelResponse, PermissionSettings, Roster, ToolInvocation } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../src';
import { toolExecuteConfig, toolModelConfig } from '../../authoring/fixtures';

export function controlledContext(responses: ModelResponse[] = []) {
  const modelRequests: ModelRequest[] = [];
  const toolRequests: ToolInvocation[] = [];
  const context: CapabilityContext = {
    runId: 'test-run', agentId: 'main-instance', agentSpecId: 'main', activationId: 'activation', signal: new AbortController().signal,
    budget: { steps: 0, modelCalls: 0, toolCalls: 0, elapsedMs: 0, contextCodePoints: 0 }, limits: INITIAL_LEVEL_LIMITS['call-tools'], readState: () => undefined, waitForUser: wait => wait(new AbortController().signal), emit: () => {},
    model: { async callModel(request) { modelRequests.push(structuredClone(request)); return responses.shift() ?? { callId: 'model-call', message: { role: 'assistant', content: 'Hello back' }, completion: 'complete', finishReason: 'stop', usage: null }; } },
    tools: { async invokeTool(request) { toolRequests.push(structuredClone(request)); return { status: 'success', tool_call_id: request.request.id, callId: 'tool-call', value: { title: 'Example', textContent: 'Observed content' } }; } }
  };
  return { context, modelRequests, toolRequests };
}
const registry = createCapabilityRegistry();
const execute = (kind: string, config: JsonObject, inputs: JsonObject, context = controlledContext().context) => registry.getRegistration(kind, '1.0.0')!.execute!(config, inputs, context);
const request = (id = 'request-1', name = 'read_webpage', args = '{"url":"https://example.com/"}') => ({ id, type: 'function', function: { name, arguments: args } });

describe('primitive capability boundary', () => {
  it('registers schema, validators, executor/expansion and projection for every capability', () => {
    expect(registry.listDefinitions().map(item => item.id)).not.toContain('skill.load');
    expect(registry.listDefinitions().map(item => item.id)).not.toContain('context.manage');
    for (const definition of registry.listDefinitions()) {
      expect(validateCapabilityRegistration(registry.getRegistration(definition.id, definition.version)!)).toEqual([]);
      expect(definition.configSchema.type).toBe('object');
      expect(Object.keys(definition.configSchema.properties ?? {})).toEqual(definition.presentation.fields.map(field => field.path));
      if (definition.id === 'llm.call') expect(definition.configSchema.required).toContain('bindingId');
    }
  });
  it('第七关的 Skill 清单：系统提示进、系统提示出，没有设置；清单从这次运行的可用列表来', async () => {
    const definition = registry.listDefinitions().find(item => item.id === 'skills.list')!;
    expect([definition.version, definition.kind, definition.inputs.map(port => `${port.name}:${port.dataType}:${port.required}`), definition.outputs.map(port => `${port.name}:${port.dataType}`), definition.exits, definition.presentation.fields]).toEqual(['1.0.0', 'primitive', ['system:string:false'], ['system:string'], ['next'], []]);
    expect(registry.listDefinitions()).toHaveLength(43);
    const registration = registry.getRegistration('skills.list', '1.0.0')!, { context } = controlledContext();
    expect(registration.configValidator.safeParse({}).success).toBe(true); expect(registration.configValidator.safeParse({ skills: [] }).success).toBe(false);
    const skills = [{ name: 'notice-card', description: '把资料写成告示。', body: '# 写告示' }];
    const withList: CapabilityContext = { ...context, session: { skills: { list: async () => skills } } as unknown as NonNullable<CapabilityContext['session']> };
    expect((await registration.execute!({}, { system: '你是驿站的员工。' }, withList)).outputs).toEqual({ system: `你是驿站的员工。\n\n${skillListText(skills)}` });
    expect((await registration.execute!({}, {}, withList)).outputs).toEqual({ system: skillListText(skills) });
    await expect(registration.execute!({}, { system: '你是驿站的员工。' }, context)).rejects.toMatchObject({ diagnostic: { code: 'SKILLS_UNAVAILABLE', source: 'configuration' } });
  });
  it('第八关的记忆：系统提示进、系统提示出，没有设置；每次都读现在的有效记录', async () => {
    const definition = registry.listDefinitions().find(item => item.id === 'memory.notes')!;
    expect([definition.version, definition.kind, definition.inputs.map(port => `${port.name}:${port.dataType}:${port.required}`), definition.outputs.map(port => `${port.name}:${port.dataType}`), definition.exits, definition.presentation.fields]).toEqual(['1.0.0', 'primitive', ['system:string:false'], ['system:string'], ['next'], []]);
    const registration = registry.getRegistration('memory.notes', '1.0.0')!, { context } = controlledContext();
    expect(registration.configValidator.safeParse({}).success).toBe(true); expect(registration.configValidator.safeParse({ notes: [] }).success).toBe(false);
    let notes = [{ id: 'm1', content: '回信开头写“您好”。' }];
    const withMemory: CapabilityContext = { ...context, session: { memory: { notes: async () => notes } } as unknown as NonNullable<CapabilityContext['session']> };
    expect((await registration.execute!({}, { system: '你是驿站的员工。' }, withMemory)).outputs).toEqual({ system: `你是驿站的员工。\n\n${memoryText(notes)}` });
    notes = [{ id: 'm1', content: '回信开头先写称呼，再写“您好”。' }];
    expect((await registration.execute!({}, {}, withMemory)).outputs).toEqual({ system: memoryText(notes) });
    notes = [];
    expect((await registration.execute!({}, { system: '你是驿站的员工。' }, withMemory)).outputs).toEqual({ system: '你是驿站的员工。' });
    await expect(registration.execute!({}, { system: '你是驿站的员工。' }, context)).rejects.toMatchObject({ diagnostic: { code: 'MEMORY_UNAVAILABLE', source: 'configuration' } });
  });
  it('上下文的四个组件：版本、端口、出口和设置范围', () => {
    const shape = registry.listDefinitions().filter(item => item.id.startsWith('context.') && item.kind === 'primitive').map(item => [item.id, item.version, item.inputs.map(port => `${port.name}:${port.dataType}`), item.outputs.map(port => `${port.name}:${port.dataType}`), item.exits]);
    expect(shape).toEqual([['context.read', '1.0.0', [], ['context:messages'], ['next']], ['context.split', '1.0.0', ['context:messages'], ['old:messages', 'recent:messages'], ['next']], ['context.update', '1.0.0', ['summary:string', 'recent:messages'], ['context:messages'], ['next']], ['context.check', '1.0.0', [], ['usage:json'], ['over', 'under']]]);
    const valid = (id: string, config: JsonObject) => registry.getRegistration(id, '1.0.0')!.configValidator.safeParse(config).success;
    expect([0, 600, 3000, 3001, -1, 1.5].map(keepRecentTokens => valid('context.split', { keepRecentTokens, keepUserMessages: false }))).toEqual([true, true, true, false, false, false]); expect([49, 50, 80, 95, 96].map(thresholdPercent => valid('context.check', { thresholdPercent }))).toEqual([false, true, true, true, false]); expect(valid('context.read', { extra: 1 })).toBe(false);
  });
  it('关卡没开上下文管理时，四个组件都说清楚不能用', async () => {
    for (const [kind, config, inputs] of [['context.read', {}, {}], ['context.split', { keepRecentTokens: 0, keepUserMessages: false }, { context: [] }], ['context.update', {}, { summary: 's', recent: [] }], ['context.check', { thresholdPercent: 80 }, {}]] as const) await expect((async () => execute(kind, config, inputs as unknown as JsonObject))()).rejects.toMatchObject({ diagnostic: { code: 'CONTEXT_UNAVAILABLE', message: expect.stringContaining('没有开启') } });
  });
  it('preserves roles, order, empty system and explicit history without any external call', async () => {
    const handles = controlledContext();
    const result = await execute('messages.build', { mode: 'compose', autoHistory: true }, { system: '', history: [{ role: 'user', content: 'first' }, { role: 'assistant', content: 'answer' }], currentInput: 'next' }, handles.context);
    expect(result.outputs.messages).toEqual([{ role: 'system', content: '' }, { role: 'user', content: 'first' }, { role: 'assistant', content: 'answer' }, { role: 'user', content: 'next' }]);
    expect(result.stateChanges).toEqual([]);
    expect(handles.modelRequests).toEqual([]);
  });
  it('calls the model exactly once and does not append history, execute tools, retry or continue', async () => {
    const response: ModelResponse = { callId: 'model-1', completion: 'complete', finishReason: 'tool_calls', usage: null, message: { role: 'assistant', content: null, tool_calls: [{ id: 'request-1', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/"}' } }] } };
    const handles = controlledContext([response]);
    const messages = [{ role: 'user', content: 'read this' }];
    const result = await execute('llm.call', toolModelConfig, { messages }, handles.context);
    expect(handles.modelRequests).toEqual([{ ...toolModelConfig, messages }]);
    expect(handles.toolRequests).toEqual([]);
    expect(result.outputs.response).toEqual(response);
    expect(result.stateChanges).toEqual([]);
    expect(messages).toEqual([{ role: 'user', content: 'read this' }]);
  });
  it('never extracts executable requests from an incomplete response', async () => {
    const response = { callId: 'model-1', completion: 'incomplete', finishReason: null, usage: null, message: { role: 'assistant', content: null, tool_calls: [request()] } };
    expect((await execute('tools.requests', {}, { response })).outputs.requests).toEqual([]);
  });
  it.each([
    [request('request-1', 'unknown')],
    [request('request-1', 'read_webpage', '{"url":7}')],
    [request('request-1', 'read_webpage', '{"url":')]
  ])('rejects invalid batches before every tool call: %j', async (...batch) => {
    const handles = controlledContext();
    const result = await execute('tools.execute', toolExecuteConfig, { requests: batch }, handles.context);
    expect(handles.toolRequests).toEqual([]);
    expect(result.outputs.results).toEqual(batch.map(item => expect.objectContaining({ status: 'error', tool_call_id: item.id })));
  });
  it('has no per-reply ceiling of its own: two valid requests in one batch both run', async () => {
    const handles = controlledContext();
    const result = await execute('tools.execute', toolExecuteConfig, { requests: [request(), request('request-2')] }, handles.context);
    expect(handles.toolRequests.map(item => item.request.id)).toEqual(['request-1', 'request-2']);
    expect(result.outputs.results).toHaveLength(2);
  });
  it('preflights the whole batch including duplicates and does not execute valid siblings', async () => {
    const handles = controlledContext();
    const result = await execute('tools.execute', toolExecuteConfig, { requests: [request(), request('request-2', 'unknown')] }, handles.context);
    expect(handles.toolRequests).toHaveLength(0);
    expect(result.outputs.results).toEqual([expect.objectContaining({ error: expect.objectContaining({ code: 'TOOL_BATCH_REJECTED' }) }), expect.objectContaining({ error: expect.objectContaining({ code: 'UNKNOWN_TOOL' }) })]);
    const duplicate = await execute('tools.execute', toolExecuteConfig, { requests: [request(), request()] }, handles.context);
    expect(JSON.stringify(duplicate)).toContain('DUPLICATE_TOOL_CALL_ID');
  });
  it('executes explicitly and appends the original assistant + results only in the append primitive', async () => {
    const handles = controlledContext();
    const executed = await execute('tools.execute', toolExecuteConfig, { requests: [request()] }, handles.context);
    expect(handles.toolRequests).toEqual([{ bindingId: 'web', request: request() }]);
    expect(handles.modelRequests).toHaveLength(0);
    expect(executed.outputs.messages).toBeUndefined();
    const assistant = { role: 'assistant', content: null, tool_calls: [request()] };
    const appended = await execute('messages.appendToolResults', {}, { messages: [{ role: 'user', content: 'read' }], assistant, results: executed.outputs.results! }, handles.context);
    expect(appended.outputs.messages).toEqual([{ role: 'user', content: 'read' }, assistant, { role: 'tool', tool_call_id: 'request-1', content: '{"title":"Example","textContent":"Observed content"}' }]);
    expect(handles.modelRequests).toHaveLength(0);
    expect(() => execute('messages.appendToolResults', {}, { messages: [], assistant, results: [] })).toThrow('TOOL_RESULT_ID');
  });
  it('state writes return changes and finite branch predicates do not execute scripts', async () => {
    const written = await execute('state.write', { key: 'counter', operation: 'set' }, { value: 2 });
    expect(written.stateChanges).toEqual([{ operation: 'set', key: 'counter', value: 2 }]);
    // append 交出的是要接上去的那几条，接在哪里由运行引擎管；要接的不是一串就报错。
    const added = await execute('state.write', { key: 'list', operation: 'append' }, { value: ['next'] });
    expect(added).toMatchObject({ outputs: { value: ['next'] }, stateChanges: [{ operation: 'append', key: 'list', value: ['next'] }] });
    expect(() => execute('state.write', { key: 'list', operation: 'append' }, { value: 'next' })).toThrow();
    expect((await execute('branch', { predicate: { kind: 'countCompare', input: 'value', operator: 'eq', value: 2 } }, { value: ['a', 'b'] })).exit).toBe('true');
    expect(registry.getRegistration('branch', '1.0.0')!.configValidator.safeParse({ predicate: { kind: 'eval', expression: 'globalThis' } }).success).toBe(false);
  });
  it('propagates controlled-handle faults without retries or swallowed cancellation', async () => {
    const handles = controlledContext();
    const fault = Object.assign(new Error('budget'), { diagnostic: { code: 'LIMIT' } });
    handles.context.model.callModel = async () => { throw fault; };
    await expect(execute('llm.call', toolModelConfig, { messages: [] }, handles.context)).rejects.toBe(fault);
    handles.context.tools.invokeTool = async () => { throw fault; };
    await expect(execute('tools.execute', toolExecuteConfig, JsonObjectSchema.parse({ requests: [request()] }), handles.context)).rejects.toBe(fault);
  });
});

describe('第九关的门禁组件', () => {
  it('权限设置：没有输入，交出一份设置；默认完全放行，规则写法不对就不收', async () => {
    const definition = registry.listDefinitions().find(item => item.id === 'tools.permissions')!;
    expect([definition.version, definition.kind, definition.inputs, definition.outputs.map(port => `${port.name}:${port.dataType}:${port.required}`), definition.exits, definition.presentation.fields.map(field => field.label)]).toEqual(['1.0.0', 'primitive', [], ['permissions:json:true'], ['next'], ['档位', '规则']]);
    const registration = registry.getRegistration('tools.permissions', '1.0.0')!;
    const valid = (config: unknown) => registration.configValidator.safeParse(config).success;
    expect([valid(DEFAULT_PERMISSION_SETTINGS), valid({ mode: 'autoEdit', rules: [PERMISSION_EXAMPLE_RULE] }), valid({ mode: 'auto', rules: [] }), valid({ mode: 'bypass', rules: [{ kinds: ['edit'], path: 'tests/*', effect: 'deny' }] }), valid({ mode: 'bypass', rules: [{ kinds: [], path: '**', effect: 'deny' }] }), valid({ mode: 'bypass' })]).toEqual([true, true, false, false, false, false]);
    const settings = { mode: 'autoEdit', rules: [PERMISSION_EXAMPLE_RULE] };
    expect((await registration.execute!(settings, {}, controlledContext().context)).outputs).toEqual({ permissions: settings });
  });
  it('Tool Use 2.1.0：多一个可以不接的“权限”；2.0.0 一个字不改；哪个版本都没有每次回复的请求上限', async () => {
    const old = registry.getRegistration('tools.execute', '2.0.0')!.definition, next = registry.getRegistration('tools.execute', TOOL_USE_PERMISSION_VERSION)!;
    expect(old.inputs.map(port => port.name)).toEqual(['toolRequests']);
    expect(next.definition.inputs.map(port => `${port.name}:${port.dataType}:${port.required}`)).toEqual(['toolRequests:modelResponse:true', 'permissions:json:false']);
    expect(next.definition.outputs.map(port => `${port.name}:${port.dataType}`)).toEqual(['results:toolResults']);
    expect(next.definition.presentation.fields.map(field => field.path)).toEqual(old.presentation.fields.map(field => field.path));
    for (const version of ['1.0.0', '1.1.0', '2.0.0', TOOL_USE_PERMISSION_VERSION, TOOL_USE_DELEGATE_VERSION]) {
      const validator = registry.getRegistration('tools.execute', version)!.configValidator;
      expect([validator.safeParse({ bindings: [] }).success, validator.safeParse({ bindings: [], maxRequests: 2 }).success]).toEqual([true, false]);
    }
  });
  it('Tool Use 2.1.0 把权限交给批次处理；没接权限就交 null', async () => {
    const calls: (PermissionSettings | null | undefined)[] = [];
    const { context } = controlledContext();
    context.tools.executeBatch = async (_response, requests, _bindings, permissions) => { calls.push(permissions); return (requests ?? []).map(item => ({ status: 'success', tool_call_id: item.id, callId: 'call', value: 'ok' })); };
    const response = { callId: 'model-1', completion: 'complete', finishReason: 'tool_calls', usage: null, message: { role: 'assistant', content: null, tool_calls: [request('r1', 'read_file', '{"path":"src/fees.py"}')] } };
    const registration = registry.getRegistration('tools.execute', TOOL_USE_PERMISSION_VERSION)!, config = { bindings: [] };
    const settings = { mode: 'readOnly', rules: [] };
    expect((await registration.execute!(config, { toolRequests: response, permissions: settings }, context)).outputs.results).toEqual([{ status: 'success', tool_call_id: 'r1', callId: 'call', value: 'ok' }]);
    await registration.execute!(config, { toolRequests: response }, context);
    expect(calls).toEqual([settings, null]);
    await expect(registration.execute!(config, { toolRequests: response, permissions: { mode: 'whatever', rules: [] } }, context)).rejects.toThrow();
  });
  const helperCard = { name: '读意见簿的', when: '要读意见簿的时候', badge: '你是驿站的帮手，只读意见簿。', keys: ['read_file'], permissions: { mode: 'readOnly' as const, rules: [] }, maxModelCalls: 6 };
  it('第十关的帮手名册：系统提示进，接上名册的系统提示和帮手卡出；名册在设置里', async () => {
    const registration = registry.getRegistration(ROSTER_COMPONENT.kind, ROSTER_COMPONENT.version)!, definition = registration.definition;
    expect([definition.kind, definition.inputs.map(port => `${port.name}:${port.dataType}:${port.required}`), definition.outputs.map(port => `${port.name}:${port.dataType}`), definition.exits, definition.presentation.fields.map(field => field.label)]).toEqual(['primitive', ['system:string:false'], ['system:string', 'helpers:json'], ['next'], ['帮手卡', '同时几个']]);
    const roster: Roster = { helpers: [helperCard], concurrency: 2 };
    expect((await registration.execute!(roster, { system: '你是驿站的员工。' }, controlledContext().context)).outputs).toEqual({ system: `你是驿站的员工。\n\n${rosterText(roster)}`, helpers: roster });
    const valid = (config: unknown) => registration.configValidator.safeParse(config).success;
    expect([valid(roster), valid({ helpers: [], concurrency: 1 }), valid({ helpers: [helperCard], concurrency: 4 }), valid({ helpers: [{ ...helperCard, keys: ['delegate'] }], concurrency: 1 }), valid({ helpers: [{ ...helperCard, keys: ['remember'] }], concurrency: 1 }), valid({ helpers: [helperCard, helperCard], concurrency: 1 })]).toEqual([true, true, false, false, false, false]);
  });
  it('Tool Use 2.2.0：再多一个可以不接的“帮手”，交给批次处理；2.1.0 一个字不改', async () => {
    const before = registry.getRegistration('tools.execute', TOOL_USE_PERMISSION_VERSION)!.definition, next = registry.getRegistration('tools.execute', TOOL_USE_DELEGATE_VERSION)!;
    expect(before.inputs.map(port => port.name)).toEqual(['toolRequests', 'permissions']);
    expect(next.definition.inputs.map(port => `${port.name}:${port.dataType}:${port.required}`)).toEqual(['toolRequests:modelResponse:true', 'permissions:json:false', 'helpers:json:false']);
    const calls: [PermissionSettings | null | undefined, Roster | null | undefined][] = [];
    const { context } = controlledContext();
    context.tools.executeBatch = async (_response, requests, _bindings, permissions, roster) => { calls.push([permissions, roster]); return (requests ?? []).map(item => ({ status: 'success', tool_call_id: item.id, callId: 'call', value: 'ok' })); };
    const response = { callId: 'model-1', completion: 'complete', finishReason: 'tool_calls', usage: null, message: { role: 'assistant', content: null, tool_calls: [request('r1', 'delegate', '{"helper":"读意见簿的","task":"读"}')] } };
    const roster = { helpers: [helperCard], concurrency: 1 };
    await next.execute!({ bindings: [] }, { toolRequests: response, helpers: roster }, context);
    await next.execute!({ bindings: [] }, { toolRequests: response }, context);
    expect(calls).toEqual([[null, roster], [null, null]]);
  });
  it('第十关的通关奖励“子 Agent”：只能展开，里面要有帮手名册和真正的结束', () => {
    const registration = registry.getRegistration(DELEGATED_REWARD, '1.0.0')!;
    expect([registration.definition.kind, registration.execute, registration.definition.exits]).toEqual(['composite', undefined, ['done']]);
    const flow = (kinds: string[]) => ({ entryNodeId: 'a', nodes: kinds.map((kind, index) => ({ id: index ? `n${index}` : 'a', kind, version: '1.0.0', config: {}, inputs: {} })), edges: [] });
    expect(registration.configValidator.safeParse({ flow: flow(['llm.call', ROSTER_COMPONENT.kind, 'finish']), resultNodeId: 'n2' }).success).toBe(true);
    expect(registration.configValidator.safeParse({ flow: flow(['llm.call', 'finish']), resultNodeId: 'n1' }).success).toBe(false);
  });
});
