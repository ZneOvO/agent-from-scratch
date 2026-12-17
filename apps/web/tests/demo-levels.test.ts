// 体验模式：第 1–4 关。参考方案配上回放脚本要真的能通过；准备工作区时不运行任何东西。
import { afterEach, describe, expect, it } from 'vitest';
import type { CanvasRunView } from '@agent-learning/contracts';
import { CANVAS_LEVEL_IDS, COMPOSE_LETTERS, TOOL_LETTERS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { DEMO_READY_LEVELS, prepareDemo } from '../src/demo/director';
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
        const { run } = await h.ok<{ run: CanvasRunView | null }>('/canvas/latest-attempt', { canvasVersion: '2.0.0', workspaceId, levelId, scope: { kind: 'case', taskSetVersion: '6.0.0', caseId: task.caseId } });
        expect(run?.evaluation?.outcome, `${levelId}/${task.caseId}`).toBe('success'); expect(String(run?.report?.outputs.result ?? '').length).toBeGreaterThan(0);
      }
    }
    // 每次模型请求都交给了脚本，没有一条落到“不在演示脚本里”。
    for (const request of h.requests) expect(demoScript(request), JSON.stringify(request.messages.at(-1))).toBeTruthy();
    expect((await h.ok('/canvas/workspace')).origin).toBe('test');
  }, 60_000);
  it('每一关一进来就开着，不用先跑一遍；没做过的不算通关', async () => {
    const h = demo();
    for (const levelId of CANVAS_LEVEL_IDS) expect(await h.ok(`/canvas/levels/${levelId}/tasks`), levelId).toMatchObject({ available: true, passed: false, teaching: { completedRounds: 0, readyForCases: true } });
    expect(h.requests).toHaveLength(0);
  });
  it('准备时第一关留空，第二、三关从上一关的方案开始，别的关摆好参考方案；再准备一次不动观看的人自己的改动', async () => {
    const h = demo(), options = { transport: h.transport, ...stores() };
    const { workspaceId } = await prepareDemo(options);
    expect(h.requests).toHaveLength(0); expect(options.saved).toEqual(['model']);
    expect(await options.drafts.load(workspaceId, 'connect-model')).toBeUndefined();
    for (const levelId of DEMO_READY_LEVELS) {
      const draft = await options.drafts.load(workspaceId, levelId);
      // 第二、三关停在任务 1 的那封信上；别的关停在第一道正式题上。输出上限已经检查过，模型用保存好的演示连接，打开就接上。
      if (levelId === 'compose-messages') { expect(draft?.graph).toEqual(demoGraph('connect-model')); expect(draft).toMatchObject({ caseId: null, round: 1, currentInput: COMPOSE_LETTERS.badge.text, teachingState: { guide: { task: 1 } } }); }
      else if (levelId === 'call-tools') { expect(draft?.graph).toEqual(demoGraph('compose-messages')); expect(draft).toMatchObject({ caseId: null, round: 1, currentInput: TOOL_LETTERS.mailing.text, teachingState: { guide: { task: 1 } }, tool: { confirmed: false } }); }
      else { expect(draft?.graph, levelId).toEqual(demoGraph(levelId)); expect(draft?.caseId, levelId).toBe(getCanvasTaskSet(levelId)!.cases[0]!.caseId); }
      expect(draft?.outputBudgetMigration?.state, levelId).toBe('checked'); expect(draft?.connectionSelections?.model?.preference, levelId).toEqual({ savedConnectionId: 'model', autoRestore: true });
      expect(Object.keys(draft!.editorState.positions).sort(), levelId).toEqual(draft!.graph.nodes.map(node => node.id).sort());
    }
    // 第一到第三关没有入场教学，别的关都算读过。
    for (const levelId of ['connect-model', 'compose-messages', 'call-tools']) expect(getLevelTutorial(levelId), levelId).toBeUndefined();
    for (const levelId of [...DEMO_READY_LEVELS.filter(id => id !== 'compose-messages' && id !== 'call-tools'), 'session-control']) {
      const tutorial = getLevelTutorial(levelId)!, snapshot = await options.tutorials.load({ workspaceId, origin: 'test', levelId, introRevision: tutorial.introRevision }, tutorial);
      expect(snapshot.progress.completedAt, levelId).toBeTruthy();
    }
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
