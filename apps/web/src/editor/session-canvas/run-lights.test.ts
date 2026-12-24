// 会话运行的亮灯，用真的第五关后端跑出来的事件（模型是假的）。
import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { ObservationResponseSchema, RunEventSchema } from '@agent-learning/contracts';
import type { RunEvent } from '@agent-learning/contracts';
import { BUILD_LOOP_URLS } from '../../../../../packages/levels/src';
import { sessionPage, sessionSolution, sessionWire } from '../../../../../tests/fixtures/level05/page';
import { sessionRuntime } from './run-lights';
import { foldSession } from './fold';

const closes: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of closes.splice(0)) await close(); });
it('跑完以后，用上的卡都写“已执行”，只给数据的也算：工具定义、载入会话、系统提示……；没走到的和没接的不写', async () => {
  const solution = sessionSolution(5), page = await sessionPage({ wire: sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.mailing] }, { text: '一份笔记' }] }), solution }); closes.push(() => page.close());
  await page.control.create('A', 'mailing'); const runId = await page.runTask(await page.configure(), '整理一份笔记'), checked = await page.control.compile(page.request()); if (!checked.result.ok) throw Error('compile');
  const events: RunEvent[] = [];
  for (const line of (await (await page.transport(`/api/v1/runs/${runId}/events?afterSeq=0`, { headers: { Accept: 'text/event-stream' } })).text()).split('\n')) { if (!line.startsWith('data:')) continue; const seen = ObservationResponseSchema.parse(JSON.parse(line.slice(5))); for (const event of seen.observation.events) { const parsed = RunEventSchema.safeParse(event); if (parsed.success) events.push(parsed.data); } }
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
