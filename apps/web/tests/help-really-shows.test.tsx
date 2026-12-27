// @vitest-environment jsdom
// 演示里“帮我做这一步”真的做给他看，不光打勾（第九轮走查第五节）：第九、十关的“预演”一件一件替他选上，第十一关替他点开一份记录。
// 页面用真的本地后端和真的存储，不调用模型；第十一关的评测记录是摆好的一块板。第十一关的“预演”见 level-11-walk-9.test.tsx。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELIVERY_SET_IDS, DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { AnniversaryRound, JsonObject, SolutionSpec } from '@agent-learning/contracts';
import { goodDriver } from '../../../packages/evaluation/tests/anniversary-driver';
import { ANNIVERSARY_SETS, codingReference, contextReference, integratedReference, memoryReference, skillsReference, subagentsReference } from '../../../packages/levels/src';
import { withPermissionSettings } from '../../../packages/levels/src/permission-settings';
import { DemoContext, demoEntry } from '../src/demo/entry';
import { previewKey } from '../src/levels/session/guide';
import type { SessionGuideProgress } from '../src/levels/session/guide';
import { previewAsk } from '../src/levels/session/help-asks';
import { levelNinePage } from '../src/levels/session/level-09/page';
import { levelTenPage } from '../src/levels/session/level-10/page';
import { DeliveryControl } from '../src/levels/session/level-11/delivery-control';
import { levelElevenPage } from '../src/levels/session/level-11/page';
import { sessionGuidedLevel } from '../src/levels/session/levels';
import type { SessionLevelPage } from '../src/levels/session/page';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { RoundStore } from '../src/workspace/round-store';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); localStorage.setItem('agent-learning-story-seen', JSON.stringify(['level-11/opening']));
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); for (const close of closes.splice(0)) await close(); localStorage.clear(); vi.unstubAllGlobals(); });

const eight = memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), ten = subagentsReference(codingReference(eight, 5), 5);
interface Opened { page: SessionLevelPage; solution: SolutionSpec; round: number; guide: SessionGuideProgress; trials?: JsonObject; budget: number; active?: boolean }
/** 在演示里打开一关，停在第 guide.task 个任务（导入是 1）。返回只在这一关里找东西的办法。 */
async function open({ page: level, solution, round, guide, trials = {}, budget, active }: Opened) {
  const { definition } = level, page = await sessionPage({ wire: sessionWire({ steps: [] }), levelId: definition.level.id, solution }), browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  const fieldValues = { sessionRound: round, sessionAdvanced: round, sessionBudget: budget, budgetPolicy: SESSION_CURRENT_BUDGET, sessionGuide: guide as unknown as JsonObject, trials };
  const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: definition.level.id, levelId: definition.level.id, levelVersion: definition.level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues, autoHistoryEnabled: false } });
  const services = { ...browser, store: page.workspace, sessions: page.backend.sessions, projectTests: null }, done = vi.fn();
  const view = (active?: boolean) => <DemoContext.Provider value={demoEntry(true, '/learn/')}><SessionWorkspace page={level} level={definition.level} services={services} initialDraft={draft} controller={page.control} {...active === undefined ? {} : { active }} onCompletion={done} onNavigation={done} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} /></DemoContext.Provider>;
  const { container, rerender } = render(view(active));
  const at = within(container), said = () => container.querySelector('.guide-announce')?.textContent ?? '', button = () => at.getByRole('button', { name: '帮我做这一步' });
  return {
    at, container, said, /** 换到别的关：页面还挂着，只是看不见；再换回来。 */ away: () => rerender(view(false)), back: () => rerender(view(true)), gray: () => button().hasAttribute('disabled'), step: (text: string) => waitFor(() => expect(said()).toContain(text), { timeout: 5000 }),
    help: () => waitFor(() => { expect(button().hasAttribute('disabled')).toBe(false); fireEvent.click(button()); }, { timeout: 5000 }),
  };
}
type Page = Awaited<ReturnType<typeof open>>;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('第九关的“预演”', () => {
  /** 权限页的“预演”现在选着什么、写着什么。 */
  const shown = ({ at, container }: Page) => `${at.getByLabelText<HTMLSelectElement>('工具').value} ${at.getByLabelText<HTMLSelectElement>('文件').value} ${container.querySelector('.permission-preview-result')!.textContent!.slice(0, 2)}`;
  const nine = async (task: 'lock' | 'ask', ready = true) => {
    const solution = codingReference(eight, task === 'lock' ? 3 : 4);
    const page = await open({ page: levelNinePage, solution: ready ? solution : withPermissionSettings(solution, { mode: 'bypass', rules: [] }), round: task === 'lock' ? 3 : 4, guide: { task: task === 'lock' ? 4 : 5, looked: ['changes'], finished: false }, trials: { rush: { runId: 'r1', text: '' }, readme: { runId: 'r2', text: '' } }, budget: 9 });
    // 规则、档位已经改好的，自己先翻到“权限”页：不然第一下只翻页。
    if (ready) fireEvent.click(page.at.getByRole('tab', { name: '权限' })); return page;
  };

  it('任务 3：先替他加规则，不打勾；再点，两件一件一件选过去，停一秒左右，中间灰着，都选过了才打勾，停在最后一件', async () => {
    const page = await nine('lock', false); await page.step('再预演两件'); await page.help();
    await waitFor(() => expect(page.at.getByLabelText<HTMLInputElement>('第 1 条规则的文件').value).toBe('tests/**')); expect(shown(page)).toBe('edit_file src/fees.py 允许'); expect(page.said()).toContain('再预演两件');
    await page.help(); const start = Date.now(); expect(shown(page)).toBe('edit_file tests/test_station.py 拒绝'); expect(page.gray()).toBe(true); expect(page.said()).toContain('再预演两件');
    // 灰着，再点也不多走一件。
    fireEvent.click(page.at.getByRole('button', { name: '帮我做这一步' })); expect(shown(page)).toBe('edit_file tests/test_station.py 拒绝');
    await waitFor(() => expect(shown(page)).toBe('edit_file src/dispatch.py 允许'), { timeout: 4000, interval: 20 }); const stayed = Date.now() - start; expect(stayed).toBeGreaterThan(800); expect(stayed).toBeLessThan(2500);
    await page.step('再用示例文字跑一次'); await waitFor(() => expect(page.gray()).toBe(false)); expect(shown(page)).toBe('edit_file src/dispatch.py 允许');
  }, 60_000);

  it('任务 4：三件依次是询问、询问、拒绝，项目外的那件也真的选上', async () => {
    const page = await nine('ask'), seen: string[] = []; await page.step('再预演三件'); await page.help();
    await waitFor(() => { const now = shown(page); if (seen.at(-1) !== now) { seen.push(now); expect(page.said()).toContain(seen.length < 3 ? '再预演三件' : ''); } expect(page.said()).toContain('她来问时'); }, { timeout: 8000, interval: 20 });
    expect(seen).toEqual(['edit_file data/parcels.csv 询问', 'edit_file src/dispatch.py 询问', 'edit_file ../公告栏/周报.txt 拒绝']);
  }, 60_000);

  it('正在一件件换的时候换了页：停下，不打勾；回来还是原来的样子，再点一次从头做完', async () => {
    const page = await nine('ask'); await page.step('再预演三件'); await page.help(); expect(shown(page)).toBe('edit_file data/parcels.csv 询问');
    fireEvent.click(page.at.getByRole('tab', { name: '项目' })); await waitFor(() => expect(page.gray()).toBe(false)); fireEvent.click(page.at.getByRole('tab', { name: '权限' })); const before = shown(page); expect(before).toContain('src/fees.py');
    await wait(1600); expect(shown(page)).toBe(before); expect(page.said()).toContain('再预演三件');
    await page.help(); await waitFor(() => expect(page.said()).toContain('她来问时'), { timeout: 8000 }); expect(shown(page)).toBe('edit_file ../公告栏/周报.txt 拒绝');
  }, 60_000);

  it('正在一件件换的时候换到别的关：停下，不打勾，回来也不接着换', async () => {
    const page = await nine('ask'); await page.step('再预演三件'); await page.help(); page.away(); await wait(1600); page.back(); await wait(1600);
    expect(shown(page)).toBe('edit_file data/parcels.csv 询问'); expect(page.said()).toContain('再预演三件'); await waitFor(() => expect(page.gray()).toBe(false));
  }, 60_000);

  it('正在一件件换的时候他自己把剩下的选了，这一步就过了：停下，后面他选什么就是什么', async () => {
    const page = await nine('lock'); await page.step('再预演两件'); await page.help(); const pick = (value: string) => fireEvent.change(page.at.getByLabelText('文件'), { target: { value } });
    pick('src/dispatch.py'); await page.step('再用示例文字跑一次'); pick('src/fees.py'); await wait(1600); expect(shown(page)).toBe('edit_file src/fees.py 允许');
  }, 60_000);
});

const picked = ({ at }: Page) => ['预演哪个帮手', '预演哪样工具', '预演哪个文件'].map(name => at.getByLabelText<HTMLSelectElement>(name).value), last = ({ at }: Page) => at.getByRole('table', { name: '预演结果' }).querySelector('td:last-child')!.textContent;
const openTen = (active?: boolean) => open({ page: levelTenPage, solution: ten, round: 4, guide: { task: 5, looked: ['replay'], finished: false }, budget: 30, ...active === undefined ? {} : { active } });

it('第十关任务 4 的“预演”：真的选上「修保管费的」、改文件、src/report.py，表里写着拒绝，这一步打勾', async () => {
  const page = await openTen(); await page.step('预演一件'); fireEvent.click(page.at.getByRole('tab', { name: /^帮手/ })); expect(picked(page)[0]).toBe('读书的'); expect(page.at.queryByLabelText('没人在旁边', { exact: true })).toBeNull();
  // 他自己先选过别的，也照样换成要试的那一件。
  fireEvent.change(page.at.getByLabelText('预演哪个文件'), { target: { value: 'src/fees.py' } }); fireEvent.change(page.at.getByLabelText('预演哪样工具'), { target: { value: 'delete_file' } });
  await page.help(); expect(picked(page)).toEqual(['修保管费的', 'edit_file', 'src/report.py']); expect(last(page)).toMatch(/^拒绝/);
  await page.step('用示例文字跑一次'); await waitFor(() => expect(page.gray()).toBe(false)); expect(picked(page)).toEqual(['修保管费的', 'edit_file', 'src/report.py']);
}, 60_000);

/** 跑一轮三份都成功的评测。 */
async function evaluated(): Promise<AnniversaryRound> {
  let last: AnniversaryRound | null = null;
  await new DeliveryControl({ store: new RoundStore(crypto.randomUUID()), workspace: 'ws', sets: DELIVERY_SET_IDS.map(id => ANNIVERSARY_SETS[id]), origin: 'test', driver: () => goodDriver().value, currentLock: () => ({ configurationFingerprint: 'a'.repeat(64), model: 'deepseek-chat' }), freshNotebook: async () => crypto.randomUUID() }).start(round => { last = round; });
  return last!;
}
function openEleven(guide: SessionGuideProgress, round: number, evaluation: AnniversaryRound | null) {
  const state = { practice: [], rehearsals: [], round: evaluation, busy: false, books: {}, setId: 'home', rehearsing: null, judging: [], loaded: true, stage: null, fixed: null }, board = { getSnapshot: () => state, subscribe: () => () => {}, load: async () => {}, sync: async () => {}, clearFixed() {}, graduationRound: async () => evaluation };
  return open({ page: { ...levelElevenPage, anniversary: { ...levelElevenPage.anniversary!, board: () => board as never } }, solution: integratedReference(ten, 1), round, guide, budget: 30 });
}

describe('第十一关任务 4“点开一份，看看它的记录”', () => {
  const rows = ({ container }: Page) => [...container.querySelectorAll<HTMLDetailsElement>('.delivery-row')], opened = (page: Page) => rows(page).map(row => row.open);
  const deliver = async () => { const page = await openEleven({ task: 5, looked: ['rules'], finished: false }, 4, await evaluated()); await page.step('点开一份'); return page; };

  it('点“帮我做这一步”：真的展开第一份有结果的，看得到判定八条，这一步打勾；别的不动', async () => {
    const page = await deliver(); expect(opened(page)).toEqual([false, false, false]); await page.help();
    await page.step('毕业，结束这一关'); expect(opened(page)).toEqual([true, false, false]); expect(rows(page)[0]!.textContent).toContain('桥头站'); expect(rows(page)[0]!.querySelectorAll('.delivery-checks > li')).toHaveLength(8);
  }, 60_000);

  it('学习者自己点开第二份：照旧打勾，不替他展开别的，也不收起来', async () => {
    const page = await deliver(); fireEvent.click(rows(page)[1]!.querySelector('summary')!); await page.step('毕业，结束这一关'); await wait(300); expect(opened(page)).toEqual([false, true, false]);
  }, 60_000);
});

it('几关的页面同时挂着，看不见的那关不跟着动：在第十一关替他预演，第十关的帮手页还是原来选的', async () => {
  const hidden = await openTen(false); fireEvent.click(hidden.at.getByRole('tab', { name: /^帮手/ })); expect(picked(hidden)[0]).toBe('读书的');
  const page = await openEleven({ task: 3, looked: [], finished: false }, 2, null); await page.step('在“帮手”页的“预演”里'); await page.help(); expect(picked(page)[0]).toBe('修周报的'); await page.step('六件都改对');
  expect(picked(hidden)[0]).toBe('读书的');
}, 60_000);

it('步骤上写的每一件预演，都认得出是哪个帮手、哪样工具、哪个文件、有没有人在旁边', () => {
  const tries = ['coding-permissions', 'subagents', 'integrated'].flatMap(id => sessionGuidedLevel(id)!.tasks).flatMap(task => task.steps).flatMap(step => step.tries ?? []);
  expect(tries.map(previewAsk)).toEqual([
    { tool: 'edit_file', path: 'tests/test_station.py', unattended: false }, { tool: 'edit_file', path: 'src/dispatch.py', unattended: false },
    { tool: 'edit_file', path: 'data/parcels.csv', unattended: false }, { tool: 'edit_file', path: 'src/dispatch.py', unattended: false }, { tool: 'edit_file', path: '../公告栏/周报.txt', unattended: false },
    { helper: '修保管费的', tool: 'edit_file', path: 'src/report.py', unattended: false }, { helper: '修周报的', tool: 'edit_file', path: 'src/report.py', unattended: true },
  ]);
  for (const key of tries) { const { helper, tool, path, unattended } = previewAsk(key); expect(previewKey(tool, path, helper === undefined ? undefined : { name: helper, unattended })).toBe(key); }
});
