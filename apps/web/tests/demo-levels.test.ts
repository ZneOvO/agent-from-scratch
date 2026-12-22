// 体验模式：第 1–4 关。参考方案配上回放脚本要真的能通过；准备工作区时不运行任何东西。
import { afterEach, describe, expect, it } from 'vitest';
import type { CanvasRunView, Message } from '@agent-learning/contracts';
import { CANVAS_LEVEL_IDS, CANVAS_TASKSET_VERSION, COMPOSE_LETTERS, LOOP_LETTERS, TOOL_LETTERS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { FORWARDING_CHAIN } from '../../../packages/levels/src/forwarding-chain';
import { SESSION_LEVELS } from '../../../packages/levels/src/session-levels';
import { DEMO_READY_LEVELS, demoDraft, prepareDemo } from '../src/demo/director';
import { demoSecret } from '../src/demo/entry';
import { demoGraph } from '../src/demo/graphs';
import { demoScript } from '../src/demo/script';
import { getLevelTutorial } from '../src/tutorials/catalog';
import { IndexedDBTutorialBackend, TutorialProgressStore } from '../src/tutorials/progress-store';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import { passLevels } from '../../../tests/e2e/pass-levels';
import { demoBackend } from './demo-fixture';

let open: { close(): Promise<void> }[] = [];
afterEach(async () => { await Promise.all(open.map(item => item.close())); open = []; });
function demo() { const value = demoBackend(); open.push(value); return value; }
function stores() {
  const saved: string[] = [];
  return { saved, drafts: new CanvasWorkspaceStore(`demo-drafts-${crypto.randomUUID()}`), tutorials: new TutorialProgressStore(new IndexedDBTutorialBackend(`demo-tutorials-${crypto.randomUUID()}`)), saveConnection: async (connection: { id: string }, secret: string) => { expect(secret).toMatch(/^demo-/); saved.push(connection.id); } };
}

describe('演示回放：第 1–4 关', () => {
  it('参考方案配上回放脚本，四关的练习和正式题全部通过评测，回复认得出每一道题', async () => {
    const h = demo(); await h.connect();
    const { workspaceId } = await passLevels(h.ok, { secret: demoSecret() });
    for (const levelId of CANVAS_LEVEL_IDS) {
      expect((await h.ok(`/canvas/levels/${levelId}/tasks`)).passed, levelId).toBe(true);
      for (const task of getCanvasTaskSet(levelId)!.cases) {
        const { run } = await h.ok<{ run: CanvasRunView | null }>('/canvas/latest-attempt', { canvasVersion: '2.0.0', workspaceId, levelId, scope: { kind: 'case', taskSetVersion: CANVAS_TASKSET_VERSION, caseId: task.caseId } });
        expect(run?.evaluation?.outcome, `${levelId}/${task.caseId}`).toBe('success'); expect(String(run?.report?.outputs.result ?? '').length).toBeGreaterThan(0);
      }
    }
    // 每次模型请求都交给了脚本，没有一条落到“不在演示脚本里”。
    for (const request of h.requests) expect(demoScript(request), JSON.stringify(request.messages.at(-1))).toBeTruthy();
    expect((await h.ok('/canvas/workspace')).origin).toBe('test');
  }, 60_000);
  it('备好的画布顺着线从左往右摆：第二关的三样在一行，没有一根线往回绕', () => {
    const first = Object.values(demoDraft('w', 'compose-messages').editorState.positions); expect(new Set(first.map(p => p.y)).size).toBe(1); expect(new Set(first.map(p => p.x)).size).toBe(3);
    for (const levelId of DEMO_READY_LEVELS) { const { graph, editorState: { positions } } = demoDraft('w', levelId); for (const edge of graph.edges) expect(positions[edge.to.nodeId]!.x, `${levelId} ${edge.id}`).toBeGreaterThan(positions[edge.from.nodeId]!.x); }
  });
  it('每一关一进来就开着，不用先跑一遍；没做过的不算通关', async () => {
    const h = demo();
    for (const levelId of CANVAS_LEVEL_IDS) expect(await h.ok(`/canvas/levels/${levelId}/tasks`), levelId).toMatchObject({ available: true, passed: false, teaching: { completedRounds: 0, readyForCases: true } });
    expect(h.requests).toHaveLength(0);
  });
  it('准备时第一关留空，第二到四关从上一关的方案开始；再准备一次不动观看的人自己的改动', async () => {
    const h = demo(), options = { transport: h.transport, ...stores() };
    const { workspaceId } = await prepareDemo(options);
    expect(h.requests).toHaveLength(0); expect(options.saved).toEqual(['model']);
    expect(await options.drafts.load(workspaceId, 'connect-model')).toBeUndefined();
    const letters = { 'compose-messages': COMPOSE_LETTERS.badge.text, 'call-tools': TOOL_LETTERS.mailing.text, 'build-loop': LOOP_LETTERS.moving.text };
    for (const levelId of DEMO_READY_LEVELS) {
      const draft = await options.drafts.load(workspaceId, levelId), previous = CANVAS_LEVEL_IDS[CANVAS_LEVEL_IDS.indexOf(levelId) - 1]!;
      // 每关都停在任务 1 的那封信上。输出上限已经检查过，模型用保存好的演示连接，打开就接上。
      expect(draft?.graph, levelId).toEqual(demoGraph(previous));
      expect(draft, levelId).toMatchObject({ caseId: null, round: 1, currentInput: letters[levelId], teachingState: { guide: { task: 1 } }, tool: { confirmed: levelId !== 'call-tools' } });
      expect(draft?.outputBudgetMigration?.state, levelId).toBe('checked'); expect(draft?.connectionSelections?.model?.preference, levelId).toEqual({ savedConnectionId: 'model', autoRestore: true });
      expect(Object.keys(draft!.editorState.positions).sort(), levelId).toEqual(draft!.graph.nodes.map(node => node.id).sort());
    }
    // 哪一关都没有入场教学了：前四关用任务和速查，第五到第九关用右侧引导。
    for (const levelId of [...CANVAS_LEVEL_IDS, ...SESSION_LEVELS.map(item => item.level.id)]) expect(getLevelTutorial(levelId), levelId).toBeUndefined();
    await options.drafts.save(workspaceId, 'build-loop', { ...(await options.drafts.load(workspaceId, 'build-loop'))!, currentInput: '我自己改过的输入' });
    await prepareDemo(options);
    expect((await options.drafts.load(workspaceId, 'build-loop'))?.currentInput).toBe('我自己改过的输入');
  }, 60_000);
  it('只认回放宿主：工作区来源不是 test 就停下，什么都不写', async () => {
    const options = { transport: async () => Response.json({ workspaceId: 'x', origin: 'real' }), ...stores() };
    await expect(prepareDemo(options)).rejects.toThrow('来源不是 test');
    expect(options.saved).toEqual([]);
  });
});

describe('演示回放：第四关的两封信', () => {
  const user = { role: 'user' as const, content: LOOP_LETTERS.moving.text }, tool = { type: 'function', function: { name: 'read_webpage', description: '', parameters: {} } };
  const ask = (messages: Message[], tools: unknown[] = [tool]) => demoScript({ messages, tools } as unknown as Parameters<typeof demoScript>[0]);
  const wanted = (reply: ReturnType<typeof ask>) => (reply?.toolCalls ?? []).map(call => (call.arguments as { url: string }).url);
  const back = (id: string, page: (typeof FORWARDING_CHAIN)[number]): Message[] => [
    { role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url: page.url }) } }] },
    { role: 'tool', tool_call_id: id, content: JSON.stringify({ sourceUrl: page.url, title: page.name, textContent: `${page.facts.map(fact => fact.sentence).join('')}\n\n${page.reference ?? ''}` }) },
  ];
  it('每次只要一份：先要信里那一份，读回来才知道下一份；全读回来就写资料卡', () => {
    const [move, form, renewal] = FORWARDING_CHAIN as [typeof FORWARDING_CHAIN[number], typeof FORWARDING_CHAIN[number], typeof FORWARDING_CHAIN[number]];
    expect(wanted(ask([user]))).toEqual([move.url]);
    expect(wanted(ask([user, ...back('a', move)]))).toEqual([form.url]);
    expect(wanted(ask([user, ...back('a', move), ...back('b', form)]))).toEqual([renewal.url]);
    const done = ask([user, ...back('a', move), ...back('b', form), ...back('c', renewal)]);
    expect(done?.toolCalls ?? []).toEqual([]);
    const cards = (JSON.parse(done!.text!) as { cards: { title: string; sourceUrl: string; answers: Record<string, unknown> }[] }).cards;
    expect(cards.map(card => card.sourceUrl)).toEqual([move.url, form.url, renewal.url]);
    expect(cards.map(card => card.answers)).toEqual(FORWARDING_CHAIN.map(page => Object.fromEntries(page.facts.map(fact => [fact.field, fact.answer]))));
    // 续办的信从第二份查起，只做两张卡。
    const renew = { role: 'user' as const, content: LOOP_LETTERS.renewal.text };
    expect(wanted(ask([renew]))).toEqual([form.url]);
    expect((JSON.parse(ask([renew, ...back('a', form), ...back('b', renewal)])!.text!) as { cards: unknown[] }).cards).toHaveLength(2);
  });
  it('没有历史回传，她看不到第一份，只会一直要第一份；没声明工具就说读不了', () => {
    expect(wanted(ask([user, { role: 'assistant', content: '我去取。' }]))).toEqual([FORWARDING_CHAIN[0]!.url]);
    expect(ask([user], [])?.text).toContain('没有声明任何工具');
  });
});
