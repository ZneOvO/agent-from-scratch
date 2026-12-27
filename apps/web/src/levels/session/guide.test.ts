// 会话关的引导：进度怎么读、步骤怎么打勾、导入和先跑一次、问题清单，和第 5–10 关的任务表对不对得上。都是纯函数。
import { expect, it } from 'vitest';
import type { JsonObject, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { contextManagementDefinition } from '../../../../../packages/levels/src/context-management';
import { codingDefinition } from '../../../../../packages/levels/src/coding-level';
import { MEMORY_INPUTS, MEMORY_PROMPT, memoryDefinition } from '../../../../../packages/levels/src/memory-level';
import { sessionControlDefinition } from '../../../../../packages/levels/src/session-control';
import type { SessionLevelDefinition } from '../../../../../packages/levels/src/session-level';
import { skillsDefinition, SKILLS_INPUTS } from '../../../../../packages/levels/src/skills-level';
import { subagentsDefinition } from '../../../../../packages/levels/src/subagents-level';
import { advanceDue, advancedRound, carriedBroken, firstTaskOfRound, nextSessionTask, previewKey, sampleForNew, sampleLetter, sessionGuideProgress, sessionGuideView, shelfRoundOf, sessionTaskCount, sessionTaskName, trialCounts, wiredWell, withFilledBox, withSessionGuide } from './guide';
import type { SessionGuidedLevel, SessionGuideNow } from './guide';
import { readTrials } from '../guide/trials';
import { wiredTo } from '../../editor/session-canvas/harness/fixture';
import { levelFiveGuide } from './level-05/tasks';
import { levelSixPage } from './level-06/page';
import { levelSixGuide } from './level-06/tasks';
import { levelSevenGuide } from './level-07/tasks';
import { levelEightGuide } from './level-08/tasks';
import { levelNineGuide } from './level-09/tasks';
import { levelTenGuide } from './level-10/tasks';
import { levelElevenGuide } from './level-11/tasks';

const LEVELS: [SessionGuidedLevel, SessionLevelDefinition][] = [[levelFiveGuide, sessionControlDefinition], [levelSixGuide, contextManagementDefinition], [levelSevenGuide, skillsDefinition], [levelEightGuide, memoryDefinition], [levelNineGuide, codingDefinition], [levelTenGuide, subagentsDefinition]];
/** 一个主题、还没有会话：后端的判定一个都不成立，只看引导自己的规则。 */
const level: SessionGuidedLevel = {
  levelId: 'demo',
  problems: [
    { id: 'first', text: '一开始就有', appears: { after: 0 }, solvedBy: 2 },
    { id: 'later', text: '跑完才冒出来', appears: { task: 2, step: 'run' }, solvedBy: 3 },
  ],
  tasks: [
    { title: '导入', stamp: '', round: 1, opens: [], page: 'sessions', intro: true, teach: '先听听', seen: '递给她的东西里没有手册。', complete: now => 'try' in now.trials, steps: [
      { id: 'trial', text: '先跑一次', hint: '', trial: { key: 'try' } },
      { id: 'look', text: '看上下文', hint: '', look: 'context' },
    ] },
    { title: '接线', stamp: '接上了', round: 1, opens: [], page: 'kernel', teach: '接上它', steps: [
      { id: 'wire', text: '接上', hint: '', connect: 'next' },
      { id: 'run', text: '跑一次', hint: '旧提示', hintNow: now => now.looked.includes('memory') ? '照记录写的' : null, done: now => now.passed },
      { id: 'after', text: '看记忆', hint: '', look: 'memory' },
    ] },
    { title: '最后', stamp: '完', round: 2, opens: [], page: 'delivery', teach: '交付', complete: now => now.passed && now.finished, steps: [
      { id: 'finish', text: '收好信', hint: '', done: now => now.finished },
    ] },
  ],
  repairs: [{ id: 'fix', text: '补上', hint: '', from: 3, needed: now => !wiredWell(now, 'next') }],
};
const definition = { topics: [{ id: 'only', title: '只有一个' }] } as unknown as SessionLevelDefinition;
/** 第五关接好了的，和少接“检查下一任务”那一步的。 */
const solution = wiredTo(5) as SolutionSpec, unwired = wiredTo(4) as SolutionSpec;
const now = (change: Partial<SessionGuideNow> = {}): SessionGuideNow => ({ definition, round: 1, archive: null, archives: [], solution, looked: [], trials: {}, passed: false, finished: false, ...change });
const view = (task: number, situation: SessionGuideNow) => sessionGuideView(level, { task, looked: [], finished: false }, situation);
const current = (task: number, situation: SessionGuideNow) => { const shown = view(task, situation); return shown.steps[shown.at]?.step.id ?? 'done'; };

it('导入是第一个任务：页面上叫“导入”，后面从任务 1 数，个数不算导入', () => {
  expect([1, 2, 3].map(number => sessionTaskName(level, number))).toEqual(['导入', '任务 1', '任务 2']);
  expect(sessionTaskCount(level)).toBe(2);
  expect(view(1, now())).toMatchObject({ name: '导入', total: 2, teach: '先听听', seen: null });
});

it('先跑一次：跑过才打勾，才说那句一定成立的话', () => {
  expect(current(1, now())).toBe('trial'); expect(view(1, now()).seen).toBeNull();
  expect(current(1, now({ trials: { try: { runId: 'r1', text: '告示' } } }))).toBe('look');
  expect(view(1, now({ trials: { try: { runId: 'r1', text: '告示' } } })).seen).toBe('递给她的东西里没有手册。');
});

it('先跑的那次说的话：后面重新跑好了就收掉，哪怕没写主题；重新跑以前一直留着', () => {
  const [intro, wiring, last] = level.tasks, again: SessionGuidedLevel = { ...level, tasks: [intro!, { ...wiring!, seen: '第 1 步那次，第一条消息里没有。', steps: [{ id: 'trial', text: '先跑一次', hint: '', trial: { key: 'try' } }, wiring!.steps[0]!, { id: 'run', text: '再跑一次', hint: '', help: { does: 'run' }, done: now => now.passed }, { id: 'look', text: '看看', hint: '', look: 'compare' }] }, last!] };
  const seen = (change: Partial<SessionGuideNow>) => sessionGuideView(again, { task: 2, looked: [], finished: false }, now(change)).seen, ran = { trials: { try: { runId: 'r1', text: '' } } };
  expect([seen({}), seen({ ...ran, solution: unwired }), seen(ran), seen({ ...ran, passed: true })]).toEqual([null, '第 1 步那次，第一条消息里没有。', '第 1 步那次，第一条消息里没有。', null]);
});

it('接线的一步：效果接出来才打勾', () => {
  expect(current(2, now({ solution: unwired }))).toBe('wire');
  expect(current(2, now())).toBe('run');
});

it('照记录写的提示优先，算不出来还用原来的', () => {
  expect(view(2, now()).steps.find(item => item.step.id === 'run')?.hint).toBe('旧提示');
  expect(view(2, now({ looked: ['memory'] })).steps.find(item => item.step.id === 'run')?.hint).toBe('照记录写的');
  expect(current(2, now({ passed: true }))).toBe('after'); expect(current(2, now({ passed: true, looked: ['memory'] }))).toBe('done');
});

it('条件到了，要看的还没看，不算做完；看过了才完成', () => {
  const ran = { trials: { try: { runId: 'r1', text: '' } } };
  expect(view(1, now(ran))).toMatchObject({ complete: false, at: 1 });
  expect(view(1, now({ ...ran, looked: ['context'] }))).toMatchObject({ complete: true, at: -1 });
  // 接线那几步，条件到了跟着打勾：接法和规则认的不一样，可真的跑出了效果。
  expect(view(3, now({ passed: true, finished: true })).complete).toBe(true);
  const odd: SessionGuidedLevel = { ...level, tasks: [{ ...level.tasks[1]!, complete: value => value.passed, steps: [level.tasks[1]!.steps[0]!, { id: 'word', text: '只写字', hint: '' }, { id: 'look', text: '看', hint: '', look: 'compare' }] }], repairs: [] };
  const wrong = now({ passed: true, solution: unwired }), steps = (situation: SessionGuideNow) => sessionGuideView(odd, { task: 1, looked: [], finished: false }, situation).steps.map(item => item.done);
  expect(steps(wrong)).toEqual([true, true, false]); expect(steps({ ...wrong, passed: false })).toEqual([false, false, false]);
});

it('做完过的任务不退回：以后动了线、换了会话，勾都留着，也不插补救的步骤', () => {
  const broken = now({ solution: unwired }), did = (task: number) => sessionGuideView(level, { task, looked: [], did: true, finished: false }, broken);
  expect(did(2)).toMatchObject({ complete: true, at: -1 }); expect(did(3)).toMatchObject({ complete: true, at: -1 }); expect(did(3).steps).toHaveLength(1);
});

it('要收的模块收完又撤销了：做完过也先叫他再收一次，别的勾都留着，收好照常往下走。第五、六关都是', () => {
  for (const [guide, task, module] of [[levelFiveGuide, 5, 'answer'], [levelSixGuide, 2, 'compaction']] as const) {
    const kept = [{ id: `module-${module}`, name: '', module, collapsed: true, nodeIds: ['card'] }], definition = LEVELS.find(([item]) => item === guide)![1];
    const look = (groups: typeof kept) => sessionGuideView(guide, { task, looked: [], did: true, finished: false }, now({ definition, solution: null, groups }));
    expect(look(kept), guide.levelId).toMatchObject({ complete: true, at: -1 });
    const undone = look([]); expect(undone.complete, guide.levelId).toBe(false); expect(undone.steps.filter(item => !item.done).map(item => item.step.help)).toEqual([{ does: 'collect', module }]); expect(undone.steps[undone.at]!.step.text).toMatch(/收成一个模块$/);
  }
});

it('先跑的那次怎么算跑过：她做成什么样都算，次数用完、写到一半、放不下停下的也算；连不上、断了、自己停了的不算', () => {
  const report = (status: string, code?: string) => ({ status, diagnostics: code ? [{ code }] : [] }) as unknown as Parameters<typeof trialCounts>[0];
  expect(trialCounts(report('completed'))).toBe(true);
  for (const code of ['CONTEXT_WINDOW_EXCEEDED', 'CONTEXT_LIMIT', 'MODEL_CALL_LIMIT', 'TOOL_CALL_LIMIT', 'TOOL_REQUEST_LIMIT', 'MODEL_OUTPUT_LENGTH', 'DURATION_LIMIT']) expect(trialCounts(report('failed', code)), code).toBe(true);
  for (const [status, code] of [['interrupted', 'NETWORK_INTERRUPTED'], ['interrupted', 'CREDENTIAL_INVALID'], ['interrupted', 'RUN_INTERRUPTED'], ['interrupted', 'CALL_TIMEOUT'], ['cancelled', 'RUN_CANCELLED'], ['failed', 'ROUND_ORDER']] as const) expect(trialCounts(report(status, code)), code).toBe(false);
  // 第六关任务 2 只认放不下的那次。
  expect(trialCounts(report('completed'), 'overflow')).toBe(false); expect(trialCounts(report('failed', 'MODEL_CALL_LIMIT'), 'overflow')).toBe(false); expect(trialCounts(report('failed', 'CONTEXT_WINDOW_EXCEEDED'), 'overflow')).toBe(true);
});

it('先跑的那次没跑成：这一步不打勾，换掉提示说那次不算、再来一次；别的信、别的会话没跑成不说；跑成了就不说', () => {
  const nine = LEVELS.find(([guide]) => guide.levelId === 'coding-permissions')!, five = LEVELS.find(([guide]) => guide.levelId === 'session-control')!;
  const run = (runId: string, status: string, minute: number) => ({ runId, status, createdAt: `2026-12-26T00:0${minute}:00.000Z`, diagnostics: status === 'completed' ? [] : [{ code: 'NETWORK_INTERRUPTED' }] });
  const archive = (text: string, topic: string, ...reports: ReturnType<typeof run>[]) => ({ session: { agentSessionId: 's', topic }, reports, inputs: reports.map(report => ({ kind: 'initial', state: 'consumed', runId: null, text, consumedByRunId: report.runId })), history: { groups: [] }, evidence: [], consumptions: [] }) as unknown as SessionArchive;
  const shown = ([guide, definition]: (typeof LEVELS)[number], task: number, archives: SessionArchive[], trials: SessionGuideNow['trials'] = {}) => { const { steps } = sessionGuideView(guide, { task, looked: ['project'], finished: false }, now({ definition, solution: null, archives, trials })), item = steps.find(entry => entry.step.trial)!; return [item.done, item.hint]; };
  const step = nine[0].tasks[0]!.steps.find(item => item.trial)!, letter = step.trial!.letter!, again = '刚才那次没跑成，不算。再新建一个会话，用示例文字跑一次。';
  expect(shown(nine, 1, [])).toEqual([false, step.hint]); expect(shown(nine, 1, [archive(letter, 'x', run('a', 'interrupted', 1))])).toEqual([false, again]); expect(shown(nine, 1, [archive(letter, 'x', run('a', 'cancelled', 1))])).toEqual([false, again]);
  expect(shown(nine, 1, [archive('别的信', 'x', run('a', 'interrupted', 1))])).toEqual([false, step.hint]); expect(shown(nine, 1, [archive(letter, 'x', run('a', 'interrupted', 1), run('b', 'completed', 2))])).toEqual([false, step.hint]);
  expect(shown(nine, 1, [archive(letter, 'x', run('a', 'interrupted', 1))], { [step.trial!.key]: { runId: 'b', text: '' } })).toEqual([true, step.hint]);
  // 还没叫到她就停了：那句话没用掉，叫他直接再点一次。
  const unread = (text: string) => { const stopped = archive('', 'x', run('a', 'cancelled', 1)); return { ...stopped, inputs: [{ kind: 'initial', state: 'paused', runId: null, text, consumedByRunId: null }] } as unknown as SessionArchive; };
  expect(shown(nine, 1, [unread(letter)])).toEqual([false, '刚才那次没跑成，不算。那句话还留着，点“开始运行”再跑一次。']); expect(shown(nine, 1, [unread('别的信')])).toEqual([false, step.hint]);
  // 第五关在同一个会话里再跑：不叫他新建。B 没跑成，和 A 这一步没关系。
  expect(shown(five, 3, [archive('随便', 'mailing', run('a', 'interrupted', 1))])).toEqual([false, '刚才那次没跑成，不算。再用示例文字跑一次。']); expect(shown(five, 3, [archive('随便', 'timetable', run('a', 'interrupted', 1))])).toEqual([false, '']);
});

it('上次没跑成，这一步要的那次又在跑：先不说上次，换回原来的提示；跑的是别的信、别的会话，照旧说；又没跑成，再说', () => {
  const report = (runId: string, minute: number) => ({ runId, status: 'cancelled', createdAt: `2026-12-26T00:0${minute}:00.000Z`, diagnostics: [{ code: 'RUN_CANCELLED' }] });
  /** 一个会话：用这封信跑过几次。running 是正在跑的那次，还没有报告；waiting 是那句话还没被读走。 */
  const archive = (id: string, topic: string, text: string, done: ReturnType<typeof report>[], running?: string, waiting = false) => ({ session: { agentSessionId: id, topic }, reports: done, history: { groups: [] }, evidence: [], consumptions: [],
    inputs: [...done.map(item => item.runId), ...running ? [running] : []].map(runId => waiting && runId === running ? { kind: 'initial', state: 'pending', text, consumedByRunId: null } : { kind: 'initial', state: 'consumed', text, consumedByRunId: runId }) }) as unknown as SessionArchive;
  let steps = 0;
  for (const [guide, definition] of LEVELS) guide.tasks.forEach((task, index) => {
    const step = task.steps.find(item => item.trial && !item.trial.only); if (!step) return; steps++;
    const { letter, topic = 'x' } = step.trial!, text = letter ?? '随便', broken = archive('old', topic, text, [report('a', 1)]);
    const hint = (archives: SessionArchive[], running?: SessionGuideNow['running']) => sessionGuideView(guide, { task: index + 1, looked: [], finished: false }, now({ definition, solution: null, archives, ...running ? { running } : {} })).steps.find(item => item.step.id === step.id)!.hint;
    const missed = expect.stringContaining('刚才那次没跑成'), name = `${guide.levelId} ${task.title}`, original = hint([]); expect(original, name).not.toContain('没跑成');
    expect(hint([broken]), name).toEqual(missed);
    // 新建会话再跑、在同一个会话里再跑、刚点了还没读走那句话。
    const again = archive('new', topic, text, [], 'b'); expect(hint([broken, again], { agentSessionId: 'new', runId: 'b' }), name).toBe(original);
    expect(hint([archive('old', topic, text, [report('a', 1)], 'b')], { agentSessionId: 'old', runId: 'b' }), name).toBe(original);
    expect(hint([broken, archive('new', topic, text, [], 'b', true)], { agentSessionId: 'new', runId: 'starting-b' }), name).toBe(original);
    // 跑的不是这一步要的那次，上次没跑成照旧说。
    if (letter) expect(hint([broken, archive('new', topic, '别的信', [], 'b')], { agentSessionId: 'new', runId: 'b' }), name).toEqual(missed);
    if (step.trial!.topic) expect(hint([broken, archive('new', '别的', text, [], 'b')], { agentSessionId: 'new', runId: 'b' }), name).toEqual(missed);
    // 又没跑成。
    expect(hint([broken, archive('new', topic, text, [report('b', 2)])]), name).toEqual(missed);
  });
  expect(steps).toBe(11);
  // 第十一关的彩排：正在彩排的时候也不说上次。
  const rehearse = (busy: boolean) => sessionGuideView(levelElevenGuide, { task: 1, looked: [], finished: false }, now({ definition: LEVELS.at(-1)![1], solution: null, archives: [], anniversary: { practice: [], rehearsals: [{ rehearsalId: 'r', setId: 'home', at: '2026-12-26T00:00:00.000Z', status: 'incomplete', half: 'morning', reason: '网络断了一下', runs: [] }], round: null, busy } as unknown as NonNullable<SessionGuideNow['anniversary']> })).steps.find(item => item.step.id === 'rehearse')!.hint;
  expect(rehearse(false)).toBe('刚才那次没跑成，不算：网络断了一下。再点一次“彩排”。'); expect(rehearse(true)).toBe('大约叫 22 次模型。');
});

it('第五到第十一关没有一步能跳过：引导的字里不提“跳过”；先跑的那步没跑过就不打勾，后面看它、拿它来比的也不打勾', () => {
  const texts = (value: unknown): string[] => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(texts) : value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [], trials: string[] = [];
  for (const [guide, definition] of LEVELS) {
    for (const word of texts(guide.tasks)) expect(word, guide.levelId).not.toContain('跳过');
    guide.tasks.forEach((task, index) => {
      const at = task.steps.findIndex(step => step.trial); if (at < 0) return; trials.push(`${guide.levelId} ${task.title}`);
      // 旧进度里存着“跳过了”，也一样要跑。
      const old = readTrials({ trials: { [task.steps[at]!.trial!.key]: { skipped: true } } }), { steps, complete } = sessionGuideView(guide, { task: index + 1, looked: [], finished: false }, now({ definition, solution: null, trials: old }));
      expect(complete, task.title).toBe(false); for (const item of steps) if (item.step.trial || item.step.look === 'compare') expect(item.done, `${task.title} ${item.step.id}`).toBe(false);
    });
  }
  expect(trials).toEqual(['session-control 记进登记簿', 'session-control 接着上次办', 'session-control 客人补一句', 'session-control 再排一件', 'context-management 写成摘要', 'skills-resources 先听听她怎么写', 'long-term-memory 先念一遍', 'coding-permissions 先听听她怎么修', 'coding-permissions 锁上测试', 'coding-permissions 先问站长', 'subagents 她一个人读三本', 'subagents 有人没办成']);
});

it('预演要试的几件都试过才打勾，别的件不算', () => {
  const step = { id: 'preview', text: '', hint: '', look: 'preview', tries: [previewKey('edit_file', 'a.py'), previewKey('edit_file', 'b.py', { name: '读信的', unattended: true })] } as const;
  const one: SessionGuidedLevel = { levelId: 'one', repairs: [], tasks: [{ ...level.tasks[2]!, complete: () => true, steps: [step] }] }, done = (tried: readonly string[]) => sessionGuideView(one, { task: 1, looked: ['preview'], finished: false }, now({ looked: ['preview'], tried })).complete;
  expect(done([])).toBe(false); expect(done(['edit_file a.py', '读信的：edit_file b.py'])).toBe(false); expect(done(['edit_file a.py', '读信的：edit_file b.py，没人在旁边'])).toBe(true);
});

it('问题清单：看任务进度出现和划掉，做中途冒出来的看这一步打没打勾', () => {
  const brief = (task: number, situation: SessionGuideNow) => view(task, situation).problems.map(item => `${item.problem.id}:${item.state}`);
  expect(brief(1, now())).toEqual(['first:open']);
  expect(brief(2, now())).toEqual(['first:open']);
  expect(brief(2, now({ passed: true }))).toEqual(['first:open', 'later:open']);
  expect(brief(3, now())).toEqual(['first:solved', 'later:open']);
  expect(brief(3, now({ passed: true, finished: true }))).toEqual(['first:solved', 'later:solved']);
});

it('前面做好的东西缺了，就在当前任务前面插一步；做完的任务不插', () => {
  const broken = now({ solution: unwired });
  expect(current(3, broken)).toBe('fix');
  expect(current(2, broken)).toBe('wire');
  expect(current(3, { ...broken, passed: true, finished: true })).toBe('done');
});

it('进度：没有、坏了或者落在方案轮次前面，都从这一轮的第一个任务开始；看过的换任务就清掉；以前存的“跳过的步骤”不认', () => {
  expect(sessionGuideProgress({}, level, 1).task).toBe(1);
  expect(sessionGuideProgress({}, level, 2).task).toBe(3);
  expect(sessionGuideProgress({ sessionGuide: { task: 1, looked: ['context'], finished: false } }, level, 2)).toEqual({ task: 3, looked: [], finished: false });
  expect(sessionGuideProgress({ sessionGuide: 'bad' }, level, 1).task).toBe(1);
  const saved = withSessionGuide({ other: 1 } as JsonObject, { task: 2, looked: ['context', 'compare'], finished: false });
  expect(saved.other).toBe(1);
  expect(sessionGuideProgress(saved, level, 1)).toEqual({ task: 2, looked: ['context', 'compare'], finished: false });
  expect(sessionGuideProgress({ sessionGuide: { task: 2, looked: ['context'], skipped: ['after'], finished: false } }, level, 1)).toEqual({ task: 2, looked: ['context'], finished: false });
  // 做完过、预演过的也记着，换任务就清掉。
  const done = { task: 2, looked: [], tried: ['edit_file a.py'], did: true as const, finished: false };
  expect(sessionGuideProgress(withSessionGuide({}, done), level, 1)).toEqual(done); expect(nextSessionTask(done)).toEqual({ task: 3, looked: [], finished: false });
  expect(nextSessionTask({ task: 2, looked: ['context'], finished: false })).toEqual({ task: 3, looked: [], finished: false });
});

it('六关的任务表：任务个数照细案，每一轮都有任务，轮次不往回走，旧进度落在对应的任务上', () => {
  expect(LEVELS.map(([guide]) => [guide.levelId, sessionTaskCount(guide), guide.tasks.length])).toEqual([['session-control', 6, 6], ['context-management', 5, 5], ['skills-resources', 3, 4], ['long-term-memory', 5, 5], ['coding-permissions', 5, 6], ['subagents', 5, 6]]);
  for (const [guide, rules] of LEVELS) {
    expect(guide.levelId).toBe(rules.level.id);
    const rounds = guide.tasks.map(task => task.round);
    expect(rounds).toEqual([...rounds].sort((a, b) => a - b));
    expect([...new Set(rounds)]).toEqual(rules.rounds.map(round => round.round));
    // 方案做到第 n 轮，就落在那一轮的第一个任务上。
    for (const { round } of rules.rounds) expect(guide.tasks[firstTaskOfRound(guide, round) - 1]!.round).toBe(round);
  }
});

it('六关的步骤：标识不重复，一步只认一种打勾方式，导入只在第一个，问题清单指向的任务和步骤都在', () => {
  for (const [guide] of LEVELS) {
    guide.tasks.forEach((task, index) => {
      const ids = task.steps.map(step => step.id);
      expect(new Set(ids).size, `${guide.levelId} ${task.title}`).toBe(ids.length);
      if (task.intro) expect(index).toBe(0);
      for (const step of task.steps) expect([step.trial, step.look, step.connect].filter(Boolean).length, `${task.title} ${step.id}`).toBeLessThanOrEqual(1);
      // 换成 after 的话，要有一步先跑一次。
      if (task.after) expect(task.steps.some(step => step.trial), task.title).toBe(true);
    });
    const keys = guide.tasks.flatMap(task => task.steps.flatMap(step => step.trial ? [step.trial.key] : []));
    expect(new Set(keys).size).toBe(keys.length);
    for (const problem of guide.problems ?? []) {
      if (problem.solvedBy !== undefined) expect(problem.solvedBy).toBeLessThanOrEqual(guide.tasks.length);
      if ('task' in problem.appears) { const { task, step } = problem.appears; expect(guide.tasks[task - 1]?.steps.map(item => item.id), problem.id).toContain(step); }
    }
    for (const repair of guide.repairs) expect(repair.from).toBeLessThanOrEqual(guide.tasks.length);
  }
});

it('看的步骤：第六到第十一关一共 46 步，点“看完了”的写了气泡，预演的写了要试哪几件，别的是窗口和点一下（细案甲附录二）', () => {
  const later = [...LEVELS.slice(1).map(([guide]) => guide), levelElevenGuide], looks = later.flatMap(guide => guide.tasks.flatMap(task => task.steps.filter(step => step.look)));
  // 点一下就算的：“一键试”、写死检查、点开一份交付的记录。
  const windows = new Set(['compare', 'books', 'replay', 'verdict', 'opening']), clicks = new Set(['group', 'overfit', 'history']);
  expect(looks).toHaveLength(46);
  expect([looks.filter(step => step.bubble).length, looks.filter(step => windows.has(step.look!)).length, looks.filter(step => step.tries || clicks.has(step.look!)).length]).toEqual([17, 22, 7]);
  for (const step of looks) expect([step.bubble, step.tries, windows.has(step.look!), clicks.has(step.look!)].filter(Boolean), step.id).toHaveLength(1);
  // 还不能点“看完了”的，要写先做什么。
  for (const step of looks) expect(Boolean(step.bubble?.needs), step.id).toBe(Boolean(step.bubble?.first));
  // 第五关不用“看完了”。
  expect(levelFiveGuide.tasks.flatMap(task => task.steps).some(step => step.bubble)).toBe(false);
});

it('最后一个任务都由页面判断：评测通过、收好信；有对照的任务两栏都有栏头', () => {
  for (const [guide] of LEVELS) {
    const last = guide.tasks.at(-1)!;
    expect(last.complete, guide.levelId).toBeDefined();
    // 第五到第十关通关时写了学到什么。
    expect(Boolean(last.learned), guide.levelId).toBe(['session-control', 'context-management', 'skills-resources', 'long-term-memory', 'coding-permissions', 'subagents'].includes(guide.levelId));
    for (const task of guide.tasks) if (task.compare) expect(task.compare.before && task.compare.after, task.title).toBeTruthy();
  }
});

it('放新组件：任务有新组件、还没放才放；开头要先照旧跑的，跑过以后再放；旧草稿做到第几轮就算放到第几轮', () => {
  expect(advancedRound({}, 1)).toBe(0);
  expect(advancedRound({}, 3)).toBe(3);
  expect(advancedRound({ sessionAdvanced: 2 }, 3)).toBe(2);
  const plain = { opens: ['skills.list'], round: 1, steps: [{ id: 'wire', text: '', hint: '' }] };
  const first = { opens: ['memory.notes'], round: 3, steps: [{ id: 'trial', text: '', hint: '', trial: { key: 'notebook' } }, { id: 'wire', text: '', hint: '' }] };
  expect(advanceDue(plain, {}, 1, {})).toBe(true);
  expect(advanceDue(plain, { sessionAdvanced: 1 }, 1, {})).toBe(false);
  expect(advanceDue({ ...plain, opens: [] }, {}, 1, {})).toBe(false);
  expect(advanceDue(first, { sessionAdvanced: 2 }, 3, {})).toBe(false);
  expect(advanceDue(first, { sessionAdvanced: 2 }, 3, { notebook: { runId: 'run-1', text: '' } })).toBe(true);
  // 轮次还没改过去，不放。
  expect(advanceDue(first, { sessionAdvanced: 2 }, 2, { notebook: { runId: 'run-1', text: '' } })).toBe(false);
});

it('组件箱和“工具定义”给到第几轮：没有新组件的任务照样往前走；导入的时候、还没先跑一次的时候，先给到前一轮', () => {
  const at = (levelId: string, task: number, fields: Record<string, number>, round: number) => shelfRoundOf(LEVELS.find(([guide]) => guide.levelId === levelId)![0], task, fields, round);
  // 第七关：导入是 0；任务 1 放上清单是 1；任务 2、3 没有新组件，也给到 2、3。
  expect([at('skills-resources', 1, {}, 1), at('skills-resources', 2, { sessionAdvanced: 1 }, 1), at('skills-resources', 3, { sessionAdvanced: 1 }, 2), at('skills-resources', 4, { sessionAdvanced: 1 }, 3)]).toEqual([0, 1, 2, 3]);
  // 第八关：任务 2 加 remember；任务 3 先跑一次，跑完才给“长期记忆”；任务 4、5 都是第 4 轮。
  expect([at('long-term-memory', 1, {}, 1), at('long-term-memory', 2, { sessionAdvanced: 0 }, 2), at('long-term-memory', 3, { sessionAdvanced: 0 }, 3), at('long-term-memory', 3, { sessionAdvanced: 3 }, 3), at('long-term-memory', 4, { sessionAdvanced: 3 }, 4)]).toEqual([1, 2, 2, 3, 4]);
  // 第九、十关：导入时一样都不给，任务 1 起在“工具定义”里加。
  for (const levelId of ['coding-permissions', 'subagents']) expect([at(levelId, 1, {}, 1), at(levelId, 2, { sessionAdvanced: 0 }, 1), at(levelId, 3, { sessionAdvanced: 0 }, 2)], levelId).toEqual([0, 1, 2]);
  // 第六关任务 4 先不给检查用量，任务 3 有的都还在。
  expect([at('context-management', 3, { sessionAdvanced: 2 }, 3), at('context-management', 4, { sessionAdvanced: 2 }, 4), at('context-management', 4, { sessionAdvanced: 4 }, 4), at('context-management', 5, { sessionAdvanced: 4 }, 5)]).toEqual([3, 3, 4, 5]);
});

it('“示例文字”填正做着的这一步认的那封；不用信的几步，填前面那步的；都没说就不管', () => {
  const at = (levelId: string, task: number, step: string) => { const { steps } = LEVELS.find(([guide]) => guide.levelId === levelId)![0].tasks[task - 1]!, index = steps.findIndex(item => item.id === step); expect(index, step).toBeGreaterThanOrEqual(0); return sampleLetter({ steps: steps.map(item => ({ step: item, done: false, hint: '', said: null, trouble: null })), at: index }); };
  // 第七关导入要糖糖那封，不是任务 1 那封；第八关任务 5 是李阿姨那封，不看她改没改过主意。
  expect([at('skills-resources', 1, 'trial'), at('skills-resources', 1, 'context'), at('skills-resources', 2, 'add'), at('skills-resources', 2, 'run')]).toEqual([SKILLS_INPUTS.notice, SKILLS_INPUTS.notice, null, SKILLS_INPUTS.list]);
  expect([at('long-term-memory', 4, 'change'), at('long-term-memory', 5, 'run'), at('long-term-memory', 5, 'compare')]).toEqual([MEMORY_INPUTS.change, MEMORY_PROMPT, MEMORY_PROMPT]);
  // 写了认哪封信的步骤，填的都是那一封。
  for (const [guide] of LEVELS) for (const task of guide.tasks) for (const [index, step] of task.steps.entries()) { const known = step.trial?.letter ?? step.letter; if (known) expect(sampleLetter({ steps: task.steps.map(item => ({ step: item, done: false, hint: '', said: null, trouble: null })), at: index }), `${guide.levelId} ${task.title} ${step.id}`).toBe(known); }
});

it('演示里字已经填在框里：不再叫他点“示例文字”，直接说点哪个按钮；不是这一步的会话、不用信的步骤照旧', () => {
  const step = (levelId: string, id: string) => LEVELS.find(([guide]) => guide.levelId === levelId)![0].tasks.flatMap(task => task.steps).find(item => item.id === id)!, run = (topic: string) => ({ topic, button: '开始运行' }), ready = '字已经填好了，直接点“开始运行”。';
  // 每一关叫他用示例文字的步骤，填好以后都不再出现“点‘示例文字’”，都说直接点哪个。
  for (const [guide] of LEVELS) for (const item of guide.tasks.flatMap(task => task.steps).filter(item => /示例文字/.test(item.text + item.hint) && item.trial?.topic === undefined && item.help?.does !== 'practice' && !(item.help && 'topic' in item.help))) {
    const shown = withFilledBox(item, item.hint, run('any')); expect(shown.filled, `${guide.levelId} ${item.id}`).toBe(ready); expect(shown.text + shown.hint, `${guide.levelId} ${item.id}`).not.toContain('点“示例文字”');
  }
  expect(withFilledBox(step('skills-resources', 'trial'), step('skills-resources', 'trial').hint, run('any'))).toEqual({ text: '用这封信跑一次', hint: '', filled: ready });
  // 第五关只存不跑的那一步，说的是那个按钮；选中的是别人的会话就不说。
  const save = step('session-control', 'save-a'); expect(withFilledBox(save, save.hint, { topic: 'mailing', button: '先存着，不运行' })).toEqual({ text: save.text, hint: '', filled: '字已经填好了，直接点“先存着，不运行”。' });
  expect(withFilledBox(save, save.hint, run('timetable'))).toEqual({ text: save.text, hint: save.hint, filled: null }); expect(withFilledBox(save, save.hint, null).filled).toBeNull();
  const look = step('context-management', 'look'); expect(withFilledBox(look, look.hint, run('rain-night'))).toEqual({ text: look.text, hint: look.hint, filled: null });
});

it('要在新会话里跑的那封，跑过的会话里先不填：叫他新建会话的几步，和它前后要接线、要看的几步都是', () => {
  const at = (levelId: string, task: number) => { const { steps } = LEVELS.find(([guide]) => guide.levelId === levelId)![0].tasks[task - 1]!, all = steps.map(step => ({ step, done: false, hint: '', said: null, trouble: null })); return steps.map((_, index) => sampleForNew({ steps: all, at: index })); };
  // 第八关：任务 1、2、3 都在新会话里跑；任务 4 接着现在的会话改；任务 5 又要新的。
  expect([1, 2, 3, 4, 5].map(task => [...new Set(at('long-term-memory', task))])).toEqual([[true], [true], [true], [false], [true]]);
  // 第七关任务 2 回到原来的会话；第九关任务 2 接着任务 1 那个会话；第十关任务 3 改回次数再新建。
  expect(at('skills-resources', 3)).toEqual([false, false, false, false]); expect(at('coding-permissions', 3)).toEqual([false, false, false, false]); expect(at('subagents', 4)[2]).toBe(true);
  // 第六关一直用一个会话。
  for (const task of [1, 2, 3, 4, 5]) expect(at('context-management', task)).not.toContain(true);
});

it('六关里每个有新组件的任务，各占一轮，放的都是那一轮新出现的组件', () => {
  for (const [guide, definition] of LEVELS) {
    const opened = guide.tasks.filter(task => task.opens.length > 0);
    expect(opened.map(task => task.round)).toEqual([...new Set(opened.map(task => task.round))]);
    for (const task of opened) expect(definition.rounds[task.round - 1]!.opens).toEqual(expect.arrayContaining([...task.opens]));
  }
});

it('只认放不下的那次：正常跑完不算；带进来的接法断了才插补救的一步', () => {
  const six = LEVELS.find(([guide]) => guide.levelId === 'context-management')![0], fill = six.tasks[1]!.steps[0]!;
  expect(fill.trial).toMatchObject({ only: 'overflow' });
  // 带进来的时候规则就认不出的，不催着接回去；认得出、现在断了的才算断。
  const cut = { solution: { agents: [{ flow: { nodes: [], edges: [] } }] } as unknown as SolutionSpec, archives: [] };
  expect(carriedBroken({ ...cut, carried: ['loop', 'load'] }, 'load')).toBe(true); expect(carriedBroken({ ...cut, carried: ['loop'] }, 'load')).toBe(false); expect(carriedBroken(cut, 'load')).toBe(true);
});
it('第六关的字：页面上不再说“桌子”“便签”“组件群”，也不叫“第几轮”', () => {
  const texts = (value: unknown): string[] => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(texts) : value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
  const words = [...texts(levelSixGuide), ...texts(levelSixPage.rounds), ...texts(levelSixPage.lookup), ...texts(levelSixPage.generalHelp)]; expect(words.length).toBeGreaterThan(60);
  for (const word of words) expect(word).not.toMatch(/桌子|便签|组件群|第 ?[0-9一二三四五六] ?轮/);
});

