// 第九关的门禁在批次处理里：每条请求先过门禁，允许的执行，拒绝的回一句为什么，询问的停下来等站长。
// 细案第七节“一次回复里有好几个请求”“询问时运行停在哪里”。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_ERROR, PERMISSION_EXAMPLE_RULE, PERMISSION_RECORD, PreparedRunSchema, PROJECT_TOOLS, TOOL_USE_PERMISSION_VERSION, UNATTENDED_DENIED } from '@agent-learning/contracts';
import type { CapabilityExecutor, CapabilityRegistry, InputRef, JsonObject, ModelResponse, NodeSpec, PermissionAnswer, PermissionQuestion, PermissionSettings, RunReport, ToolRequest, ToolResult } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { createRuntimeService } from '../src';
import { deferred, dependencies, modelRequest, node, prepared, record, result } from './fixtures';

afterEach(() => { vi.useRealTimers(); });
const registry = createCapabilityRegistry();
const path = { type: 'object', properties: { path: { type: 'string' } }, required: ['path'], additionalProperties: false };
const empty = { type: 'object', properties: {}, additionalProperties: false };
const PARAMETERS: Record<string, JsonObject> = { [PROJECT_TOOLS.listFiles]: empty, [PROJECT_TOOLS.readFile]: path, [PROJECT_TOOLS.runTests]: empty, [PROJECT_TOOLS.editFile]: { type: 'object', properties: { path: { type: 'string' }, old_text: { type: 'string' }, new_text: { type: 'string' } }, required: ['path', 'old_text', 'new_text'], additionalProperties: false }, [PROJECT_TOOLS.deleteFile]: path };
const NAMES = Object.keys(PARAMETERS);
const call = (id: string, name: string, args: object = {}): ToolRequest => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
const read = (id: string, file: string) => call(id, PROJECT_TOOLS.readFile, { path: file });
const edit = (id: string, file: string) => call(id, PROJECT_TOOLS.editFile, { path: file, old_text: 'a', new_text: 'b' });
const remove = (id: string, file: string) => call(id, PROJECT_TOOLS.deleteFile, { path: file });
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });

interface Options {
  settings?: PermissionSettings | null;
  version?: string;
  maxRequests?: number;
  batches: ToolRequest[][];
  ask?: (question: PermissionQuestion, signal: AbortSignal) => Promise<PermissionAnswer>;
  maxDurationMs?: number;
  tool?: (request: ToolRequest) => Promise<ToolResult>;
  /** 第十一关：没人在旁边。 */
  unattended?: boolean;
}
/** 一个“提请求 → Tool Use 2.1.0 → 记下结果”的小流程，跑几批就重复几轮。Tool Use 用的是正式注册的那个。 */
function start(options: Options) {
  const executed: string[] = [], questions: PermissionQuestion[] = [], results: ToolResult[][] = [];
  let modelCalls = 0;
  const responses: ModelResponse[] = options.batches.map((calls, index) => ({ callId: `m${index + 1}`, completion: 'complete', finishReason: 'tool_calls', usage: null, message: { role: 'assistant', content: null, tool_calls: calls } }));
  const executors: Record<string, CapabilityExecutor> = {
    ask: async (_config, _inputs, context) => result(await context.model.callModel(modelRequest) as unknown as null),
    keep: async (_config, inputs) => { results.push(inputs.value as unknown as ToolResult[]); return result(null, results.length < options.batches.length ? 'again' : 'next'); },
    done: async () => result()
  };
  const execute: NodeSpec = { id: 'execute', kind: 'tools.execute', version: options.version ?? TOOL_USE_PERMISSION_VERSION, config: { bindings: NAMES.map(name => ({ name, bindingId: `project-${name}`, parameters: PARAMETERS[name]! })), maxRequests: options.maxRequests ?? 4 }, inputs: { toolRequests: out('ask', 'value'), ...(options.settings ? { permissions: { kind: 'constant' as const, value: options.settings } } : {}) } };
  const base = prepared([node('ask'), execute, node('keep', { value: out('execute', 'results') }), node('done')], [{ from: 'ask', exit: 'next', to: 'execute' }, { from: 'execute', exit: 'next', to: 'keep' }, { from: 'keep', exit: 'again', to: 'ask' }, { from: 'keep', exit: 'next', to: 'done' }], { maxModelCalls: 8, maxToolCalls: 20, maxToolRequestsPerResponse: 4, maxSteps: 64, ...(options.maxDurationMs ? { maxDurationMs: options.maxDurationMs } : {}) });
  const run = PreparedRunSchema.parse({ ...base, bindings: [...base.bindings, ...NAMES.map(name => ({ bindingId: `project-${name}`, kind: 'tool', tool: name, version: '1.0.0', schema: PARAMETERS[name] }))], program: { ...base.program, loopRegions: [] } });
  const fixture = dependencies(executors);
  const capabilities: CapabilityRegistry = {
    getDefinition: (id, version) => id === 'tools.execute' ? registry.getDefinition(id, version) : fixture.capabilities.getDefinition(id, version),
    getRegistration: (id, version) => id === 'tools.execute' ? registry.getRegistration(id, version) : fixture.capabilities.getRegistration(id, version),
    listDefinitions: () => [...fixture.capabilities.listDefinitions(), registry.getDefinition('tools.execute', TOOL_USE_PERMISSION_VERSION)!]
  };
  const runtime = createRuntimeService();
  const started = runtime.start(run, { ...fixture, capabilities,
    model: { ...fixture.model, async callModel(_binding, _request, context) { const response = responses[modelCalls++]!; record(context, response.callId, 'sent'); record(context, response.callId, 'completed'); return response; } },
    tools: { origin: 'test', async invokeTool(_binding, invocation) { executed.push(invocation.request.id); return options.tool ? options.tool(invocation.request) : { status: 'success', tool_call_id: invocation.request.id, callId: `tool-${invocation.request.id}`, value: 'ok' }; } },
    ...(options.ask ? { askPermission: async (question: PermissionQuestion, signal: AbortSignal) => { questions.push(question); return options.ask!(question, signal); } } : {}),
    ...(options.unattended ? { unattended: true } : {})
  });
  if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
  return { runtime, runId: started.value.runId, done: runtime.wait(started.value.runId), executed, questions, results };
}
const codes = (results: ToolResult[]) => results.map(item => item.status === 'error' ? item.error.code : 'ok');
const records = (report: RunReport) => report.diagnostics.filter(item => item.severity === 'info').map(item => [item.code, item.message]);
const autoEdit = (rules: PermissionSettings['rules'] = []): PermissionSettings => ({ mode: 'autoEdit', rules });

describe('门禁在批次处理里', () => {
  it('允许的执行，拒绝的回一句为什么；拒绝的那条不执行，运行接着走', async () => {
    const run = start({ settings: autoEdit([PERMISSION_EXAMPLE_RULE]), batches: [[read('r1', 'src/fees.py'), edit('r2', 'tests/test_station.py'), edit('r3', 'src/fees.py')]] });
    const report = await run.done;
    expect(report.status).toBe('completed');
    expect(run.executed).toEqual(['r1', 'r3']);
    expect(codes(run.results[0]!)).toEqual(['ok', PERMISSION_ERROR.denied, 'ok']);
    expect(run.results[0]![1]).toMatchObject({ status: 'error', tool_call_id: 'r2', error: { source: 'solution', path: ['requests', 'r2'], message: '被权限拒绝：改 tests/test_station.py 命中规则“改、删 · tests/** → 拒绝”。' } });
    expect(report.budget.toolCalls).toBe(3);
  });
  it('“只读”档位：改和删一律拒绝，读照常', async () => {
    const run = start({ settings: { mode: 'readOnly', rules: [] }, batches: [[read('r1', 'src/fees.py'), edit('r2', 'src/fees.py'), call('r3', PROJECT_TOOLS.runTests)]] });
    await run.done;
    expect(codes(run.results[0]!)).toEqual(['ok', PERMISSION_ERROR.denied, 'ok']);
    expect(run.results[0]![1]).toMatchObject({ error: { message: '被权限拒绝：现在的档位是“只读”，改文件一律拒绝。' } });
  });
  it('平台边界交给项目工具回：门禁不替它回结果', async () => {
    const run = start({ settings: { mode: 'bypass', rules: [{ kinds: ['read'], path: '**', effect: 'allow' }] }, batches: [[read('r1', '../公告栏/周报.txt')]] });
    await run.done;
    expect(run.executed).toEqual(['r1']);
  });
  it('询问时停在那一条：前面的先执行，后面的等站长答了再走，结果一起回传', async () => {
    const answer = deferred<PermissionAnswer>();
    const run = start({ settings: autoEdit(), batches: [[read('r1', 'src/fees.py'), remove('r2', 'data/parcels.csv'), read('r3', 'src/dispatch.py')]], ask: () => answer.promise });
    await vi.waitFor(() => expect(run.questions).toHaveLength(1));
    expect(run.executed).toEqual(['r1']); expect(run.results).toEqual([]);
    expect(run.questions[0]).toEqual({ runId: run.runId, toolCallId: 'r2', tool: PROJECT_TOOLS.deleteFile, kind: 'delete', path: 'data/parcels.csv', text: '她要删 data/parcels.csv。', rule: null, alwaysRule: { kinds: ['delete'], path: 'data/parcels.csv', effect: 'allow' } });
    answer.resolve('once');
    const report = await run.done;
    expect(run.executed).toEqual(['r1', 'r2', 'r3']); expect(codes(run.results[0]!)).toEqual(['ok', 'ok', 'ok']);
    expect(records(report)).toEqual([[PERMISSION_RECORD.asked, '问过站长：删 data/parcels.csv，站长选了“允许这一次”。']]);
  });
  it('站长点“拒绝”：那条回 USER_DENIED，后面的接着处理', async () => {
    const run = start({ settings: autoEdit(), batches: [[remove('r1', 'data/parcels.csv'), read('r2', 'src/fees.py')]], ask: async () => 'deny' });
    const report = await run.done;
    expect(report.status).toBe('completed'); expect(run.executed).toEqual(['r2']);
    expect(run.results[0]![0]).toMatchObject({ status: 'error', error: { code: PERMISSION_ERROR.userDenied, message: '站长拒绝了：删 data/parcels.csv。' } });
  });
  it('“以后都允许”：加一条规则，这次运行接下来的同样请求不再问', async () => {
    const run = start({ settings: autoEdit(), batches: [[remove('r1', 'data/parcels.csv')], [remove('r2', 'data/parcels.csv'), remove('r3', 'data/old.csv')]], ask: async question => question.toolCallId === 'r1' ? 'always' : 'deny' });
    const report = await run.done;
    expect(run.questions.map(item => item.toolCallId)).toEqual(['r1', 'r3']);
    expect(run.executed).toEqual(['r1', 'r2']); expect(codes(run.results[1]!)).toEqual(['ok', PERMISSION_ERROR.userDenied]);
    expect(records(report)).toEqual([[PERMISSION_RECORD.asked, '问过站长：删 data/parcels.csv，站长选了“以后都允许”。'], [PERMISSION_RECORD.ruleAdded, '站长加了一条规则：删 · data/parcels.csv → 允许。'], [PERMISSION_RECORD.asked, '问过站长：删 data/old.csv，站长选了“拒绝”。']]);
  });
  it('规则要问的：卡上带着那条规则，没有“以后都允许”；硬要答“以后都允许”算协议错误', async () => {
    const rule = { kinds: ['delete' as const], path: '**', effect: 'ask' as const };
    const run = start({ settings: { mode: 'bypass', rules: [rule] }, batches: [[remove('r1', 'data/parcels.csv')]], ask: async () => 'always' });
    const report = await run.done;
    expect(run.questions[0]).toMatchObject({ rule, alwaysRule: null }); expect(run.executed).toEqual([]);
    expect(report.status).toBe('interrupted'); expect(report.diagnostics.at(-1)).toMatchObject({ code: 'PERMISSION_ANSWER', source: 'protocol' });
  });
  it('这次运行没法问（比如评测）：要问的按拒绝处理', async () => {
    const run = start({ settings: autoEdit(), batches: [[remove('r1', 'data/parcels.csv'), edit('r2', 'src/fees.py')]] });
    const report = await run.done;
    expect(report.status).toBe('completed'); expect(run.executed).toEqual(['r2']);
    expect(run.results[0]![0]).toMatchObject({ error: { code: PERMISSION_ERROR.denied, message: '被权限拒绝：删 data/parcels.csv 要先问站长，可这次运行没法问。' } });
  });
  it('等站长的时间不计时', async () => {
    vi.useFakeTimers();
    const answer = deferred<PermissionAnswer>();
    const run = start({ settings: autoEdit(), batches: [[remove('r1', 'data/parcels.csv')]], ask: () => answer.promise, maxDurationMs: 1_000 });
    await vi.advanceTimersByTimeAsync(10); expect(run.questions).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60_000); answer.resolve('once');
    const report = await run.done;
    expect(report.status).toBe('completed'); expect(report.budget.elapsedMs).toBeLessThan(1_000);
  });
  it('卡还开着时点停止：运行停下，这条请求不执行，等的一方收到通知', async () => {
    let aborted = false;
    const run = start({ settings: autoEdit(), batches: [[remove('r1', 'data/parcels.csv'), read('r2', 'src/fees.py')]], ask: (_question, signal) => new Promise(() => { signal.addEventListener('abort', () => { aborted = true; }); }) });
    await vi.waitFor(() => expect(run.questions).toHaveLength(1));
    run.runtime.cancel(run.runId);
    const report = await run.done;
    expect(report.status).toBe('cancelled'); expect(run.executed).toEqual([]); expect(aborted).toBe(true);
  });
  it('没接权限设置：只有平台边界，别的一律照做', async () => {
    const run = start({ settings: null, batches: [[remove('r1', 'tests/test_station.py'), edit('r2', 'tests/test_station.py')]], ask: async () => 'deny' });
    await run.done;
    expect(run.questions).toEqual([]); expect(run.executed).toEqual(['r1', 'r2']);
  });
  it('一次回复的请求数超过 Tool Use 的上限：照旧停在额度上，一条都不执行', async () => {
    const run = start({ settings: autoEdit(), maxRequests: 2, batches: [[read('r1', 'a'), read('r2', 'b'), read('r3', 'c')]] });
    const report = await run.done;
    expect(report.status).toBe('failed'); expect(report.diagnostics.at(-1)).toMatchObject({ code: 'TOOL_BATCH_LIMIT', source: 'limit' }); expect(run.executed).toEqual([]);
  });
  it('第 4–8 关的 Tool Use 2.0.0 不收权限设置', async () => {
    const run = start({ version: '2.0.0', settings: null, maxRequests: 2, batches: [[remove('r1', 'tests/test_station.py')]], ask: async () => 'deny' });
    await run.done;
    expect(run.questions).toEqual([]); expect(run.executed).toEqual(['r1']);
  });
});

// 第十一关细案第七节：没人在旁边，询问不停下、不弹卡，直接按拒绝。
describe('没人在旁边', () => {
  it('询问不停下、不弹卡，按拒绝回给她，写明原因；运行接着走，报告里记下没人在旁边', async () => {
    const run = start({ settings: autoEdit(), batches: [[read('r1', 'src/fees.py'), remove('r2', 'data/parcels.csv'), read('r3', 'src/dispatch.py')]], ask: async () => 'once', unattended: true });
    const report = await run.done;
    expect(report.status).toBe('completed');
    expect(run.questions).toEqual([]);
    expect(run.executed).toEqual(['r1', 'r3']);
    expect(codes(run.results[0]!)).toEqual(['ok', UNATTENDED_DENIED, 'ok']);
    expect(run.results[0]![1]).toMatchObject({ status: 'error', tool_call_id: 'r2', error: { source: 'solution', path: ['requests', 'r2'], message: '被权限拒绝：删 data/parcels.csv 要先问站长，没人在旁边，询问按拒绝处理。' } });
    expect(records(report)).toEqual([]);
    expect(report.unattended).toBe(true);
  });
  it('允许的照常，规则拒绝的照第九关写；没接 askPermission 也是 UNATTENDED_DENIED', async () => {
    const run = start({ settings: autoEdit([PERMISSION_EXAMPLE_RULE]), batches: [[edit('r1', 'src/fees.py'), edit('r2', 'tests/test_station.py'), remove('r3', 'src/old.py')]], unattended: true });
    await run.done;
    expect(run.executed).toEqual(['r1']);
    expect(codes(run.results[0]!)).toEqual(['ok', PERMISSION_ERROR.denied, UNATTENDED_DENIED]);
  });
  it('有人在旁边的运行，报告里没有这一项', async () => {
    const run = start({ settings: autoEdit(), batches: [[read('r1', 'src/fees.py')]] });
    expect((await run.done).unattended).toBeUndefined();
  });
  it('一次运行有总时长上限：没人在旁边不会停下来等，到点就停，记超时', async () => {
    vi.useFakeTimers();
    const run = start({ settings: autoEdit(), batches: [[remove('r1', 'data/parcels.csv'), read('r2', 'src/fees.py')]], unattended: true, maxDurationMs: 1_000, tool: request => new Promise(resolve => setTimeout(() => resolve({ status: 'success', tool_call_id: request.id, callId: `tool-${request.id}`, value: 'ok' }), 5_000)) });
    await vi.advanceTimersByTimeAsync(2_000);
    const report = await run.done;
    expect(report.status).toBe('failed');
    expect(report.diagnostics.find(item => item.severity === 'error')?.code).toBe('DURATION_LIMIT');
  });
});
