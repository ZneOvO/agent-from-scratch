// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, VERSIONS, SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import { getLevel, sessionControlLevel } from '../../../packages/levels/src';
import { sessionKernelFixture } from '../../../packages/authoring/fixtures/session';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelFivePage } from '../src/levels/session/level-05/page';
import { applySessionConnection, sessionConnectionSelections } from '../src/levels/session/SessionConnection';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { HttpApiClient } from '../src/api/client';
import { RunObserver } from '../src/workspace/observer';
import { modelBinding } from '../src/credentials/connection-metadata';
import { officialConnection } from '../src/credentials/connection-controller';
import { connectionFixture, workspaceId } from './connection-fixture';
import { gate, sessionPage, sessionWire, until } from '../../../tests/fixtures/level05/page';
import type { WireOptions } from '../../../tests/fixtures/level05/page';
import { budgetChoice } from '../src/workspace/output-budget-migration';
import { markStorySeen } from './story-seen';
const closes: (() => Promise<void>)[] = [];
/** 还用老接线页的样子（第六关起）：能“撤销上次组件配置”，模型从清单上打开。第五关换成画布以后没有这两样。 */
const { canvas: _canvas, ...oldWiringPage } = levelFivePage;
/** 第五关：右上角“运行设置”里点组件名，打开它的模型连接。双击画布上的 LLM Call 是同一个。 */
async function openModel(ui: ReturnType<typeof render>, name: string) { fireEvent.click(ui.getByRole('button', { name: '运行设置' })); fireEvent.click(ui.getByRole('button', { name })); await ui.findByRole('dialog'); }
beforeEach(() => {
  markStorySeen();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.spyOn(RunObserver.prototype, 'watch').mockResolvedValue(); // Legacy trace view is not a controller authority.
});
afterEach(async () => { cleanup(); await Promise.all(closes.splice(0).map(close => close())); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
/** 一个真的第五关后端，加上页面要用的服务。模型连接由 h 这个替身管，和会话的运行互不影响。 */
async function opened(h: ReturnType<typeof connectionFixture>, options: WireOptions = {}) {
  const wire = sessionWire(options), page = await sessionPage({ wire }), browser = createBrowserWorkspace({ api: Object.assign(new HttpApiClient(), h.api), databaseName: crypto.randomUUID() });
  closes.push(async () => { await page.close(); await browser.store.close(); });
  return { page, wire, services: { ...browser, store: page.workspace, sessions: page.backend.sessions }, sessionStore: page.store, controller: page.control };
}
function draft() {
  const solution = sessionKernelFixture(), node = solution.agents[0]!.flow.nodes.find(node => node.id === 'call')!;
  solution.agents[0]!.flow.nodes.push({ ...structuredClone(node), id: 'second', config: { ...node.config, bindingId: 'second-model' } });
  const firstId = String(node.config.bindingId), A = officialConnection('A'), B = officialConnection('B');
  solution.bindings = solution.bindings.map(binding => binding.kind === 'model' ? modelBinding(firstId, A) : binding);
  solution.bindings.push(modelBinding('second-model', B));
  return budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'n03-session-draft', levelId: 'session-control', levelVersion: sessionControlLevel.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: '2026-10-02T00:00:00Z', editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: 5, sessionBudget: 6, canvasConnections: { [firstId]: { connection: A, preference: { savedConnectionId: 'A', autoRestore: true } }, 'second-model': { connection: B, preference: { savedConnectionId: 'B', autoRestore: true } } } } } }), 'fixture-explicit-choice');
}
it('the original Session workspace keeps A/B archives, pending queue, controller, budget and old active Run while current-model forms are opened', async () => {
  const A = officialConnection('A'), B = officialConnection('B'), h = connectionFixture(A, [A, B]); vi.stubGlobal('fetch', h.transport); const held = gate();
  const { page, services, sessionStore, controller, wire } = await opened(h, { beforeModel: () => wire.requests.length === 2 ? held.wait : undefined });
  expect(controller.workspaceId).not.toBe(workspaceId); // Distinct business and desktop credential identities are deliberate.
  const a = await controller.create('A preserved', 'mailing'), configuration = await page.configure();
  await page.runTask(configuration, 'A original task');
  const aArchive = await sessionStore.read(controller.workspaceId, a.agentSessionId);
  const b = await controller.create('B preserved', 'timetable'); await controller.submit('B pending task');
  await controller.select(a.agentSessionId);
  const saved = await services.store.saveDraft(draft(), 0); if (saved.status !== 'saved') throw Error('fixture draft');
  const props = { services, level: getLevel('session-control', sessionControlLevel.version)!, initialDraft: saved.draft, controller, sessionId: h.session.sessionId, bridge: h.bridge, active: true, preflight: vi.fn(async () => ({ result: { ok: false as const, diagnostics: [] }, configuration: null })), onCompletion() {}, onNavigation() {} };
  const ui = render(<SessionWorkspace page={levelFivePage} {...props} />);
  await waitFor(() => expect(h.bridge.restoreConnection).toHaveBeenCalledTimes(2));
  fireEvent.click(ui.getByRole('tab', { name: '接线' })); await openModel(ui, 'LLM Call（前面还空着）'); expect((ui.getByLabelText('选择已保存连接') as HTMLSelectElement).value).toBe('B');
  fireEvent.change(ui.getByLabelText('选择已保存连接'), { target: { value: 'A' } }); fireEvent.click(ui.getByRole('button', { name: '保存并连接' }));
  await waitFor(() => expect(ui.container.querySelector('.connection-phase')?.textContent).toBe('已连接'));
  fireEvent.click(ui.getByRole('button', { name: '回到接线' }));
  expect(await sessionStore.read(controller.workspaceId, a.agentSessionId)).toEqual(aArchive);
  expect((await sessionStore.read(controller.workspaceId, b.agentSessionId)).inputs[0]!.text).toBe('B pending task');
  expect((await (await services.store.db).get('drafts', saved.draft.draftId))!.editorState.fieldValues.sessionBudget).toBe(6);
  const shutdown = vi.spyOn(controller, 'shutdown'), recover = vi.spyOn(controller, 'recover');
  let inputId = ''; await act(async () => { inputId = (await controller.submit('new active A')).inputId; await controller.start(configuration, inputId); await until(() => wire.requests.length, count => count === 2); await controller.submit('preserved follow-up', 'followUp'); });
  const activeState = structuredClone(controller.getSnapshot()), activeArchive = await sessionStore.read(controller.workspaceId, a.agentSessionId), bArchive = await sessionStore.read(controller.workspaceId, b.agentSessionId);
  const calls = wire.requests.length;
  await openModel(ui, 'LLM Call（接在别的卡后面）');
  expect(controller.getSnapshot().canEdit).toBe(false); expect(ui.getByRole('button', { name: '保存并连接' }).closest('fieldset')!.disabled).toBe(true);
  fireEvent.click(ui.getByRole('button', { name: '回到接线' }));
  ui.rerender(<SessionWorkspace page={levelFivePage} {...props} active={false} />); ui.rerender(<SessionWorkspace page={levelFivePage} {...props} />);
  await act(async () => { await Promise.resolve(); });
  expect(controller.getSnapshot().run).toEqual(activeState.run); expect(controller.getSnapshot().configuration).toEqual(activeState.configuration);
  expect(controller.getSnapshot().configuration?.maxModelCalls).toBe(6);
  expect(controller.getSnapshot().selectedSession).toBe(a.agentSessionId);
  expect(await sessionStore.read(controller.workspaceId, a.agentSessionId)).toEqual(activeArchive); expect(await sessionStore.read(controller.workspaceId, b.agentSessionId)).toEqual(bArchive);
  expect(wire.requests).toHaveLength(calls); expect(shutdown).not.toHaveBeenCalled(); expect(recover).not.toHaveBeenCalled(); held.release();
});
it('legacy L5 singular metadata is limited to its primary binding; independent instance updates preserve all flow edges and other nodes', () => {
  const value = draft(), before = structuredClone(value), node = value.solution.agents[0]!.flow.nodes.find(node => node.id === 'second')!;
  const selection = { connection: officialConnection('C'), preference: { savedConnectionId: 'C', autoRestore: true } };
  const next = applySessionConnection(value, node, selection, { ...node.config, maxOutputTokens: 2048 });
  expect(next.solution.agents[0]!.flow.edges).toEqual(value.solution.agents[0]!.flow.edges);
  expect(next.solution.agents[0]!.flow.nodes.filter(node => node.id !== 'second')).toEqual(value.solution.agents[0]!.flow.nodes.filter(node => node.id !== 'second'));
  expect(sessionConnectionSelections(next)['second-model']!.preference.savedConnectionId).toBe('C'); expect(value).toEqual(before);
  delete value.editorState.fieldValues.canvasConnections; value.editorState.fieldValues.canvasConnection = JSON.parse(JSON.stringify(officialConnection('legacy-account')));
  const mapped = sessionConnectionSelections(value), primary = value.solution.bindings.find(binding => binding.kind === 'model')!.bindingId;
  expect(mapped[primary]!.preference.savedConnectionId).toBe('legacy-account'); expect(mapped['second-model']!.preference.savedConnectionId).toBeNull();
});

it('old wiring page: stages/cancels/adopts one model, rejects failed persistence, undoes the complete configuration and reopens it', async () => {
  const A=officialConnection('A'),B=officialConnection('B'),h=connectionFixture(A,[A,B]);vi.stubGlobal('fetch',h.transport);
  const { services, sessionStore, controller, wire } = await opened(h);
  const a=await controller.create('A untouched','mailing');await controller.submit('original A input');
  const archive=await sessionStore.read(controller.workspaceId,a.agentSessionId);
  const saved=await services.store.saveDraft(draft(),0);if(saved.status!=='saved')throw Error('fixture draft');
  const props={services,level:getLevel('session-control', sessionControlLevel.version)!,initialDraft:saved.draft,controller,sessionId:h.session.sessionId,bridge:h.bridge,active:true,preflight:vi.fn(async()=>({result:{ok:false as const,diagnostics:[]},configuration:null})),onCompletion(){},onNavigation(){}};
  const ui=render(<SessionWorkspace page={oldWiringPage} {...props}/>);
  const read=async()=> (await(await services.store.db).get('drafts',saved.draft.draftId))!;
  await waitFor(()=>expect(h.bridge.restoreConnection).toHaveBeenCalledTimes(2));
  fireEvent.click(ui.getByRole('tab',{name:'接线'}));
  const original=await read(),originalTokens=original.solution.agents[0]!.flow.nodes.filter(n=>n.kind==='llm.call').map(n=>n.config.maxOutputTokens);
  const open=async()=>{fireEvent.click(ui.container.querySelector('[data-configure-model="call"]')!);await ui.findByRole('dialog');};
  await open();fireEvent.click(ui.getByRole('button',{name:'改用新的默认值 32768'}));fireEvent.click(ui.getByRole('button',{name:'回到接线'}));
  expect((await read()).solution).toEqual(original.solution);expect((await read()).editorState.fieldValues.budgetPolicy).toBeUndefined();
  await open();fireEvent.click(ui.getByRole('button',{name:'改用新的默认值 32768'}));
  vi.spyOn(services.store,'saveDraft').mockResolvedValueOnce({status:'failed',diagnostics:[]});
  fireEvent.click(ui.getByRole('button',{name:'应用'}));await ui.findByText('没保存上，原来的设置没变。');
  expect((await read()).solution).toEqual(original.solution);expect((await read()).editorState.fieldValues.budgetPolicy).toBeUndefined();
  fireEvent.click(ui.getByRole('button',{name:'应用'}));
  await waitFor(async()=>expect((await read()).editorState.fieldValues.budgetPolicy).toBe(SESSION_CURRENT_BUDGET));
  expect((await read()).solution.agents[0]!.flow.nodes.filter(n=>n.kind==='llm.call').map(n=>n.config.maxOutputTokens)).toEqual([32768,...originalTokens.slice(1)]);
  fireEvent.click(ui.getByRole('button',{name:'回到接线'}));fireEvent.click(ui.getByRole('button',{name:'撤销上次组件配置'}));
  await waitFor(async()=>expect((await read()).editorState.fieldValues.budgetPolicy).toBeUndefined());expect((await read()).solution).toEqual(original.solution);
  expect(await sessionStore.read(controller.workspaceId,a.agentSessionId)).toEqual(archive);expect(wire.requests).toHaveLength(0);
  const restored=await read();ui.unmount();
  const reopened=render(<SessionWorkspace page={oldWiringPage} {...props} initialDraft={restored}/>);fireEvent.click(reopened.getByRole('tab',{name:'接线'}));fireEvent.click(reopened.container.querySelector('[data-configure-model="call"]')!);await reopened.findByRole('dialog');
  expect((reopened.getByLabelText('单次回复上限') as HTMLInputElement).value).toBe(String(originalTokens[0]));
});

it('old wiring page: cannot undo an older component transaction over a later saved call-budget edit', async () => {
  const A = officialConnection('A'), B = officialConnection('B'), h = connectionFixture(A, [A, B]); vi.stubGlobal('fetch', h.transport);
  const { services, controller, wire } = await opened(h);
  const saved = await services.store.saveDraft(draft(), 0); if (saved.status !== 'saved') throw Error('fixture draft');
  const ui = render(<SessionWorkspace page={oldWiringPage} services={services} level={getLevel('session-control', sessionControlLevel.version)!} initialDraft={saved.draft} controller={controller} sessionId={h.session.sessionId} bridge={h.bridge} active preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} onCompletion={() => {}} onNavigation={() => {}} />);
  const read = async () => (await (await services.store.db).get('drafts', saved.draft.draftId))!;
  await waitFor(() => expect(h.bridge.restoreConnection).toHaveBeenCalledTimes(2));
  fireEvent.click(ui.getByRole('tab', { name: '接线' }));
  fireEvent.click(ui.container.querySelector('[data-configure-model="call"]')!); await ui.findByRole('dialog');
  fireEvent.click(ui.getByRole('button', { name: '改用新的默认值 32768' })); fireEvent.click(ui.getByRole('button', { name: '应用' }));
  await waitFor(async () => expect((await read()).editorState.fieldValues.budgetPolicy).toBe(SESSION_CURRENT_BUDGET));
  fireEvent.click(ui.getByRole('button', { name: '回到接线' }));
  const undo = ui.getByRole('button', { name: '撤销上次组件配置' }) as HTMLButtonElement;
  expect(undo.disabled).toBe(false);
  fireEvent.change(ui.getByLabelText('每次运行最多调用模型'), { target: { value: '3' } });
  await waitFor(async () => expect((await read()).editorState.fieldValues.sessionBudget).toBe(3));
  const afterBudgetEdit = await read();
  await act(async () => { fireEvent.click(undo); });
  await waitFor(() => expect(undo.disabled).toBe(true));
  expect(await read()).toEqual(afterBudgetEdit);
  expect((await read()).solution.agents[0]!.flow.nodes.find(n => n.id === 'call')!.config.maxOutputTokens).toBe(32768);
  expect((ui.getByLabelText('每次运行最多调用模型') as HTMLSelectElement).value).toBe('3');
  expect(wire.requests).toHaveLength(0);
});

it('L5 automatically migrates after tutorial unlock, exposes parameters, reopens and reverses only the persisted budget patch', async () => {
  const A = officialConnection('A'), B = officialConnection('B'), h = connectionFixture(A, [A, B]); vi.stubGlobal('fetch', h.transport);
  const { services, sessionStore, controller, wire } = await opened(h);
  const a = await controller.create('A retained', 'mailing'); await controller.submit('retained input');
  const archive = await sessionStore.read(controller.workspaceId, a.agentSessionId);
  const original = draft(); delete original.outputBudgetMigration;
  const saved = await services.store.saveDraft(original, 0); if (saved.status !== 'saved') throw Error('fixture draft');
  const read = async () => (await (await services.store.db).get('drafts', saved.draft.draftId))!;
  const props = { services, level: getLevel('session-control', sessionControlLevel.version)!, initialDraft: saved.draft, controller, sessionId: h.session.sessionId, bridge: h.bridge, active: true, preflight: vi.fn(async () => ({ result: { ok: false as const, diagnostics: [] }, configuration: null })), onCompletion() {}, onNavigation() {} };
  const ui = render(<SessionWorkspace page={levelFivePage} {...props} tutorialRequired />);
  await waitFor(() => expect(h.bridge.restoreConnection).toHaveBeenCalledTimes(2));
  expect((await read()).outputBudgetMigration).toBeUndefined(); expect((await read()).solution).toEqual(original.solution);
  ui.rerender(<SessionWorkspace page={levelFivePage} {...props} />);
  await waitFor(async () => expect((await read()).outputBudgetMigration?.state).toBe('upgraded'));
  // 调好了不通知（experience-interview.md 第四节第 8 条）。
  expect(ui.queryByText(/单次回复上限已调到/)).toBeNull(); expect(ui.queryByRole('region', { name: '回复上限调整提示' })).toBeNull();
  expect((await read()).solution.agents[0]!.flow.nodes.filter(n => n.kind === 'llm.call').map(n => n.config.maxOutputTokens)).toEqual([32768, 32768]);
  fireEvent.click(ui.getByRole('tab', { name: '接线' })); await openModel(ui, 'LLM Call（接在别的卡后面）'); expect(ui.getByLabelText('单次回复上限').closest('details')!.open).toBe(true);
  fireEvent.click(ui.getByRole('button', { name: '回到接线' }));
  const migrated = await read(); ui.unmount();
  const reopened = render(<SessionWorkspace page={levelFivePage} {...props} initialDraft={migrated} />);
  // 再打开不会重调一遍，也不通知；已有的会话存档不动。
  await reopened.findByRole('tab', { name: '接线' }); await act(async () => { await Promise.resolve(); });
  expect(reopened.queryByText(/单次回复上限已调到/)).toBeNull(); expect(await read()).toEqual(migrated);
  expect(await sessionStore.read(controller.workspaceId, a.agentSessionId)).toEqual(archive);
  expect(wire.requests).toHaveLength(0);
});

it('L5 budget save failure rolls back all fields; retry succeeds and later semantic edits stay with the learner', async () => {
  const h = connectionFixture(officialConnection(), [officialConnection()]); vi.stubGlobal('fetch', h.transport);
  const { services, controller } = await opened(h);
  const original = draft(); delete original.outputBudgetMigration;
  const saved = await services.store.saveDraft(original, 0); if (saved.status !== 'saved') throw Error('fixture draft');
  const read = async () => (await (await services.store.db).get('drafts', saved.draft.draftId))!;
  vi.spyOn(services.store, 'saveDraft').mockResolvedValueOnce({ status: 'failed', diagnostics: [] });
  const ui = render(<SessionWorkspace page={levelFivePage} services={services} level={getLevel('session-control', sessionControlLevel.version)!} initialDraft={saved.draft} controller={controller} active preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} onCompletion={() => {}} onNavigation={() => {}} />);
  await ui.findByText('回复上限的调整没保存上，原来的设置没变。请重试。'); expect(await read()).toEqual(saved.draft);
  fireEvent.click(ui.getByRole('button', { name: '重试调整回复上限' })); await waitFor(async () => expect((await read()).outputBudgetMigration?.state).toBe('upgraded'));
  expect(ui.queryByRole('button', { name: '重试调整回复上限' })).toBeNull();
  fireEvent.click(ui.getByRole('button', { name: '运行设置' })); expect(ui.getByText('改了它，两份卷子要重做。')).toBeTruthy();
  fireEvent.change(ui.getByLabelText('模型调用次数'), { target: { value: '3' } });
  await waitFor(async () => expect((await read()).outputBudgetMigration?.state).toBe('invalidated'));
  expect((await read()).editorState.fieldValues.sessionBudget).toBe(3);
});

it('L5 waits for a real controller run and its durable stop, then migrates without changing the old run or accepted inputs', async () => {
  const held = gate(), { page, services, sessionStore, controller, wire } = await opened(connectionFixture(), { beforeModel: () => held.wait });
  const original = draft(); delete original.outputBudgetMigration;
  const saved = await services.store.saveDraft(original, 0); if (saved.status !== 'saved') throw Error('fixture draft');
  const session = await controller.create('active A', 'mailing'); await page.begin(await page.configure(), 'old configuration input'); await until(() => wire.requests.length, count => count === 1);
  const runId = controller.getSnapshot().run!.connection.runId, calls = wire.requests.length;
  const read = async () => (await (await services.store.db).get('drafts', saved.draft.draftId))!;
  const ui = render(<SessionWorkspace page={levelFivePage} services={services} level={getLevel('session-control', sessionControlLevel.version)!} initialDraft={saved.draft} controller={controller} active preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} onCompletion={() => {}} onNavigation={() => {}} />);
  expect(controller.getSnapshot().canEdit).toBe(false); expect(ui.queryByRole('button', { name: '重试调整回复上限' })).toBeNull();
  expect(await read()).toEqual(saved.draft);
  await act(async () => { await controller.stop(); held.release(); await page.settle(); });
  const stopped = await sessionStore.read(controller.workspaceId, session.agentSessionId);
  await waitFor(async () => expect((await read()).outputBudgetMigration?.state).toBe('upgraded'));
  expect((await read()).solution.agents[0]!.flow.nodes.filter(n => n.kind === 'llm.call').map(n => n.config.maxOutputTokens)).toEqual([32768, 32768]);
  expect(await sessionStore.read(controller.workspaceId, session.agentSessionId)).toEqual(stopped);
  expect(controller.getSnapshot().run?.connection.runId).toBe(runId); expect(wire.requests).toHaveLength(calls);
});
