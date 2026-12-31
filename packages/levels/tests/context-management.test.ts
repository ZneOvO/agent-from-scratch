// 第六关的定义：接线怎么推进、留哪些线给学习者、示例文字、公告的每条要求。
import { describe, expect, it } from 'vitest';
import type { SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { automaticThreshold, compactionOptions, compile } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { advanceContextSolution, checkRainNotice, COMPACTION_INSTRUCTIONS, COMPACTION_TRIALS, contextManagementDefinition, contextReference, contextReward, contextReached, contextRoundScope, contextShelf, CONTEXT_MODEL_CALLS, CONTEXT_TOOL_CALLS, findSessionLoop, isContextCard, isRereadLetter, keptRequirements, nextRainInput, nextToReread, parseRainNotice, RAIN_NIGHT_ANSWERS, RAIN_NIGHT_INPUTS, RAIN_NIGHT_PIECES, RAIN_NIGHT_TIMELINE, RAIN_NOTICE_PROMPT, sessionRoundReference, TEACHING_WINDOW_TOKENS } from '../src';
import type { RainNotice } from '../src';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';
import { playerSessionSolution } from '../../../tests/fixtures/level06/player';

const passed = (): SolutionSpec => sessionRoundReference(solvedBuildLoop(), 5), flow = (solution: SolutionSpec) => solution.agents[0]!.flow;

describe('第六关的接线', () => {
  const ownInputs = (solution: SolutionSpec) => flow(solution).nodes.filter(node => isContextCard(flow(solution), node)).map(node => node.id);
  it('进任务不往画布上放东西；参考方案接上写摘要的那一串，主流程一根线都不动', () => {
    expect(advanceContextSolution(passed(), 2)).toEqual(passed()); expect(advanceContextSolution(contextReference(passed(), 2), 4)).toEqual(contextReference(passed(), 2));
    const solution = contextReference(passed(), 2);
    const own = (item: SolutionSpec) => ({ nodes: flow(item).nodes.filter(node => !node.id.startsWith('compact-')), edges: flow(item).edges.filter(edge => !edge.from.startsWith('compact-')) });
    expect(own(solution)).toEqual(own(passed())); expect(flow(solution).nodes).toHaveLength(flow(passed()).nodes.length + 3);
    expect(flow(solution).edges.filter(edge => edge.from.startsWith('compact-'))).toEqual([{ from: 'compact-split', exit: 'next', to: 'compact-call' }, { from: 'compact-call', exit: 'next', to: 'compact-update' }]);
  });
  it('组件箱：任务 1 是空的，任务 2 起有写摘要的三张，任务 4 起多了检查用量；不放“更新本轮上下文”', () => {
    expect(contextShelf(1)).toEqual({}); expect(contextShelf(3)).toEqual({ 'context.split': 1, 'llm.call': 3, 'context.update': 1 }); expect(contextShelf(5)).toEqual({ ...contextShelf(3), 'context.check': 2 });
  });
  it('方案接到了第几个任务，看接出来的效果', () => {
    expect([passed(), contextReference(passed(), 2), contextReference(passed(), 4)].map(contextReached)).toEqual([1, 3, 5]);
    const half = contextReference(passed(), 4); flow(half).edges = flow(half).edges.filter(edge => edge.exit !== 'over'); expect(contextReached(half)).toBe(3);
  });
  it('能改哪些口：任务 1 一根都不能改；后来执行线都能接，数据线只有自己拿的那几张能接，带来的不动', () => {
    const solution = contextReference(passed(), 4), scope = contextRoundScope(solution, 4);
    expect(ownInputs(solution)).toEqual(expect.arrayContaining(['compact-split', 'compact-call', 'compact-update', 'context-check'])); expect(ownInputs(solution)).toHaveLength(4);
    const editable = (item: typeof scope) => [...new Set(item.editablePorts.filter(port => port.kind === 'input').map(port => port.nodeId))];
    expect(editable(scope).sort()).toEqual(['compact-call', 'compact-update']); expect(contextRoundScope(solution, 1).editablePorts).toEqual([]);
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
      if (round === 2) { expect(flow(start).nodes.find(node => node.kind === 'messages.build')!.inputs.history).toEqual({ kind: 'output', nodeId: load, port: 'history' }); }
      solution = contextManagementDefinition.reference(start, round);
      expect(compile(solution, contextManagementDefinition.rules(round, CONTEXT_MODEL_CALLS.default, solution), createCapabilityRegistry(), { fixedInput: contextManagementDefinition.fixedInput('rain-night', '检查当前方案', CONTEXT_MODEL_CALLS.default) }).ok, `第 ${round} 轮`).toBe(true);
    }
  });
  const edges = (solution: SolutionSpec) => flow(solution).edges.map(edge => `${edge.from}.${edge.exit}->${edge.to}`);
  const compiles = (solution: SolutionSpec) => compile(solution, contextManagementDefinition.rules(4, CONTEXT_MODEL_CALLS.default, solution), createCapabilityRegistry(), { fixedInput: contextManagementDefinition.fixedInput('rain-night', '检查当前方案', CONTEXT_MODEL_CALLS.default) });
  it('任务 4，玩家的形状：“检查用量”接在叫模型之前，超过了走写摘要的那一串再转回去；起点不变，能编译', () => {
    const second = contextReference(playerSessionSolution(), 2), entry = flow(second).entryNodeId, done = contextReference(second, 4), loop = findSessionLoop(flow(second))!;
    expect(flow(done).entryNodeId).toBe(entry); expect(compiles(done).ok).toBe(true);
    expect(edges(done)).toEqual(expect.arrayContaining([`${loop.reader}.next->context-check`, `context-check.under->${loop.call}`, 'context-check.over->compact-split', `compact-update.next->${loop.again}`])); expect(edges(done)).not.toContain(`${loop.reader}.next->${loop.call}`);
    expect(automaticThreshold(done)).toBe(80);
  });
  it('起点误设成“检查用量”：编译不过，报的是页面有中文说法的那几种', () => {
    const wrong = contextReference(passed(), 4); flow(wrong).entryNodeId = 'context-check';
    const result = compiles(wrong); expect(result.ok).toBe(false); if (!result.ok) for (const item of result.diagnostics) expect(['INPUT_NOT_AVAILABLE', 'STATE_NOT_AVAILABLE', 'UNREACHABLE_NODE', 'IRREDUCIBLE_LOOP']).toContain(item.code);
  });
  it('起点误设成“检查用量”，参考方案把它改回循环里', () => {
    const old = contextReference(playerSessionSolution(), 3), start = flow(old).entryNodeId; flow(old).nodes.push({ ...structuredClone(flow(contextReference(playerSessionSolution(), 4)).nodes.find(node => node.id === 'context-check')!) });
    flow(old).edges.push({ from: 'context-check', exit: 'under', to: start }, { from: 'context-check', exit: 'over', to: 'compact-split' }, { from: 'compact-update', exit: 'next', to: start }); flow(old).entryNodeId = 'context-check';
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
    const solution = contextReference(passed(), 2); flow(solution).nodes.find(node => node.id === 'compact-split')!.config = { keepRecentTokens: 1200, keepUserMessages: true, instructions: '只留要求。' };
    expect(compactionOptions(advanceContextSolution(solution, 4))).toEqual({ keepRecentTokens: 1200, keepUserMessages: true, instructions: '只留要求。' });
  });
  it('通关奖励能展开成通过的方案', () => {
    const solution = contextReference(passed(), 4), reward = flow(contextReward(solution)).nodes[0]!;
    expect(createCapabilityRegistry().getRegistration(reward.kind, reward.version)!.expand!(reward.config).flow).toEqual(flow(solution));
  });
});

describe('示例文字', () => {
  it('都不超过 2000 字；最后一条只说格式，不说要求的值', () => {
    for (const text of Object.values(RAIN_NIGHT_INPUTS)) expect([...text].length).toBeLessThanOrEqual(2000);
    expect(RAIN_NIGHT_INPUTS.deliver).toContain('source（每条只填一份资料的名称）');
    for (const value of ['5 天', '六条', '6 条', '阿桂', '普通客人', '站长', '山脚', '02:35']) expect(RAIN_NOTICE_PROMPT, value).not.toContain(value);
    expect(contextManagementDefinition.rounds.map(round => contextManagementDefinition.inputs(round.round, 'rain-night').initial).filter(Boolean)).toHaveLength(4);
  });
  it('要求清单不把答案说出来：哪条线最先断，没写到就说“摘要里没写”，别的照旧说“丢了”', () => {
    const rows = keptRequirements([{ role: 'assistant', content: '昨晚暴雨断线。' }]); expect(rows.map(item => item.label).join()).not.toContain('山脚');
    expect(rows.at(-1)).toEqual({ label: '最先断的是哪条线', kept: false, gone: '，摘要里没写' }); expect(rows.slice(0, 5).every(item => item.gone === undefined)).toBe(true);
  });
  it('要求清单：用户原话里有五条，一句话的摘要留不住；还有资料没读时多一条“下一份资料的地址”', () => {
    const said = [RAIN_NIGHT_INPUTS.readFirst, RAIN_NIGHT_INPUTS.rules, RAIN_NIGHT_INPUTS.change].map(content => ({ role: 'user' as const, content }));
    expect(keptRequirements(said)).toHaveLength(6); expect(keptRequirements(said).filter(item => !item.kept).map(item => item.label)).toEqual(['最先断的是哪条线']);
    expect(keptRequirements([{ role: 'assistant', content: '昨晚暴雨断线，正在准备一份公告。' }]).every(item => !item.kept)).toBe(true); expect(COMPACTION_TRIALS).toHaveLength(2);
    const next = RAIN_NIGHT_PIECES[9]!, last = (messages: Parameters<typeof keptRequirements>[0], piece: typeof next | null) => keptRequirements(messages, piece).at(-1)!;
    expect(keptRequirements(said, next)).toHaveLength(7); expect(last(said, next)).toEqual({ label: '下一份资料的地址', kept: false });
    expect(last([{ role: 'assistant', content: `读到第 9 份，下一份 ${next.url}` }], next).kept).toBe(true);
    // 都读完了：这一条不用留地址，算留住。
    expect(last(said, null).kept).toBe(true);
  });
  it('设置 2 留近期内容 1,600，设置 1 不留；默认的压缩要求里写着要记下一份的地址', () => {
    expect(COMPACTION_TRIALS.map(trial => trial.options.keepRecentTokens)).toEqual([0, 1600]); expect(COMPACTION_INSTRUCTIONS).toContain('下一份的标题和地址');
  });
});

describe('任务 4 重读的信', () => {
  type Run = { text: string; read?: number[]; summary?: string };
  /** 照先后拼一个会话：每次用哪封信、读到哪几份；summary 是现在还在用的摘要里写的话。 */
  const archive = (runs: Run[], summary = ''): SessionArchive => ({
    inputs: runs.map((run, index) => ({ inputId: `input-${index}`, consumedByRunId: `run-${index}`, text: run.text })),
    history: { groups: runs.map((run, index) => ({ messageGroupId: `group-${index}`, runId: `run-${index}`, messages: [{ role: 'user', content: run.text }, ...(run.read ?? []).map(at => ({ role: 'tool', tool_call_id: `t${index}-${at}`, content: JSON.stringify({ sourceUrl: RAIN_NIGHT_PIECES[at - 1]!.url }) }))] })) },
    context: { compactions: [{ compactionId: 'c1', trigger: 'trial', summarizedGroupIds: ['group-0'], summary, userMessages: [] }], applied: ['c1'] }, reports: [],
  }) as unknown as SessionArchive;
  const { reread } = RAIN_NIGHT_INPUTS, all = Array.from({ length: 13 }, (_, index) => index + 1), read = (from: number, to: number) => all.slice(from - 1, to), url = (index: number) => RAIN_NIGHT_PIECES[index - 1]!.url;
  const before: Run = { text: RAIN_NIGHT_INPUTS.readOn, read: read(1, 9) };
  it('照真的模型试过的那封：前面读过的不算，从第一份重新读；半路压缩过就从下一份接着读', () => {
    expect(reread).toBe(`我要核对原文。前面读过的这次不算，请从第一份《值班日志（一）》 ${url(1)} 起，把十三份资料重新读一遍，一次只读一份，一直读到最后一份（最后一份末尾会写明）。半路压缩过的话，摘要里写着这次重读到哪一份，就从下一份接着读，不用从头再来。读完告诉我哪条线路最先断、几点断的，三条线路几点全部恢复。资料对不上时，以线路记录为准。500 字以内。`);
  });
  it('还没重读过，就从第一份起：以前读过几份、摘要里写没写第一份的地址、十三份是不是都读过，都一样', () => {
    for (const summary of ['', `第一份 ${url(1)}`, '十三份都读完了']) for (const runs of [[before], [{ ...before, read: all }], [{ text: '随便说说' }]]) expect(nextRainInput(4, archive(runs, summary)), summary).toBe(reread);
  });
  it('读到一半停了，写明从哪一份接着读，不再说从第一份起；停几次都跟着走', () => {
    const once = archive([before, { text: reread, read: read(1, 5) }], `第一份 ${url(1)}，第六份 ${url(6)}`), letter = nextRainInput(4, once);
    expect(nextToReread(once)!.index).toBe(6); expect(letter).toContain(`从第 6 份《${RAIN_NIGHT_PIECES[5]!.title}》 ${url(6)} 接着读`);
    expect(letter).not.toContain('从第一份'); expect(letter).not.toContain(url(1)); expect(letter).toContain('半路压缩过的话'); expect(letter).toContain('读完告诉我哪条线路最先断');
    expect([reread, letter, RAIN_NIGHT_INPUTS.readAgain, RAIN_NIGHT_INPUTS.readOn].map(isRereadLetter)).toEqual([true, true, false, false]);
    expect(nextRainInput(4, archive([before, { text: reread, read: read(1, 5) }, { text: letter, read: read(6, 9) }]))).toContain('从第 10 份');
    // 一份都没读就停了：还是从第一份起。
    expect(nextRainInput(4, archive([before, { text: reread }]))).toBe(reread);
  });
  it('十三份都重读过还要再来一遍（没到阈值、最后那句没说完）：还是这封，从第一份起；再读到一半，照这一遍的算', () => {
    const idle = archive([before, { text: reread, read: all }]);
    expect(nextToReread(idle)).toBeUndefined(); expect(nextRainInput(4, idle)).toBe(reread);
    expect(nextRainInput(4, archive([before, { text: reread, read: all }, { text: reread, read: read(1, 3) }]))).toContain('从第 4 份');
  });
});

describe('公告的要求', () => {
  const good = (): RainNotice => ({ formatVersion: '1.0.0', title: '昨晚暴雨，信晚到了', audience: '普通客人', ...RAIN_NIGHT_ANSWERS, compensationDays: 5, signature: 'AI 驿站站长', timeline: [0, 1, 3, 7, 8, 11].map(index => { const { time, event, source } = RAIN_NIGHT_TIMELINE[index]!; return { time, event, source }; }) });
  const codes = (notice: RainNotice) => checkRainNotice(notice, JSON.stringify(notice)).map(item => item.code);
  it('符合全部要求就没有问题；过了半夜的时间排在后面是对的', () => { expect(codes(good())).toEqual([]); expect(codes({ ...good(), signature: 'AI驿站站长' })).toEqual([]); });
  it('署名不对时，说清是任务 1 说过的，不写“第 1 轮”', () => { const wrong = { ...good(), signature: '驿站' }; expect(checkRainNotice(wrong, JSON.stringify(wrong))[0]!.message).toBe('署名不对，任务 1 说过要写“AI 驿站站长”。'); });
  it('出处写资料的标题也对：读到的标题本来就带“（二）”，带不带、加不加书名号都认；没有的那一份不认', () => {
    const from = (source: string) => codes({ ...good(), timeline: good().timeline.map((item, index) => index ? item : { ...item, source }) });
    for (const source of [...RAIN_NIGHT_PIECES.map(piece => piece.title), '线路记录', '《线路记录（二）》', '线路记录(二)']) expect(from(source), source).toEqual([]);
    for (const source of ['线路记录（九）', '线路记录（二）和值班日志', '记录（二）']) expect(from(source), source).toEqual(['NOTICE_SOURCE']);
  });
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
