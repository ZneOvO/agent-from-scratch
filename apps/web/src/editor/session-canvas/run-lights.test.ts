// 会话运行的亮灯，用真的第五关后端跑出来的事件（模型是假的）。
import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { ObservationResponseSchema, RunEventSchema } from '@agent-learning/contracts';
import type { RunEvent } from '@agent-learning/contracts';
import { BUILD_LOOP_URLS, CONTEXT_MODEL_CALLS, contextReference, RAIN_NIGHT_INPUTS, RAIN_NIGHT_PIECES } from '../../../../../packages/levels/src';
import { sessionPage, sessionSolution, sessionWire } from '../../../../../tests/fixtures/level05/page';
import type { SessionPage } from '../../../../../tests/fixtures/level05/page';
import { playerSessionSolution } from '../../../../../tests/fixtures/level06/player';
import { sessionRuntime } from './run-lights';
import { foldSession } from './fold';

const closes: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of closes.splice(0)) await close(); });
const scope = { workspaceId: 'w', documentId: 'd', sessionId: 's', methodId: 'm' };
/** 页面拿到的记录：和会话页一样，认不出的不要。 */
async function seen(page: SessionPage, runId: string): Promise<RunEvent[]> {
  const text = await (await page.transport(`/api/v1/runs/${runId}/events?afterSeq=0`, { headers: { Accept: 'text/event-stream' } })).text();
  return text.split('\n').filter(line => line.startsWith('data:')).flatMap(line => ObservationResponseSchema.parse(JSON.parse(line.slice(5))).observation.events).flatMap(event => { const parsed = RunEventSchema.safeParse(event); return parsed.success ? [parsed.data] : []; });
}
/** 记录很长的会话：前面几次的回答都很长，这一次“载入会话”取出来的超过一条记录放得下的大小。 */
async function longSession() {
  const solution = sessionSolution(5), long = '长'.repeat(12_000), page = await sessionPage({ wire: sessionWire({ steps: [{ text: long }, { text: long }, { text: long }, { urls: [BUILD_LOOP_URLS.mailing] }, { text: '一份笔记' }] }), solution }); closes.push(() => page.close());
  await page.control.create('A', 'mailing'); const configuration = await page.configure();
  for (let n = 0; n < 3; n++) await page.runTask(configuration, `第 ${n + 1} 件`);
  const runId = await page.runTask(configuration, '整理一份笔记'), checked = await page.control.compile(page.request()); if (!checked.result.ok) throw Error('compile');
  return { solution, runId, entries: checked.result.sourceMap.entries, events: await seen(page, runId) };
}
it('跑完以后，用上的卡都写“已执行”，只给数据的也算：工具定义、载入会话、系统提示……；没走到的和没接的不写', async () => {
  const solution = sessionSolution(5), page = await sessionPage({ wire: sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.mailing] }, { text: '一份笔记' }] }), solution }); closes.push(() => page.close());
  await page.control.create('A', 'mailing'); const runId = await page.runTask(await page.configure(), '整理一份笔记'), checked = await page.control.compile(page.request()); if (!checked.result.ok) throw Error('compile');
  const events = await seen(page, runId);
  expect(events.length).toBeGreaterThan(20);
  const lights = sessionRuntime(solution, checked.result.sourceMap.entries, { scope: { workspaceId: 'w', documentId: 'd', sessionId: 's', methodId: 'm' }, runId, status: 'completed', events, source: 'history' });
  const graph = foldSession(solution), done = graph.nodes.filter(node => lights.nodes[node.id]?.state === 'completed').map(node => node.id).sort();
  // 没走到的：两张加补充的“更新”；没接的：旧的“历史消息”，它的位置换成了载入会话。
  expect(graph.nodes.map(node => node.id).filter(id => !done.includes(id)).sort()).toEqual(['past', 'round-append-answer', 'round-append-tool']); for (const id of ['definitions', 'session-load', 'system', 'compose', 'current', 'round']) expect(done).toContain(id);
  const lit = graph.edges.filter(edge => lights.controlEdges.includes(edge.id)).map(edge => `${edge.from.nodeId}.${edge.from.port}`); expect(lit).toEqual(expect.arrayContaining(['tool.next', 'predicate.true', 'predicate.false', 'session-read-tool.empty', 'session-next.empty'])); expect(lit).not.toContain('session-read-tool.take'); expect(lit).not.toContain('session-next.task');
}, 20_000);
it('线接错了才断的：引擎记成“中断”，停在哪一张，那张照样是“执行失败”；自己点停止的不算', () => {
  const solution = sessionSolution(2), broken = { code: 'SESSION_GROUP_INVALID', message: '没收到工具结果', source: 'protocol' as const, severity: 'error' as const, path: [], retryable: false, nodeId: 'session-save-tool' };
  const run = (status: 'interrupted' | 'cancelled') => sessionRuntime(solution, [], { scope: { workspaceId: 'w', documentId: 'd', sessionId: 's', methodId: 'm' }, runId: 'r', status, events: [], diagnostics: [broken] }).nodes['session-save-tool']?.state;
  expect(run('interrupted')).toBe('failed'); expect(run('cancelled')).not.toBe('failed');
});
it('会话记录很长，一条记录放不下了，灯照样亮：跑完都写“已执行”，执行线也认得出，跑着的时候轮到谁亮谁', async () => {
  const { solution, runId, entries, events } = await longSession();
  expect(events.map(event => event.seq)).toEqual(events.map((_, index) => index + 1)); expect(JSON.stringify(events)).toContain('contentRef');
  const at = (part: readonly RunEvent[], status: 'running' | 'completed') => sessionRuntime(solution, entries, { scope, runId, status, events: part });
  const ended = at(events, 'completed'); expect(ended.continuity).toBe('continuous'); expect(Object.values(ended.nodes).map(node => node.state)).not.toContain('unknown');
  for (const id of ['session-load', 'compose', 'history', 'call', 'tool']) expect(ended.nodes[id]?.state, id).toBe('completed');
  const lit = foldSession(solution).edges.filter(edge => ended.controlEdges.includes(edge.id)).map(edge => `${edge.from.nodeId}.${edge.from.port}`); expect(lit).toEqual(expect.arrayContaining(['history.next', 'call.next', 'tool.next', 'predicate.true', 'predicate.false']));
  // 她正在说第二段：前面的都做完了，她那张亮着，还没轮到的不写字。
  const calls = events.flatMap((event, index) => event.type === 'node.started' && event.nodeId === 'call' ? [index] : []), now = at(events.slice(0, calls[1]! + 1), 'running');
  expect(now.nodes.call?.state).toBe('running'); expect(now.nodes['session-load']?.state).toBe('completed'); expect(now.nodes['session-next']).toBeUndefined();
  // “现在有几条”照样数得出：她的工具请求、取回来的资料，加完是两条；第二圈开始，循环历史收走，又是零条。
  const counts = events.map((_, index) => at(events.slice(0, index + 1), 'running').roundCount); expect(Math.max(...counts)).toBe(2); expect(now.roundCount).toBe(0);
}, 20_000);
it('真的少了一条记录，照旧老实写“观察待确认”', async () => {
  const { solution, runId, entries, events } = await longSession(), missing = events.filter(event => event.seq !== 5);
  const lights = sessionRuntime(solution, entries, { scope, runId, status: 'running', events: missing });
  expect(lights.continuity).toBe('gap'); expect(lights.nodes['session-next']?.state).toBe('unknown');
}, 20_000);
it('第六关一次读十三份，记录最长：灯照样亮，读到一半压缩过，“超过”那条路和写摘要的几张都看得到走过', async () => {
  const solution = contextReference(playerSessionSolution(), 4), read = (index: number, input: number) => ({ urls: [RAIN_NIGHT_PIECES[index - 1]!.url], usage: { input, output: 40 } }), pieces = (first: number, last: number, input: number) => Array.from({ length: last - first + 1 }, (_, at) => read(first + at, input + at * 1300));
  const page = await sessionPage({ wire: sessionWire({ steps: [...pieces(1, 8, 700), { text: '摘要', usage: { input: 11_000, output: 300 } }, ...pieces(9, 13, 2000), { text: '都读完了', usage: { input: 8500, output: 300 } }] }), levelId: 'context-management', solution }); closes.push(() => page.close());
  await page.control.create('暴雨夜', 'rain-night'); const runId = await page.runTask(await page.configure(solution, { maxModelCalls: CONTEXT_MODEL_CALLS.default }), RAIN_NIGHT_INPUTS.reread); expect(page.run()!.status).toBe('completed');
  const checked = await page.control.compile(page.request()); if (!checked.result.ok) throw Error('compile');
  const events = await seen(page, runId), lights = sessionRuntime(solution, checked.result.sourceMap.entries, { scope, runId, status: 'completed', events, source: 'history' });
  expect(events.length).toBeGreaterThan(300); expect(lights.continuity).toBe('continuous'); expect(Object.values(lights.nodes).map(node => node.state)).not.toContain('unknown');
  for (const id of ['context-check', 'compact-split', 'compact-call', 'compact-update', 'history', 'call', 'tool']) expect(lights.nodes[id]?.state, id).toBe('completed');
  const lit = foldSession(solution).edges.filter(edge => lights.controlEdges.includes(edge.id)).map(edge => `${edge.from.nodeId}.${edge.from.port}`);
  expect(lit).toEqual(expect.arrayContaining(['context-check.under', 'context-check.over', 'compact-split.next', 'compact-call.next', 'compact-update.next']));
}, 60_000);
