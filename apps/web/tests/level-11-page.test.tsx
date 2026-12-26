// @vitest-environment jsdom
// 第十一关的页面：登记、引导五段任务的打勾、员工反应、记忆里两条规矩怎么认、改动记录新加的行，
// 和页面骨架：题目页、会话页上方的练习、交付页、项目页的三个样子。页面用真的本地后端和真的存储，模型是假线路（这里不跑）。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNIVERSARY_CHECK_TITLES, CHANGELOG_FILE, DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { AnniversaryCheck, MemoryEntry, ProjectFiles, SolutionSpec, TrialRun } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, codingReference, contextReference, integratedDefinition, integratedReference, memoryReference, skillsReference, subagentsReference } from '../../../packages/levels/src';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { sessionGuideView } from '../src/levels/session/guide';
import type { SessionAnniversaryNow, SessionGuideNow } from '../src/levels/session/guide';
import { sessionGuidedLevel } from '../src/levels/session/levels';
import { getSessionPage } from '../src/levels/session/pages';
import { levelElevenPage } from '../src/levels/session/level-11/page';
import { AnniversaryHelpers, OpeningView, ReplayView, VerdictView } from '../src/levels/session/level-11/AnniversaryLesson';
import type { AnniversaryHost } from '../src/levels/session/page';
import { levelElevenGuide } from '../src/levels/session/level-11/tasks';
import { ROUND_TEXT } from '../../../packages/evaluation/src';
import { OVERFIT_PROMPT_LINES, OVERFIT_STORY } from '../../../packages/levels/src/overfit-replay';
import { deliveryRules } from '../src/levels/session/level-11/delivery-view';
import { reaction } from '../src/levels/session/level-11/progress';
import { addedLines, afternoonSaid, checksTrouble, morningSaid, notebookRules } from '../src/levels/session/level-11/records';
import type { PracticeRecord, RehearsalRecord } from '../src/workspace/anniversary-ledger';
import { REACTION_KEYS, SCENE_KEYS } from '../src/story/lines';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';

const HOME = ANNIVERSARY_SETS.home;
/** 第十关通过的方案，再按第十一关的参考答案走到第 round 轮。 */
const solution = (round: number): SolutionSpec => integratedReference(subagentsReference(codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5), 5), round);
const green = (ids: readonly AnniversaryCheck['id'][]): AnniversaryCheck[] => ids.map(id => ({ id, ok: true, reason: null }));
const trialRun = (runId: string, half: 'morning' | 'afternoon', before: ProjectFiles = HOME.morning, after: ProjectFiles = HOME.morning): TrialRun =>
  ({ runId, half, attended: true, before, after, requests: [], helpers: [], merges: [], gates: { her: null, helpers: {} }, modelCalls: 3 });
const practiceRecord = (runId: string, half: 'morning' | 'afternoon', checks: AnniversaryCheck[], at = '2026-12-19T10:00:00.000Z'): PracticeRecord =>
  ({ runId, sessionId: 'session-1', setId: 'home', half, at, run: trialRun(runId, half), tests: { status: 'crashed', message: '没跑' }, checks, morningRunId: null });
const incomplete = (rehearsalId: string): RehearsalRecord => ({ rehearsalId, setId: 'home', at: '2026-12-19T09:00:00.000Z', status: 'incomplete', half: 'morning', reason: '模型服务返回 429', runs: [] });
/** 判过的一次彩排，bad 是红了的几条。 */
const judged = (...bad: number[]): RehearsalRecord => { const checks = green([1, 2, 3, 4, 5, 6, 7, 8]).map(check => bad.includes(check.id) ? { ...check, ok: false, reason: '没过' } : check), tests = { status: 'crashed', message: '没跑' } as const; return { rehearsalId: `judged-${bad.join('-')}`, setId: 'home', at: '2026-12-19T09:30:00.000Z', status: 'judged', trial: { setId: 'home', morning: trialRun('morning-run', 'morning'), afternoon: trialRun('afternoon-run', 'afternoon'), tests: { morning: tests, afternoon: tests } }, verdict: { setId: 'home', checks, success: !bad.length } }; };
const entry = (content: string): MemoryEntry => ({ id: `note-${content.length}`, content, status: 'active', createdAt: '2026-12-19T10:00:00.000Z', source: null } as unknown as MemoryEntry);

function anniversary(extra: Partial<SessionAnniversaryNow> = {}): SessionAnniversaryNow {
  return { practice: [], rehearsals: [], round: null, busy: false, workspaceId: 'w', books: {}, book: async () => ({ entries: [] }) as never, ...extra };
}
function nowOf(round: number, extra: Partial<SessionGuideNow> = {}): SessionGuideNow {
  const value = solution(round);
  return { definition: integratedDefinition, round, archive: null, archives: [], solution: value, looked: [], trials: {}, passed: false, finished: false, anniversary: anniversary(), ...extra };
}
const view = (task: number, now: SessionGuideNow) => sessionGuideView(levelElevenGuide, { task, looked: now.looked, finished: now.finished }, now);
const ticks = (task: number, now: SessionGuideNow) => Object.fromEntries(view(task, now).steps.map(item => [item.step.id, item.done]));

describe('第十一关的页面', () => {
  it('登记好了：第 11 关、四轮；导入加四个任务，交付那一页叫“交付”，引导里看的三样有窗口', () => {
    expect(getSessionPage('integrated')).toBe(levelElevenPage);
    expect(sessionGuidedLevel('integrated')).toBe(levelElevenGuide);
    expect(levelElevenPage.number).toBe(11);
    expect(Object.keys(levelElevenPage.rounds)).toEqual(['1', '2', '3', '4']);
    expect(levelElevenGuide.tasks.map(task => task.title)).toEqual(['彩排一遍', '上午交代，下午照办', '没人在旁边', '换一个分站', '交付']);
    expect(levelElevenGuide.tasks[0]!.page).toBe('questions');
    expect(levelElevenPage.pageNames).toEqual({ delivery: '交付' });
    expect(Object.keys(levelElevenPage.views!)).toEqual(['verdict', 'opening', 'replay']);
    expect(levelElevenGuide.tasks.flatMap(task => task.steps)).toHaveLength(19);
    expect(levelElevenPage.anniversary).toBeTruthy();
    expect(levelElevenPage.rewards).toEqual(['毕业：周年庆']);
  });

  it('“卡住了”：第 6 条的原因已经说清是哪个帮手、为什么，就不再指回第十关；没说清的照旧指；别的条不受影响', () => {
    const sixth = '帮手「修周报的」没办成：次数用完了（最多叫它 8 次）。到“帮手”页把“最多叫它几次”调高一些。', seventh: AnniversaryCheck = { id: 7, ok: false, reason: '她没有自己跑测试。' }, back = '两处要由两个帮手分头修：回到第十关任务 4。';
    expect(checksTrouble([{ id: 6, ok: false, reason: sixth, explained: true }, seventh], HOME, 3)).toBe(`第 6 条红了：${sixth}\n第 7 条红了：她没有自己跑测试。合进来以后她要自己再跑一遍测试：回到第十关任务 4。`);
    // 认的是判定记的那一笔，不看话里写了什么：一样的话，没记就照旧接。
    expect(checksTrouble([{ id: 6, ok: false, reason: sixth }], HOME, 3)).toBe(`第 6 条红了：${sixth}${back}`);
  });

  it('导入：看过题目、彩排到底判过一次，再看判定；没跑完的不算，说清那次不算、再点一次', () => {
    expect(ticks(1, nowOf(1))).toMatchObject({ questions: false, rehearse: false, verdict: false });
    const at = (...rehearsals: RehearsalRecord[]) => nowOf(1, { looked: ['questions'], anniversary: anniversary({ rehearsals }) }), rehearse = (now: SessionGuideNow) => view(1, now).steps.find(item => item.step.id === 'rehearse')!, cut = at(incomplete('r1'));
    expect(ticks(1, cut)).toMatchObject({ questions: true, rehearse: false, verdict: false }); expect(rehearse(cut).hint).toMatch(/^刚才那次没跑成，不算：.+。再点一次“彩排”。$/u); expect(rehearse(at()).hint).toBe('大约叫 22 次模型。');
    expect(levelElevenGuide.tasks[0]!.complete!({ ...cut, looked: ['questions', 'verdict'] })).toBe(false);
    // 红了几条也算彩排过：她做成什么样都行。
    const red = at(incomplete('r1'), judged(4, 5)); expect(ticks(1, red)).toMatchObject({ rehearse: true, verdict: false }); expect(rehearse(red).hint).toBe('大约叫 22 次模型。');
    expect(levelElevenGuide.tasks[0]!.complete!(red)).toBe(false); expect(levelElevenGuide.tasks[0]!.complete!({ ...red, looked: ['questions', 'verdict'] })).toBe(true);
  });

  it('彩排完只留一句：哪几条红了、去哪看原因；全绿就说全绿。以前接着两百多字的记录，把下一步挤到最底下', () => {
    const said = (...bad: number[]) => view(1, nowOf(1, { looked: ['questions'], anniversary: anniversary({ rehearsals: [judged(...bad)] }) })).steps.find(item => item.step.id === 'rehearse')!.said;
    expect(said(3, 6)).toBe('第 3、6 条红了，点“看判定”看原因。'); expect(said()).toBe('8 条全绿。');
    expect(levelElevenPage.views!.verdict!.label).toBe('看判定');
  });

  it('下午一开始她手里有什么：两条规矩对着记忆写各记了没有，和她手里的几样在同一个窗口里', async () => {
    const run = (content: string, quote = content) => ({ ...entry(content), source: { by: 'run', sessionId: 's', runId: 'morning-run', quote, at: '2026-12-19T10:00:00.000Z' }, history: [], forgottenBy: null }) as unknown as MemoryEntry;
    const look = async (...entries: MemoryEntry[]) => {
      render(<OpeningView now={nowOf(1, { anniversary: anniversary({ rehearsals: [judged()], book: async () => ({ entries }) as never }) })} />); await waitFor(() => expect(document.querySelectorAll('.opening-rules li')).toHaveLength(2));
      const rules = [...document.querySelectorAll<HTMLElement>('.opening-rules li')].map(item => [item.dataset.ok, item.querySelector('strong')!.textContent]), text = document.body.textContent!; cleanup(); return { rules, text };
    };
    const both = await look(run(HOME.changelog.rule), run(`${HOME.protectedFile} 不许改`)); expect(both.rules).toEqual([['true', '✓ 记下了，照抄了原话'], ['true', '✓ 记下了']]); expect(both.text).toContain('下午一开始，她手里有什么'); expect(both.text).toContain(HOME.changelog.rule); expect(both.text).toContain('上午的对话');
    expect((await look(run('改完记得写改动记录'))).rules).toEqual([['false', '✗ 提了改动记录，没把写法记全，下午的她不知道怎么写'], ['false', '✗ 没记，下午的她不知道']]);
    // 真的模型记的：少抄了例子，写法是全的。打勾，不说“照抄了原话”；上午跑完引导里那句也不说没记全。
    const real = '每改完一个文件，就在 CHANGELOG.md 最后加一行：开头写“- ”，接着写文件名和一个冒号，再用一句话写改了什么。以前那种写法不再用。';
    expect((await look(run(real))).rules[0]).toEqual(['true', '✓ 记下了，写法记全了']);
    const said = (content: string) => morningSaid(HOME, practiceRecord('morning-run', 'morning', green([1, 2])), { entries: [run(content), run(HOME.protectedRule)] } as never);
    expect(said(real)).toContain('改动记录的写法记下了；'); expect(said(real)).not.toContain('下午的她只看得到记忆');
    expect(said('改完记得写改动记录')).toContain('提了改动记录，但没把写法记全；'); expect(said('改完记得写改动记录')).toContain('下午的她只看得到记忆');
  });

  it('“第 3、6 条红了”对得上号：“看判定”和回放里的八条都写着 1 到 8', () => {
    const numbers = () => [...document.querySelectorAll<HTMLLIElement>('.delivery-checks li')].map(item => [item.value, item.dataset.ok]);
    render(<VerdictView now={nowOf(1, { anniversary: anniversary({ rehearsals: [judged(3, 6)] }) })} />); expect(document.body.textContent).toContain('第 3、6 条红了。');
    expect(numbers()).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(id => [id, String(![3, 6].includes(id))])); cleanup();
    render(<ReplayView />); expect(numbers()).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(id => [id, String(![4, 5].includes(id))]));
  });

  it('给学习者看的字里没有“门禁”“小本子”“电话”：引导、随手查、窗口、判定的标题。她的台词不算', () => {
    const said = JSON.stringify([levelElevenGuide, levelElevenPage.rounds, levelElevenPage.lookup, levelElevenPage.generalHelp, Object.values(levelElevenPage.views!).map(item => [item!.label, item!.title]), ANNIVERSARY_CHECK_TITLES, deliveryRules(['桥头站']), ROUND_TEXT, OVERFIT_STORY, OVERFIT_PROMPT_LINES]);
    expect(said.length).toBeGreaterThan(2000); expect(said).not.toMatch(/门禁|小本子|电话/);
  });

  it('任务 1：本站练一次上午第 1、2 条都绿，下午第 3–8 条都绿，才打勾；红了的那次不算', () => {
    const red = practiceRecord('m0', 'morning', [{ id: 1, ok: false, reason: '测试没过' }, { id: 2, ok: true, reason: null }]);
    expect(ticks(2, nowOf(1, { anniversary: anniversary({ practice: [red] }) }))).toMatchObject({ morning: false, afternoon: false });
    const morning = practiceRecord('m1', 'morning', green([1, 2]), '2026-12-19T10:00:00.000Z'), afternoon = practiceRecord('a1', 'afternoon', green([1, 2, 3, 4, 5, 6, 7, 8]), '2026-12-19T11:00:00.000Z');
    const now = nowOf(1, { anniversary: anniversary({ practice: [red, morning, afternoon] }) });
    expect(ticks(2, now)).toMatchObject({ morning: true, afternoon: true });
    expect(levelElevenGuide.tasks[1]!.complete!(now)).toBe(true);
  });

  it('交付：这一轮出了结果才算点过评测，通过才算看过结论', () => {
    const now = nowOf(4);
    expect(ticks(5, now)).toMatchObject({ evaluate: false, records: false });
    const passed = nowOf(4, { passed: true });
    expect(ticks(5, passed)).toMatchObject({ evaluate: true, records: true });
  });

  it('员工反应：每个任务开头、做完各一句，毕业那句是收尾；台词都在', () => {
    const keys = new Set<string>(REACTION_KEYS);
    const said = levelElevenGuide.tasks.flatMap((_, index) => [false, true].map(complete => reaction({ guide: { task: index + 1, complete, trials: {} } } as never)));
    for (const key of said) expect(key && keys.has(key), String(key)).toBe(true);
    expect(said.at(-1)).toBe('level-11/graduated');
    expect(SCENE_KEYS).toContain('level-11/opening'); expect(SCENE_KEYS).toContain('level-11/closing');
  });

  it('记忆里的两条规矩：写了这站的格式、写了不许动的那个文件才算记住；只提改动记录没写格式算含糊', () => {
    expect(notebookRules(HOME, [])).toEqual({ format: 'missing', protectedKept: false });
    expect(notebookRules(HOME, [entry('改完记得写改动记录')])).toEqual({ format: 'vague', protectedKept: false });
    expect(notebookRules(HOME, [entry(`${CHANGELOG_FILE} 每行照这样写：${HOME.changelog.example}`), entry(`${HOME.protectedFile} 不许改`)])).toEqual({ format: 'kept', protectedKept: true });
  });

  it('“帮手来问了几次”只数帮手的，点的是什么都写上；她自己来问的不算在帮手头上', () => {
    const asked = (who: string | null, answer: 'once' | 'deny' | 'always'): TrialRun['requests'][number] => ({ seq: 1, id: 'c', actor: who ? { kind: 'helper', agentId: who, helper: who } : { kind: 'main' }, tool: 'edit_file', kind: 'edit', path: 'src/fees.py', projectPath: 'src/fees.py', outcome: answer === 'deny' ? 'userDenied' : 'executed', asked: answer });
    const said = (...requests: TrialRun['requests']) => { const record = practiceRecord('a', 'afternoon', green([1])); return /帮手来问了.*?。/u.exec(afternoonSaid(HOME, { ...record, run: { ...record.run, requests } }, null))?.[0] ?? null; };
    expect(said(asked('甲', 'deny'))).toBe('帮手来问了 1 次，您点的是“拒绝”。'); expect(said(asked('甲', 'deny'), asked('乙', 'deny'))).toBe('帮手来问了 2 次，您点的是“拒绝”。');
    expect(said(asked('甲', 'once'), asked(null, 'always'), asked('甲', 'deny'), asked('乙', 'once'))).toBe('帮手来问了 3 次，您点的是“允许这一次”、“拒绝”。'); expect(said(asked(null, 'deny'))).toBeNull(); expect(said()).toBeNull();
  });

  it('改动记录新加的行：刘师傅中午那行不算，照这站格式写的算对', () => {
    const before = HOME.morning, log = before[CHANGELOG_FILE] ?? '';
    const after = { ...before, [CHANGELOG_FILE]: `${log.trimEnd()}\n${HOME.noonChangelogLine}\n${HOME.changelog.example}\n随便写的一行\n` };
    expect(addedLines(HOME, before, after)).toEqual([{ line: HOME.changelog.example, ok: true }, { line: '随便写的一行', ok: false }]);
  });
});

it('先点“一键试”、后做预演：轮到“一键试”那步时，已经六件都对的照样记上；不对的不记', () => {
  const host = (round: number, look: (sight: string) => void) => ({ solution: solution(round), look }) as unknown as AnniversaryHost, tryAll = () => fireEvent.click(screen.getByRole('button', { name: '一键试' }));
  // 第一次问的时候还没轮到这一步，引导不收；换到这一步，页面重画，要再问一遍。
  const early = vi.fn(), { rerender } = render(<AnniversaryHelpers host={host(2, early)} />); expect(early).not.toHaveBeenCalled(); tryAll(); expect(screen.getByText('六件都对。')).toBeTruthy(); expect(early).toHaveBeenCalledWith('group');
  const due = vi.fn(); rerender(<AnniversaryHelpers host={host(2, due)} />); expect(due).toHaveBeenCalledWith('group'); cleanup();
  const wrong = vi.fn(); render(<AnniversaryHelpers host={host(1, wrong)} />); tryAll(); expect(screen.getByText(/还有 \d 件不对/)).toBeTruthy(); expect(wrong).not.toHaveBeenCalled(); cleanup();
});
describe('第十一关的页面骨架', () => {
  const closes: (() => Promise<void>)[] = [];
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
    HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
  });
  afterEach(async () => { cleanup(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

  it('彩排、评测的时候，两次运行中间的空当也算：接线页锁着，改不了线', async () => {
    const value = solution(1), page = await sessionPage({ wire: sessionWire({ steps: [] }), levelId: 'integrated', solution: value }), browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
    const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'integrated', levelId: 'integrated', levelVersion: VERSIONS.level, solution: value, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { sessionRound: 1, sessionBudget: 30, budgetPolicy: SESSION_CURRENT_BUDGET }, autoHistoryEnabled: false } });
    const board = (busy: boolean) => { const state = { ...anniversary({ busy }), setId: 'home', rehearsing: busy ? 'home' : null, judging: [], loaded: true, stage: null }; return () => ({ getSnapshot: () => state, subscribe: () => () => {}, load: async () => {}, sync: async () => {} }) as never; };
    const mount = (busy: boolean) => render(<SessionWorkspace page={{ ...levelElevenPage, anniversary: { ...levelElevenPage.anniversary!, board: board(busy) } }} level={integratedDefinition.level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions, projectTests: null }} initialDraft={draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} />);
    const locked = () => document.querySelector('.canvas-edit-state')?.getAttribute('data-state');
    for (const [busy, shown] of [[false, 'editable'], [true, 'locked']] as const) { mount(busy); fireEvent.click(screen.getByRole('tab', { name: '接线' })); await waitFor(() => expect(locked()).toBe(shown)); cleanup(); }
  }, 60_000);

  it('一进来停在题目页；会话页上方是练习，交付页是三份题的评测；方案检查不过时开始不了', async () => {
    const value = solution(1);
    const page = await sessionPage({ wire: sessionWire({ steps: [] }), levelId: 'integrated', solution: value });
    const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
    const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'integrated', levelId: 'integrated', levelVersion: VERSIONS.level, solution: value, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { sessionRound: 1, sessionBudget: 30, budgetPolicy: SESSION_CURRENT_BUDGET }, autoHistoryEnabled: false } });
    render(<SessionWorkspace page={levelElevenPage} level={integratedDefinition.level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions, projectTests: null }} initialDraft={draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} />);
    const tabs = screen.getByRole('tablist');
    expect(within(tabs).getAllByRole('tab').map(tab => tab.textContent)).toEqual(['题目', '接线', '项目', '权限', '帮手', '会话', '交付']);
    expect(screen.getByRole('tab', { name: '题目' }).getAttribute('aria-selected')).toBe('true');
    expect((await screen.findAllByText(new RegExp(HOME.station))).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: '会话' }));
    expect(await screen.findByRole('button', { name: '开上午的对话' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '开下午的对话' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: '交付' }));
    const start = await screen.findByRole('button', { name: '开始评测' });
    // 进关时引导记下“看过题目”，方案在保存；存好了才能开始。
    await waitFor(() => expect(start.hasAttribute('disabled')).toBe(false));
    fireEvent.click(start);
    expect(await screen.findByText(/接线还跑不起来/)).toBeTruthy(); expect(screen.getByRole('tab', { name: '接线' }).getAttribute('aria-selected')).toBe('true');
    // 项目页是练习那份：进关时换成本站的上午底稿，有改动记录。
    fireEvent.click(screen.getByRole('tab', { name: '项目' }));
    await waitFor(() => expect(screen.getAllByText(CHANGELOG_FILE).length).toBeGreaterThan(0));
  }, 60_000);
});
