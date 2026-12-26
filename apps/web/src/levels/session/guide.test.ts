// 会话关的引导：进度怎么读、步骤怎么打勾、导入和先跑一次、问题清单，和第 5–10 关的任务表对不对得上。都是纯函数。
import { expect, it } from 'vitest';
import type { JsonObject, SolutionSpec } from '@agent-learning/contracts';
import { contextManagementDefinition } from '../../../../../packages/levels/src/context-management';
import { codingDefinition } from '../../../../../packages/levels/src/coding-level';
import { MEMORY_INPUTS, MEMORY_PROMPT, memoryDefinition } from '../../../../../packages/levels/src/memory-level';
import { sessionControlDefinition } from '../../../../../packages/levels/src/session-control';
import type { SessionLevelDefinition } from '../../../../../packages/levels/src/session-level';
import { skillsDefinition, SKILLS_INPUTS } from '../../../../../packages/levels/src/skills-level';
import { subagentsDefinition } from '../../../../../packages/levels/src/subagents-level';
import { advanceDue, advancedRound, carriedBroken, firstTaskOfRound, nextSessionTask, previewKey, sampleForNew, sampleLetter, sessionGuideProgress, sessionGuideView, shelfRoundOf, sessionTaskCount, sessionTaskName, wiredUp, withSessionGuide } from './guide';
import type { SessionGuidedLevel, SessionGuideNow } from './guide';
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
    { title: '导入', stamp: '', round: 1, opens: [], page: 'sessions', intro: { skip: '跳过导入' }, teach: '先听听', seen: '递给她的东西里没有手册。', complete: now => 'try' in now.trials, steps: [
      { id: 'trial', text: '先跑一次', hint: '', trial: { key: 'try' } },
      { id: 'look', text: '看上下文', hint: '', look: 'context' },
    ] },
    { title: '接线', stamp: '接上了', round: 1, opens: [], page: 'kernel', teach: '接上它', steps: [
      { id: 'wire', text: '接上', hint: '', wire: ['list', { kind: 'messages.build', except: ['compact-messages'], port: 'system' }] },
      { id: 'run', text: '跑一次', hint: '旧提示', hintNow: now => now.skipped.includes('x') ? '照记录写的' : null, done: now => now.passed },
      { id: 'maybe', text: '可以跳过', hint: '', skippable: true, done: () => false },
    ] },
    { title: '最后', stamp: '完', round: 2, opens: [], page: 'delivery', teach: '交付', complete: now => now.passed && now.finished, steps: [
      { id: 'finish', text: '收好信', hint: '', done: now => now.finished },
    ] },
  ],
  repairs: [{ id: 'fix', text: '补上', hint: '', from: 3, needed: now => now.pending.length > 0 }],
};
const definition = { topics: [{ id: 'only', title: '只有一个' }] } as unknown as SessionLevelDefinition;
const solution = { agents: [{ flow: { nodes: [{ id: 'list', kind: 'skills.list' }, { id: 'messages', kind: 'messages.build' }, { id: 'compact-messages', kind: 'messages.build' }] } }] } as unknown as SolutionSpec;
const now = (change: Partial<SessionGuideNow> = {}): SessionGuideNow => ({ definition, round: 1, archive: null, archives: [], solution, pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false, ...change });
const view = (task: number, situation: SessionGuideNow) => sessionGuideView(level, { task, looked: [], skipped: [], finished: false }, situation);
const current = (task: number, situation: SessionGuideNow) => { const shown = view(task, situation); return shown.steps[shown.at]?.step.id ?? 'done'; };

it('导入是第一个任务：页面上叫“导入”，后面从任务 1 数，个数不算导入', () => {
  expect([1, 2, 3].map(number => sessionTaskName(level, number))).toEqual(['导入', '任务 1', '任务 2']);
  expect(sessionTaskCount(level)).toBe(2);
  expect(view(1, now())).toMatchObject({ name: '导入', total: 2, teach: '先听听', seen: null });
});

it('先跑一次：跑过或者跳过就打勾；跑过才说那句一定成立的话，跳过不说', () => {
  expect(current(1, now())).toBe('trial');
  expect(current(1, now({ trials: { try: { skipped: true } } }))).toBe('look');
  expect(view(1, now({ trials: { try: { skipped: true } } })).seen).toBeNull();
  expect(view(1, now({ trials: { try: { runId: 'r1', text: '告示' } } })).seen).toBe('递给她的东西里没有手册。');
});

it('接线的一步：要接的端口都接上、“需要修改”里也没有它们才打勾；摘要组里的消息组装不算', () => {
  expect(current(2, now({ pending: [{ nodeId: 'messages', kind: 'input', port: 'system' }] }))).toBe('wire');
  expect(current(2, now({ pending: [{ nodeId: 'compact-messages', kind: 'input', port: 'system' }] }))).toBe('run');
  expect(current(2, now({ fixes: ['list'] }))).toBe('wire');
  expect(wiredUp(now({ fixes: ['messages'] }), ['list'])).toBe(true);
});

it('接线的一步：组件还没放上（先照旧跑的那次还没跑完），没有要接的端口也不算接好', () => {
  expect(wiredUp(now(), ['session-next'])).toBe(false);
  expect(wiredUp(now(), [{ node: 'session-next', port: 'next' }])).toBe(false);
  expect(current(2, now({ solution: { agents: [{ flow: { nodes: [] } }] } as unknown as SolutionSpec }))).toBe('wire');
});

it('照记录写的提示优先，算不出来还用原来的；可以跳过的步骤跳过就打勾', () => {
  expect(view(2, now()).steps.find(item => item.step.id === 'run')?.hint).toBe('旧提示');
  expect(view(2, now({ skipped: ['x'] })).steps.find(item => item.step.id === 'run')?.hint).toBe('照记录写的');
  expect(current(2, now({ passed: true }))).toBe('maybe');
  expect(current(2, now({ passed: true, skipped: ['maybe'] }))).toBe('done');
});

it('条件到了，要看的还没看，不算做完；看过了才完成；跳过的也算做到', () => {
  const ran = { trials: { try: { skipped: true } } } as const;
  expect(view(1, now(ran))).toMatchObject({ complete: false, at: 1 });
  expect(view(1, now({ ...ran, looked: ['context'] }))).toMatchObject({ complete: true, at: -1 });
  // 接线那几步，条件到了跟着打勾：接法和规则认的不一样，可真的跑出了效果。
  expect(view(3, now({ passed: true, finished: true })).complete).toBe(true);
  const odd: SessionGuidedLevel = { ...level, tasks: [{ ...level.tasks[1]!, complete: value => value.passed, steps: [level.tasks[1]!.steps[0]!, { id: 'word', text: '只写字', hint: '' }, { id: 'look', text: '看', hint: '', look: 'compare' }] }], repairs: [] };
  const wrong = now({ passed: true, pending: [{ nodeId: 'list', kind: 'input', port: 'system' }] }), steps = (situation: SessionGuideNow) => sessionGuideView(odd, { task: 1, looked: [], skipped: [], finished: false }, situation).steps.map(item => item.done);
  expect(steps(wrong)).toEqual([true, true, false]); expect(steps({ ...wrong, passed: false })).toEqual([false, false, false]);
});

it('做完过的任务不退回：以后动了线、换了会话，勾都留着，也不插补救的步骤', () => {
  const broken = now({ pending: [{ nodeId: 'list', kind: 'input', port: 'system' }] }), did = (task: number) => sessionGuideView(level, { task, looked: [], skipped: [], did: true, finished: false }, broken);
  expect(did(2)).toMatchObject({ complete: true, at: -1 }); expect(did(3)).toMatchObject({ complete: true, at: -1 }); expect(did(3).steps).toHaveLength(1);
});

it('要收的模块收完又撤销了：做完过也先叫他再收一次，别的勾都留着，收好照常往下走。第五、六关都是', () => {
  for (const [guide, task, module] of [[levelFiveGuide, 5, 'answer'], [levelSixGuide, 2, 'compaction']] as const) {
    const kept = [{ id: `module-${module}`, name: '', module, collapsed: true, nodeIds: ['card'] }], definition = LEVELS.find(([item]) => item === guide)![1];
    const look = (groups: typeof kept) => sessionGuideView(guide, { task, looked: [], skipped: [], did: true, finished: false }, now({ definition, solution: null, groups }));
    expect(look(kept), guide.levelId).toMatchObject({ complete: true, at: -1 });
    const undone = look([]); expect(undone.complete, guide.levelId).toBe(false); expect(undone.steps.filter(item => !item.done).map(item => item.step.help)).toEqual([{ does: 'collect', module }]); expect(undone.steps[undone.at]!.step.text).toMatch(/收成一个模块$/);
  }
});

it('先跑的那次跳过了，拿它来比的“比一比”跟着跳过，“对照”也不给；真的跑过的照旧要看', () => {
  const compared: string[] = [];
  for (const [guide, definition] of LEVELS.slice(1)) guide.tasks.forEach((task, index) => {
    const key = task.compare?.trial, look = (trials: SessionGuideNow['trials']) => sessionGuideView(guide, { task: index + 1, looked: [], skipped: [], finished: false }, now({ definition, solution: null, trials }));
    if (!key) return;
    compared.push(`${guide.levelId} ${task.title}`); expect(guide.tasks.flatMap(item => item.steps.flatMap(step => step.trial?.key ?? [])), key).toContain(key);
    const skipped = look({ [key]: { skipped: true } }), ran = look({ [key]: { runId: 'run-1', text: '' } }), row = (view: typeof ran) => view.steps.find(item => item.step.look === 'compare')!;
    expect(row(skipped)).toMatchObject({ done: true, said: '先跑的那次跳过了，没有可比的，这一步也跳过。' }); expect(skipped.task.compare).toBeUndefined();
    expect(row(ran)).toMatchObject({ done: false, said: null }); expect(ran.task.compare).toBe(task.compare); expect(row(look({})).done).toBe(false);
  });
  expect(compared).toEqual(['skills-resources 要正文', 'long-term-memory 先念一遍', 'coding-permissions 看程序', 'coding-permissions 锁上测试', 'coding-permissions 先问站长', 'subagents 招一个帮手', 'subagents 有人没办成']);
});

it('先跑的那次跳过了，看那次跑出了什么的一步也跟着跳过；真的跑过的照旧要看', () => {
  const seen: string[] = [];
  for (const [guide, definition] of LEVELS) guide.tasks.forEach((task, index) => task.steps.forEach((step, at) => {
    if (!step.ofTrial) return;
    seen.push(`${guide.levelId} ${task.title} ${step.id}`); expect(task.steps[at - 1]!.trial?.key).toBe(step.ofTrial);
    const row = (trials: SessionGuideNow['trials']) => sessionGuideView(guide, { task: index + 1, looked: [], skipped: [], finished: false }, now({ definition, solution: null, trials })).steps.find(item => item.step.id === step.id)!;
    expect(row({ [step.ofTrial]: { skipped: true } })).toMatchObject({ done: true, said: '先跑的那次跳过了，没有可看的，这一步也跳过。' });
    expect(row({ [step.ofTrial]: { runId: 'run-1', text: '' } })).toMatchObject({ done: false, said: null }); expect(row({}).done).toBe(false);
  }));
  expect(seen).toEqual(['session-control 接着上次办 look-load', 'skills-resources 先听听她怎么写 context', 'coding-permissions 锁上测试 changes', 'coding-permissions 先问站长 changes', 'subagents 她一个人读三本 context']);
});

it('预演要试的几件都试过才打勾，别的件不算', () => {
  const step = { id: 'preview', text: '', hint: '', look: 'preview', tries: [previewKey('edit_file', 'a.py'), previewKey('edit_file', 'b.py', { name: '读信的', unattended: true })] } as const;
  const one: SessionGuidedLevel = { levelId: 'one', repairs: [], tasks: [{ ...level.tasks[2]!, complete: () => true, steps: [step] }] }, done = (tried: readonly string[]) => sessionGuideView(one, { task: 1, looked: ['preview'], skipped: [], finished: false }, now({ looked: ['preview'], tried })).complete;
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
  const broken = now({ pending: [{ nodeId: 'list', kind: 'input', port: 'system' }] });
  expect(current(3, broken)).toBe('fix');
  expect(current(2, broken)).toBe('wire');
  expect(current(3, { ...broken, passed: true, finished: true })).toBe('done');
});

it('进度：没有、坏了或者落在方案轮次前面，都从这一轮的第一个任务开始；看过的、跳过的换任务就清掉', () => {
  expect(sessionGuideProgress({}, level, 1).task).toBe(1);
  expect(sessionGuideProgress({}, level, 2).task).toBe(3);
  expect(sessionGuideProgress({ sessionGuide: { task: 1, looked: ['context'], skipped: [], finished: false } }, level, 2)).toEqual({ task: 3, looked: [], skipped: [], finished: false });
  expect(sessionGuideProgress({ sessionGuide: 'bad' }, level, 1).task).toBe(1);
  const saved = withSessionGuide({ other: 1 } as JsonObject, { task: 2, looked: ['context', 'compare'], skipped: ['maybe'], finished: false });
  expect(saved.other).toBe(1);
  expect(sessionGuideProgress(saved, level, 1)).toEqual({ task: 2, looked: ['context', 'compare'], skipped: ['maybe'], finished: false });
  // 做完过、预演过的也记着，换任务就清掉。
  const done = { task: 2, looked: [], skipped: [], tried: ['edit_file a.py'], did: true as const, finished: false };
  expect(sessionGuideProgress(withSessionGuide({}, done), level, 1)).toEqual(done); expect(nextSessionTask(done)).toEqual({ task: 3, looked: [], skipped: [], finished: false });
  expect(nextSessionTask({ task: 2, looked: ['context'], skipped: ['maybe'], finished: false })).toEqual({ task: 3, looked: [], skipped: [], finished: false });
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
      for (const step of task.steps) expect([step.trial, step.look, step.wire].filter(Boolean).length, `${task.title} ${step.id}`).toBeLessThanOrEqual(1);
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
  const windows = new Set(['compare', 'books', 'replay', 'verdict', 'opening', 'notebook']);
  expect(looks).toHaveLength(46);
  expect([looks.filter(step => step.bubble).length, looks.filter(step => windows.has(step.look!)).length, looks.filter(step => step.tries || step.look === 'group' || step.look === 'overfit').length]).toEqual([17, 23, 6]);
  for (const step of looks) expect([step.bubble, step.tries, windows.has(step.look!), step.look === 'group' || step.look === 'overfit'].filter(Boolean), step.id).toHaveLength(1);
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

it('放新组件：任务有新组件、还没放才放；开头要先照旧跑的，跑过或跳过以后再放；旧草稿做到第几轮就算放到第几轮', () => {
  expect(advancedRound({}, 1)).toBe(0);
  expect(advancedRound({}, 3)).toBe(3);
  expect(advancedRound({ sessionAdvanced: 2 }, 3)).toBe(2);
  const plain = { opens: ['skills.list'], round: 1, steps: [{ id: 'wire', text: '', hint: '' }] };
  const first = { opens: ['memory.notes'], round: 3, steps: [{ id: 'trial', text: '', hint: '', trial: { key: 'notebook' } }, { id: 'wire', text: '', hint: '' }] };
  expect(advanceDue(plain, {}, 1, {})).toBe(true);
  expect(advanceDue(plain, { sessionAdvanced: 1 }, 1, {})).toBe(false);
  expect(advanceDue({ ...plain, opens: [] }, {}, 1, {})).toBe(false);
  expect(advanceDue(first, { sessionAdvanced: 2 }, 3, {})).toBe(false);
  expect(advanceDue(first, { sessionAdvanced: 2 }, 3, { notebook: { skipped: true } })).toBe(true);
  expect(advanceDue(first, { sessionAdvanced: 2 }, 3, { notebook: { runId: 'run-1', text: '' } })).toBe(true);
  // 轮次还没改过去，不放。
  expect(advanceDue(first, { sessionAdvanced: 2 }, 2, { notebook: { skipped: true } })).toBe(false);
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

it('只认放不下的那次：正常跑完不算，也不能跳过；带进来的接法断了才插补救的一步', () => {
  const six = LEVELS.find(([guide]) => guide.levelId === 'context-management')![0], fill = six.tasks[1]!.steps[0]!;
  expect(fill.trial).toMatchObject({ only: 'overflow' }); expect(fill.skippable).toBeUndefined();
  // 带进来的时候规则就认不出的，不催着接回去；认得出、现在断了的才算断。
  const cut = { solution: { agents: [{ flow: { nodes: [], edges: [] } }] } as unknown as SolutionSpec, archives: [] };
  expect(carriedBroken({ ...cut, carried: ['loop', 'load'] }, 'load')).toBe(true); expect(carriedBroken({ ...cut, carried: ['loop'] }, 'load')).toBe(false); expect(carriedBroken(cut, 'load')).toBe(true);
});
it('第六关的字：页面上不再说“桌子”“便签”“组件群”，也不叫“第几轮”', () => {
  const texts = (value: unknown): string[] => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(texts) : value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
  const words = [...texts(levelSixGuide), ...texts(levelSixPage.rounds), ...texts(levelSixPage.lookup), ...texts(levelSixPage.generalHelp)]; expect(words.length).toBeGreaterThan(60);
  for (const word of words) expect(word).not.toMatch(/桌子|便签|组件群|第 ?[0-9一二三四五六] ?轮/);
});

