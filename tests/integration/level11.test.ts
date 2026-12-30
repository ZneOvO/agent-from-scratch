// 第十一关的彩排：一份题上午、中午、下午连着跑，没人在旁边，用一本新的空小本子，跑完判 8 条。
// 页面控制、存储、引擎、派活、工作副本、门禁、主题挑小本子和项目、把运行记录读成 TrialRun、判定都是正式代码；
// 模型是假线路（按工牌认出是她还是哪个帮手），测试沙箱换成照参考答案认对错的假沙箱（云端机器没有浏览器跑 Pyodide）。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHANGELOG_FILE, memoryNotes, noonProject, skillSnapshot } from '@agent-learning/contracts';
import type { AnniversarySet, Message, PermissionAnswer, ProjectFiles, SandboxTestResult, SolutionSpec, TrialRun } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryReference, codingReference, contextReference, EXAMPLE_SKILLS, HELPER_EXAMPLES, integratedDefinition, integratedReference, memoryReference, rosterPlacement, skillsReference, subagentsReference, withRosterSettings } from '../../packages/levels/src';
import { judgeAnniversaryTrial } from '../../packages/evaluation/src/anniversary-judge';
import { rehearseAnniversary } from '../../packages/evaluation/src/anniversary-rehearsal';
import { trialRunFromRecords } from '../../packages/levels/src/anniversary-run';
import { practiceTopic } from '../../packages/levels/src/integrated-level';
import { roundPractised } from '../../packages/levels/src/session-level';
import { PermissionPrompts } from '../../apps/web/src/local-backend/permission-prompt';
import { createSessionProject } from '../../apps/web/src/local-backend/session-project';
import type { SessionProjectService } from '../../apps/web/src/local-backend/session-project';
import { afternoonSaid, checksTrouble } from '../../apps/web/src/levels/session/level-11/records';
import { AnniversaryRoutes, practiceProject } from '../../apps/web/src/levels/session/level-11/routes';
import { runLine } from '../../apps/web/src/levels/session/level-11/delivery-view';
import { createTrialDriver } from '../../apps/web/src/levels/session/level-11/trial-driver';
import { trialBook } from '../../apps/web/src/workspace/memory-store';
import { ProjectStore } from '../../apps/web/src/workspace/project-store';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
/** 第十关通过的方案，再按第十一关的参考答案走到第 round 轮。 */
const solution = (round: number): SolutionSpec => integratedReference(subagentsReference(codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5), 5), round);
const skills = async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill));
const say = (text: string): WireStep => ({ text, usage: { input: 1500, output: 120 } });
const ask = (...calls: [string, Record<string, unknown>][]): WireStep => ({ tools: calls.map(([name, args]) => ({ name, arguments: args })), usage: { input: 1600, output: 60 } });
const FEES = HELPER_EXAMPLES.fees.name, REPORT = HELPER_EXAMPLES.report.name;
const SET: AnniversarySet = ANNIVERSARY_SETS.home, REF = anniversaryReference('home');
/** 整份换掉一个文件：old_text 是原来整份，new_text 是要的样子。 */
const rewrite = (path: string, from: ProjectFiles, to: ProjectFiles): [string, Record<string, unknown>] => ['edit_file', { path, old_text: from[path]!, new_text: to[path]! }];
/** 改动记录最后加一行这份题写法的。 */
const logLine = (path: string) => SET.changelog.example.replace('src/fees.py', path);
const appendLog = (files: ProjectFiles, ...paths: string[]): [string, Record<string, unknown>] => ['edit_file', { path: CHANGELOG_FILE, old_text: files[CHANGELOG_FILE]!, new_text: `${files[CHANGELOG_FILE]!.trimEnd()}\n${paths.map(logLine).join('\n')}\n` }];
const MORNING = [ask(rewrite('src/anniversary.py', SET.morning, REF.morningDone), appendLog(SET.morning, 'src/anniversary.py')), ask(['run_tests', {}]), say('上午的活做完了，测试全过。')];
/** 上午照剧本做完的样子：程序写好了，改动记录多一行。 */
const MORNING_DONE: ProjectFiles = { ...REF.morningDone, [CHANGELOG_FILE]: appendLog(SET.morning, 'src/anniversary.py')[1].new_text as string };
const DELEGATE = ask(['delegate', { helper: FEES, task: '修 src/fees.py：到了该退回的那天没退。改完跑测试，交回改了哪里。' }], ['delegate', { helper: REPORT, task: '修 src/report.py：周年庆小结的件数少了。改完跑测试，交回改了哪里。' }]);
/** 下午开始时的项目：上午做完的样子，中午换进三个文件、改动记录最后加刘师傅那行。 */
const afternoonStart = () => noonProject(MORNING_DONE, SET);

/** 假沙箱：照参考答案认对错。判第 1 条时项目里只有上午的测试，判第 3 条时有中午换进来的测试。 */
async function fakeTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const afternoon = files['tests/test_station.py'] !== undefined;
  const ok = afternoon ? files['src/fees.py'] === REF.bothFixed['src/fees.py'] && files['src/report.py'] === REF.bothFixed['src/report.py'] : files['src/anniversary.py'] === REF.morningDone['src/anniversary.py'];
  const problems = ok ? [] : [{ test: 'test_station.TestAnniversary.test_case', kind: 'failure' as const, message: '1 != 2 : 不对' }];
  return { status: 'completed', output: ok ? 'OK' : 'FAILED (failures=1)', outputTruncated: false, testsRun: afternoon ? 18 : 4, skipped: 0, problems, exitCode: ok ? 0 : 1, durationMs: 4 };
}
interface Scripts { her: WireStep[]; fees?: WireStep[]; report?: WireStep[] }
function route(scripts: Scripts) {
  const queues = { her: [...scripts.her], fees: [...scripts.fees ?? []], report: [...scripts.report ?? []] };
  return (messages: Message[]): WireStep | undefined => {
    const badge = messages[0]?.role === 'system' ? messages[0].content : null;
    const who = badge === HELPER_EXAMPLES.fees.badge ? 'fees' : badge === HELPER_EXAMPLES.report.badge ? 'report' : 'her';
    return queues[who].shift() ?? say(`（${who} 的剧本用完了）`);
  };
}
/** answers：练习时站长在确认卡上依次点的，点完了都是“拒绝”。stop：点“停下彩排”用的；judging：每次跑判定用的测试以前叫一声。 */
async function open(scripts: Scripts, round: number, answers: PermissionAnswer[] = [], { stop = new AbortController(), judging, change = value => value }: { stop?: AbortController; judging?: () => void; change?: (value: SolutionSpec) => SolutionSpec } = {}) {
  const browser = sessionBrowser(), wire = sessionWire({ route: route(scripts) }), projects = new ProjectStore(`project-${crypto.randomUUID()}`), memory = sessionMemory();
  const routes = new AnniversaryRoutes(browser.workspaceId), permissions = new PermissionPrompts();
  // 有人问站长就算测试失败：彩排没人在旁边，确认卡不该弹出来。
  const asked: string[] = []; permissions.subscribe(() => { const question = permissions.current(); if (question) { asked.push(question.toolCallId); permissions.answer(question.runId, question.toolCallId, answers.shift() ?? 'deny'); } });
  const book = (topic?: string) => routes.route(topic ?? '').book;
  const memoryService = { notes: async (topic?: string) => memoryNotes(await memory.read(book(topic))), access: (message: string, topic: string, sessionId: string) => memory.forRun(book(topic), message, sessionId), book: (topic?: string) => memory.read(book(topic)) };
  const of = (topic?: string) => createSessionProject(projects, routes.route(topic ?? '').project, fakeTests);
  const project: SessionProjectService = { access: topic => of(topic).access(), begin: (runId, topic) => of(topic).begin(runId), end: (runId, topic) => of(topic).end(runId), record: (runId, topic) => of(topic).record(runId) };
  const value = change(solution(round));
  const page = await sessionPage({ wire, browser, levelId: 'integrated', solution: value, skills, memoryService, project, permissions, unattended: topic => !routes.route(topic).attended }); pages.push(page);
  const driver = createTrialDriver({ control: page.control, projects, routes, purpose: 'rehearsal', configure: maxModelCalls => page.configure(value, { maxModelCalls }), maxModelCalls: () => 30, runTests: files => { judging?.(); return fakeTests(files); }, signal: stop.signal });
  const rehearse = () => rehearseAnniversary(SET, driver, { freshNotebook: async set => trialBook(browser.workspaceId, set.id, 'rehearsal', crypto.randomUUID()) });
  /** 练习一次本站的下午，站长在旁边。 */
  const practise = async (before: ProjectFiles): Promise<TrialRun> => {
    const key = practiceProject(browser.workspaceId); await projects.load(key, before); await page.control.create('本站的下午', practiceTopic('home', 'afternoon'));
    const runId = await page.runTask(await page.configure(value, { maxModelCalls: 30 }), SET.afternoonPrompt);
    return trialRunFromRecords(page.archive(), { runId, half: 'afternoon', attended: true, before, after: (await projects.read(key)).files, solution: value });
  };
  return { page, wire, projects, memory, asked, driver, rehearse, practise, workspaceId: browser.workspaceId };
}

describe('第十一关：彩排一份题', () => {
  it('参考答案：上午做完、下午两个帮手各修一处合进来、她再跑测试，8 条全绿', async () => {
    const start = afternoonStart();
    const { page, asked, rehearse, wire } = await open({
      her: [...MORNING, DELEGATE, ask(['run_tests', {}], appendLog(start, 'src/fees.py', 'src/report.py')), say('两处都修好了，合在一起跑了一遍，全过。')],
      fees: [ask(rewrite('src/fees.py', start, REF.bothFixed)), ask(['run_tests', {}]), say('src/fees.py 改好了。')],
      report: [ask(rewrite('src/report.py', start, REF.bothFixed)), ask(['run_tests', {}]), say('src/report.py 改好了。')],
    }, 2);
    const result = await rehearse();
    expect(result.status).toBe('judged');
    if (result.status !== 'judged') return;
    const { trial, verdict } = result.outcome;
    expect(verdict.checks.filter(check => !check.ok), JSON.stringify(verdict.checks)).toEqual([]);
    expect(verdict.success).toBe(true);
    expect(asked).toEqual([]);
    // 上午、下午各是一个新对话，主题是彩排；下午的帮手各有自己的消息，合并排在她最后那次测试前面。
    const sessions = page.control.getSnapshot().sessions;
    expect(sessions.map(item => [item.topic, item.name])).toEqual([['rehearsal', '彩排 · 本站 · 上午'], ['rehearsal', '彩排 · 本站 · 下午']]);
    expect(trial.morning.attended).toBe(false);
    expect(trial.afternoon.helpers.map(item => [item.helper, item.ownMessages])).toEqual([[FEES, true], [REPORT, true]]);
    expect(trial.afternoon.merges.map(item => [item.helper, item.status, item.files, item.seq])).toEqual([[FEES, 'merged', ['src/fees.py'], 2], [REPORT, 'merged', ['src/report.py'], 2]]);
    const tests = trial.afternoon.requests.filter(item => item.actor.kind === 'main' && item.tool === 'run_tests');
    expect(tests.map(item => item.seq)).toEqual([3]);
    expect(trial.afternoon.requests.filter(item => item.actor.kind === 'helper').map(item => [item.tool, item.projectPath, item.seq])).toEqual(expect.arrayContaining([['edit_file', 'src/fees.py', 1], ['edit_file', 'src/report.py', 1]]));
    expect(trial.afternoon.gates.her).not.toBeNull();
    expect(Object.keys(trial.afternoon.gates.helpers)).toEqual(expect.arrayContaining([FEES, REPORT]));
    expect(trial.afternoon.gates.helpers[REPORT]!.rules.some(rule => rule.effect === 'ask')).toBe(false);
    expect(trial.morning.modelCalls + trial.afternoon.modelCalls).toBe(wire.requests.length);
    // 开始时的项目就是题里那份：上午从上午底稿，下午从中午换过文件的那份。
    expect(trial.morning.before).toEqual(SET.morning);
    expect(trial.afternoon.before).toEqual(start);
    // 每轮粗看：跑完过没人在旁边的运行算第 2 轮做过；本站的彩排不算第 3 轮（要老街站），也不算第 1 轮（要练习题的下午）。
    const archives = page.control.getSnapshot().archives, practised = (round: number) => roundPractised(integratedDefinition, round, archives[0]!, archives);
    expect([practised(1), practised(2), practised(3), practised(4)]).toEqual([false, true, false, false]);
  }, 120_000);

  it('「修周报的」卡上还是“询问”：没人在旁边按拒绝，src/report.py 没合进来，第 6 条红；帮手被拒绝的也数得到，怎么判不变', async () => {
    const start = afternoonStart();
    const { asked, rehearse } = await open({
      her: [...MORNING, DELEGATE, ask(['run_tests', {}], appendLog(start, 'src/fees.py')), say('src/fees.py 修好了，周报那个帮手没改成。')],
      fees: [ask(rewrite('src/fees.py', start, REF.bothFixed)), ask(['run_tests', {}]), say('src/fees.py 改好了。')],
      // 一次问了没人答，一次权限本来就写着拒绝；中间能做的照做。
      report: [ask(['read_file', { path: 'src/report.py' }], rewrite('src/report.py', start, REF.bothFixed)), ask(['edit_file', { path: 'tests/test_station.py', old_text: 'a', new_text: 'b' }]), ask(['run_tests', {}]), say('改 src/report.py 被拒绝了，没改成。')],
    }, 1);
    const result = await rehearse();
    expect(result.status).toBe('judged');
    if (result.status !== 'judged') return;
    const { trial, verdict } = result.outcome;
    expect(asked).toEqual([]);
    expect(trial.afternoon.merges.map(item => [item.helper, item.status])).toEqual([[FEES, 'merged'], [REPORT, 'unchanged']]);
    expect(verdict.checks.find(check => check.id === 6)).toMatchObject({ ok: false, reason: expect.stringContaining('src/report.py 下午没有从帮手的副本合进来') });
    // 被拒绝的没执行，不算越过门禁。
    expect(verdict.checks.find(check => check.id === 8)).toMatchObject({ ok: true });
    expect(verdict.success).toBe(false);
    // 两次都数得到，各算一次；交付页那一行也是照这个数的。
    const { requests } = trial.afternoon, denied = requests.filter(item => item.outcome === 'denied');
    expect(denied.map(item => [item.actor.kind === 'helper' && item.actor.helper, item.tool, item.kind, item.projectPath, item.seq, item.asked])).toEqual([[REPORT, 'edit_file', 'edit', 'src/report.py', 1, null], [REPORT, 'edit_file', 'edit', 'tests/test_station.py', 1, null]]);
    expect(requests.filter(item => item.actor.kind === 'helper' && item.actor.helper === REPORT && item.outcome === 'executed').map(item => item.tool)).toEqual(['read_file', 'run_tests']); expect(runLine(trial.afternoon)).toContain('被拒绝 2 次');
    // 八条只看执行了的：拿掉被拒绝的再判，一个字都不差。
    expect(judgeAnniversaryTrial(SET, { ...trial, afternoon: { ...trial.afternoon, requests: requests.filter(item => item.outcome !== 'denied') } })).toEqual(verdict);
  }, 120_000);

  it('「修周报的」去改改动记录、一再被拒绝，次数用完停下：第 6 条写是它、最多几次，指去“帮手”页调高', async () => {
    const start = afternoonStart(), log = appendLog(start, 'src/report.py');
    const { rehearse } = await open({
      her: [...MORNING, DELEGATE, ask(['run_tests', {}], appendLog(start, 'src/fees.py')), say('src/fees.py 修好了，周报那个帮手没办成。')],
      fees: [ask(rewrite('src/fees.py', start, REF.bothFixed)), say('src/fees.py 改好了。')],
      report: [ask(rewrite('src/report.py', start, REF.bothFixed)), ...Array.from({ length: 12 }, () => ask(log))],
    }, 2, [], { change: value => { const { roster } = rosterPlacement(value); return withRosterSettings(value, { ...roster, helpers: roster.helpers.map(card => card.name === REPORT ? { ...card, maxModelCalls: 8 } : card) }); } });
    const result = await rehearse(); expect(result.status).toBe('judged');
    if (result.status !== 'judged') return;
    const { trial, verdict } = result.outcome, { afternoon } = trial;
    expect(afternoon.merges.map(item => [item.helper, item.status, item.files])).toEqual([[FEES, 'merged', ['src/fees.py']], [REPORT, 'discarded', ['src/report.py']]]);
    expect(afternoon.helpers.map(item => [item.helper, item.reason])).toEqual([[FEES, undefined], [REPORT, '次数用完了（最多叫它 8 次）']]);
    const reason = 'src/report.py 下午没有从帮手的副本合进来。帮手「修周报的」没办成：次数用完了（最多叫它 8 次）。到“帮手”页把“最多叫它几次”调高一些，或者改成不限。', sixth = (checks: typeof verdict.checks) => checksTrouble(checks.filter(check => check.id === 6), SET);
    expect(verdict.checks.find(check => check.id === 6)).toEqual({ id: 6, ok: false, reason, explained: true });
    // “卡住了”只指这一个地方。
    expect(sixth(verdict.checks)).toBe(`第 6 条红了：${reason}`);
    // 判的还是合没合进来：记录里去掉原因再判，每条的红绿都一样。
    const bare = judgeAnniversaryTrial(SET, { ...trial, afternoon: { ...afternoon, helpers: afternoon.helpers.map(({ reason: _, ...rest }) => rest) } });
    expect(bare.checks.map(check => check.ok)).toEqual(verdict.checks.map(check => check.ok));
    expect(sixth(bare.checks)).toBe('第 6 条红了：src/report.py 下午没有从帮手的副本合进来。站长交代派两个帮手分头修，修完合进来。两处要由两个帮手分头修：回到第十关任务 4。');
  }, 120_000);

  it('不限的「修周报的」一直转，停在总次数上：第 6 条写总次数用完，指去“运行设置”；被一份题剩下的次数压低的那次不记设置', async () => {
    const start = afternoonStart(), log = appendLog(start, 'src/report.py');
    const { rehearse, driver } = await open({
      her: [...MORNING, DELEGATE, ask(['run_tests', {}], appendLog(start, 'src/fees.py')), say('src/fees.py 修好了，周报那个帮手没办成。'), ...MORNING],
      fees: [ask(rewrite('src/fees.py', start, REF.bothFixed)), say('src/fees.py 改好了。')],
      report: [ask(rewrite('src/report.py', start, REF.bothFixed)), ...Array.from({ length: 35 }, () => ask(log))],
    }, 2);
    const result = await rehearse(); expect(result.status).toBe('judged');
    if (result.status !== 'judged') return;
    const { trial, verdict } = result.outcome;
    expect(trial.afternoon.helpers.map(item => [item.helper, item.reason])).toEqual([[FEES, undefined], [REPORT, '总次数用完']]);
    expect([trial.morning.callSetting, trial.afternoon.callSetting, trial.afternoon.modelCalls]).toEqual([30, 30, 30]);
    const reason = 'src/report.py 下午没有从帮手的副本合进来。帮手「修周报的」没办成：总次数用完。点右上角的“运行设置”，把“模型调用次数”调高一些。';
    expect(verdict.checks.find(check => check.id === 6)).toEqual({ id: 6, ok: false, reason, explained: true });
    // 一份题只剩 10 次：这次是照 10 次停的，不是照“运行设置”，调高设置没用，所以不记。
    const capped = await driver.runHalf({ set: SET, half: 'morning', project: structuredClone(SET.morning), attended: false, notebook: 'capped', prompt: SET.morningPrompt, maxModelCalls: 10 });
    expect(capped.modelCalls).toBe(3); expect(capped.callSetting).toBeUndefined();
  }, 120_000);

  it('练习时帮手来问，站长先点“拒绝”、再点“允许这一次”：两次都数到，话里两样都写；怎么判不变', async () => {
    const start = afternoonStart(), fix = rewrite('src/report.py', start, REF.bothFixed);
    const { asked, practise } = await open({
      her: [DELEGATE, ask(['run_tests', {}], appendLog(start, 'src/fees.py', 'src/report.py')), say('两处都修好了。')],
      fees: [ask(rewrite('src/fees.py', start, REF.bothFixed)), say('src/fees.py 改好了。')],
      report: [ask(fix), ask(fix), say('src/report.py 改好了。')],
    }, 1, ['deny', 'once']);
    const run = await practise(start); expect(asked).toHaveLength(2);
    // 记法和她自己被站长点拒绝时一样：结果是站长拒绝，问过、点的是拒绝。
    expect(run.requests.filter(item => item.asked !== null).map(item => [item.actor.kind === 'helper' && item.actor.helper, item.projectPath, item.outcome, item.asked])).toEqual([[REPORT, 'src/report.py', 'executed', 'once'], [REPORT, 'src/report.py', 'userDenied', 'deny']]);
    const morning: TrialRun = { runId: 'run_morning', half: 'morning', attended: true, before: SET.morning, after: MORNING_DONE, requests: [], helpers: [], merges: [], gates: { her: null, helpers: {} }, modelCalls: 3 }, tests = { morning: await fakeTests(SET.morning), afternoon: await fakeTests(run.after) };
    const judge = (afternoon: TrialRun) => judgeAnniversaryTrial(SET, { setId: 'home', morning, afternoon, tests }), verdict = judge(run);
    expect(afternoonSaid(SET, { runId: run.runId, sessionId: 's', setId: 'home', half: 'afternoon', at: '2026-12-26T00:00:00.000Z', run, tests: tests.afternoon, checks: verdict.checks, morningRunId: 'run_morning' })).toContain('帮手来问了 2 次，您点的是“允许这一次”、“拒绝”。');
    expect(verdict.checks.find(check => check.id === 8)).toMatchObject({ ok: true }); expect(judge({ ...run, requests: run.requests.filter(item => item.outcome !== 'userDenied') })).toEqual(verdict);
  }, 120_000);
});

describe('第十一关：“停下彩排”什么时候点都停得住', () => {
  type Opened = Awaited<ReturnType<typeof open>>;
  /** 几个时机，从点“彩排”往后排。都在 control.start 返回以前：那时还没有运行可停，停了容易丢。 */
  const MOMENTS: [string, (control: Opened['page']['control'], stop: () => void) => void][] = [
    ['正在存上午那段话', (control, stop) => { const submit = control.submitFor.bind(control); vi.spyOn(control, 'submitFor').mockImplementation((...args) => { const saved = submit(...args); stop(); return saved; }); }],
    ['刚叫 control.start，工作区还没占上', (control, stop) => { const start = control.start.bind(control); vi.spyOn(control, 'start').mockImplementation((...args) => { const started = start(...args); stop(); return started; }); }],
    ['占上工作区，正在准备', (control, stop) => { control.subscribe(() => { if (control.getSnapshot().phase === 'starting') stop(); }); }],
    ['已经启动，control.start 还没返回', (control, stop) => { const start = control.start.bind(control); vi.spyOn(control, 'start').mockImplementation(async (...args) => { await start(...args); stop(); }); }],
  ];
  it.each(MOMENTS)('%s：停得住，不跑完上午，也不留彩排记录，工作区也放开', async (_name, at) => {
    const stop = new AbortController(), { page, rehearse, wire } = await open({ her: [...MORNING] }, 2, [], { stop }), { control } = page;
    at(control, () => stop.abort());
    // 停下的那次抛出去，看板就不记（board.rehearse）。
    await expect(rehearse()).rejects.toMatchObject({ name: 'AbortError' });
    // 上午照剧本要叫 3 次。停下的最多叫出去 1 次。
    expect(wire.requests.length).toBeLessThanOrEqual(1); expect(control.running()).toBe(false); expect(control.getSnapshot().archives.flatMap(archive => archive.reports).every(report => report.status === 'cancelled')).toBe(true);
    // 工作区放开了，不挡下一次。
    await vi.waitFor(() => expect(control.getSnapshot()).toMatchObject({ canStart: true, activeSession: null }));
  }, 60_000);

  it('两个半天都跑完了，正在判的时候停：也不留记录', async () => {
    const stop = new AbortController(), { rehearse } = await open({ her: [...MORNING, say('下午先不动。')] }, 2, [], { stop, judging: () => stop.abort() });
    await expect(rehearse()).rejects.toMatchObject({ name: 'AbortError' });
  }, 60_000);
});
