// 体验模式：第 1–4 关的演示回放，从头到尾各走一遍。
// 模型的回复来自手写脚本；预检、运行、读网页、判分都是正式代码。
import { afterEach, describe, expect, it } from 'vitest';
import type { CanvasRunView } from '@agent-learning/contracts';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { DEMO_SEED_RUNS, seedDemo } from '../src/demo/director';
import { demoGraph } from '../src/demo/graphs';
import { demoScript } from '../src/demo/script';
import { getLevelTutorial } from '../src/tutorials/catalog';
import { IndexedDBTutorialBackend, TutorialProgressStore } from '../src/tutorials/progress-store';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import { demoBackend } from './demo-fixture';

let open: { close(): Promise<void> }[] = [];
afterEach(async () => { await Promise.all(open.map(item => item.close())); open = []; });
function demo() { const value = demoBackend(); open.push(value); return value; }

describe('演示回放：第 1–4 关', () => {
  it('参考方案配上回放脚本，四关的练习和正式题全部通过评测', async () => {
    const h = demo(), progress: number[] = [];
    const seeded = await seedDemo({ transport: h.transport, onProgress: done => progress.push(done) });
    expect(seeded.runs).toBe(DEMO_SEED_RUNS);
    expect(progress.at(-1)).toBe(DEMO_SEED_RUNS);
    for (const levelId of CANVAS_LEVEL_IDS) {
      const catalog = await h.ok(`/canvas/levels/${levelId}/tasks`);
      expect(catalog.available, levelId).toBe(true);
      expect(catalog.teaching.readyForCases, levelId).toBe(true);
      const passed = await h.ok(`/canvas/levels/${levelId}/last-passed`);
      expect(passed.completion, levelId).toBeTruthy();
    }
    expect((await h.ok('/canvas/workspace')).origin).toBe('test');
  }, 60_000);
  it('每道正式题的回放结果都是这道题要的答案，而且是分成很多段流出来的', async () => {
    const h = demo();
    await seedDemo({ transport: h.transport });
    const { workspaceId } = await h.ok('/canvas/workspace');
    for (const levelId of CANVAS_LEVEL_IDS) for (const task of getCanvasTaskSet(levelId)!.cases) {
      const scope = { canvasVersion: '2.0.0', workspaceId, levelId, scope: { kind: 'case', taskSetVersion: '4.0.0', caseId: task.caseId } };
      const latest = await h.ok<{ run: CanvasRunView | null }>('/canvas/latest-attempt', scope);
      expect(latest.run?.status, `${levelId}/${task.caseId}`).toBe('completed');
      expect(latest.run?.evaluation?.outcome, `${levelId}/${task.caseId}`).toBe('success');
      expect(String(latest.run?.report?.outputs.result ?? '').length, `${levelId}/${task.caseId}`).toBeGreaterThan(0);
    }
    // 每次模型请求都交给了脚本；脚本认得出的才算数，没有一条落到"不在演示脚本里"。
    expect(h.requests.length).toBeGreaterThanOrEqual(DEMO_SEED_RUNS);
    for (const request of h.requests) expect(demoScript(request), JSON.stringify(request.messages.at(-1))).toBeTruthy();
  }, 60_000);
  it('再准备一次不会重跑，草稿和教学进度只在第一次摆好，之后保留观看的人自己的改动', async () => {
    const h = demo();
    const drafts = new CanvasWorkspaceStore(`demo-drafts-${crypto.randomUUID()}`), tutorials = new TutorialProgressStore(new IndexedDBTutorialBackend(`demo-tutorials-${crypto.randomUUID()}`));
    const saved: string[] = [];
    const options = { transport: h.transport, drafts, tutorials, saveConnection: async (connection: { id: string }) => { saved.push(connection.id); } };
    const first = await seedDemo(options);
    expect(first.runs).toBe(DEMO_SEED_RUNS);
    expect(saved).toEqual(['model']);
    for (const levelId of CANVAS_LEVEL_IDS) {
      const draft = await drafts.load(first.workspaceId, levelId), set = getCanvasTaskSet(levelId)!;
      // 画布上是参考方案，停在第一道正式题上，输出上限已经检查过，页面打开时不会再改它。
      expect(draft?.graph, levelId).toEqual(demoGraph(levelId));
      expect(draft?.caseId, levelId).toBe(set.cases[0]!.caseId);
      expect(draft?.outputBudgetMigration?.state, levelId).toBe('checked');
      expect(Object.keys(draft!.editorState.positions).sort(), levelId).toEqual(draft!.graph.nodes.map(node => node.id).sort());
    }
    // 第一关没有入场教学。
    expect(getLevelTutorial('connect-model')).toBeUndefined();
    for (const levelId of [...CANVAS_LEVEL_IDS.slice(1), 'session-control']) {
      const tutorial = getLevelTutorial(levelId)!;
      const snapshot = await tutorials.load({ workspaceId: first.workspaceId, origin: 'test', levelId, introRevision: tutorial.introRevision }, tutorial);
      expect(snapshot.progress.completedAt, levelId).toBeTruthy();
    }
    // 观看的人改了第一关的画布。
    const edited = { ...(await drafts.load(first.workspaceId, 'connect-model'))!, currentInput: '我自己改过的输入' };
    await drafts.save(first.workspaceId, 'connect-model', edited); await drafts.flush();
    const calls = h.requests.length;
    const second = await seedDemo(options);
    expect(second.runs).toBe(0);
    expect(h.requests.length).toBe(calls);
    expect((await drafts.load(first.workspaceId, 'connect-model'))?.currentInput).toBe('我自己改过的输入');
  }, 60_000);
  it('演示准备只认回放宿主：工作区来源不是 test 就停下，一次也不跑', async () => {
    const h = demo();
    const transport = async (input: string, init?: RequestInit) => {
      const response = await h.transport(input, init);
      return input.endsWith('/canvas/workspace') ? Response.json({ ...(await response.json() as object), origin: 'real' }) : response;
    };
    await expect(seedDemo({ transport })).rejects.toThrow('来源不是 test');
    expect(h.requests.length).toBe(0);
  });
});
