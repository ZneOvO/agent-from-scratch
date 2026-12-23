// 上下文管理在运行引擎里的规则：教学窗口、只运行组件群、怎么划分、更新之前核对什么。
import { describe, expect, it } from 'vitest';
import { estimateMessageTokens, PreparedRunSchema, SessionHistorySchema, SessionInputSchema, summaryMessage } from '@agent-learning/contracts';
import type { CompactionRecord, Message, ModelResponse, SessionContextArchive, SessionHistory, SolutionSpec, ToolRequest } from '@agent-learning/contracts';
import { compile, withCompactionOptions } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { fixturePreparedRun } from '../../contracts/fixtures';
import { sessionRoundReference } from '../../levels/src/session-control';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';
import { COMPACTION_INSTRUCTIONS, compactionDefinition, compactionReference } from '../../../tests/fixtures/session-level/compaction';
import { createRuntimeService } from '../src';
import { sessionDigest } from '../src/session';
import { MemorySessionPort } from '../testing';
import { dependencies, record } from './fixtures';

const registry = createCapabilityRegistry(), passed = sessionRoundReference(solvedBuildLoop(), 5);
/** 第四关带来的系统提示，每次都在最前面。 */
const badge: Message = { role: 'system', content: String(passed.agents[0]!.flow.nodes.find(node => node.kind === 'system.prompt')!.config.text) };
const identity = { workspaceId: 'workspace', agentSessionId: 'session', runChainId: 'chain', runLeaseFence: 1, configurationFingerprint: 'a'.repeat(64) };
const user = (content: string): Message => ({ role: 'user', content }), model = (content: string): Message => ({ role: 'assistant', content });
const call = (id: string): ToolRequest => ({ id, type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://docs.python.org/3/tutorial/introduction.html"}' } });
const empty: SessionContextArchive = { version: 0, applied: [], compactions: [], usage: null, runs: [] };
/** 每个参数是一段对话。 */
function history(...groups: Message[][]): SessionHistory {
  const items = groups.map((messages, index) => ({ ...identity, runId: 'earlier', messageGroupId: `g${index + 1}`, callId: `earlier-${index}`, kind: messages.some(message => message.role === 'tool') ? 'toolBatch' as const : 'answer' as const, messages, inputIds: messages.filter(message => message.role === 'user').map((_message, at) => `i${index}-${at}`), sourceCallIds: [], parentGroupIds: [], contentDigest: sessionDigest(messages) }));
  return SessionHistorySchema.parse({ workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, revision: items.length, groups: items, messages: items.flatMap(item => item.messages), unverifiableGroupIds: [] });
}
const initial = () => SessionInputSchema.parse({ inputId: 'task', commandId: 'command', workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, kind: 'initial', source: 'manual', text: '任务', revision: 0, sequence: 1, state: 'pending', acceptedAt: '2026-12-15T00:00:00.000Z', runId: null, consumedByRunId: null, effectiveCallId: null });
const answer = (text: string, input: number | null = null, patch: Partial<ModelResponse> = {}): Omit<ModelResponse, 'callId'> => ({ message: { role: 'assistant', content: text }, completion: 'complete', finishReason: 'stop', usage: input === null ? null : { inputTokens: input, outputTokens: 5, totalTokens: input + 5 }, ...patch });
/** group：只运行压缩组件群。不写就是带任务的普通运行。 */
async function run(options: { responses: Omit<ModelResponse, 'callId'>[]; group?: boolean; round?: number; change?: (solution: SolutionSpec) => SolutionSpec; history?: SessionHistory; context?: SessionContextArchive | null; window?: number | null }) {
  const solution = (options.change ?? (value => value))(compactionReference(passed, options.round ?? 2)), rules = compactionDefinition.rules(5, 6, solution), fixedInput = compactionDefinition.fixedInput('notice', '任务', 6);
  const compiled = compile(solution, rules, registry, { fixedInput }); if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  const { contextWindowTokens: _window, ...limits } = rules.limits, window = options.window === undefined ? 100 : options.window;
  const prepared = PreparedRunSchema.parse({ ...fixturePreparedRun, input: fixedInput, program: compiled.program, bindings: solution.bindings, contextMeasurement: 'wireMessages', limits: { ...limits, ...(window === null ? {} : { contextWindowTokens: window }) }, ...(options.group ? { groupId: 'compaction' } : {}) });
  const port = new MemorySessionPort({ identity, ...(options.group ? {} : { initial: initial() }), ...(options.history ? { history: options.history } : {}), ...(options.context === null ? {} : { context: options.context ?? empty }) });
  const requests: Message[][] = [], responses = [...options.responses], runtime = createRuntimeService();
  const started = runtime.start(prepared, dependencies({}, { sessionPort: port, capabilities: registry, tools: { origin: 'test', invokeTool: async (_binding, request) => ({ status: 'success', tool_call_id: request.request.id, callId: `tool-${request.request.id}`, value: { body: '网页' } }) },
    model: { origin: 'test', describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }), async callModel(_binding, request, context) { const callId = `m${requests.length + 1}`; requests.push(structuredClone(request.messages)); record(context, callId, 'sent'); record(context, callId, 'completed'); return { callId, ...responses.shift()! }; } } }));
  if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
  const report = await runtime.wait(started.value.runId), nodes = runtime.getExecutionEvidence(started.value.runId)!.activations.map(item => item.nodeId);
  return { port, requests, report, nodes, code: report.diagnostics.at(-1)?.code };
}
const keep = (keepRecentTokens: number, keepUserMessages = false) => (solution: SolutionSpec) => withCompactionOptions(solution, { instructions: COMPACTION_INSTRUCTIONS, keepRecentTokens, keepUserMessages });

describe('教学窗口', () => {
  it.each([[100, 'completed', undefined], [101, 'failed', 'CONTEXT_WINDOW_EXCEEDED'], [null, 'completed', undefined]] as const)('窗口 100，真实输入 %s：%s', async (input, status, code) => {
    const result = await run({ responses: [answer('回答', input)] }); expect(result.report.status).toBe(status); expect(result.code).toBe(code);
    expect(result.port.readHistory().groups).toHaveLength(status === 'completed' ? 1 : 0); expect(result.port.usages).toMatchObject([{ callId: 'm1', inputTokens: input }]);
  });
  it('工具用完以后再超：前面那一组已经存下', async () => {
    const result = await run({ responses: [answer('', 50, { finishReason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [call('t1')] } }), answer('回答', 200)] });
    expect(result.code).toBe('CONTEXT_WINDOW_EXCEEDED'); expect(result.port.readHistory().groups.map(group => group.kind)).toEqual(['toolBatch']); expect(result.port.usages.map(usage => usage.inputTokens)).toEqual([50, 200]);
  });
  it('写摘要的调用不受限，也不算上一次的用量；没开窗口的关卡什么都不记', async () => {
    const compacted = await run({ group: true, history: history([user('问'), model('答')]), change: keep(0), responses: [answer('摘要', 9999)] }); expect(compacted.report.status).toBe('completed'); expect(compacted.port.usages).toEqual([]);
    const plain = await run({ responses: [answer('回答', 9999)], window: null, context: null, round: 1 }); expect(plain.report.status).toBe('completed'); expect(plain.port.usages).toEqual([]);
  });
});
describe('服务商不报用量', () => {
  it('教学窗口按课程的估算数判，话里写明是估的；估算数照样记下', async () => {
    const long = history([user('雨'.repeat(200)), model('知道了')]), size = estimateMessageTokens([badge, ...long.messages, user('任务')]);
    const over = await run({ responses: [answer('回答')], history: long }); expect(size).toBeGreaterThan(100); expect(over.code).toBe('CONTEXT_WINDOW_EXCEEDED'); expect(over.report.diagnostics.at(-1)!.message).toContain(`按字数估，这次发给模型约 ${size} token`);
    expect(over.port.usages).toEqual([{ callId: 'm1', inputTokens: null, outputTokens: null, estimatedInputTokens: size, estimatedOutputTokens: estimateMessageTokens([model('回答')]) }]);
    const fits = await run({ responses: [answer('回答')], history: long, window: size }); expect(fits.report.status).toBe('completed');
  });
});

describe('检查用量', () => {
  const last = (inputTokens: number | null, estimatedInputTokens = 1): SessionContextArchive => ({ ...empty, usage: { runId: 'earlier', callId: 'earlier-0', compactionId: null, inputTokens, outputTokens: null, estimatedInputTokens, estimatedOutputTokens: 5, at: '2026-12-15T00:00:00.000Z' } });
  const before = () => history([user('问'), model('答')]);
  it('超过阈值、有旧内容：先写摘要再叫模型', async () => {
    const result = await run({ round: 4, history: before(), context: last(81), change: keep(0), responses: [answer('摘要', 9), answer('回答', 20)] });
    expect(result.report.status).toBe('completed'); expect(result.nodes[0]).toBe('context-check'); expect(result.nodes).toContain('compact-call'); expect(result.port.compactions).toHaveLength(1); expect(result.requests[1]!.slice(0, 2)).toEqual([badge, summaryMessage('摘要')]);
  });
  it('超过阈值、可是全都算近期内容：走“没超过”，照常叫模型，不报错', async () => {
    const result = await run({ round: 4, history: before(), context: last(81), change: keep(3000), responses: [answer('回答', 20)] });
    expect(result.report.status).toBe('completed'); expect(result.nodes).not.toContain('compact-call'); expect(result.port.compactions).toEqual([]); expect(result.requests).toHaveLength(1);
  });
  it('没超过就不整理；上一次没报用量时，按估算的“输入 + 输出”比', async () => {
    const under = await run({ round: 4, history: before(), context: last(80), change: keep(0), responses: [answer('回答', 20)] }); expect(under.nodes).not.toContain('compact-call');
    const estimated = (input: number) => run({ round: 4, history: before(), context: last(null, input), change: keep(0), responses: [answer('摘要', 9), answer('回答', 20)] });
    expect((await estimated(75)).nodes).not.toContain('compact-call'); expect((await estimated(76)).port.compactions).toHaveLength(1);
  });
});

describe('只运行压缩组件群', () => {
  it('从写摘要那一串开工、到“更新上下文”就停，后面接着什么都不管；不读输入，不存对话', async () => {
    for (const round of [2, 4]) {
      const result = await run({ group: true, round, history: history([user('问'), model('答')]), change: keep(0), responses: [answer('摘要')] });
      // 只给数据的组件在用它的组件动手前现做：写摘要和更新上下文各要一份“读取上下文”和“划分历史”。
      expect(result.nodes).toEqual(['compact-prompt', 'compact-read:compact-call', 'compact-split:compact-call', 'compact-messages', 'compact-call', 'compact-read:compact-update', 'compact-split:compact-update', 'compact-update']); expect(result.report).toMatchObject({ status: 'completed', budget: { modelCalls: 1 } });
      expect(result.port.consumptions[0]!.inputs).toEqual([]); expect(result.port.readHistory().groups).toHaveLength(1); expect(result.port.compactions).toMatchObject([{ summary: '摘要', summarizedGroupIds: ['g1'], callId: 'm1' }]);
    }
  });
  it('普通运行还是必须读到一条输入', async () => {
    const solution = compactionReference(passed, 2), rules = compactionDefinition.rules(5, 6, solution), fixedInput = compactionDefinition.fixedInput('notice', '任务', 6), compiled = compile(solution, rules, registry, { fixedInput }); if (!compiled.ok) throw Error();
    const runtime = createRuntimeService(), prepared = PreparedRunSchema.parse({ ...fixturePreparedRun, input: fixedInput, program: compiled.program, bindings: solution.bindings, limits: rules.limits });
    const started = runtime.start(prepared, dependencies({}, { sessionPort: new MemorySessionPort({ identity }), capabilities: registry })); if (!started.ok) throw Error(JSON.stringify(started.diagnostics)); expect((await runtime.wait(started.value.runId)).diagnostics.at(-1)!.code).toBe('SESSION_INPUT_CONSUMED');
    // 程序里没有这一组、或者没有会话可用，都不开始。
    expect(runtime.start({ ...prepared, groupId: 'other' }, dependencies({}, { sessionPort: new MemorySessionPort({ identity }), capabilities: registry }))).toMatchObject({ ok: false, diagnostics: [{ code: 'PROGRAM_GROUP' }] }); expect(runtime.start({ ...prepared, groupId: 'compaction' }, dependencies({}, { capabilities: registry }))).toMatchObject({ ok: false });
  });
});
describe('划分历史', () => {
  const tools = [user('读资料'), { role: 'assistant' as const, content: null, tool_calls: [call('t1'), call('t2')] }, { role: 'tool' as const, tool_call_id: 't1', content: '长'.repeat(100) }, { role: 'tool' as const, tool_call_id: 't2', content: '长'.repeat(100) }];
  const talk = (text: string) => [user(text), model('好'.repeat(10))];
  const split = async (keepRecentTokens: number, groups: Message[][], patch: { context?: SessionContextArchive; users?: boolean } = {}) => { const result = await run({ group: true, history: history(...groups), change: keep(keepRecentTokens, patch.users), responses: [answer('摘要')], ...(patch.context ? { context: patch.context } : {}) }); return { ...result, draft: result.port.compactions[0], old: result.requests[0]?.slice(0, -1) }; };
  it('从最新一段往前留，放得下才留；放不下就停，不跳过它去留更早的', async () => {
    const groups = [talk('一'), tools, talk('二二'), talk('三三')], size = (...items: Message[][]) => items.reduce((sum, item) => sum + estimateMessageTokens(item), 0);
    expect((await split(0, groups)).draft!.summarizedGroupIds).toEqual(['g1', 'g2', 'g3', 'g4']);
    expect((await split(size(groups[3]!), groups)).draft!.summarizedGroupIds).toEqual(['g1', 'g2', 'g3']); expect((await split(size(groups[3]!) - 1, groups)).draft!.summarizedGroupIds).toHaveLength(4);
    const both = await split(size(...groups.slice(1)) - 1, groups); expect(both.draft!.summarizedGroupIds).toEqual(['g1', 'g2']); expect(both.old).toEqual([...talk('一'), ...tools]);
    // 工具请求和两个结果是一段，要么都留，要么都不留。
    const all = await split(size(...groups.slice(1)), groups); expect(all.draft!.summarizedGroupIds).toEqual(['g1']); expect(all.old).toEqual(talk('一'));
  });
  it('全都放得下、或者还没有对话：没有旧内容，不调用模型', async () => { for (const groups of [[talk('一')], []]) { const result = await split(3000, groups); expect(result.code).toBe('CONTEXT_NOTHING_OLD'); expect(result.requests).toEqual([]); } });
  it('再次压缩：旧摘要算旧内容，以前留下的用户原话接着留；关掉开关就不留了', async () => {
    const before: CompactionRecord = { ...(await split(0, [talk('一')], { users: true })).draft!, trigger: 'manual', createdAt: '2026-12-15T00:00:00.000Z' }, context = { ...empty, applied: [before.compactionId], compactions: [before] }, groups = [talk('一'), talk('二')];
    const again = await split(0, groups, { context, users: true }); expect(again.old).toEqual([user('一'), summaryMessage('摘要'), ...talk('二')]); expect(again.draft).toMatchObject({ userMessages: ['一', '二'], summarizedGroupIds: ['g1', 'g2'] });
    expect((await split(0, groups, { context })).draft!.userMessages).toEqual([]);
    // 压缩以后没有新的对话，再压一次没有意义。
    expect((await split(0, [talk('一')], { context })).code).toBe('CONTEXT_NOTHING_OLD');
  });
});
describe('更新上下文之前的核对', () => {
  const wire = (id: string, port: string, from: string, output: string) => (solution: SolutionSpec) => { const next = keep(5)(solution); next.agents[0]!.flow.nodes.find(node => node.id === id)!.inputs[port] = { kind: 'output', nodeId: from, port: output }; return next; };
  const groups = history([user('旧的问题'), model('旧的回答')], [user('新'), model('新')]);
  it.each<[string, string, (solution: SolutionSpec) => SolutionSpec]>([
    ['摘要接了压缩要求', 'CONTEXT_SUMMARY_SOURCE', wire('compact-update', 'summary', 'compact-prompt', 'text')],
    // 旧内容接去了别处，所以编译时看不出来。
    ['模型没读到旧内容', 'CONTEXT_SUMMARY_SOURCE', solution => { const next = wire('compact-messages', 'history', 'compact-split', 'recent')(solution), { flow } = next.agents[0]!; flow.nodes.push({ id: 'elsewhere', kind: 'state.write', version: '1.0.0', config: { key: 'old', operation: 'set' }, inputs: { value: { kind: 'output', nodeId: 'compact-split', port: 'old' } } }); flow.edges.push({ from: 'elsewhere', exit: 'next', to: 'compact-call' }); return next; }],
    ['近期内容接成了旧内容', 'CONTEXT_SPLIT', wire('compact-update', 'recent', 'compact-split', 'old')],
    // “读取上下文”没人用就不跑，所以这里让它接在执行线上照样读一次，“划分历史”却接了别的。
    ['划分的不是现在的上下文', 'CONTEXT_SOURCE', solution => { const next = keep(5)(solution), { flow } = next.agents[0]!; flow.nodes.find(node => node.id === 'compact-split')!.inputs.context = { kind: 'constant', value: [] }; flow.edges.push({ from: 'compact-read', exit: 'next', to: 'compact-call' }); return next; }],
  ])('%s：说清楚哪条线不对，什么都不改', async (_name, code, change) => { const result = await run({ group: true, history: groups, change, responses: [answer('摘要')] }); expect(result.code).toBe(code); expect(result.report.diagnostics.at(-1)!.message).toMatch(/[一-鿿]/); expect(result.port.compactions).toEqual([]); });
  it('没写完的回复不能当摘要', async () => {
    for (const [patch, code] of [[{ finishReason: 'length' }, 'MODEL_OUTPUT_LENGTH'], [{ completion: 'incomplete', finishReason: null }, 'MODEL_RESPONSE_INCOMPLETE']] as const) { const result = await run({ group: true, history: groups, change: keep(0), responses: [answer('半截', null, patch)] }); expect(result.code).toBe(code); expect(result.port.compactions).toEqual([]); }
  });
});
