// 体验模式：第六关的演示回放。没做过第五关也能进；用量按字数模拟，装满、手动压缩、自动压缩都真的发生。
import { applyCompaction, SESSION_CURRENT_BUDGET, SUMMARY_PREFIX } from '@agent-learning/contracts';
import type { SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withCompactionOptions } from '../../../packages/authoring/src';
import { COMPACTION_TRIALS, CONTEXT_MODEL_CALLS, contextManagementDefinition as level, keptRequirements, nextRainInput, piecesRead, RAIN_NIGHT_INPUTS, TEACHING_WINDOW_TOKENS, unreadPieces } from '../../../packages/levels/src/context-management';
import { RAIN_NIGHT_PIECES } from '../../../packages/levels/src/rain-night';
import { roundPractised } from '../../../packages/levels/src/session-level';
import { checkRainNotice, parseRainNotice, RAIN_NOTICE_PROMPT } from '../../../packages/levels/src/rain-notice';
import { readNotices } from '../src/levels/session/level-06/page';
import { runSteps } from '../src/levels/session/run-steps';
import { exactSolution } from '../src/levels/session/presentation';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import type { StartConfiguration } from '../src/workspace/session-db';
import { sessionLevelAvailable, sessionLevelDraft } from '../src/workspace/session-start';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { demoBackend, demoWorkspace } from './demo-fixture';
import { presenceDouble, until } from '../../../tests/fixtures/level05/page';
import { sessionControlLevel } from '../../../packages/levels/src/session-control';

let cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const close of cleanup.reverse()) await close(); cleanup = []; vi.unstubAllGlobals(); });

describe('演示回放：第六关', () => {
  it('没做第五关也能进；照示例文字走五轮，读到第 9 份放不下、压缩、重读时半路自动压缩都发生，公告通过评测', async () => {
    const h = demoBackend(); cleanup.push(() => h.close()); vi.stubGlobal('fetch', h.transport);
    const binding = await h.connect(), workspace = new IndexedWorkspace(crypto.randomUUID()), canvasStore = new CanvasWorkspaceStore(crypto.randomUUID());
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
      const base = { levelVersion: sessionControlLevel.version, solution: value, bindingRefs: value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 })), maxModelCalls: CONTEXT_MODEL_CALLS.default, budgetPolicy: SESSION_CURRENT_BUDGET };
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
    const used: (number | null)[] = [], measure = (round: number) => used.push(control.contextStatus(solution(round))!.usedTokens), read = () => piecesRead(archive()).map(piece => piece.index);
    expect(String((await run(1)).report.outputs.result)).toContain('昨晚的经过'); expect(read()).toEqual([1]); expect(String((await run(1)).report.outputs.result)).toContain('提纲'); measure(1); expect(practised()[0]).toBe(true);
    // 任务 2：一份一份往下读，读到第 9 份放不下（细案第九节，DeepSeek 这一档）。
    const full = await run(2); expect(full.report.diagnostics.map(item => item.code)).toContain('CONTEXT_WINDOW_EXCEEDED'); expect(read()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const stairs = runSteps(archive(), full.runId, TEACHING_WINDOW_TOKENS); expect(stairs.map(step => step.kind === 'call' && step.over)).toEqual([...Array(8).fill(false), true]);
    await control.compact(await configure(solution(2))); await settle(); expect(String((await run(2)).report.outputs.result)).toContain('5 天'); expect(practised().slice(0, 2)).toEqual([true, true]);
    await control.undoCompaction(); for (const { options } of COMPACTION_TRIALS) { await control.tryCompaction(await configure(withCompactionOptions(solution(2), options))); await settle(); }
    const trials = control.contextStatus(solution(2))!.trials, kept = trials.map(record => keptRequirements(applyCompaction(archive().history.groups, record).messages, unreadPieces(archive())[0] ?? null).filter(item => item.kept).length);
    // 设置 1 的便签只有一句话：嘱咐丢了，读到哪儿也忘了。设置 2 七条都在。
    expect(kept[0]!).toBeLessThan(3); expect(kept[1]).toBe(7); expect(trials[0]!.estimatedTokens.after).toBeLessThan(trials[1]!.estimatedTokens.after);
    await control.chooseCompaction(trials[1]!.compactionId); expect(practised()[2]).toBe(true);
    // 任务 5：十三份从头重读，半路自己收一次桌子，接着读到最后一份。
    const again = await run(4); expect(again.report.status, JSON.stringify(again.report.diagnostics)).toBe('completed'); measure(4);
    const tidied = archive().context!.compactions.filter(record => record.runId === again.runId); expect(tidied.map(record => record.trigger)).toEqual(['automatic']);
    expect(read().slice(9)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]); expect(String(again.report.outputs.result)).toContain('最先断的是山脚线'); expect(practised()[3]).toBe(true);
    const final = await run(5); expect(practised()).toEqual([true, true, true, true, true]);
    expect(readNotices(archive()).map(item => item.runId)).toEqual([final.runId]);
    const response = await control.deliver({ configurationFingerprint: final.configuration.configurationFingerprint, works: [{ topic: 'rain-night', agentSessionId: session.agentSessionId, runs: { notice: final.runId } }] });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
    const second = runSteps(archive(), again.runId, TEACHING_WINDOW_TOKENS); expect(second.map(step => step.kind)).toEqual([...Array(8).fill('call'), 'compaction', ...Array(6).fill('call')]); expect(second.some(step => step.kind === 'call' && step.over)).toBe(false);
    // 模拟的用量要落在教学窗口讲得通的位置：读了一份、说了两回话，还很空；重读完没超出窗口。
    expect(used[0]).toBeGreaterThan(1500); expect(used[0]).toBeLessThan(4000); expect(used[1]).toBeLessThan(TEACHING_WINDOW_TOKENS);
  }, 240_000);
  it('重读：照信里写的那一份读起；以前读过的不算；半路压缩过，照摘要接着读，不从头来', async () => {
    const { rainNight } = await import('../src/demo/rain-night'), summary = (text: string) => ({ role: 'user', content: `${SUMMARY_PREFIX}\n读到哪儿：${text}` });
    const reads = (...messages: { role: string; content: string }[]) => { const url = rainNight({ model: 'm', tools: [{}], messages } as never)!.toolCalls?.[0]?.arguments.url; return RAIN_NIGHT_PIECES.find(piece => piece.url === url)?.index; };
    const archive = (read: number) => ({ inputs: [{ consumedByRunId: 'r', text: RAIN_NIGHT_INPUTS.reread }], history: { groups: [{ runId: 'r', messages: RAIN_NIGHT_PIECES.slice(0, read).map(piece => ({ role: 'tool', content: JSON.stringify({ sourceUrl: piece.url }) })) }] } }) as unknown as SessionArchive;
    const first = { role: 'user', content: nextRainInput(4, archive(0)) }, rest = { role: 'user', content: nextRainInput(4, archive(5)) };
    for (const text of ['十三份都读完了。', '已经读到第 9 份《客人来信（六）》。', '正在重读，已经重读到第 7 份《客人来信（四）》。']) { expect(reads(summary(text), first), text).toBe(1); expect(reads(summary(text), rest), text).toBe(6); }
    // 摘要排在信的后面，就是这一次半路压缩的。
    for (const letter of [first, rest]) expect(reads(letter, summary('正在重读，已经重读到第 8 份《客人来信（五）》。'))).toBe(9);
  });
  it('演示里的公告先道歉', async () => {
    const { rainNight } = await import('../src/demo/rain-night');
    const reply = rainNight({ model: 'm', tools: [], messages: [{ role: 'user', content: RAIN_NOTICE_PROMPT }] } as never)!, notice = parseRainNotice(reply.text!); expect(notice.ok && notice.value.title).toContain('对不起');
  });
  it('压缩时丢了要求，公告就真的会漏', async () => {
    const { rainNight } = await import('../src/demo/rain-night');
    const ask = (history: string) => { const reply = rainNight({ model: 'm', tools: [], messages: [{ role: 'user', content: history }, { role: 'user', content: RAIN_NOTICE_PROMPT }] } as never)!, notice = parseRainNotice(reply.text!); return notice.ok ? checkRainNotice(notice.value, reply.text!).map(item => item.code) : ['NOTICE_JSON']; };
    expect(ask('昨晚暴雨断线，驿站正在准备一份公告。')).toEqual(expect.arrayContaining(['NOTICE_AUDIENCE', 'NOTICE_SIGNATURE', 'NOTICE_TIMELINE_COUNT', 'NOTICE_COMPENSATION', 'NOTICE_ANONYMOUS', 'NOTICE_FIRST_LINE', 'NOTICE_RECOVERED']));
  });
});
