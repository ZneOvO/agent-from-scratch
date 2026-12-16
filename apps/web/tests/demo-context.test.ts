// 体验模式：第六关的演示回放。没做过第五关也能进；用量按字数模拟，装满、手动压缩、自动压缩都真的发生。
import { applyCompaction, SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withCompactionOptions } from '../../../packages/authoring/src';
import { COMPACTION_TRIALS, contextManagementDefinition as level, keptRequirements, nextRainInput } from '../../../packages/levels/src/context-management';
import { roundPractised } from '../../../packages/levels/src/session-level';
import { checkRainNotice, parseRainNotice, RAIN_NOTICE_PROMPT } from '../../../packages/levels/src/rain-notice';
import { seedDemo } from '../src/demo/director';
import { readNotices } from '../src/levels/session/level-06/page';
import { exactSolution } from '../src/levels/session/presentation';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import type { StartConfiguration } from '../src/workspace/session-db';
import { sessionLevelAvailable, sessionLevelDraft } from '../src/workspace/session-start';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { demoBackend, demoWorkspace } from './demo-fixture';
import { presenceDouble, until } from '../../../tests/fixtures/level05/page';

let cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const close of cleanup.reverse()) await close(); cleanup = []; vi.unstubAllGlobals(); });

describe('演示回放：第六关', () => {
  it('没做第五关也能进；照示例文字走五轮，装满、压缩、自动压缩都发生，公告通过评测', async () => {
    const h = demoBackend(); cleanup.push(() => h.close()); vi.stubGlobal('fetch', h.transport);
    const seeded = await seedDemo({ transport: h.transport }), workspace = new IndexedWorkspace(crypto.randomUUID()), canvasStore = new CanvasWorkspaceStore(crypto.randomUUID());
    await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId: demoWorkspace });
    const stores = { store: workspace, canvasStore };
    // 正式页面要先通过第五关；演示里直接从第五关的参考方案开始。
    expect(await sessionLevelAvailable(level, workspace)).toBe(false); await expect(sessionLevelDraft(level, stores)).rejects.toThrow('需要先完整通过前一关'); expect(await sessionLevelAvailable(level, workspace, true)).toBe(true);
    const start = exactSolution(await sessionLevelDraft(level, stores, true)), solution = (round: number) => level.reference(start, round);
    expect(start.agents[0]!.flow.nodes.map(node => node.kind)).toContain('session.load');

    const control = await h.backend.sessions.open({ store: new IndexedSessionStore(workspace), levelId: 'context-management', presence: presenceDouble().presence }); await control.recover();
    cleanup.push(async () => { control.shutdown(); await workspace.close(); });
    const settle = () => until(() => control.getSnapshot(), state => state.canStart);
    async function configure(value: SolutionSpec): Promise<StartConfiguration> {
      const base = { levelVersion: '1.0.0', solution: value, bindingRefs: value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? seeded.binding.generation : 0 })), maxModelCalls: 6, budgetPolicy: SESSION_CURRENT_BUDGET };
      const response = await control.compile({ ...base, currentInput: 'initial' });
      if (!response.result.ok || !response.configurationFingerprint) throw Error(JSON.stringify(response.result));
      return { levelId: 'context-management', ...base, configurationFingerprint: response.configurationFingerprint };
    }
    const session = await control.create('暴雨夜', 'rain-night'), archive = () => control.getSnapshot().archives[0]!;
    const practised = () => [1, 2, 3, 4, 5].map(round => roundPractised(level, round, archive()));
    async function run(round: number, value = solution(round)) {
      const configuration = await configure(value), input = await control.submit(nextRainInput(round, archive())); await control.start(configuration, input.inputId); await settle();
      return { runId: control.getSnapshot().run!.connection.runId, configuration, report: archive().reports.at(-1)! };
    }
    const used: (number | null)[] = [], measure = (round: number) => used.push(control.contextStatus(solution(round))!.usedTokens);
    expect(String((await run(1)).report.outputs.result)).toContain('昨晚的经过'); expect(String((await run(1)).report.outputs.result)).toContain('提纲'); measure(1); expect(practised()[0]).toBe(true);
    expect((await run(2)).report.diagnostics.map(item => item.code)).toContain('CONTEXT_WINDOW_EXCEEDED');
    await control.compact(await configure(solution(2))); await settle(); expect(String((await run(2)).report.outputs.result)).toContain('5 天'); expect(practised().slice(0, 2)).toEqual([true, true]);
    await control.undoCompaction(); for (const { options } of COMPACTION_TRIALS) { await control.tryCompaction(await configure(withCompactionOptions(solution(2), options))); await settle(); }
    const trials = control.contextStatus(solution(2))!.trials, kept = trials.map(record => keptRequirements(applyCompaction(archive().history.groups, record).messages).filter(item => item.kept).length);
    expect(kept[0]!).toBeLessThan(3); expect(kept[1]).toBe(6); expect(trials[0]!.estimatedTokens.after).toBeLessThan(trials[1]!.estimatedTokens.after);
    await control.chooseCompaction(trials[1]!.compactionId); expect(practised()[2]).toBe(true);
    expect((await run(4)).report.status).toBe('completed'); measure(4); expect(control.contextStatus(solution(4))).toMatchObject({ willCompact: true });
    expect((await run(4)).report.status).toBe('completed'); expect(archive().context!.compactions.at(-1)).toMatchObject({ trigger: 'automatic' });
    const final = await run(5); expect(practised()).toEqual([true, true, true, true, true]);
    expect(readNotices(archive()).map(item => item.runId)).toEqual([final.runId]);
    const response = await control.deliver({ configurationFingerprint: final.configuration.configurationFingerprint, works: [{ topic: 'rain-night', agentSessionId: session.agentSessionId, runs: { notice: final.runId } }] });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
    // 模拟的用量要落在教学窗口讲得通的位置：第 1 轮约四分之一，重读以后超过 80%、但没超出窗口。
    expect(used[0]).toBeGreaterThan(2500); expect(used[0]).toBeLessThan(6000); expect(used[1]).toBeGreaterThan(11_200); expect(used[1]).toBeLessThan(14_000);
  }, 120_000);
  it('压缩时丢了要求，公告就真的会漏', async () => {
    const { rainNight } = await import('../src/demo/rain-night');
    const ask = (history: string) => { const reply = rainNight({ model: 'm', tools: [], messages: [{ role: 'user', content: history }, { role: 'user', content: RAIN_NOTICE_PROMPT }] } as never)!, notice = parseRainNotice(reply.text!); return notice.ok ? checkRainNotice(notice.value, reply.text!).map(item => item.code) : ['NOTICE_JSON']; };
    expect(ask('昨晚暴雨断线，驿站正在准备一份公告。')).toEqual(expect.arrayContaining(['NOTICE_AUDIENCE', 'NOTICE_SIGNATURE', 'NOTICE_TIMELINE_COUNT', 'NOTICE_COMPENSATION', 'NOTICE_ANONYMOUS', 'NOTICE_FIRST_LINE', 'NOTICE_RECOVERED']));
  });
});
