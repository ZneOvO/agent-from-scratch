import { describe, expect, it } from 'vitest';
import { INITIAL_LEVEL_LIMITS, JsonObjectSchema, sha256Hex, memoryText, skillListText, validateCapabilityRegistration } from '@agent-learning/contracts';
import type { CapabilityContext, JsonObject, ModelRequest, ModelResponse, ToolInvocation } from '@agent-learning/contracts';
import { createCapabilityRegistry, stableJson } from '../src';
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
  it('第六关以前的 28 个组件，定义一个字都没有变：它们算进方案身份，改了会让做好的方案作废', () => {
    const before = registry.listDefinitions().filter(item => !item.id.startsWith('context.') && !item.id.startsWith('skills.') && !item.id.startsWith('memory.')); expect(before).toHaveLength(28);
    expect(sha256Hex(stableJson(before.map(item => [`${item.id}@${item.version}`, sha256Hex(stableJson(item))]).sort()))).toBe('a4490a934918dbd65f27a334a6afc04ceb070784b222a7eb8731bbe1fefa3a1d');
  });
  it('第七关的 Skill 清单：系统提示进、系统提示出，没有设置；清单从这次运行的可用列表来', async () => {
    const definition = registry.listDefinitions().find(item => item.id === 'skills.list')!;
    expect([definition.version, definition.kind, definition.inputs.map(port => `${port.name}:${port.dataType}:${port.required}`), definition.outputs.map(port => `${port.name}:${port.dataType}`), definition.exits, definition.presentation.fields]).toEqual(['1.0.0', 'primitive', ['system:string:false'], ['system:string'], ['next'], []]);
    expect(registry.listDefinitions()).toHaveLength(37);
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
    [request(), request('request-2')],
    [request('request-1', 'unknown')],
    [request('request-1', 'read_webpage', '{"url":7}')],
    [request('request-1', 'read_webpage', '{"url":')]
  ])('rejects invalid batches before every tool call: %j', async (...batch) => {
    const handles = controlledContext();
    const result = await execute('tools.execute', toolExecuteConfig, { requests: batch }, handles.context);
    expect(handles.toolRequests).toEqual([]);
    expect(result.outputs.results).toEqual(batch.map(item => expect.objectContaining({ status: 'error', tool_call_id: item.id })));
  });
  it('preflights the whole batch including duplicates and does not execute valid siblings', async () => {
    const handles = controlledContext();
    const result = await execute('tools.execute', { ...toolExecuteConfig, maxRequests: 2 }, { requests: [request(), request('request-2', 'unknown')] }, handles.context);
    expect(handles.toolRequests).toHaveLength(0);
    expect(result.outputs.results).toEqual([expect.objectContaining({ error: expect.objectContaining({ code: 'TOOL_BATCH_REJECTED' }) }), expect.objectContaining({ error: expect.objectContaining({ code: 'UNKNOWN_TOOL' }) })]);
    const duplicate = await execute('tools.execute', { ...toolExecuteConfig, maxRequests: 2 }, { requests: [request(), request()] }, handles.context);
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
