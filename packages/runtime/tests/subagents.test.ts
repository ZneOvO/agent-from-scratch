// 第十关的帮手在批次处理里：她的回复里有派活请求，运行引擎开帮手、排队、各干各的，交回后按原来的顺序一起交给她。
// 细案第五节“帮手怎么干活”、第六节“派活工具”、第七节“权限怎么叠”、第十一节“次数和停止”。
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DELEGATE_DECLARATION, DELEGATE_ERROR, DELEGATE_PARAMETERS, DELEGATE_TOOL, HELPER_MEMORY_INTRO, PERMISSION_ERROR, PERMISSION_RECORD, PreparedRunSchema, PROJECT_TOOLS, runExternalFault, TOOL_USE_DELEGATE_VERSION, UNATTENDED_DENIED
} from '@agent-learning/contracts';
import type {
  CapabilityExecutor, CapabilityRegistry, HelperCard, HelperCopyOutcome, HelperWorkspaces, InputRef, JsonObject, ModelRequest, ModelResponse, NodeSpec, PermissionAnswer, PermissionQuestion, PermissionSettings,
  RunReport, Roster, RunEvent, ToolRequest, ToolResult
} from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { createRuntimeService } from '../src';
import { deferred, dependencies, node, prepared, record, result } from './fixtures';

afterEach(() => { vi.useRealTimers(); });
const registry = createCapabilityRegistry();
const path = { type: 'object', properties: { path: { type: 'string' } }, required: ['path'], additionalProperties: false };
const PARAMETERS: Record<string, JsonObject> = {
  [PROJECT_TOOLS.readFile]: path,
  [PROJECT_TOOLS.editFile]: { type: 'object', properties: { path: { type: 'string' }, old_text: { type: 'string' }, new_text: { type: 'string' } }, required: ['path', 'old_text', 'new_text'], additionalProperties: false },
  [DELEGATE_TOOL]: structuredClone(DELEGATE_PARAMETERS) as JsonObject
};
const NAMES = Object.keys(PARAMETERS);
const call = (id: string, name: string, args: object = {}): ToolRequest => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
const read = (id: string, file: string) => call(id, PROJECT_TOOLS.readFile, { path: file });
const edit = (id: string, file: string) => call(id, PROJECT_TOOLS.editFile, { path: file, old_text: 'a', new_text: 'b' });
const send = (id: string, helper: string, task = '读意见簿，挑出要紧的三条。', memories?: string[]) => call(id, DELEGATE_TOOL, { helper, task, ...(memories ? { memories } : {}) });
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const card = (name: string, extra: Partial<HelperCard> = {}): HelperCard => ({ name, when: `要${name}的时候`, badge: `你是驿站的帮手「${name}」。`, keys: [PROJECT_TOOLS.readFile], permissions: { mode: 'readOnly', rules: [] }, maxModelCalls: 6, ...extra });
const DECLARATIONS = NAMES.map(name => name === DELEGATE_TOOL ? structuredClone(DELEGATE_DECLARATION) : { type: 'function' as const, function: { name, description: name, parameters: PARAMETERS[name]! } });

/** 帮手看到什么、回什么：按工牌认帮手，round 是第几次叫它（从 0 数）。 */
type HelperScript = (name: string, request: ModelRequest, round: number) => Promise<ModelResponse['message']> | ModelResponse['message'];
const answer = (content: string): ModelResponse['message'] => ({ role: 'assistant', content });
const wants = (...calls: ToolRequest[]): ModelResponse['message'] => ({ role: 'assistant', content: null, tool_calls: calls });

interface Options {
  roster?: Roster;
  settings?: PermissionSettings | null;
  batches: ToolRequest[][];
  helper?: HelperScript;
  ask?: (question: PermissionQuestion, signal: AbortSignal) => Promise<PermissionAnswer>;
  tool?: (request: ToolRequest, agentId: string) => Promise<ToolResult> | ToolResult;
  limits?: Record<string, number>;
  helperTimeoutMs?: number;
  usage?: (agentId: string) => ModelResponse['usage'];
  workspaces?: HelperWorkspaces;
  /** 第十一关：没人在旁边。 */
  unattended?: boolean;
}
/** “叫她 → Tool Use 2.2.0 → 记下结果”，跑几批就重复几轮。Tool Use 用的是正式注册的那个，帮手卡在它的设置里。 */
function start(options: Options) {
  const executed: { agent: string; id: string }[] = [], questions: PermissionQuestion[] = [], results: ToolResult[][] = [];
  const herRequests: ModelRequest[] = [], helperRequests: { agent: string; name: string; request: ModelRequest }[] = [], delegated: { id: string; agent: string }[] = [];
  const signals: AbortSignal[] = [];
  let mine = 0;
  const rounds = new Map<string, number>();
  const executors: Record<string, CapabilityExecutor> = {
    ask: async (_config, _inputs, context) => result(await context.model.callModel({ bindingId: 'model-main', messages: [{ role: 'user', content: '把三本意见簿看完。' }], maxOutputTokens: 512, tools: structuredClone(DECLARATIONS), requiredCapabilities: [] }) as unknown as null),
    keep: async (_config, inputs) => { results.push(inputs.value as unknown as ToolResult[]); return result(null, results.length < options.batches.length ? 'again' : 'next'); },
    done: async () => result()
  };
  const execute: NodeSpec = {
    id: 'execute', kind: 'tools.execute', version: TOOL_USE_DELEGATE_VERSION,
    config: { bindings: NAMES.map(name => ({ name, bindingId: `tool-${name}`, parameters: PARAMETERS[name]! })), ...structuredClone(options.roster ?? { helpers: [card('读意见簿的'), card('查账的')], concurrency: 3 }) } as unknown as NodeSpec['config'],
    inputs: { toolRequests: out('ask', 'value'), ...(options.settings ? { permissions: { kind: 'constant' as const, value: options.settings } } : {}) }
  };
  const base = prepared([node('ask'), execute, node('keep', { value: out('execute', 'results') }), node('done')], [{ from: 'ask', exit: 'next', to: 'execute' }, { from: 'execute', exit: 'next', to: 'keep' }, { from: 'keep', exit: 'again', to: 'ask' }, { from: 'keep', exit: 'next', to: 'done' }], { maxModelCalls: 20, maxToolCalls: 40, maxSteps: 64, ...options.limits });
  const run = PreparedRunSchema.parse({ ...base, bindings: [...base.bindings, ...NAMES.map(name => ({ bindingId: `tool-${name}`, kind: 'tool', tool: name, version: '1.0.0', schema: PARAMETERS[name] }))], program: { ...base.program, loopRegions: [] } });
  const fixture = dependencies(executors);
  const capabilities: CapabilityRegistry = {
    getDefinition: (id, version) => id === 'tools.execute' ? registry.getDefinition(id, version) : fixture.capabilities.getDefinition(id, version),
    getRegistration: (id, version) => id === 'tools.execute' ? registry.getRegistration(id, version) : fixture.capabilities.getRegistration(id, version),
    listDefinitions: () => [...fixture.capabilities.listDefinitions(), registry.getDefinition('tools.execute', TOOL_USE_DELEGATE_VERSION)!]
  };
  const runtime = createRuntimeService({ ...(options.helperTimeoutMs ? { helperTimeoutMs: options.helperTimeoutMs } : {}) });
  const started = runtime.start(run, { ...fixture, capabilities,
    model: { ...fixture.model, async callModel(_binding, request, context) {
      if (!context.agentId.startsWith('helper-')) {
        herRequests.push(request);
        const index = mine++, calls = options.batches[index];
        const response: ModelResponse = { callId: `her-${index + 1}`, completion: 'complete', finishReason: calls ? 'tool_calls' : 'stop', usage: null, message: calls ? wants(...calls) : answer('都看完了。') };
        record(context, response.callId, 'sent'); record(context, response.callId, 'completed');
        return response;
      }
      signals.push(context.signal);
      const name = /帮手「(.+?)」/.exec(request.messages[0]?.content ?? '')?.[1] ?? '?';
      helperRequests.push({ agent: context.agentId, name, request });
      const round = rounds.get(context.agentId) ?? 0; rounds.set(context.agentId, round + 1);
      const message = await (options.helper ?? (() => answer(`「${name}」看完了。`)))(name, request, round);
      const callId = `${context.agentId}-${round + 1}`;
      record(context, callId, 'sent'); record(context, callId, 'completed');
      return { callId, completion: 'complete', finishReason: message.tool_calls ? 'tool_calls' : 'stop', usage: options.usage?.(context.agentId) ?? null, message };
    } },
    tools: { origin: 'test', async invokeTool(binding, invocation, context) {
      const id = invocation.request.id;
      if (binding.tool === DELEGATE_TOOL) { delegated.push({ id, agent: context.agentId }); return { status: 'success', tool_call_id: id, callId: `delegate-${id}`, value: structuredClone(context.delegation!) }; }
      executed.push({ agent: context.agentId, id });
      return options.tool ? options.tool(invocation.request, context.agentId) : { status: 'success', tool_call_id: id, callId: `tool-${context.agentId}-${id}`, value: `内容：${id}` };
    } },
    ...(options.workspaces ? { workspaces: options.workspaces } : {}),
    ...(options.ask ? { askPermission: async (question: PermissionQuestion, signal: AbortSignal) => { questions.push(question); return options.ask!(question, signal); } } : {}),
    ...(options.unattended ? { unattended: true } : {})
  });
  if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
  const runId = started.value.runId;
  return { runtime, runId, done: runtime.wait(runId), executed, questions, results, herRequests, helperRequests, delegated, signals, events: () => runtime.observe(runId, 0)!.events as RunEvent[] };
}
const values = (results: ToolResult[]) => results.map(item => item.status === 'success' ? item.value : { code: item.error.code, message: item.error.message });
const helpersOf = (report: RunReport) => (report.helpers ?? []).map(item => [item.helper, item.status, item.reason]);

describe('派活：帮手各干各的，结果按原来的顺序交给她', () => {
  it('两个帮手一起派：各自只看见工牌和派活单，交回的是自己最后一次回复', async () => {
    const run = start({ batches: [[send('d1', '读意见簿的', '读东门的意见簿。'), send('d2', '查账的', '对一下十二月的账。')]] });
    const report = await run.done;
    expect(report.status).toBe('completed');
    expect(run.helperRequests.map(item => [item.name, item.request.messages])).toEqual([
      ['读意见簿的', [{ role: 'system', content: '你是驿站的帮手「读意见簿的」。' }, { role: 'user', content: '读东门的意见簿。' }]],
      ['查账的', [{ role: 'system', content: '你是驿站的帮手「查账的」。' }, { role: 'user', content: '对一下十二月的账。' }]]
    ]);
    // 帮手只拿到帮手卡上写的工具，派活工具不给。
    expect(run.helperRequests[0]!.request.tools.map(tool => tool.function.name)).toEqual([PROJECT_TOOLS.readFile]);
    expect(values(run.results[0]!)).toEqual([
      { 帮手: '读意见簿的', 状态: '办完', 交回: '「读意见簿的」看完了。', 用了: { 叫模型: 1, 工具: 0 } },
      { 帮手: '查账的', 状态: '办完', 交回: '「查账的」看完了。', 用了: { 叫模型: 1, 工具: 0 } }
    ]);
    expect(run.results[0]!.map(item => item.tool_call_id)).toEqual(['d1', 'd2']);
    // 交给她时由派活工具记一次调用：她的证据里有两次派活。
    expect(run.delegated.map(item => item.id)).toEqual(['d1', 'd2']);
    expect(run.delegated.every(item => !item.agent.startsWith('helper-'))).toBe(true);
    expect(report.budget.modelCalls).toBe(3);
    expect(helpersOf(report)).toEqual([['读意见簿的', 'done', null], ['查账的', 'done', null]]);
    const [first] = report.helpers!;
    expect(first).toMatchObject({ toolCallId: 'd1', responseCallId: 'her-1', task: '读东门的意见簿。', usedModelCalls: 1, usedToolCalls: 0, maxModelCalls: 6, result: expect.stringContaining('办完') });
    const evidence = run.runtime.getExecutionEvidence(run.runId)!;
    expect(evidence.toolCalls.map(item => item.invocation.request.id)).toEqual(['d1', 'd2']);
    expect(evidence.modelCalls.map(item => item.response.callId)).toEqual(['her-1']);
    expect(evidence.helpers!.map(item => [item.helper, item.modelCalls.length, item.result])).toEqual([['读意见簿的', 1, expect.objectContaining({ 状态: '办完' })], ['查账的', 1, expect.objectContaining({ 状态: '办完' })]]);
  });
  it('帮手的身份是它自己的：事件和调用记录里写着它和派它的她', async () => {
    const run = start({ batches: [[send('d1', '读意见簿的')]] });
    const report = await run.done;
    const helper = report.helpers![0]!;
    expect(helper.agentId).toMatch(/^helper-/);
    const updates = run.events().filter(event => event.type === 'helper.updated');
    expect(updates.map(event => event.type === 'helper.updated' && event.payload.status)).toEqual(['queued', 'running', 'done']);
    expect(updates.every(event => event.agentId === helper.agentId && event.parentAgentId === helper.parentAgentId)).toBe(true);
    expect(report.calls.filter(item => item.agentId === helper.agentId).map(item => item.callId)).toEqual([`${helper.agentId}-1`]);
  });
  it('点名带上的记忆原文接在派活单后面；记忆里没有的回 MEMORY_NOT_FOUND，帮手不开始', async () => {
    const run = start({ batches: [[send('d1', '读意见簿的', '读东门的。', ['m9'])]] });
    await run.done;
    expect(values(run.results[0]!)).toEqual([{ code: DELEGATE_ERROR.memoryNotFound, message: '记忆里没有 m9。' }]);
    expect(run.helperRequests).toEqual([]);
    expect(HELPER_MEMORY_INTRO).toBe('她派活时带给你的站长习惯（原文）：');
  });
  it('派活单不成立的：回各自的错误码，帮手不开始，运行接着走', async () => {
    const long = '字'.repeat(1001);
    const run = start({ limits: { maxDelegations: 1 }, batches: [[send('d1', '扫地的'), send('d2', '读意见簿的', long), send('d3', '读意见簿的', '读', ['m1', 'm2', 'm3']), call('d4', DELEGATE_TOOL, { helper: '读意见簿的' })], [send('d5', '读意见簿的'), send('d6', '查账的')]] });
    const report = await run.done;
    expect(report.status).toBe('completed');
    expect(values(run.results[0]!)).toEqual([
      { code: DELEGATE_ERROR.unknownHelper, message: '没有叫「扫地的」的帮手。能派的有：读意见簿的、查账的' },
      { code: DELEGATE_ERROR.taskTooLong, message: '派活单太长，写要紧的。' },
      { code: DELEGATE_ERROR.tooManyMemories, message: '最多带 2 条记忆。' },
      { code: 'TOOL_ARGUMENTS', message: expect.stringContaining('派活要写 helper') }
    ]);
    expect(values(run.results[1]!)[1]).toEqual({ code: DELEGATE_ERROR.helperLimit, message: '这一趟派的帮手到上限了。' });
    expect(helpersOf(report)).toEqual([['读意见簿的', 'done', null]]);
  });
  it('一张帮手卡也没有：派活回 NO_ROSTER', async () => {
    const run = start({ roster: { helpers: [], concurrency: 1 }, batches: [[send('d1', '读意见簿的')]] });
    await run.done;
    expect(values(run.results[0]!)).toEqual([{ code: DELEGATE_ERROR.noRoster, message: '还没有帮手，派不了活。' }]);
  });
  it('派活和别的工具在一批里：别的照顺序执行，不等帮手；结果还是按原来的顺序', async () => {
    const gate = deferred<void>();
    const run = start({ batches: [[send('d1', '读意见簿的'), read('r1', 'src/report.py')]], helper: async () => { await gate.promise; return answer('看完了。'); } });
    await vi.waitFor(() => expect(run.executed).toEqual([{ agent: expect.not.stringMatching(/^helper-/), id: 'r1' }]));
    expect(run.results).toEqual([]);
    gate.resolve();
    await run.done;
    expect(run.results[0]!.map(item => item.tool_call_id)).toEqual(['d1', 'r1']);
  });
});

describe('同时几个', () => {
  it('同时 1 个：第二个排队，第一个交回了才开始', async () => {
    const gates = [deferred<void>(), deferred<void>()];
    const run = start({ roster: { helpers: [card('读意见簿的'), card('查账的')], concurrency: 1 }, batches: [[send('d1', '读意见簿的'), send('d2', '查账的')]], helper: async name => { await gates[name === '查账的' ? 1 : 0]!.promise; return answer('好了。'); } });
    await vi.waitFor(() => expect(run.helperRequests).toHaveLength(1));
    const queued = run.events().filter(event => event.type === 'helper.updated').map(event => event.type === 'helper.updated' && [event.payload.helper, event.payload.status]);
    expect(queued).toEqual([['读意见簿的', 'queued'], ['读意见簿的', 'running'], ['查账的', 'queued']]);
    gates[1]!.resolve(); await Promise.resolve();
    expect(run.helperRequests).toHaveLength(1);
    gates[0]!.resolve();
    await run.done;
    expect(run.helperRequests.map(item => item.name)).toEqual(['读意见簿的', '查账的']);
  });
  it('同时 2 个：两个一起开始，第三个等空出位置', async () => {
    const gate = deferred<void>();
    const run = start({ roster: { helpers: [card('甲'), card('乙'), card('丙')], concurrency: 2 }, batches: [[send('d1', '甲'), send('d2', '乙'), send('d3', '丙')]], helper: async name => { if (name !== '丙') await gate.promise; return answer('好了。'); } });
    await vi.waitFor(() => expect(run.helperRequests.map(item => item.name)).toEqual(['甲', '乙']));
    gate.resolve();
    await run.done;
    expect(run.helperRequests.map(item => item.name)).toEqual(['甲', '乙', '丙']);
    expect(run.results[0]!.map(item => item.tool_call_id)).toEqual(['d1', 'd2', 'd3']);
  });
});

describe('次数', () => {
  it('帮手自己的次数用完：没办成，写明做过什么', async () => {
    const run = start({ roster: { helpers: [card('读意见簿的', { maxModelCalls: 2 })], concurrency: 1 }, batches: [[send('d1', '读意见簿的')]], helper: (_name, _request, round) => wants(read(`h${round}`, `意见簿/${round}.txt`)) });
    const report = await run.done;
    expect(values(run.results[0]!)).toEqual([{ 帮手: '读意见簿的', 状态: '没办成', 原因: '次数用完了（最多叫它 2 次）', 做过: ['read_file 意见簿/0.txt', 'read_file 意见簿/1.txt'], 用了: { 叫模型: 2, 工具: 2 } }]);
    expect(helpersOf(report)).toEqual([['读意见簿的', 'failed', '次数用完了（最多叫它 2 次）']]);
    // 第二次叫帮手时带着它自己的消息：工具结果接在后面。
    expect(run.helperRequests[1]!.request.messages.map(message => message.role)).toEqual(['system', 'user', 'assistant', 'tool']);
  });
  it('总次数共用：帮手用到只剩最后 2 次就停，最后 2 次留给她收尾', async () => {
    const run = start({ limits: { maxModelCalls: 6 }, roster: { helpers: [card('读意见簿的', { maxModelCalls: 10 })], concurrency: 1 }, batches: [[send('d1', '读意见簿的')], [read('r1', 'src/report.py')]], helper: (_name, _request, round) => wants(read(`h${round}`, `意见簿/${round}.txt`)) });
    const report = await run.done;
    expect(report.status).toBe('completed');
    // 她 1 次 + 帮手 3 次 = 4 次，剩下 2 次留给她：她接着打了 1 次。
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '没办成', 原因: '总次数用完', 用了: { 叫模型: 3, 工具: 3 } });
    expect(run.herRequests).toHaveLength(2);
    expect(report.budget.modelCalls).toBe(5);
  });
  it('不限的帮手一直转：不按自己的次数停，停在总次数上，她还有 2 次能收尾', async () => {
    const run = start({ limits: { maxModelCalls: 30 }, roster: { helpers: [card('读意见簿的', { maxModelCalls: null })], concurrency: 1 }, batches: [[send('d1', '读意见簿的')], [read('r1', 'src/report.py')], [read('r2', 'src/fees.py')]], helper: (_name, _request, round) => wants(read(`h${round}`, `意见簿/${round}.txt`)) });
    const report = await run.done;
    // 她 1 次 + 帮手 27 次 = 28 次。剩下 2 次她都用得上。
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '没办成', 原因: '总次数用完', 用了: { 叫模型: 27, 工具: 27 } });
    expect(report.helpers).toMatchObject([{ status: 'failed', reason: '总次数用完', usedModelCalls: 27, maxModelCalls: null }]);
    expect(run.herRequests).toHaveLength(3); expect(report.status).toBe('completed');
    expect(report.budget.modelCalls).toBe(30);
  });
  it('次数只剩留给她的那 2 次时再派：回 NO_BUDGET', async () => {
    const run = start({ limits: { maxModelCalls: 5 }, batches: [[send('d1', '读意见簿的')], [send('d2', '读意见簿的')]], helper: (_name, _request, round) => round === 0 ? wants(read('h0', 'a.txt')) : answer('好了。') });
    const report = await run.done;
    // 她 1 次 + 帮手 2 次 + 她 1 次 = 4 次，只剩留给她的；帮手不开始。
    expect(values(run.results[1]!)).toEqual([{ code: DELEGATE_ERROR.noBudget, message: '剩下的次数不够再派帮手了。' }]);
    expect(report.status).toBe('completed'); expect(report.budget.modelCalls).toBe(4);
    expect(helpersOf(report)).toHaveLength(1);
  });
  it('交回超过上限的截掉，注明截掉了', async () => {
    const run = start({ limits: { maxHelperReturnCodePoints: 100 }, batches: [[send('d1', '读意见簿的')]], helper: () => answer('意'.repeat(130)) });
    await run.done;
    expect(values(run.results[0]!)[0]).toMatchObject({ 交回: `${'意'.repeat(100)}\n（后面还有 30 字，交回最多 100 字，截掉了。）` });
  });
  it('上下文放不下：用量超过教学窗口就没办成，这一趟不停', async () => {
    const run = start({ limits: { contextWindowTokens: 1_000 }, batches: [[send('d1', '读意见簿的')]], usage: () => ({ inputTokens: 1_500, outputTokens: 10, totalTokens: 1_510 }) });
    const report = await run.done;
    expect(report.status).toBe('completed');
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '没办成', 原因: '上下文放不下' });
    expect(report.helpers![0]).toMatchObject({ maxInputTokens: 1_500, windowTokens: 1_000 });
  });
});

describe('帮手出事', () => {
  it('工具出了接不住的错：没办成，写明哪个工具、什么错误码', async () => {
    const run = start({ batches: [[send('d1', '读意见簿的')]], helper: () => wants(read('h0', 'a.txt')), tool: request => ({ status: 'error', tool_call_id: request.id, callId: 'tool-x', error: { code: 'PROJECT_BROKEN', message: '项目坏了。', source: 'environment', retryable: false, severity: 'error', path: [] } }) });
    const report = await run.done;
    expect(report.status).toBe('completed');
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '没办成', 原因: '出错：read_file PROJECT_BROKEN', 做过: ['read_file a.txt'] });
  });
  it('要了卡上没有的工具：回 UNKNOWN_TOOL 给帮手，它接着干', async () => {
    const run = start({ batches: [[send('d1', '读意见簿的')]], helper: (_name, _request, round) => round === 0 ? wants(edit('h0', 'src/report.py')) : answer('改不了，只能读。') });
    await run.done;
    expect(run.executed).toEqual([]);
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '办完', 交回: '改不了，只能读。', 用了: { 叫模型: 2, 工具: 1 } });
    expect(run.helperRequests[1]!.request.messages.at(-1)).toMatchObject({ role: 'tool', content: expect.stringContaining('UNKNOWN_TOOL') });
  });
  it('超时：帮手干太久，没办成；她接着走', async () => {
    const run = start({ helperTimeoutMs: 30, batches: [[send('d1', '读意见簿的')]], helper: () => new Promise(() => undefined) });
    const report = await run.done;
    expect(report.status).toBe('completed');
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '没办成', 原因: '超时' });
    expect(run.signals[0]!.aborted).toBe(true);
  });
  it('点停止：正在干的和排队的帮手都停，记“被停下”，停下以后回来的结果不交给她', async () => {
    const late = deferred<ModelResponse['message']>();
    const run = start({ roster: { helpers: [card('甲'), card('乙')], concurrency: 1 }, batches: [[send('d1', '甲'), send('d2', '乙')]], helper: () => late.promise });
    await vi.waitFor(() => expect(run.helperRequests).toHaveLength(1));
    run.runtime.cancel(run.runId);
    const report = await run.done;
    late.resolve(answer('晚了。'));
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(report.status).toBe('cancelled');
    expect(helpersOf(report)).toEqual([['甲', 'stopped', null], ['乙', 'stopped', null]]);
    // 停下的时间和别的一样，从运行开始数，不是 1970 年起的毫秒数。
    for (const helper of report.helpers!) { expect(helper.endedAt).toBeGreaterThanOrEqual(helper.queuedAt); expect(helper.endedAt).toBeLessThan(60_000); }
    expect(run.signals[0]!.aborted).toBe(true);
    expect(run.delegated).toEqual([]); expect(run.results).toEqual([]);
    expect(run.helperRequests).toHaveLength(1);
  });
});

describe('权限怎么叠', () => {
  const editor = (permissions: PermissionSettings) => card('修周报的', { keys: [PROJECT_TOOLS.readFile, PROJECT_TOOLS.editFile], permissions });
  const editing = (round: number) => round === 0 ? wants(edit('h0', 'src/report.py')) : answer('好了。');
  it('帮手卡更严：按帮手卡拒绝，话里写明是帮手卡', async () => {
    const run = start({ settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [editor({ mode: 'readOnly', rules: [] })], concurrency: 1 }, batches: [[send('d1', '修周报的')]], helper: (_name, _request, round) => editing(round) });
    await run.done;
    expect(run.executed).toEqual([]);
    expect(run.helperRequests[1]!.request.messages.at(-1)).toMatchObject({ content: expect.stringContaining('被帮手「修周报的」的权限拒绝：现在的档位是“只读”') });
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '办完', 用了: { 叫模型: 2, 工具: 1 } });
    expect(run.results[0]![0]).toMatchObject({ status: 'success' });
    expect((run.results[0]![0] as unknown as { value: { 交回: string } }).value.交回).toBe('好了。');
  });
  it('她的权限更严：按她的规则拒绝，帮手卡松也没用', async () => {
    const run = start({ settings: { mode: 'autoEdit', rules: [{ kinds: ['edit', 'delete'], path: 'src/**', effect: 'deny' }] }, roster: { helpers: [editor({ mode: 'bypass', rules: [] })], concurrency: 1 }, batches: [[send('d1', '修周报的')]], helper: (_name, _request, round) => editing(round) });
    await run.done;
    expect(run.executed).toEqual([]);
    expect(run.helperRequests[1]!.request.messages.at(-1)).toMatchObject({ content: expect.stringContaining('被权限拒绝：改 src/report.py 命中规则') });
  });
  it('两道都放行：执行，记在帮手自己的证据里', async () => {
    const run = start({ settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [editor({ mode: 'autoEdit', rules: [] })], concurrency: 1 }, batches: [[send('d1', '修周报的')]], helper: (_name, _request, round) => editing(round) });
    await run.done;
    expect(run.executed).toEqual([{ agent: expect.stringMatching(/^helper-/), id: 'h0' }]);
    const evidence = run.runtime.getExecutionEvidence(run.runId)!;
    expect(evidence.toolCalls.map(item => item.invocation.request.id)).toEqual(['d1']);
    expect(evidence.helpers![0]!.toolCalls.map(item => item.invocation.request.id)).toEqual(['h0']);
  });
  it('帮手卡要问：确认卡写明是哪个帮手；“以后都允许”加进这张帮手卡，同一趟里这张卡的下一个帮手不再问', async () => {
    const run = start({
      settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [editor({ mode: 'askBeforeEdit', rules: [] })], concurrency: 1 },
      batches: [[send('d1', '修周报的')], [send('d2', '修周报的')]], helper: (_name, _request, round) => editing(round), ask: async () => 'always'
    });
    const report = await run.done;
    expect(run.questions).toEqual([{ runId: run.runId, toolCallId: 'h0', tool: PROJECT_TOOLS.editFile, kind: 'edit', path: 'src/report.py', text: '帮手「修周报的」想改 src/report.py。', rule: null, alwaysRule: { kinds: ['edit'], path: 'src/report.py', effect: 'allow' }, helper: '修周报的' }]);
    expect(run.executed.map(item => item.id)).toEqual(['h0', 'h0']);
    expect(report.helpers!.map(item => item.addedRules)).toEqual([[{ kinds: ['edit'], path: 'src/report.py', effect: 'allow' }], []]);
    expect(report.diagnostics.filter(item => item.severity === 'info').map(item => [item.code, item.message])).toEqual([
      [PERMISSION_RECORD.asked, '问过站长：帮手「修周报的」想改 src/report.py，站长选了“以后都允许”。'],
      [PERMISSION_RECORD.ruleAdded, '站长给帮手「修周报的」加了一条规则：改 · src/report.py → 允许。运行结束后写进这张帮手卡。']
    ]);
  });
  it('站长在帮手的确认卡上点“拒绝”：帮手收到 USER_DENIED，接着干', async () => {
    const run = start({ settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [editor({ mode: 'askBeforeEdit', rules: [] })], concurrency: 1 }, batches: [[send('d1', '修周报的')]], helper: (_name, _request, round) => editing(round), ask: async () => 'deny' });
    await run.done;
    expect(run.executed).toEqual([]);
    expect(run.helperRequests[1]!.request.messages.at(-1)).toMatchObject({ content: expect.stringContaining(PERMISSION_ERROR.userDenied) });
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '办完' });
    // 被拒绝的没有做成，不算“做过”。
    expect((await run.done).helpers![0]!.done).toEqual([]);
  });
  it('这次运行没法问：帮手要问的按拒绝处理', async () => {
    const run = start({ settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [editor({ mode: 'askBeforeEdit', rules: [] })], concurrency: 1 }, batches: [[send('d1', '修周报的')]], helper: (_name, _request, round) => editing(round) });
    await run.done;
    expect(run.executed).toEqual([]);
    expect(run.helperRequests[1]!.request.messages.at(-1)).toMatchObject({ content: expect.stringContaining('帮手「修周报的」要改 src/report.py，要先问站长，可这次运行没法问。') });
  });
  // 第十一关：没人在旁边，帮手来问也不弹卡，按拒绝。
  it('没人在旁边：帮手要问的不弹卡，按拒绝（UNATTENDED_DENIED），帮手接着干；报告里记下没人在旁边', async () => {
    const run = start({ settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [editor({ mode: 'askBeforeEdit', rules: [] })], concurrency: 1 }, batches: [[send('d1', '修周报的')]], helper: (_name, _request, round) => editing(round), ask: async () => 'once', unattended: true });
    const report = await run.done;
    expect(run.questions).toEqual([]);
    expect(run.executed).toEqual([]);
    expect(run.helperRequests[1]!.request.messages.at(-1)).toMatchObject({ content: expect.stringContaining(UNATTENDED_DENIED) });
    expect(run.helperRequests[1]!.request.messages.at(-1)).toMatchObject({ content: expect.stringContaining('被权限拒绝：帮手「修周报的」要改 src/report.py，要先问站长，没人在旁边，询问按拒绝处理。') });
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '办完' });
    expect(report.unattended).toBe(true);
  });
  it('没人在旁边被拒绝的没有做成，没办成时不写进“做过”；做成了的照写', async () => {
    const script = [wants(read('h0', 'src/report.py')), wants(edit('h1', 'src/report.py'), read('h2', 'src/fees.py'))];
    const run = start({ settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [{ ...editor({ mode: 'askBeforeEdit', rules: [] }), maxModelCalls: 2 }], concurrency: 1 }, batches: [[send('d1', '修周报的')]], helper: (_name, _request, round) => script[round]!, unattended: true });
    const report = await run.done;
    expect(run.executed.map(item => item.id)).toEqual(['h0', 'h2']);
    expect(values(run.results[0]!)).toEqual([{ 帮手: '修周报的', 状态: '没办成', 原因: '次数用完了（最多叫它 2 次）', 做过: ['read_file src/report.py', 'read_file src/fees.py'], 用了: { 叫模型: 2, 工具: 3 } }]);
    expect(report.helpers![0]!.done).toEqual(['read_file src/report.py', 'read_file src/fees.py']);
  });
  it('叫帮手时线断了：交回“没办成”，原因认得出是线断了（第十一关记未完成）', async () => {
    const run = start({ batches: [[send('d1', '读意见簿的')]], helper: () => { throw { diagnostic: { code: 'NETWORK_INTERRUPTED', source: 'network', message: '网络请求未完成。', severity: 'error', path: [], retryable: true } }; } });
    const report = await run.done;
    expect(helpersOf(report)).toEqual([['读意见簿的', 'failed', '出错：模型调用 NETWORK_INTERRUPTED']]);
    expect(runExternalFault(report)).toBe('帮手「读意见簿的」：模型服务连不上');
  });
  it('没人在旁边：帮手卡允许的照常执行', async () => {
    const run = start({ settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [editor({ mode: 'readOnly', rules: [{ kinds: ['edit'], path: 'src/report.py', effect: 'allow' }] })], concurrency: 1 }, batches: [[send('d1', '修周报的')]], helper: (_name, _request, round) => editing(round), unattended: true });
    await run.done;
    expect(run.executed.map(item => item.id)).toEqual(['h0']);
  });
  it('两个帮手同时要问：确认卡一次一张', async () => {
    const answers: ReturnType<typeof deferred<PermissionAnswer>>[] = [];
    const run = start({
      settings: { mode: 'autoEdit', rules: [] }, roster: { helpers: [editor({ mode: 'askBeforeEdit', rules: [] }), card('改账的', { keys: [PROJECT_TOOLS.editFile], permissions: { mode: 'askBeforeEdit', rules: [] } })], concurrency: 2 },
      batches: [[send('d1', '修周报的'), send('d2', '改账的')]], helper: (_name, _request, round) => editing(round),
      ask: () => { const next = deferred<PermissionAnswer>(); answers.push(next); return next.promise; }
    });
    await vi.waitFor(() => expect(run.questions).toHaveLength(1));
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(run.questions).toHaveLength(1);
    answers[0]!.resolve('once');
    await vi.waitFor(() => expect(run.questions).toHaveLength(2));
    answers[1]!.resolve('once');
    await run.done;
    expect(run.questions.map(item => item.helper).sort()).toEqual(['修周报的', '改账的']);
  });
});

describe('改程序的帮手在工作副本里改，交回时合并（细案第七节）', () => {
  const EDITOR = card('修保管费的', { keys: [PROJECT_TOOLS.readFile, PROJECT_TOOLS.editFile], permissions: { mode: 'autoEdit', rules: [] } });
  const READER = card('读意见簿的', { keys: [] });
  const MERGED: HelperCopyOutcome = { merge: 'merged', changes: [{ path: 'src/fees.py', before: 'a\n', after: 'b\n', lines: [1, 1] }], conflicts: [] };
  /** 记下运行引擎什么时候开副本、合并、丢掉。 */
  function copies(outcome: HelperCopyOutcome | Error = MERGED, open?: () => Promise<void>) {
    const log: string[] = [];
    const workspaces: HelperWorkspaces = {
      async open(agentId) { log.push(`open ${agentId.slice(0, 7)}`); await open?.(); },
      async merge(agentId) { log.push(`merge ${agentId.slice(0, 7)}`); if (outcome instanceof Error) throw outcome; return structuredClone(outcome); },
      discard(agentId) { log.push(`discard ${agentId.slice(0, 7)}`); return { merge: 'discarded', changes: structuredClone(MERGED.changes), conflicts: [] }; }
    };
    return { workspaces, log };
  }
  const roster: Roster = { helpers: [EDITOR, READER], concurrency: 2 };

  it('能用改文件工具的帮手：派活时开副本，办完合并，结果多“改了”“合并”两项', async () => {
    const { workspaces, log } = copies();
    const run = start({ roster, workspaces, batches: [[send('d1', '修保管费的', '修 src/fees.py。'), send('d2', '读意见簿的')]], helper: (name, _request, round) => name === '修保管费的' && round === 0 ? wants(edit('e1', 'src/fees.py')) : answer('修好了。') });
    const report = await run.done;
    expect(log).toEqual(['open helper-', 'merge helper-']);
    expect(values(run.results[0]!)).toEqual([
      { 帮手: '修保管费的', 状态: '办完', 交回: '修好了。', 用了: { 叫模型: 2, 工具: 1 }, 改了: ['src/fees.py'], 合并: '已合并' },
      { 帮手: '读意见簿的', 状态: '办完', 交回: '修好了。', 用了: { 叫模型: 1, 工具: 0 } }
    ]);
    const [editor, reader] = report.helpers!;
    expect(editor!.copy).toMatchObject({ merge: 'merged', changes: MERGED.changes, conflicts: [] });
    expect(editor!.copy!.mergedAt).not.toBeNull();
    expect(reader!.copy).toBeUndefined();
  });
  it('合不上：结果写冲突的文件和行，记录里一处也没合', async () => {
    const conflict: HelperCopyOutcome = { merge: 'conflict', changes: MERGED.changes, conflicts: [{ path: 'src/fees.py', lines: [15, 18], ours: 'x', theirs: 'y' }] };
    const run = start({ roster, workspaces: copies(conflict).workspaces, batches: [[send('d1', '修保管费的')]] });
    const report = await run.done;
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '办完', 改了: ['src/fees.py'], 合并: '冲突，没合并：src/fees.py 第 15–18 行两边都改了' });
    expect(report.helpers![0]!.copy!.merge).toBe('conflict');
  });
  it('没办成：副本丢掉，不合并；结果写它在副本里改过哪些文件', async () => {
    const { workspaces, log } = copies();
    const run = start({ roster: { helpers: [{ ...EDITOR, maxModelCalls: 1 }], concurrency: 1 }, workspaces, batches: [[send('d1', '修保管费的')]], helper: () => wants(edit('e1', 'src/fees.py')) });
    const report = await run.done;
    expect(log).toEqual(['open helper-', 'discard helper-']);
    expect(values(run.results[0]!)[0]).toEqual({ 帮手: '修保管费的', 状态: '没办成', 原因: '次数用完了（最多叫它 1 次）', 做过: ['edit_file src/fees.py'], 用了: { 叫模型: 1, 工具: 1 }, 改过: ['src/fees.py'] });
    expect(report.helpers![0]!.copy).toMatchObject({ merge: 'discarded', changes: MERGED.changes, mergedAt: null });
  });
  it('合并时出错：交回“没办成”，出错的是合并', async () => {
    const run = start({ roster, workspaces: copies(Object.assign(new Error('写不进去'), { code: 'PROJECT_STORAGE' })).workspaces, batches: [[send('d1', '修保管费的')]] });
    await run.done;
    expect(values(run.results[0]!)[0]).toMatchObject({ 状态: '没办成', 原因: expect.stringMatching(/^出错：合并 /) });
  });
  it('拷不出副本：派活单直接回错误，帮手不开始', async () => {
    const run = start({ roster, workspaces: copies(MERGED, () => Promise.reject(new Error('读不出来'))).workspaces, batches: [[send('d1', '修保管费的')]] });
    const report = await run.done;
    expect(values(run.results[0]!)).toEqual([{ code: 'PROJECT_STORAGE', message: '没拷出工作副本：浏览器读不出项目，帮手没开始。' }]);
    expect(run.helperRequests).toEqual([]);
    expect(report.helpers ?? []).toEqual([]);
  });
  it('停下：没交回的帮手副本丢掉，排队的也丢掉，不再合并', async () => {
    const { workspaces, log } = copies();
    const late = deferred<ModelResponse['message']>();
    const run = start({ roster: { helpers: [EDITOR], concurrency: 1 }, workspaces, batches: [[send('d1', '修保管费的'), send('d2', '修保管费的')]], helper: () => late.promise });
    await vi.waitFor(() => expect(run.helperRequests).toHaveLength(1));
    run.runtime.cancel(run.runId);
    late.resolve(answer('修好了。'));
    const report = await run.done;
    expect(report.status).toBe('cancelled');
    expect(log.filter(line => line.startsWith('merge'))).toEqual([]);
    expect(log.filter(line => line.startsWith('discard'))).toHaveLength(2);
    expect(report.helpers!.map(item => [item.status, item.copy?.merge])).toEqual([['stopped', 'discarded'], ['stopped', 'discarded']]);
  });
});
