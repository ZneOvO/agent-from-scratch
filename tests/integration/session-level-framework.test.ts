import { afterEach, describe, expect, it } from 'vitest';
import { SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import { completedRuns, defineSessionLevel, roundOfSolution, roundPractised } from '../../packages/levels/src/session-level';
import { SESSION_LEVELS } from '../../packages/levels/src/session-levels';
import { sessionControlDefinition } from '../../packages/levels/src/session-control';
import { DELIVERY_RULES } from '../../packages/evaluation/src/session-delivery';
import { SESSION_PAGES } from '../../apps/web/src/levels/session/pages';
import { passedSessionDraft, sessionLevelAvailable } from '../../apps/web/src/workspace/session-start';
import { BUILD_LOOP_URLS } from '../../packages/levels/src/build-loop';
import { createCourseRegistration } from '../../packages/levels/server';
import { gate, sessionBrowser, sessionPage, sessionSolution, sessionWire, until } from '../fixtures/level05/page';
import type { SessionPage, WireOptions } from '../fixtures/level05/page';
import { artifact } from '../fixtures/level05/session-artifact';
import { compactionDefinition, compactionReference } from '../fixtures/session-level/compaction';
import { notesDefinition, notesPackage, notesRule } from '../fixtures/session-level/notes';

const extraLevel = { definition: notesDefinition, package: notesPackage, rule: notesRule }, pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
/** 测试关卡第 2 轮的参考方案：和第五关第 3 轮的接线一样。 */
const solution = (round = 2) => notesDefinition.reference(sessionSolution(2), round);
async function open(options: WireOptions = {}, patch: Partial<Parameters<typeof sessionPage>[0]> = {}) {
  const wire = sessionWire(options), page = await sessionPage({ wire, extraLevel, levelId: 'test-notes', solution: solution(), ...patch }); pages.push(page); return { page, wire };
}
const configure = (page: SessionPage, round = 2) => page.configure(solution(round), { maxModelCalls: 9, budgetPolicy: SESSION_CURRENT_BUDGET });

describe('会话关卡框架：一关只靠定义', () => {
  it('每个登记过的会话关卡，四样都齐：定义、服务端包、交付规则、页面', () => {
    const ids = SESSION_LEVELS.map(definition => definition.level.id), registration = createCourseRegistration();
    expect(DELIVERY_RULES.map(rule => rule.definition.level.id)).toEqual(ids); expect(SESSION_PAGES.map(page => page.definition.level.id)).toEqual(ids);
    for (const definition of SESSION_LEVELS) {
      expect(registration.getExecutionProfile(definition.level.id, definition.level.version)?.allowedPurposes).toEqual(['session']);
      const page = SESSION_PAGES.find(item => item.definition === definition)!;
      expect(Object.keys(page.rounds).map(Number)).toEqual(definition.rounds.map(round => round.round)); expect(Object.keys(page.tutorialTopics).map(Number)).toEqual(definition.rounds.map(round => round.round));
    }
  });
  it('定义说不通就不让登记', () => {
    const wrong = (patch: Partial<typeof notesDefinition>) => () => defineSessionLevel({ ...notesDefinition, ...patch });
    expect(wrong({ topics: [] })).toThrow('主题'); expect(wrong({ rounds: notesDefinition.rounds.slice(1) })).toThrow('轮次'); expect(wrong({ delivery: { runs: [] } })).toThrow('交付');
    expect(wrong({ modelCalls: { minimum: 1, maximum: 5, default: 2 } })).toThrow('模型次数'); expect(wrong({ inherits: { ...notesDefinition.inherits, levelId: 'call-tools' } })).toThrow('先修');
  });
  it('没有新组件的轮次：要写明怎样算做完；方案认到前面最近一个有新组件的轮次', async () => {
    const [first, second] = notesDefinition.rounds, same = { ...second!, opens: [] };
    expect(() => defineSessionLevel({ ...notesDefinition, rounds: [first!, same] })).toThrow('怎样算做完');
    const definition = defineSessionLevel({ ...notesDefinition, rounds: [first!, { ...same, practised: archive => completedRuns(archive).length >= 2 }] }), { page } = await open({ steps: [{ text: '一' }, { text: '二' }] });
    await page.control.create('笔记本', 'notes'); const done = () => [1, 2].map(round => roundPractised(definition, round, page.archive()));
    await page.runTask(await configure(page, 1), '第一次'); expect(done()).toEqual([true, false]); const runId = await page.runTask(await configure(page, 1), '第二次'); expect(done()).toEqual([true, true]);
    expect(completedRuns(page.archive()).at(-1)).toMatchObject({ report: { runId }, solution: solution(1) });
    const rounds = [1, 2, 3, 4, 5].map(round => roundOfSolution(compactionDefinition, compactionReference(sessionSolution(5), round))); expect(rounds).toEqual([1, 2, 2, 4, 4]);
  });
  it('两轮、一个主题的关卡：建会话、预检、运行、认出做到第几轮、交付、存成绩，都不用改框架', async () => {
    const { page, wire } = await open({ steps: [{ text: '第一轮的回答' }, { text: '一份笔记' }, { text: '跑题了' }] });
    await expect(page.control.create('错的主题', 'mailing')).rejects.toMatchObject({ code: 'SESSION_SCOPE' });
    const session = await page.control.create('笔记本', 'notes'), done = (round: number) => roundPractised(notesDefinition, round, page.archive());
    expect(roundOfSolution(notesDefinition, solution(1))).toBe(1); expect(roundOfSolution(notesDefinition, solution(2))).toBe(2);
    await page.runTask(await configure(page, 1), '第一轮'); expect([done(1), done(2)]).toEqual([true, false]);
    const configuration = await configure(page), note = await page.runTask(configuration, '写笔记'); expect(done(2)).toBe(true);
    expect(wire.requests[1]!.some(message => message.content === '第一轮的回答')).toBe(true);
    const select = (runId: string) => ({ configurationFingerprint: configuration.configurationFingerprint, works: [{ topic: 'notes', agentSessionId: session.agentSessionId, runs: { note: runId } }] });
    const passed = await page.control.deliver(select(note)); expect(passed.report, JSON.stringify(passed.report)).toMatchObject({ status: 'passed', works: [{ topic: 'notes', runId: note }] });
    expect(passed.evaluationReport).toMatchObject({ conclusion: 'passed', snapshot: { levelId: 'test-notes' } }); expect(await page.store.submissions(page.workspaceId)).toEqual([passed]);
    const off = await page.runTask(configuration, '跑题'), failed = await page.control.deliver(select(off));
    expect(failed.report.works[0]).toMatchObject({ status: 'not_passed', diagnostics: [{ code: 'TEST_NOTE' }] }); expect(wire.requests).toHaveLength(3);
  });
  it('上限按这一关自己的来：一次运行能调 6 次工具、7 次模型，第五关最多 4 次工具', async () => {
    const steps = [...Array.from({ length: 6 }, () => ({ urls: [BUILD_LOOP_URLS.mailing] })), { text: '读了六次的笔记' }];
    const { page, wire } = await open({ steps }); await page.control.create('笔记本', 'notes'); await page.runTask(await configure(page), '多读几遍');
    expect(page.run()?.status).toBe('completed'); expect(wire.requests).toHaveLength(7); expect(wire.toolRequests).toHaveLength(6);
  });
  it('两个会话关卡共用一个工作区：一关在运行时，另一关不能动；会话各归各的', async () => {
    const held = gate(), { page } = await open({ beforeModel: () => held.wait });
    const fifth = await page.backend.sessions.open({ store: page.store, levelId: 'session-control' }); await fifth.recover();
    await page.control.create('笔记本', 'notes'); expect(fifth.getSnapshot()).toMatchObject({ sessions: [], canEdit: true });
    const configuration = await configure(page), input = await page.control.submit('写笔记'); await page.control.start(configuration, input.inputId);
    await until(() => fifth.getSnapshot(), state => !state.canEdit); expect(fifth.getSnapshot()).toMatchObject({ otherTab: false, activeSession: page.archive().session.agentSessionId });
    await expect(fifth.create('A', 'mailing').then(session => fifth.delete(session.agentSessionId, true))).rejects.toMatchObject({ code: 'SESSION_WORKSPACE_ACTIVE' });
    held.release(); await page.settle(); await until(() => fifth.getSnapshot(), state => state.canStart);
  });
  it('刷新时由别的关卡先收尾：运行所在的那一关仍然看得到"中断"', async () => {
    const browser = sessionBrowser(), held = gate(), { page: before, wire } = await open({ beforeModel: () => held.wait }, { browser });
    await before.control.create('笔记本', 'notes'); await before.begin(await configure(before), '写笔记'); const runId = before.run()!.connection.runId; await until(() => wire.requests.length, count => count === 1);
    pages.splice(pages.indexOf(before), 1); await before.close(); held.release();
    // 新页面先打开第五关，它看到没人管的占用，先收了尾。
    const { page } = await open({}, { browser, levelId: 'session-control', solution: sessionSolution() }); expect(page.run()).toBeNull(); expect((await page.lease())?.ownerId).toBeNull();
    const notes = await page.backend.sessions.open({ store: page.store, levelId: 'test-notes' }); await notes.recover();
    expect(notes.getSnapshot().run).toMatchObject({ status: 'interrupted', connection: { runId } });
  });
  it('从会话关开始的关卡：拿它的通关快照和模型选择开草稿，不带对话', async () => {
    const exam = (topic: 'mailing' | 'timetable') => [{ urls: [BUILD_LOOP_URLS[topic]] }, { text: '笔记' }, { text: JSON.stringify(artifact(topic)) }, { text: JSON.stringify(artifact(topic, 'self-test')) }];
    const { page } = await open({ steps: [...exam('mailing'), ...exam('timetable')] }, { levelId: 'session-control', solution: sessionSolution() });
    const response = await page.control.deliver(await page.prepareWorks(await page.configure())), applied = await page.workspace.applyCompletion(response.evaluationReport!, sessionControlDefinition.level.rewards);
    if (!applied.ok) throw Error(JSON.stringify(applied));
    const previous = passedSessionDraft(notesDefinition, applied.value); previous.editorState.fieldValues.canvasConnections = { 'model-main': { kind: 'test' } };
    const draft = passedSessionDraft(notesDefinition, applied.value, previous);
    expect(draft).toMatchObject({ levelId: 'test-notes', baseSnapshotId: applied.value.snapshotId, solution: response.snapshot.solution, editorState: { fieldValues: { sessionRound: 1, sessionBudget: 9, budgetPolicy: SESSION_CURRENT_BUDGET, canvasConnections: { 'model-main': { kind: 'test' } } } } });
    expect(JSON.stringify(draft)).not.toContain('实际资料/练习任务');
    expect(() => passedSessionDraft(notesDefinition, { ...applied.value, levelId: 'build-loop' })).toThrow('前一关');
    // 前一关升了版，以前的通关就不算了。
    expect(await sessionLevelAvailable(notesDefinition, page.workspace)).toBe(true);
    await (await page.workspace.db).put('completionSnapshots', { ...applied.value, levelVersion: '1.0.0' });
    expect(await sessionLevelAvailable(notesDefinition, page.workspace)).toBe(false);
  }, 60_000);
});
