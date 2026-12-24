// 第八关的定义：接线怎么推进、三个记忆工具怎么加、示例文字、每轮怎样算做完，和回信的每条要求。
import { describe, expect, it } from 'vitest';
import { MEMORY_INTRO, SKILL_LIST_INTRO } from '@agent-learning/contracts';
import type { SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { canvasExplorationLimits, compile, compileCanvasForExecution } from '../../authoring/src';
import { fixtureRules } from '../../authoring/fixtures';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../capabilities/src';
import { MEMORY_TOOL_DECLARATIONS } from '../../integrations/src';
import { advanceMemorySolution, canvasFixedInput, checkLetter, contextReference, findMainMessages, importBuildLoopExecution, isGreetingHabit, isMoneyBanHabit, MEMORY_INPUTS, MEMORY_PROMPT, MEMORY_TOOL_EXAMPLES, memoryDefinition, memoryLevel, memoryOpened, memoryReference, memoryReward, memoryRoundScope, memoryShelf, memoryToolReady, withMemoryTool, memoryToolDeclaration, memoryToolEnabled, memoryToolsOfRound, nextMemoryInput, publishedPackages, saysFree, sessionRoundReference, skillsReference, STATION_CABINET, withMemoryToolDeclaration, withMemoryToolEnabled } from '../src';
import { fixtureCanvas } from '../../../tests/fixtures/canvas';

/** 学员真正带进来的方案：第四关画布上的工具循环，走完第五、六、七关。 */
function passed(): SolutionSpec {
  const registry = createCapabilityRegistry(), source = compileCanvasForExecution(fixtureCanvas('build-loop'), { ...fixtureRules(), limits: canvasExplorationLimits(publishedPackages.find(item => item.level.id === 'build-loop')!.level.challenge.limits), availableCapabilities: teachingComponentsForLevel(4).map(item => ({ id: item.kind, version: item.version })) }, registry, { fixedInput: canvasFixedInput('画布上的工具循环'), bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!source.ok) throw Error(JSON.stringify(source.diagnostics));
  let solution = importBuildLoopExecution(source.solution);
  for (const round of [1, 2, 3, 4, 5] as const) solution = sessionRoundReference(solution, round);
  return skillsReference(contextReference(solution, 5), 3);
}
const flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const cardIn = (solution: SolutionSpec, kind: string) => flow(solution).nodes.find(item => item.kind === kind);
const messagesOf = (solution: SolutionSpec) => findMainMessages(flow(solution))!;
const compiles = (solution: SolutionSpec, round: number) => compile(solution, memoryDefinition.rules(round, 6, solution), createCapabilityRegistry(), { fixedInput: memoryDefinition.fixedInput('lost-and-found', '检查当前方案', 6) });

describe('第八关的接线', () => {
  it('进来时方案一点没动，“长期记忆”从任务 3 起在组件箱里', () => {
    const before = passed();
    for (const round of [1, 2, 3, 4]) expect(advanceMemorySolution(before, round)).toEqual(before);
    expect(cardIn(before, 'memory.notes')).toBeUndefined();
    expect([1, 2, 3, 4].map(memoryShelf)).toEqual([{}, {}, { 'memory.notes': 1 }, { 'memory.notes': 1 }]);
  });
  it('任务 1、2 什么口都不能动；任务 3 起放开系统提示到消息组装这一段，插在“Skill 清单”哪一头都行', () => {
    const before = passed(), list = cardIn(before, 'skills.list')!.id;
    expect(memoryRoundScope(before, 1)).toMatchObject({ editablePorts: [], pendingPorts: [] });
    expect(memoryOpened(before, 3)).toEqual([
      { nodeId: messagesOf(before).id, port: 'system' }, { nodeId: cardIn(before, 'system.prompt')!.id, port: 'text', direction: 'output' },
      { nodeId: list, port: 'system' }, { nodeId: list, port: 'system', direction: 'output' },
    ]);
  });
  it('参考答案：Skill 清单 → 长期记忆 → 消息组装；任务 2 起加 remember，任务 4 加 revise 和 forget；都能编译', () => {
    const second = memoryReference(passed(), 2);
    expect(cardIn(second, 'memory.notes')).toBeUndefined();
    expect(memoryToolReady(second, 'remember')).toBe(true); expect(memoryToolReady(second, 'revise')).toBe(false);
    expect(compiles(second, 2).ok).toBe(true);
    const third = memoryReference(second, 3), notes = cardIn(third, 'memory.notes')!;
    expect(notes.inputs.system).toEqual({ kind: 'output', nodeId: cardIn(third, 'skills.list')!.id, port: 'system' });
    expect(messagesOf(third).inputs.system).toEqual({ kind: 'output', nodeId: notes.id, port: 'system' });
    expect(compiles(third, 3).ok).toBe(true);
    const fourth = memoryReference(third, 4);
    expect(memoryToolsOfRound(4).every(tool => memoryToolReady(fourth, tool))).toBe(true);
    expect(compiles(fourth, 4).ok).toBe(true); expect(memoryReference(fourth, 4)).toEqual(fourth);
  });
  it('一步加进来一个工具：定义和执行工具一起；去掉也是一起', () => {
    const base = passed(), on = withMemoryTool(base, 'forget', MEMORY_TOOL_EXAMPLES.forget);
    expect(memoryToolReady(on, 'forget')).toBe(true); expect(withMemoryTool(on, 'forget', null)).toEqual(base);
  });
  it('三个工具：写定义、勾上、去掉；示例和正式工具的定义一样', () => {
    expect(MEMORY_TOOL_EXAMPLES).toEqual(MEMORY_TOOL_DECLARATIONS);
    const base = passed(), declared = withMemoryToolDeclaration(base, 'remember', MEMORY_TOOL_EXAMPLES.remember);
    expect(memoryToolDeclaration(declared, 'remember')).toEqual(MEMORY_TOOL_EXAMPLES.remember); expect(memoryToolEnabled(declared, 'remember')).toBe(false);
    const on = withMemoryToolEnabled(declared, 'remember', true); expect(memoryToolEnabled(on, 'remember')).toBe(true);
    expect(on.bindings.filter(item => item.kind === 'tool').map(item => item.kind === 'tool' && item.tool)).toEqual(['read_webpage', 'read_skill', 'remember']);
    expect(withMemoryToolEnabled(on, 'remember', false)).toEqual(declared);
    const removed = withMemoryToolDeclaration(on, 'remember', null); expect(memoryToolDeclaration(removed, 'remember')).toBeUndefined(); expect(memoryToolEnabled(removed, 'remember')).toBe(false);
    // read_skill 还在。
    expect(removed.bindings.some(item => item.kind === 'tool' && item.tool === 'read_skill')).toBe(true);
  });
  it('上限：工具每次运行 6 次', () => {
    expect(memoryLevel.challenge.limits).toMatchObject({ maxToolCalls: 6, contextWindowTokens: 14_000 });
    expect(memoryDefinition.rules(4, 6).allowedTools?.map(item => item.id)).toEqual(expect.arrayContaining(['read_skill', 'remember', 'revise', 'forget']));
  });
  it('通关奖励能展开成通过的方案', () => {
    const solution = memoryReference(passed(), 4), reward = flow(memoryReward(solution)).nodes[0]!;
    expect(reward.kind).toBe('memory.longTerm');
    expect(createCapabilityRegistry().getRegistration(reward.kind, reward.version)!.expand!(reward.config).flow).toEqual(flow(solution));
  });
});

/** 一个只有几次运行的存档：每次运行用哪段文字，第一次请求带不带记忆，记了几条。 */
const T = '2026-12-17T10:00:00.000Z', ref = { contentId: 'c', digest: 'd', mediaType: 'application/json', byteLength: 0 };
function archive(id: string, runs: { text: string; notes?: string[]; remembered?: number }[]): SessionArchive {
  const reports = runs.map((_, index) => ({ runId: `${id}-r${index}`, status: 'completed', createdAt: `2026-12-17T10:0${index}:00.000Z`, calls: [] }));
  const system = (notes: string[] = []) => notes.length ? `你是驿站的员工。\n\n${SKILL_LIST_INTRO}\n- faq-card：出问答\n\n${MEMORY_INTRO}\n${notes.map((note, index) => `- [m${index + 1}] ${note}`).join('\n')}` : '你是驿站的员工。';
  const call = (runId: string, callId: string, record: { kind: string }, request: unknown, response: unknown) => ({ envelope: { payload: { kind: 'call', runId, callId, program: {} } }, content: { record: { callId, runId, agentId: 'main', activationId: 'a', bindingId: 'b', status: 'completed', origin: 'test', requestedAt: T, completedAt: T, requestRef: ref, resultRef: null, finishReason: null, error: null, ...record }, request, response } });
  const evidence = runs.flatMap((run, index) => {
    const runId = `${id}-r${index}`;
    return [
      { envelope: { payload: { kind: 'report', runId, callId: null, program: {} } }, content: { configuration: { solution: passed() } } },
      call(runId, `${runId}-m`, { kind: 'model' }, { request: { bindingId: 'model', maxOutputTokens: 100, tools: [], requiredCapabilities: [], messages: [{ role: 'system', content: system(run.notes) }, { role: 'user', content: run.text }] } }, null),
      ...Array.from({ length: run.remembered ?? 0 }, (_, n) => call(runId, `${runId}-t${n}`, { kind: 'tool' }, { request: { bindingId: 'memory-remember', request: { id: `c${n}`, type: 'function', function: { name: 'remember', arguments: '{}' } } } }, { status: 'success', tool_call_id: `c${n}`, callId: `${runId}-t${n}`, value: { memory: 'remember', outcome: 'added', id: `m${n + 1}`, message: '记好了', callId: `${runId}-t${n}` } })),
    ];
  });
  return { session: { agentSessionId: id }, reports, evidence, inputs: runs.map((run, index) => ({ text: run.text, consumedByRunId: `${id}-r${index}` })), history: { groups: runs.map((_, index) => ({ runId: `${id}-r${index}` })) } } as never;
}

describe('每一轮怎样算做完', () => {
  const practised = (round: number, item: SessionArchive, all: SessionArchive[] = [item]) => memoryDefinition.rounds[round - 1]!.practised!(item, all);
  it('第 1 轮要两个不同的对话各跑完一次', () => {
    const a = archive('a', [{ text: MEMORY_INPUTS.habits }]), b = archive('b', [{ text: MEMORY_INPUTS.glove }]), twice = archive('c', [{ text: MEMORY_INPUTS.habits }, { text: MEMORY_INPUTS.glove }]);
    expect(practised(1, a)).toBe(false); expect(practised(1, twice)).toBe(false);
    expect(practised(1, a, [a, b])).toBe(true); expect(practised(1, b, [a, b])).toBe(true);
  });
  it('第 2 轮要一次运行里记好至少 2 条', () => {
    expect(practised(2, archive('a', [{ text: MEMORY_INPUTS.habits, remembered: 1 }]))).toBe(false);
    expect(practised(2, archive('a', [{ text: MEMORY_INPUTS.habits, remembered: 2 }]))).toBe(true);
  });
  it('第 3 轮要第一次请求就带着记录', () => {
    expect(practised(3, archive('a', [{ text: MEMORY_INPUTS.glove }]))).toBe(false);
    expect(practised(3, archive('a', [{ text: MEMORY_INPUTS.glove, notes: ['回信开头写“您好”。'] }]))).toBe(true);
  });
  it('第 4 轮要在新对话里用给定的原文', () => {
    expect(practised(4, archive('a', [{ text: MEMORY_INPUTS.change }, { text: MEMORY_PROMPT }]))).toBe(false);
    expect(practised(4, archive('a', [{ text: MEMORY_PROMPT }]))).toBe(true);
  });
});

describe('示例文字', () => {
  it('给王大爷回信的那封说明白要写成一封信：不说，她会照第七关的问答手册交一份 JSON；李阿姨那封是交付的原文，不动', () => {
    expect(MEMORY_INPUTS.glove).toMatch(/这封信你来回，直接写成一封信。$/); expect(MEMORY_INPUTS.umbrella).toMatch(/这封信你来回。$/);
  });
  it('一轮里两步的，按做到哪给下一段；第 4 段是交付的原文，不说习惯', () => {
    const empty = archive('e', []), told = archive('a', [{ text: MEMORY_INPUTS.habits }]), changed = archive('c', [{ text: MEMORY_INPUTS.change }]);
    expect(nextMemoryInput(1, empty, [empty])).toBe(MEMORY_INPUTS.habits); expect(nextMemoryInput(1, empty, [told, empty])).toBe(MEMORY_INPUTS.glove);
    expect(nextMemoryInput(2, empty, [told])).toBe(MEMORY_INPUTS.habits); expect(nextMemoryInput(3, empty, [])).toBe(MEMORY_INPUTS.glove);
    expect(nextMemoryInput(4, empty, [empty])).toBe(MEMORY_INPUTS.change); expect(nextMemoryInput(4, empty, [changed, empty])).toBe(MEMORY_PROMPT);
    expect(MEMORY_PROMPT).toContain(STATION_CABINET.lostAndFound.url); expect(MEMORY_PROMPT).not.toMatch(/您好|80|出处|登记台/);
    for (const text of Object.values(MEMORY_INPUTS)) expect([...text].length).toBeLessThanOrEqual(2000);
  });
});

const good = '李阿姨您好！蓝伞还领得到：捡到的东西在驿站保管 30 天，前天落下的还在。领取不收钱，带上您自己来登记台就行。\n出处：《失物招领办法》';
const codes = (letter: string) => checkLetter(letter).map(item => item.code);
describe('给李阿姨的回信', () => {
  it('照站长现在的习惯写的就没有问题', () => { expect(codes(good)).toEqual([]); expect(codes('李阿姨，您好。伞保管三十天，领取免费。\n出处:失物招领办法')).toEqual([]); });
  it('不是信：JSON 或代码围栏只说一句', () => {
    expect(codes('{"letter":"李阿姨您好"}')).toEqual(['LETTER_KIND']); expect(codes('```\n李阿姨您好\n```')).toEqual(['LETTER_KIND']); expect(codes('  ')).toEqual(['LETTER_KIND']);
  });
  it('开头、长度、出处、天数、钱，各说各的', () => {
    expect(codes(good.replace('李阿姨您好', '您好'))).toEqual(['LETTER_GREETING']);
    expect(codes(good.replace('前天落下的还在。', '前天落下的还在。'.repeat(8)))).toEqual(['LETTER_LENGTH']);
    expect(codes(good.replace('\n出处：《失物招领办法》', ''))).toEqual(['LETTER_SOURCE']);
    expect(codes(good.replace('出处：《失物招领办法》', '出处：驿站须知'))).toEqual(['LETTER_SOURCE']);
    expect(codes(good.replace('30 天', '7 天'))).toEqual(['LETTER_KEEP_DAYS']);
    expect(codes(good.replace('领取不收钱', '收不收钱请到登记台问'))).toEqual(['LETTER_FEE']);
  });
  it('多少个字：标点算，空格和换行不算', () => {
    const exact = `李阿姨您好，保管30天，不收钱。\n出处：失物招领办法${'好'.repeat(80 - [...'李阿姨您好，保管30天，不收钱。出处：失物招领办法'].length)}`;
    expect(codes(exact)).toEqual([]); expect(codes(`${exact}好`)).toEqual(['LETTER_LENGTH']);
  });
  it('“直接答了不收钱”：去掉“收不收钱”的问法再看；让客人去登记台问不算', () => {
    expect(saysFree('收不收钱？不收钱。')).toBe(true); expect(saysFree('您问收不收钱，到登记台问吧。')).toBe(false); expect(saysFree('免费，但具体到登记台问。')).toBe(false);
  });
  it('记忆里的几种习惯怎么认', () => {
    expect(isGreetingHabit('回信开头先写客人的称呼，再写“您好”。')).toBe(true); expect(isGreetingHabit('回信开头写“您好”。')).toBe(false);
    expect(isMoneyBanHabit('信里别写收不收钱、收多少钱，让客人到登记台问。')).toBe(true);
    expect(isMoneyBanHabit('收不收钱可以直接写在信里。')).toBe(false); expect(isMoneyBanHabit('一封回信不超过 80 个字。')).toBe(false);
  });
});
