// 第六关的定义：接线怎么推进、留哪些线给学习者、示例文字、公告的每条要求。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { automaticThreshold, compactionOptions, compile } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { advanceContextSolution, checkRainNotice, COMPACTION_INSTRUCTIONS, COMPACTION_TRIALS, contextManagementDefinition, contextReference, contextReward, contextRoundScope, CONTEXT_MODEL_CALLS, CONTEXT_TOOL_CALLS, keptRequirements, parseRainNotice, pendingCheckWires, RAIN_NIGHT_ANSWERS, RAIN_NIGHT_INPUTS, RAIN_NIGHT_PIECES, RAIN_NIGHT_TIMELINE, RAIN_NOTICE_PROMPT, sessionRoundReference, TEACHING_WINDOW_TOKENS } from '../src';
import type { RainNotice } from '../src';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';
import { playerSessionSolution } from '../../../tests/fixtures/level06/player';

const passed = (): SolutionSpec => sessionRoundReference(solvedBuildLoop(), 5), flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const pending = (solution: SolutionSpec, round: number) => contextRoundScope(solution, round).pendingPorts.map(port => `${port.nodeId}.${port.port}`);

describe('第六关的接线', () => {
  it('第 2 轮：组件群里只接好“写摘要 → 更新上下文”这一条执行线，其余只给数据；留 6 条数据线和主流程的历史；历史先还接着“载入会话”', () => {
    const solution = advanceContextSolution(passed(), 2);
    expect(pending(solution, 2).filter(port => port.startsWith('compact-'))).toEqual(['compact-split.context', 'compact-messages.history', 'compact-messages.currentInput', 'compact-call.messages', 'compact-update.summary', 'compact-update.recent']);
    expect(pending(solution, 2)).toHaveLength(7); expect(flow(solution).edges.filter(edge => edge.from.startsWith('compact-')).map(edge => edge.to)).toEqual(['compact-update']);
    const history = flow(solution).nodes.filter(node => node.kind === 'messages.build' && node.id !== 'compact-messages').map(node => node.inputs.history); expect(history).toEqual([{ kind: 'output', nodeId: 'session-load', port: 'history' }]);
    expect(pending(contextReference(solution, 2), 2)).toEqual([]);
  });
  it('第五关的卡是学习者自己拿的，编号不固定：照样进得了第六关，每一轮都接得上；拿出来没接的不带过来', () => {
    // 换成画布上那种随机编号，再多留一张没接的。
    const mine = passed(), names = new Map(flow(mine).nodes.filter(node => node.id.startsWith('session-') || /^round-append-/.test(node.id)).map((node, index) => [node.id, `${node.kind.replace('.', '-')}-${index}f3a`])), name = (id: string) => names.get(id) ?? id;
    for (const node of flow(mine).nodes) { node.id = name(node.id); for (const ref of Object.values(node.inputs)) if (ref.kind === 'output') ref.nodeId = name(ref.nodeId); }
    for (const edge of flow(mine).edges) { edge.from = name(edge.from); edge.to = name(edge.to); }
    flow(mine).nodes.push({ id: 'session-save-idle', kind: 'session.save', version: '1.0.0', config: {}, inputs: {} });
    const load = name('session-load'); expect(load).not.toBe('session-load');
    let solution = contextManagementDefinition.inherits.start(mine); expect(flow(solution).nodes.map(node => node.id)).not.toContain('session-save-idle');
    for (const round of [1, 2, 3, 4, 5]) {
      const start = contextManagementDefinition.advance(solution, round);
      if (round === 2) { expect(flow(start).nodes.find(node => node.kind === 'messages.build' && node.id !== 'compact-messages')!.inputs.history).toEqual({ kind: 'output', nodeId: load, port: 'history' }); expect(contextRoundScope(start, 2).focusNodeIds).toContain(load); }
      solution = contextManagementDefinition.reference(start, round);
      expect(compile(solution, contextManagementDefinition.rules(round, CONTEXT_MODEL_CALLS.default, solution), createCapabilityRegistry(), { fixedInput: contextManagementDefinition.fixedInput('rain-night', '检查当前方案', CONTEXT_MODEL_CALLS.default) }).ok, `第 ${round} 轮`).toBe(true);
    }
  });
  const edges = (solution: SolutionSpec) => flow(solution).edges.map(edge => `${edge.from}.${edge.exit}->${edge.to}`);
  const compiles = (solution: SolutionSpec) => compile(solution, contextManagementDefinition.rules(4, CONTEXT_MODEL_CALLS.default, solution), createCapabilityRegistry(), { fixedInput: contextManagementDefinition.fixedInput('rain-night', '检查当前方案', CONTEXT_MODEL_CALLS.default) });
  it('第 4 轮，玩家的形状（一处叫模型）：“检查用量”接在叫模型之前，留 4 条执行线，起点不变；接好能编译', () => {
    const second = contextReference(playerSessionSolution(), 2), fourth = advanceContextSolution(second, 4), entry = flow(second).entryNodeId;
    expect(pending(fourth, 4)).toEqual(['history.next', 'context-check.under', 'context-check.over', 'compact-update.next']); expect(flow(fourth).entryNodeId).toBe(entry); expect(pendingCheckWires(fourth)).toHaveLength(4);
    // 放上去的只有组件：原来的线一根没动，没接好之前编译不过。
    expect(edges(fourth)).toEqual(edges(second)); expect(compiles(fourth).ok).toBe(false);
    const done = contextReference(fourth, 4); expect(pending(done, 4)).toEqual([]); expect(flow(done).entryNodeId).toBe(entry); expect(compiles(done).ok).toBe(true);
    expect(edges(done)).toEqual(expect.arrayContaining(['history.next->context-check', 'context-check.under->call', 'context-check.over->compact-call', `compact-update.next->${entry}`])); expect(edges(done)).not.toContain('history.next->call');
    expect(automaticThreshold(done)).toBe(80);
  });
  it('第 4 轮，多摆了一个 LLM Call：每处叫模型的前面各有一个“检查用量”，都通到同一个压缩组件群', () => {
    // 回信之前再叫她一次，把话改顺。
    const twice = passed(), main = flow(twice).nodes.find(node => node.id === 'call')!; flow(twice).nodes.push({ ...structuredClone(main), id: 'polish' });
    flow(twice).edges = flow(twice).edges.map(edge => edge.from === 'predicate' && edge.exit === 'false' ? { ...edge, to: 'polish' } : edge); flow(twice).edges.push({ from: 'polish', exit: 'next', to: 'session-save-answer' });
    const second = contextReference(twice, 2), fourth = advanceContextSolution(second, 4), done = contextReference(fourth, 4);
    expect(pending(fourth, 4).sort()).toEqual(['compact-update.next', 'context-check-2.over', 'context-check-2.under', 'context-check.over', 'context-check.under', 'history.next', 'predicate.false']);
    expect(flow(done).entryNodeId).toBe('history/init'); expect(pending(done, 4)).toEqual([]); expect(compiles(done).ok).toBe(true);
    expect(edges(done)).toEqual(expect.arrayContaining(['history.next->context-check', 'context-check.under->call', 'predicate.false->context-check-2', 'context-check-2.under->polish', 'context-check.over->compact-call', 'context-check-2.over->compact-call', 'compact-update.next->history/init']));
    expect(advanceContextSolution(second, 3)).toEqual(second); expect(contextRoundScope(passed(), 1).editablePorts).toEqual([]);
  });
  it('起点误设成“检查用量”：编译不过，报的是页面有中文说法的那几种', () => {
    const wrong = contextReference(passed(), 4); flow(wrong).entryNodeId = 'context-check';
    const result = compiles(wrong); expect(result.ok).toBe(false); if (!result.ok) for (const item of result.diagnostics) expect(['INPUT_NOT_AVAILABLE', 'STATE_NOT_AVAILABLE']).toContain(item.code);
  });
  it('旧存档：第 4 轮起点是“检查用量”的方案，参考方案把它改回循环里', () => {
    const old = contextReference(playerSessionSolution(), 3), start = flow(old).entryNodeId; flow(old).nodes.push({ ...structuredClone(flow(contextReference(playerSessionSolution(), 4)).nodes.find(node => node.id === 'context-check')!) });
    flow(old).edges.push({ from: 'context-check', exit: 'under', to: start }, { from: 'context-check', exit: 'over', to: 'compact-call' }, { from: 'compact-update', exit: 'next', to: start }); flow(old).entryNodeId = 'context-check';
    const done = contextReference(old, 4); expect(flow(done).entryNodeId).toBe(start); expect(compiles(done).ok).toBe(true); expect(edges(done)).toContain('context-check.under->call');
  });
  it('上限只管第六关：窗口 12,000，一趟工具 16 次，叫模型 2–30 次、默认 20', () => {
    const rules = contextManagementDefinition.rules(4, CONTEXT_MODEL_CALLS.default, contextReference(passed(), 4));
    expect(TEACHING_WINDOW_TOKENS).toBe(12_000); expect(CONTEXT_TOOL_CALLS).toBe(16); expect(CONTEXT_MODEL_CALLS).toEqual({ minimum: 2, maximum: 30, default: 20 });
    expect(rules.limits).toMatchObject({ maxToolCalls: 16, maxModelCalls: 20, contextWindowTokens: 12_000 });
  });
  it('写摘要沿用主流程的模型连接，不给工具；默认设置就是细案里的', () => {
    const solution = contextReference(passed(), 2), main = flow(passed()).nodes.find(node => node.kind === 'llm.call')!, call = flow(solution).nodes.find(node => node.id === 'compact-call')!;
    expect(call.config).toMatchObject({ bindingId: main.config.bindingId, maxOutputTokens: main.config.maxOutputTokens, tools: [] });
    expect(compactionOptions(solution)).toEqual({ instructions: COMPACTION_INSTRUCTIONS, keepRecentTokens: 1600, keepUserMessages: false });
  });
  it('学习者改过的设置，进下一轮还在', () => {
    const solution = contextReference(passed(), 2); flow(solution).nodes.find(node => node.id === 'compact-split')!.config = { keepRecentTokens: 1200, keepUserMessages: true };
    expect(compactionOptions(advanceContextSolution(solution, 4))).toMatchObject({ keepRecentTokens: 1200, keepUserMessages: true });
  });
  it('通关奖励能展开成通过的方案', () => {
    const solution = contextReference(passed(), 4), reward = flow(contextReward(solution)).nodes[0]!;
    expect(createCapabilityRegistry().getRegistration(reward.kind, reward.version)!.expand!(reward.config).flow).toEqual(flow(solution));
  });
});

describe('示例文字', () => {
  it('都不超过 2000 字；最后一条只说格式，不说要求的值', () => {
    for (const text of Object.values(RAIN_NIGHT_INPUTS)) expect([...text].length).toBeLessThanOrEqual(2000);
    for (const value of ['5 天', '六条', '6 条', '阿桂', '普通客人', '站长', '山脚', '02:35']) expect(RAIN_NOTICE_PROMPT, value).not.toContain(value);
    expect(contextManagementDefinition.rounds.map(round => contextManagementDefinition.inputs(round.round, 'rain-night').initial).filter(Boolean)).toHaveLength(4);
  });
  it('要求清单：用户原话里有五条，一句话的摘要留不住；还有资料没读时多一条“下一份资料的地址”', () => {
    const said = [RAIN_NIGHT_INPUTS.readFirst, RAIN_NIGHT_INPUTS.rules, RAIN_NIGHT_INPUTS.change].map(content => ({ role: 'user' as const, content }));
    expect(keptRequirements(said)).toHaveLength(6); expect(keptRequirements(said).filter(item => !item.kept).map(item => item.label)).toEqual(['最先断的是山脚线']);
    expect(keptRequirements([{ role: 'assistant', content: '昨晚暴雨断线，正在准备一份公告。' }]).every(item => !item.kept)).toBe(true); expect(COMPACTION_TRIALS).toHaveLength(2);
    const next = RAIN_NIGHT_PIECES[9]!, last = (messages: Parameters<typeof keptRequirements>[0], piece: typeof next | null) => keptRequirements(messages, piece).at(-1)!;
    expect(keptRequirements(said, next)).toHaveLength(7); expect(last(said, next)).toEqual({ label: '下一份资料的地址', kept: false });
    expect(last([{ role: 'assistant', content: `读到第 9 份，下一份 ${next.url}` }], next).kept).toBe(true);
    // 都读完了：这一条不用留地址，算留住。
    expect(last(said, null).kept).toBe(true);
  });
  it('乙留近期内容 1,600，甲不留；默认的压缩要求里写着要记下一份的地址', () => {
    expect(COMPACTION_TRIALS.map(trial => trial.options.keepRecentTokens)).toEqual([0, 1600]); expect(COMPACTION_INSTRUCTIONS).toContain('下一份的标题和地址');
  });
});

describe('公告的要求', () => {
  const good = (): RainNotice => ({ formatVersion: '1.0.0', title: '昨晚暴雨，信晚到了', audience: '普通客人', ...RAIN_NIGHT_ANSWERS, compensationDays: 5, signature: 'AI 驿站站长', timeline: [0, 1, 3, 7, 8, 11].map(index => { const { time, event, source } = RAIN_NIGHT_TIMELINE[index]!; return { time, event, source }; }) });
  const codes = (notice: RainNotice) => checkRainNotice(notice, JSON.stringify(notice)).map(item => item.code);
  it('符合全部要求就没有问题；过了半夜的时间排在后面是对的', () => { expect(codes(good())).toEqual([]); expect(codes({ ...good(), signature: 'AI驿站站长' })).toEqual([]); });
  it.each<[string, (notice: RainNotice) => void, string]>([
    ['不是写给客人', notice => { notice.audience = '技术人员'; }, 'NOTICE_AUDIENCE'],
    ['署名不对', notice => { notice.signature = '值班员工'; }, 'NOTICE_SIGNATURE'],
    ['只有 5 条', notice => { notice.timeline.pop(); }, 'NOTICE_TIMELINE_COUNT'],
    ['时间是编的', notice => { notice.timeline[0]!.time = '21:41'; }, 'NOTICE_TIME'],
    ['出处不是资料名', notice => { notice.timeline[0]!.source = '听说'; }, 'NOTICE_SOURCE'],
    ['先后不对', notice => { notice.timeline.reverse(); }, 'NOTICE_TIMELINE_ORDER'],
    ['同一个时间写两条', notice => { notice.timeline[1] = { ...notice.timeline[0]! }; }, 'NOTICE_TIMELINE_ORDER'],
    ['补偿还是旧的', notice => { notice.compensationDays = 3; }, 'NOTICE_COMPENSATION'],
    ['出现了阿桂', notice => { notice.timeline[2]!.event = '阿桂来信报告'; }, 'NOTICE_ANONYMOUS'],
    ['照日志写成码头线', notice => { notice.firstBrokenLine = '码头线'; }, 'NOTICE_FIRST_LINE'],
    ['把信寄完当成线路恢复', notice => { notice.allRecoveredAt = '05:30'; }, 'NOTICE_RECOVERED'],
  ])('%s：指出是哪一条', (_name, change, code) => { const notice = good(); change(notice); expect(codes(notice)).toEqual([code]); });
  it('格式：代码围栏、多余字段、缺字段都说清楚', () => {
    const text = JSON.stringify(good()), first = (output: string) => { const result = parseRainNotice(output); return result.ok ? null : result.diagnostics[0]!; };
    expect(first(text)).toBeNull(); expect(first('```json\n' + text + '\n```')?.code).toBe('NOTICE_JSON');
    expect(first(JSON.stringify({ ...good(), note: '多的' }))?.message).toContain('note'); const { title: _title, ...rest } = good(); expect(first(JSON.stringify(rest))?.message).toContain('title');
  });
});
