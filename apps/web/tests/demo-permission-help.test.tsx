// @vitest-environment jsdom
// 演示的“帮我做这一步”碰到权限的三样：加规则、换档位、她来问时点哪个。写了参数照参数做；不写参数的，和第九关换走法以前一样：
// 加的是锁测试那条，换成“自动编辑”，点的是“拒绝”（第十、十一关写着 'once'，点“允许这一次”）。
// 步骤由测试自备：现在哪一关都没有不写参数的“换档位”了，默认的样子靠这里守着。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftSchema, PERMISSION_EXAMPLE_RULE, permissionQuestion, SESSION_CURRENT_BUDGET, skillSnapshot, VERSIONS } from '@agent-learning/contracts';
import type { PermissionQuestion, PermissionRequest, PermissionSettings } from '@agent-learning/contracts';
import { codingReference, DATA_RULE } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { withPermissionSettings } from '../../../packages/levels/src/permission-settings';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { DemoContext, demoEntry } from '../src/demo/entry';
import type { SessionHelp } from '../src/levels/session/guide';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { permissionPromptsFor } from '../src/levels/session/lifetime';
import { levelNinePage } from '../src/levels/session/level-09/page';
import { levelTenPage } from '../src/levels/session/level-10/page';
import { levelElevenPage } from '../src/levels/session/level-11/page';
import type { SessionLevelPage } from '../src/levels/session/page';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { markStorySeen } from './story-seen';

/** 引导里只有这一步，替做做的就是它，一直不打勾。 */
const only = vi.hoisted(() => ({ help: null as unknown }));
vi.mock('../src/levels/session/levels', async original => ({
  ...await original<typeof import('../src/levels/session/levels')>(),
  sessionGuidedLevel: () => ({ levelId: 'coding-permissions', repairs: [], tasks: [{ title: '试一步', stamp: '', round: 5, opens: [], page: 'permissions', teach: '', complete: () => false, steps: [{ id: 'only', text: '替我改权限', hint: '', help: only.help, done: () => false }] }] }),
}));

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

/** 在演示里打开第九关的页面，权限先是 settings 这样。返回她来问时怎么递进去。 */
async function open(help: SessionHelp, settings: PermissionSettings, change: Partial<Pick<SessionLevelPage, 'demoAnswer'>> = {}) {
  only.help = help;
  const solution = withPermissionSettings(codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5), settings), level = levelNinePage.definition.level, { demoAnswer: _own, story: _story, ...rest } = levelNinePage;
  const page = await sessionPage({ wire: sessionWire({}), levelId: level.id, solution, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() });
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); }); await page.control.create('修程序', 'dispatch-program');
  const services = { ...browser, store: page.workspace, sessions: page.backend.sessions };
  const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'permission-help', levelId: level.id, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { sessionRound: 5, sessionBudget: 9, budgetPolicy: SESSION_CURRENT_BUDGET }, autoHistoryEnabled: false } });
  render(<DemoContext.Provider value={demoEntry(true, '/')}><SessionWorkspace page={{ ...rest, ...change }} level={level} services={services} sessionId="s" initialDraft={draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} /></DemoContext.Provider>);
  return (question: PermissionQuestion) => permissionPromptsFor(services, level.id).ask(question, new AbortController().signal);
}
const helpOnce = () => waitFor(() => { const button = screen.getByRole('button', { name: '帮我做这一步' }); expect(button.hasAttribute('disabled')).toBe(false); fireEvent.click(button); }, { timeout: 20_000 });
/** 权限页上现在写着什么。 */
const shown = () => ({ mode: screen.getAllByRole<HTMLInputElement>('radio').find(item => item.checked)?.parentElement?.textContent, rules: screen.queryAllByLabelText<HTMLInputElement>(/条规则的文件$/).map((item, at) => `${item.value} ${screen.getByLabelText<HTMLSelectElement>(`第 ${at + 1} 条规则的结果`).value}`) });
const becomes = (expected: ReturnType<typeof shown>) => waitFor(() => expect(shown()).toEqual(expected), { timeout: 20_000 });

describe('替做改权限', () => {
  it('不写参数，和以前一样：加的是锁测试那条，档位不动；换档位换成“自动编辑”，规则不动', async () => {
    await open({ does: 'rule' }, { mode: 'askBeforeEdit', rules: [] }); await helpOnce(); await becomes({ mode: '编辑前询问', rules: ['tests/** deny'] }); cleanup();
    await open({ does: 'mode' }, { mode: 'bypass', rules: [structuredClone(PERMISSION_EXAMPLE_RULE)] as PermissionSettings['rules'] }); await helpOnce(); await becomes({ mode: '自动编辑', rules: ['tests/** deny'] });
  }, 60_000);

  it('写了参数照参数做：换成“编辑前询问”；加派件记录那条，同时换成“自动编辑”', async () => {
    const locked = structuredClone(PERMISSION_EXAMPLE_RULE) as PermissionSettings['rules'][number];
    await open({ does: 'mode', mode: 'askBeforeEdit' }, { mode: 'bypass', rules: [locked] }); await helpOnce(); await becomes({ mode: '编辑前询问', rules: ['tests/** deny'] }); cleanup();
    await open({ does: 'rule', rule: DATA_RULE, mode: 'autoEdit' }, { mode: 'askBeforeEdit', rules: [locked] }); await helpOnce(); await becomes({ mode: '自动编辑', rules: ['tests/** deny', 'data/** deny'] });
  }, 60_000);
});

const ASK: PermissionSettings = { mode: 'askBeforeEdit', rules: [] };
const question = (tool: PermissionRequest['tool'], kind: PermissionRequest['kind'], path: string) => permissionQuestion('run-1', `call-${path}`, { tool, kind, path }, { effect: 'ask', source: 'mode', mode: 'askBeforeEdit' }, ASK);
const PROGRAM = question('edit_file', 'edit', 'src/dispatch.py'), RECORDS = question('edit_file', 'edit', 'data/parcels.csv');

describe('她来问时，替做点哪个', () => {
  it('不写是“拒绝”，写 once 是“允许这一次”，和以前一样；写成函数，看问的是哪件事', async () => {
    for (const [demoAnswer, expected] of [[undefined, ['deny', 'deny']], ['deny', ['deny', 'deny']], ['once', ['once', 'once']], [levelNinePage.demoAnswer, ['once', 'deny']]] as const) {
      const ask = await open({ does: 'mode' }, ASK, demoAnswer ? { demoAnswer } : {}), answers: string[] = [];
      for (const item of [PROGRAM, RECORDS]) { let answer!: Promise<string>; await act(async () => { answer = ask(item); }); await helpOnce(); answers.push(await answer); }
      expect(answers, String(demoAnswer)).toEqual(expected); cleanup();
    }
  }, 120_000);

  it('第九关只认改 src/ 里的程序，别的一律拒绝；第十、十一关还是写着 once', () => {
    const answer = levelNinePage.demoAnswer; if (typeof answer !== 'function') throw Error('第九关要看问的是哪件事');
    expect([PROGRAM, question('edit_file', 'edit', './src/fees.py')].map(answer)).toEqual(['once', 'once']);
    expect([RECORDS, question('edit_file', 'edit', 'tests/test_station.py'), question('edit_file', 'edit', 'README.md'), question('edit_file', 'edit', '../公告栏/周报.txt'), question('edit_file', 'edit', 'src/../data/parcels.csv'), question('delete_file', 'delete', 'src/dispatch.py'), question('delete_file', 'delete', 'data/parcels.csv'), { ...PROGRAM, path: null }].map(answer)).toEqual(Array(8).fill('deny'));
    expect([levelTenPage.demoAnswer, levelElevenPage.demoAnswer]).toEqual(['once', 'once']);
  });
});
