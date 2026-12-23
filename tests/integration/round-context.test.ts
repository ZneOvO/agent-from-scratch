// 新的“本轮新增上下文”和“更新本轮上下文”：真的编译、真的跑，模型是假的。
// 对着细案 docs/plans/learner-experience/session-canvas-spec.md：第二节那七种补充情形，第三节和第六节的接法。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { carriedLoop, sessionSteps } from '../../packages/levels/src';
import type { SessionStep } from '../../packages/levels/src';
import { compileRoundCanvas, compileRoundSession, faults, playCanvas, playSession, rewire, roundLoopCanvas, roundSessionSolution, stepsUpTo } from '../fixtures/round/loop';
import type { Reply, Rewire } from '../fixtures/round/loop';
import { canvasEdge, canvasNode } from '../fixtures/canvas';

/** 后一次发的，都是前一次的原样，后面接上新的。没有重的。 */
function expectGrowing(requests: readonly string[][]) {
  requests.slice(1).forEach((request, at) => expect(request.slice(0, requests[at]!.length)).toEqual(requests[at]));
  for (const request of requests) expect(new Set(request).size, request.join(' / ')).toBe(request.length);
}
/** 每次比上一次多了什么。 */
const added = (requests: readonly string[][]) => requests.slice(1).map((request, at) => request.slice(requests[at]!.length));

describe('补充怎么递给她（细案第二节）', () => {
  const TOOLS: Reply = { tools: ['a'] };
  it('没有补充：只多她的请求和资料', async () => {
    const heard = await playSession(roundSessionSolution(4), { replies: [TOOLS, { text: '答一' }] });
    expect(heard.report.status).toBe('completed'); expectGrowing(heard.requests);
    expect(added(heard.requests)).toEqual([['她要用工具 a', '资料 a']]);
    expect(heard.saved).toEqual([['客人：任务', '她要用工具 a', '资料 a'], ['她：答一']]);
  });
  it('取资料那圈有补充：排在资料后面。一次要两份资料，顺序照她提的', async () => {
    const heard = await playSession(roundSessionSolution(4), { replies: [{ tools: ['a', 'b'] }, { text: '答一' }], supplements: { 1: ['补一'] } });
    expect(heard.report.status).toBe('completed'); expectGrowing(heard.requests);
    expect(added(heard.requests)).toEqual([['她要用工具 a、b', '资料 a', '资料 b', '客人：补一']]);
    expect(heard.inputs).toEqual({ 任务: 'consumed@call-1', 补一: 'consumed@call-2' });
    expect(heard.saved).toEqual([['客人：任务', '她要用工具 a、b', '资料 a', '资料 b'], ['客人：补一', '她：答一']]);
  });
  it('回信写好以后有补充：先别寄，她的回信和补充一起接上，再转一圈', async () => {
    const heard = await playSession(roundSessionSolution(4), { replies: [TOOLS, { text: '答一' }, { text: '答二' }], supplements: { 2: ['补二'] } });
    expect(heard.report.status).toBe('completed'); expect(heard.report.outputs.result).toBe('答二'); expectGrowing(heard.requests);
    expect(added(heard.requests)).toEqual([['她要用工具 a', '资料 a'], ['她：答一', '客人：补二']]);
    expect(heard.saved).toEqual([['客人：任务', '她要用工具 a', '资料 a'], ['她：答一'], ['客人：补二', '她：答二']]);
  });
  it('补充以后又有补充：每圈各接各的，一次补两句也按先后排', async () => {
    const heard = await playSession(roundSessionSolution(4), { replies: [TOOLS, { text: '答一' }, { text: '答二' }, { text: '答三' }], supplements: { 1: ['补一'], 2: ['补二', '补三'], 3: ['补四'] } });
    expect(heard.report.status).toBe('completed'); expectGrowing(heard.requests);
    expect(added(heard.requests)).toEqual([['她要用工具 a', '资料 a', '客人：补一'], ['她：答一', '客人：补二', '客人：补三'], ['她：答二', '客人：补四']]);
    expect(heard.inputs).toMatchObject({ 补一: 'consumed@call-2', 补二: 'consumed@call-3', 补三: 'consumed@call-3', 补四: 'consumed@call-4' });
  });
  it('补充以后她又去取资料', async () => {
    const heard = await playSession(roundSessionSolution(4), { replies: [{ text: '答一' }, { tools: ['c'] }, { text: '答二' }], supplements: { 1: ['补一'] } });
    expect(heard.report.status).toBe('completed'); expectGrowing(heard.requests);
    expect(added(heard.requests)).toEqual([['她：答一', '客人：补一'], ['她要用工具 c', '资料 c']]);
  });
  it('补充以后接着下一任务：补充都递完了，才看到排着的那件', async () => {
    const heard = await playSession(roundSessionSolution(5), { replies: [TOOLS, { text: '答一' }, { text: '答二' }], supplements: { 1: ['补一'], 2: ['补二'] }, followUp: '自测卷' });
    expect(heard.report.status).toBe('completed'); expectGrowing(heard.requests);
    expect(added(heard.requests)).toEqual([['她要用工具 a', '资料 a', '客人：补一'], ['她：答一', '客人：补二']]);
    expect(heard.checked).toEqual(['自测卷']); expect(heard.inputs['自测卷']).toBe('pending');
  });
  it('没有补充，直接接着下一任务', async () => {
    const heard = await playSession(roundSessionSolution(5), { replies: [{ text: '答一' }], followUp: '自测卷' });
    expect(heard.report.status).toBe('completed'); expect(heard.requests).toHaveLength(1); expect(heard.checked).toEqual(['自测卷']);
  });
  it('客人两次补了一模一样的话：各算各的，不当成加了两遍', async () => {
    const heard = await playSession(roundSessionSolution(4), { replies: [TOOLS, { text: '答一' }, { text: '答二' }], supplements: { 1: ['快一点'], 2: ['快一点'] } });
    expect(faults(heard.report)).toEqual([]);
    expect(added(heard.requests)).toEqual([['她要用工具 a', '资料 a', '客人：快一点'], ['她：答一', '客人：快一点']]);
  });
});

describe('第四关的一圈，和接错了会怎样（细案第三节）', () => {
  const chain: Reply[] = [{ tools: ['a'] }, { tools: ['b'] }, { tools: ['c'] }, { text: '收好了' }];
  const without = (graph = roundLoopCanvas(), ...ids: string[]) => ({ ...graph, nodes: graph.nodes.filter(node => !ids.includes(node.id)), edges: graph.edges.filter(edge => !ids.includes(edge.from.nodeId) && !ids.includes(edge.to.nodeId)) });
  const wired = (graph: ReturnType<typeof roundLoopCanvas>, ...edges: ReturnType<typeof canvasEdge>[]) => ({ ...graph, edges: [...graph.edges.filter(edge => !edges.some(item => item.kind === 'control' && edge.kind === 'control' && item.from.nodeId === edge.from.nodeId && item.from.port === edge.from.port)), ...edges] });
  const line = (from: string, exit: string, to: string, port = 'enter') => canvasEdge(`${from}.${exit}`, from, exit, to, port, 'control');

  it('接对了：每圈收走就清空，顺着查三份再回信，不重不丢', async () => {
    const heard = await playCanvas(roundLoopCanvas(), chain);
    expect(heard.report.status).toBe('completed'); expect(heard.report.outputs.result).toBe('收好了'); expectGrowing(heard.requests);
    expect(added(heard.requests)).toEqual([['她要用工具 a', '资料 a'], ['她要用工具 b', '资料 b'], ['她要用工具 c', '资料 c']]);
  });
  it('她的话没加进去：停在收工具结果的那张上', async () => {
    const heard = await playCanvas(wired(without(undefined, 'said'), line('call', 'next', 'predicate')), chain);
    expect(faults(heard.report)).toEqual(['ROUND_ORDER@got']); expect(heard.requests).toHaveLength(1);
    expect(heard.report.diagnostics.at(-1)!.message).toContain('LLM Call 后面少一张');
  });
  it('工具结果没加进去：停在第 2 次叫她之前', async () => {
    const heard = await playCanvas(wired(without(undefined, 'got'), line('tool', 'next', 'history', 'repeat')), chain);
    expect(faults(heard.report)).toEqual(['ROUND_RESULTS_MISSING@call']); expect(heard.requests).toHaveLength(1);
    expect(heard.report.diagnostics.at(-1)!.message).toContain('Tool Use 后面少一张');
  });
  it('两张都没放：每圈发的都一样，次数用完', async () => {
    const heard = await playCanvas(wired(without(undefined, 'said', 'got'), line('call', 'next', 'predicate'), line('tool', 'next', 'history', 'repeat')), [chain[0]!, chain[0]!, chain[0]!, chain[0]!].map((reply, at) => ({ ...reply, tools: [`a${at}`] })));
    expect(heard.report.status).toBe('failed'); expect(new Set(heard.requests.map(request => request.join())).size).toBe(1);
  });
  it('先加工具结果，再加她的话：和第一条一样停下', async () => {
    const heard = await playCanvas(wired(roundLoopCanvas(), line('call', 'next', 'predicate'), line('got', 'next', 'said'), line('said', 'next', 'history', 'repeat')), chain);
    expect(faults(heard.report)).toEqual(['ROUND_ORDER@got']);
  });
  it.each([['她的话', 'call', 'response', 'said', 'predicate', 'enter'], ['工具结果', 'tool', 'results', 'got', 'history', 'repeat']] as const)('%s加了两遍：停在多出来的那张上', async (_name, from, port, after, to, into) => {
    const graph = roundLoopCanvas();
    const heard = await playCanvas(wired({ ...graph, nodes: [...graph.nodes, canvasNode('twice', 'round.append')] }, canvasEdge('twice-in', from, port, 'twice', 'content'), line(after, 'next', 'twice'), line('twice', 'next', to, into)), chain);
    expect(faults(heard.report)).toEqual(['ROUND_DUPLICATE@twice']);
  });
  it('她的话放在“有请求”那条路上：第四关跑得通', async () => {
    const heard = await playCanvas(wired(roundLoopCanvas(), line('call', 'next', 'predicate'), line('predicate', 'true', 'said'), line('said', 'next', 'tool')), chain);
    expect(heard.report.status).toBe('completed'); expectGrowing(heard.requests);
  });
  it('本轮新增上下文没接循环历史、没放、放了两张：都编译不过', () => {
    const codes = (graph: ReturnType<typeof roundLoopCanvas>) => { const result = compileRoundCanvas(graph); return result.ok ? [] : result.diagnostics.map(item => `${item.code}@${item.nodeId ?? ''}`); };
    const graph = roundLoopCanvas();
    expect(codes({ ...graph, edges: graph.edges.filter(edge => edge.id !== 'append-history') })).toEqual(['MISSING_INPUT@history']);
    expect(codes(without(undefined, 'round'))).toEqual(expect.arrayContaining(['ROUND_CONTEXT@said', 'ROUND_CONTEXT@got']));
    expect(codes({ ...graph, nodes: [...graph.nodes, canvasNode('round-2', 'round.context')] })).toContain('ROUND_CONTEXT@round-2');
  });
});

describe('第五关怎么算接对（细案第六节）', () => {
  const AGAIN = 'history/update', SAVE_TOOL = 'session-save-tool', SAVE_ANSWER = 'session-save-answer', READ_TOOL = 'session-read-tool', READ_ANSWER = 'session-read-answer', PUT_TOOL = 'round-append-tool', PUT_ANSWER = 'round-append-answer', NEXT = 'session-next', OUT = 'output';
  /** 这一轮为止该做到的几步里，没做到的。 */
  const missing = (solution: SolutionSpec, round: number): SessionStep[] => { const done = sessionSteps(solution.agents[0]!.flow); return stepsUpTo(round).filter(step => !done[step]); };
  const change = (round: number, edit: (wires: Rewire) => void) => rewire(roundSessionSolution(round), edit);
  /** 取一次资料再回信。任务 4 起，两处都有补充；任务 5 还排着一件。 */
  const play = (solution: SolutionSpec, round: number) => playSession(solution, { replies: [{ tools: ['a'] }, { text: '答一' }, { text: '答二' }], ...(round >= 4 ? { supplements: { 1: ['补一'], 2: ['补二'] } } : {}), ...(round === 5 ? { followUp: '自测卷' } : {}) });
  const refused = (solution: SolutionSpec) => { const { compiled } = compileRoundSession(solution); return compiled.ok ? [] : [...new Set(compiled.diagnostics.map(item => `${item.code}@${item.nodeId}`))]; };

  it.each([2, 3, 4, 5])('任务 %i 照参考接：每一步都打勾，跑得完', async round => {
    const solution = roundSessionSolution(round);
    expect(missing(solution, round)).toEqual([]); expect(carriedLoop(solution.agents[0]!.flow)).toBe(true);
    expect((await play(solution, round)).report.status).toBe('completed');
  });

  it('任务 2：先更新再记、先记再更新，一样好，都打勾', async () => {
    const solution = change(2, ({ to }) => { to('tool', 'next', SAVE_TOOL); to(SAVE_TOOL, 'next', 'got'); to('got', 'next', AGAIN); });
    expect(missing(solution, 2)).toEqual([]);
    expect((await play(solution, 2)).saved).toEqual((await play(roundSessionSolution(2), 2)).saved);
  });
  it('任务 2：回信那张也接了工具结果，查不过，不打勾；取资料那一步不受牵连', () => {
    const solution = change(2, ({ input }) => input(SAVE_ANSWER, 'results', { nodeId: 'tool', port: 'results' }));
    expect(refused(solution)).toEqual([`INPUT_NOT_AVAILABLE@${SAVE_ANSWER}`]); expect(missing(solution, 2)).toEqual(['save-answer']);
  });
  it('任务 2：取完资料那张没接工具结果，跑一半断了，第 2 步不打勾', async () => {
    const solution = change(2, ({ input }) => input(SAVE_TOOL, 'results', null)), heard = await play(solution, 2);
    expect(missing(solution, 2)).toEqual(['save-tool']); expect(heard.report.status).not.toBe('completed'); expect(faults(heard.report)).toEqual([`SESSION_GROUP_INVALID@${SAVE_TOOL}`]);
  });
  it('任务 2：只记了回信，跑完了，资料没记下', async () => {
    const solution = change(2, ({ to, drop }) => { to('got', 'next', AGAIN); drop(SAVE_TOOL); }), heard = await play(solution, 2);
    expect(missing(solution, 2)).toEqual(['save-tool']); expect(heard.report.status).toBe('completed'); expect(heard.saved).toEqual([['客人：任务', '她：答一']]);
  });
  it('任务 2：只拿一张，两条路都接它，查不过，两步都不打勾', () => {
    const solution = change(2, ({ to, drop }) => { to('predicate', 'false', SAVE_TOOL); drop(SAVE_ANSWER); });
    expect(refused(solution)).toContain(`INPUT_NOT_AVAILABLE@${SAVE_TOOL}`); expect(missing(solution, 2)).toEqual(['save-tool', 'save-answer']);
  });
  it('任务 2：多拿一张没接的当没放；同一处记两遍只记一次', async () => {
    const idle = change(2, ({ copy }) => copy(SAVE_ANSWER, 'spare', {})), twice = change(2, ({ copy, to }) => { copy(SAVE_TOOL, 'spare'); to(SAVE_TOOL, 'next', 'spare'); to('spare', 'next', AGAIN); });
    const expected = (await play(roundSessionSolution(2), 2)).saved;
    for (const solution of [idle, twice]) { expect(missing(solution, 2)).toEqual([]); expect((await play(solution, 2)).saved).toEqual(expected); }
  });
  it('任务 2：接了一半的不当没放，照样报哪里没接', () => {
    expect(refused(change(2, ({ copy }) => copy(SAVE_ANSWER, 'spare')))).toEqual(['EXIT_COVERAGE@spare']);
  });

  it('任务 4：只接了一处，只打那一步；另一处的补充没递到', async () => {
    const tool = change(4, ({ to, drop }) => { drop(READ_ANSWER, PUT_ANSWER); to(SAVE_ANSWER, 'next', OUT); }), answer = change(4, ({ to, drop }) => { drop(READ_TOOL, PUT_TOOL); to(SAVE_TOOL, 'next', AGAIN); });
    expect(missing(tool, 4)).toEqual(['take-answer']); expect(missing(answer, 4)).toEqual(['take-tool']);
    expect((await play(tool, 4)).inputs).toMatchObject({ 补一: 'consumed@call-2', 补二: 'paused' });
    // 取完资料那处没看，补一就等到回信以后，和补二一起递。
    expect(added((await play(answer, 4)).requests).at(-1)).toEqual(['她：答一', '客人：补一', '客人：补二']);
  });
  it.each([['取完资料', READ_TOOL, PUT_TOOL, 'take-tool', '补一'], ['回信', READ_ANSWER, PUT_ANSWER, 'take-answer', '补二']] as const)('任务 4：%s那处有补充没更新就转回去，她没看到，那一步不打勾', async (_name, read, put, step, text) => {
    const solution = change(4, ({ to, drop }) => { drop(put); to(read, 'take', AGAIN); }), heard = await play(solution, 4);
    expect(missing(solution, 4)).toEqual([step]); expect(heard.report.status).toBe('completed');
    expect(heard.inputs[text]).toBe('consumed'); expect(heard.requests.flat()).not.toContain(`客人：${text}`);
  });
  it('任务 4：有没有补充都走“更新”，空的就不加，照样打勾', async () => {
    const solution = change(4, ({ to }) => to(READ_TOOL, 'empty', PUT_TOOL));
    expect(missing(solution, 4)).toEqual([]);
    expect((await play(solution, 4)).requests).toEqual((await play(roundSessionSolution(4), 4)).requests);
    expect((await playSession(solution, { replies: [{ tools: ['a'] }, { text: '答一' }] })).requests[1]).toEqual(['客人：任务', '她要用工具 a', '资料 a']);
  });
  it('任务 4：取完资料，先看补充再记，一样好', async () => {
    const solution = change(4, ({ to }) => { to('got', 'next', READ_TOOL); to(READ_TOOL, 'empty', SAVE_TOOL); to(PUT_TOOL, 'next', SAVE_TOOL); to(SAVE_TOOL, 'next', AGAIN); }), heard = await play(solution, 4);
    expect(missing(solution, 4)).toEqual([]); expect(heard.report.status).toBe('completed');
    expect(heard.requests).toEqual((await play(roundSessionSolution(4), 4)).requests); expect(heard.saved).toEqual((await play(roundSessionSolution(4), 4)).saved);
  });
  it('任务 4：没有补充才记回信，那封回信没记下，任务 2 那一步退回没打勾', async () => {
    const solution = change(4, ({ to }) => { to('predicate', 'false', READ_ANSWER); to(READ_ANSWER, 'empty', SAVE_ANSWER); to(SAVE_ANSWER, 'next', OUT); }), heard = await play(solution, 4);
    expect(missing(solution, 4)).toEqual(['save-answer']); expect(heard.saved.flat()).not.toContain('她：答一'); expect(heard.requests.at(-1)).toContain('客人：补二');
  });
  it.each([
    ['两个出口接反', ({ to, drop }: Rewire) => { drop(PUT_ANSWER); to(READ_ANSWER, 'empty', AGAIN); to(READ_ANSWER, 'take', OUT); }],
    ['都寄出去', ({ to }: Rewire) => to(PUT_ANSWER, 'next', OUT)],
    ['更新完接到“进入”', ({ to }: Rewire) => to(PUT_ANSWER, 'next', 'history/init')],
  ])('任务 4：%s，补充读走了她没看到，第 3 步不打勾', async (_name, edit) => {
    const solution = change(4, edit), heard = await play(solution, 4);
    expect(missing(solution, 4)).toContain('take-answer'); expect(missing(solution, 4)).not.toContain('take-tool');
    expect(heard.inputs['补二']).toBe('consumed'); expect(heard.requests.flat()).not.toContain('客人：补二');
  });
  it('任务 4：两处共用一张“更新”，查不过，两步都不打勾', () => {
    const solution = change(4, ({ to, drop }) => { drop(PUT_ANSWER); to(READ_ANSWER, 'take', PUT_TOOL); });
    expect(refused(solution)).toEqual([`INPUT_NOT_AVAILABLE@${PUT_TOOL}`]); expect(missing(solution, 4)).toEqual(['take-tool', 'take-answer']);
  });
  it('任务 4：同一句补充加两遍，查得过，停在多出来的那张上', async () => {
    const solution = change(4, ({ copy, to }) => { copy(PUT_TOOL, 'twice'); to(PUT_TOOL, 'next', 'twice'); to('twice', 'next', AGAIN); }), heard = await play(solution, 4);
    expect(refused(solution)).toEqual([]); expect(missing(solution, 4)).toEqual([]); expect(faults(heard.report)).toEqual(['ROUND_DUPLICATE@twice']);
  });

  it('任务 5：“有下一任务”接回循环历史，多打一次电话就断，不打勾', async () => {
    const solution = change(5, ({ to }) => to(NEXT, 'task', AGAIN)), heard = await play(solution, 5);
    expect(missing(solution, 5)).toEqual(['next']); expect(heard.report.status).not.toBe('completed'); expect(heard.requests).toHaveLength(4);
  });
  it('任务 5：先看下一任务再看补充，有补充就断，不打勾', async () => {
    const solution = change(5, ({ to }) => { to(SAVE_ANSWER, 'next', NEXT); to(NEXT, 'task', READ_ANSWER); to(NEXT, 'empty', READ_ANSWER); to(READ_ANSWER, 'empty', OUT); }), heard = await play(solution, 5);
    expect(missing(solution, 5)).toEqual(['next']); expect(faults(heard.report)).toEqual([`SESSION_PENDING_SUPPLEMENTS@${NEXT}`]);
  });
});
