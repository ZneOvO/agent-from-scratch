// Policy transactions are exercised through production React controls and IndexedDB.
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { CANVAS_CURRENT_BUDGET, CANVAS_LEGACY_BUDGET, type CanvasGraph } from '@agent-learning/contracts';
import { connectionFixture, workspaceId } from '../../tests/connection-fixture';
import { markStorySeen } from '../../tests/story-seen';
import { canvasExplorationLimits, compileCanvasForExecution } from '../../../../packages/authoring/src';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../../../packages/capabilities/src';
import { CONNECT_LETTERS, canvasFixedInput, getCanvasTaskSet, publishedPackages } from '../../../../packages/levels/src';
import { HttpApiClient } from '../api/client';
import { officialConnection } from '../credentials/connection-controller';
import { emptyCanvas, defaultConfig } from '../editor/sharedcanvas';
import { CanvasWorkbench } from './CanvasWorkbench';
import { canvasApi } from './canvas-api';
import { CanvasWorkspaceStore, newCanvasLearningDraft } from './canvas-store';
import type { CanvasLearningDraft } from './canvas-store';
import { budgetChoice, budgetSemantic } from './output-budget-migration';

const levels = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'];
const registry = createCapabilityRegistry();
function compile(levelId: string, graph: CanvasGraph) {
  const level = publishedPackages.find(p => p.level.id === levelId)!.level;
  return compileCanvasForExecution(graph, {
    ...level.authoring.rules,
    availableCapabilities: teachingComponentsForLevel((levels.indexOf(levelId) + 1) as 1 | 2 | 3 | 4).map(c => ({ id: c.kind, version: c.version })),
    limits: canvasExplorationLimits(level.challenge.limits, 4),
  }, registry, { fixedInput: canvasFixedInput('hello', []), bindingDescriptions: graph.bindings.filter(b => b.kind === 'model').map(b => ({ bindingId: b.bindingId, capabilities: { streaming: 'known' as const, toolCalls: 'known' as const, jsonOutput: 'known' as const }, diagnostics: [] })) });
}
function inheritedDocument(tokens: number[]) {
  const document = emptyCanvas();
  const connection = officialConnection();
  document.graph.bindings = [{ bindingId: 'model', kind: 'model', endpoint: connection.endpoint, model: connection.model, options: connection.options }];
  document.graph.nodes = [{ id: 'user', kind: 'input.current', version: '2.0.0', config: {} }, ...tokens.map((maxOutputTokens, i) => ({ id: `model-${i}`, kind: 'llm.call', version: '2.0.0' as const, config: { ...defaultConfig('llm.call'), maxOutputTokens } })), { id: 'out', kind: 'output', version: '2.0.0', config: {} }];
  const chain = ['user', ...tokens.map((_, i) => `model-${i}`), 'out'];
  document.graph.edges = chain.slice(1).map((to, i) => ({ id: `edge-${i}`, kind: 'data', from: { nodeId: chain[i]!, port: 'text' }, to: { nodeId: to, port: 'text' } }));
  return document;
}
beforeEach(() => {
  markStorySeen();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('No network allowed in output-limit regression'); }));
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  vi.spyOn(canvasApi, 'catalog').mockImplementation(async levelId => {
    const taskSet = getCanvasTaskSet(levelId)!;
    return { taskSet, available: true, passed: false, lockedReason: null, teaching: { completedRounds: 0, totalRounds: taskSet.teachingRounds, currentRound: 1, readyForCases: false } };
  });
  vi.spyOn(canvasApi, 'lastPassed').mockResolvedValue({ completion: null, execution: null });
  vi.spyOn(canvasApi, 'compile').mockImplementation(async request => ({ ...compile(request.levelId, request.graph), inputIdentity: undefined }));
  vi.spyOn(canvasApi, 'latestAttempt').mockResolvedValue({ run: null });
});
const stores: CanvasWorkspaceStore[] = [];
// 页面收掉以后，自动保存可能还在写。等它写完再结束：机器忙的时候，它会晚到测试环境都拆了才回来，报“window is not defined”。
afterEach(async () => { cleanup(); await Promise.allSettled(stores.splice(0).map(store => store.flush())); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** 打招呼的请求。 */
const greets = (path: string) => path.endsWith('/connection-greet');
/** 等一会儿：该出来的早就出来了。 */
const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 1200)));
/** 自动调整做完没有通知了，测试看存下来的记录。 */
const upgraded = (load: () => Promise<CanvasLearningDraft>) => waitFor(async () => expect((await load()).outputBudgetMigration?.state).toBe('upgraded'));

async function openWorkbench(levelId: string, tokens: number[], legacy = false, automatic = false, suspended = false, task = 2, checked?: CanvasLearningDraft['outputBudgetMigration']) {
  const store = new CanvasWorkspaceStore(), h = connectionFixture(officialConnection(), [officialConnection()]);
  stores.push(store);
  const upstream = inheritedDocument(tokens), before = structuredClone(upstream);
  const draft = newCanvasLearningDraft(officialConnection(), 'hello', upstream);
  if (legacy) delete draft.budgetPolicy;
  draft.tool.confirmed = true;
  // 第一关跟着任务走，到任务 2 才有运行。
  if (levelId === 'connect-model') Object.assign(draft, { currentInput: CONNECT_LETTERS.first.text, teachingState: { guide: { task, finished: false } } });
  // 第四关的两个测试要写自己的信：从通关以后开始。
  if (levelId === 'build-loop') Object.assign(draft, { teachingState: { guide: { task: 5, finished: true } } });
  if (!automatic) draft.outputBudgetMigration = budgetChoice(draft, `${workspaceId}/${levelId}`).outputBudgetMigration!;
  if (checked) draft.outputBudgetMigration = { ...checked, expectedSemantic: budgetSemantic(draft) };
  await store.save(workspaceId, levelId, draft);
  vi.spyOn(canvasApi, 'workspace').mockResolvedValue({ workspaceId, origin: 'test' });
  const api = Object.assign(new HttpApiClient(), h.api); vi.stubGlobal('fetch', h.transport);
  const props = { interactionSuspended: suspended, api, bridge: h.bridge, sessionId: h.session.sessionId, levelId, store, onAvailable: () => {}, onLocked: () => {}, onNext: () => {} };
  const view = render(<CanvasWorkbench {...props} />);
  await waitFor(() => expect(view.container.querySelector('.canvas-workbench')).toBeTruthy());
  await waitFor(() => expect(h.bridge.restoreConnection).toHaveBeenCalled());
  const openModel = async (id: string) => { fireEvent.click(view.container.querySelector(`[data-node-id="${id}"] .canvas-node-inspect`)!); await view.findByRole('region', { name: '模型连接' }); };
  const saveModel = async () => { fireEvent.click(view.getByRole('button', { name: '保存并连接' })); await waitFor(() => expect(view.container.querySelector('.connection-phase')?.textContent).toBe('已连接')); fireEvent.click(view.getByRole('button', { name: '关闭组件详情' })); };
  return { view, api, store, workspaceId, upstream, before, openModel, saveModel, props, h, load: async () => (await store.load(workspaceId, levelId))! };
}

it.each(['connect-model', 'compose-messages', 'call-tools', 'build-loop'] as const)('%s uses the compiler cap for the field and the default for a newly added LLM', async levelId => {
  const expectedCap = 131072, expectedDefault = 32768;
  const { view, load, openModel } = await openWorkbench(levelId, []);
  fireEvent.click(view.container.querySelector('[data-add="llm.call"]')!);
  await waitFor(async () => expect((await load()).graph.nodes.find(n => n.kind === 'llm.call')?.config.maxOutputTokens).toBe(expectedDefault));
  const current = await load(); await openModel(current.graph.nodes.find(n => n.kind === 'llm.call')!.id);
  expect(view.getByLabelText('单次回复上限').getAttribute('max')).toBe(String(expectedCap));
  // Complete a minimal legal exploration with the exact config produced by the UI.
  const graph = inheritedDocument([expectedDefault]).graph;
  graph.nodes.find(n => n.kind === 'llm.call')!.config = current.graph.nodes.find(n => n.kind === 'llm.call')!.config; graph.bindings = current.graph.bindings;
  expect(compile(levelId, graph).ok).toBe(true);
  graph.nodes.find(n => n.kind === 'llm.call')!.config.maxOutputTokens = expectedCap + 1;
  expect(compile(levelId, graph).diagnostics.some(d => d.code === 'OUTPUT_TOKEN_LIMIT')).toBe(true);
});

it('shows a legacy L3 draft value unchanged and restores its legacy warning when reopening', async () => {
  const { view, props, store, workspaceId, load, openModel } = await openWorkbench('call-tools', [1024], true);
  await openModel('model-0');
  expect(view.getByLabelText('单次回复上限').getAttribute('value')).toBe('1024');
  fireEvent.click(view.getByRole('button', { name: '关闭组件详情' }));
  fireEvent.click(view.getByRole('button', { name: '运行设置' }));
  expect(view.getByTestId('output-token-errors').textContent).toContain('单次回复上限是 512 token');
  const saved = await load();
  expect(saved.graph.nodes.find(n => n.kind === 'llm.call')!.config.maxOutputTokens).toBe(1024);
  view.unmount();
  const reopened = render(<CanvasWorkbench {...props} />);
  fireEvent.click(await reopened.findByRole('button', { name: '运行设置' }));
  expect((await reopened.findByTestId('output-token-errors')).textContent).toContain('现在是 1024');
  expect((await store.load(workspaceId, 'call-tools'))!.graph).toEqual(saved.graph);
});

it('第一关先放开场剧情，再介绍 LLM Call；连上模型以后有人打来应聘，选好了她就到岗，弹出完成页；引导里能重看完成页和开场', async () => {
  localStorage.clear();
  const { view, openModel, saveModel, h, load } = await openWorkbench('connect-model', [256], false, false, false, 1);
  const title = () => view.queryByRole('dialog')?.querySelector('h2')?.textContent ?? null;
  await waitFor(() => expect(title()).toBe('第一关 · 开业第一天'));
  fireEvent.click(view.getByRole('button', { name: '跳过' }));
  // 剧情放完，先说 Agent 是什么，再翻一页介绍这个任务要用的新组件。看完记成看过，组件箱里的 LLM Call 闪一下。
  expect(title()).toBe('Agent 是什么'); fireEvent.click(view.getByRole('button', { name: '下一个' }));
  expect(title()).toBe('LLM Call'); expect(view.getByRole('dialog').textContent).toContain('在驿站里');
  fireEvent.click(view.getByRole('button', { name: '知道了' })); expect(view.queryByRole('dialog')).toBeNull();
  expect(JSON.parse(localStorage.getItem('agent-learning-components-met') ?? '[]')).toEqual(['llm.call']);
  expect(view.container.querySelector('.canvas-shelf-part[data-flash]')?.getAttribute('data-add')).toBe('llm.call');
  const card = () => view.container.querySelector('.guide-staff .employee-card');
  expect(card()?.querySelector('.employee-name')?.textContent).toBe('电话那头还没有人');
  // 连着还不算接通：打过招呼、收到回话，电话才响。回话照原样放在引导里，写着是哪个模型回的，也不进聊天记录。
  await settle(); expect(title()).toBeNull(); expect(h.calls.filter(greets)).toHaveLength(0); expect(view.container.querySelector('.guide-announce')?.textContent).toContain('打开设置');
  await openModel('model-0'); await saveModel(); expect(h.calls.filter(greets)).toHaveLength(1);
  await waitFor(() => expect(view.container.querySelector('.guide-rail')?.textContent).toContain('听得到，您请说。')); expect(view.container.querySelector('.guide-rail')?.textContent).toContain('这是 fixture-model 回的。'); expect(title()).toBeNull(); expect((await load()).history).toEqual([]);
  await waitFor(() => expect(title()).toBe('电话响了，有人来应聘'), { timeout: 6000 });
  fireEvent.click(view.getByRole('radio', { name: /Gemini/ })); fireEvent.click(view.getByRole('button', { name: '就是她了' })); expect(title()).toBe('认识一下 Gemini');
  fireEvent.click(view.getByRole('button', { name: '跳过' })); expect(card()?.querySelector('.employee-name')?.textContent).toBe('Gemini');
  await waitFor(() => expect(card()?.querySelector('.employee-bubble > span')?.textContent).toBe('到岗了！第一通电话得您打过来。'));
  // 任务做完，屏幕中间弹完成页，盖章；关了能从右边再打开。
  await waitFor(() => expect(title()).toBe('任务 1 完成')); expect(view.getByRole('dialog').querySelector('.done-stamp')?.textContent).toBe('线通了');
  fireEvent.click(view.getByRole('button', { name: '先留在这里看看' })); expect(view.queryByRole('dialog')).toBeNull();
  expect(view.container.querySelector('.guide-finished')?.textContent).toContain('任务 1 完成');
  fireEvent.click(view.getByRole('button', { name: '再看一遍完成页' })); expect(title()).toBe('任务 1 完成'); fireEvent.click(view.getByRole('button', { name: '先留在这里看看' }));
  fireEvent.click(view.getByRole('button', { name: '随手查' })); fireEvent.click(view.getByRole('button', { name: '重看开场' }));
  await waitFor(() => expect(title()).toBe('第一关 · 开业第一天')); fireEvent.click(view.getByRole('button', { name: '跳过' }));
  // 完成页上点一下就进下一个任务，不用再去引导里点。
  fireEvent.click(view.getByRole('button', { name: '再看一遍完成页' })); fireEvent.click(within(view.getByRole('dialog')).getByRole('button', { name: '下一个任务：回第一封信' }));
  await waitFor(() => expect(view.container.querySelector('.guide-announce')?.textContent).toContain('任务 2 · 第'));
});

it('第一关任务 1 没打通：卡片说清怎么改，不盖章，也没人来应聘；改好再存，旧的红框先收掉，再打一次', async () => {
  const { view, openModel, h } = await openWorkbench('connect-model', [256], false, false, false, 1), rail = () => view.container.querySelector('.guide-rail')?.textContent ?? '', phase = () => view.container.querySelector('.connection-phase')?.textContent, card = () => view.container.querySelector('.guide-trouble')?.textContent ?? '';
  h.phone.answer = { ok: false, diagnostics: [{ code: 'CREDENTIAL_INVALID', message: '服务商不认这个 key。', source: 'provider', severity: 'error', path: [], retryable: false }] };
  await openModel('model-0'); fireEvent.click(view.getByRole('button', { name: '保存并连接' })); await waitFor(() => expect(phase()).toBe('key 不对')); fireEvent.click(view.getByRole('button', { name: '关闭组件详情' }));
  await waitFor(() => expect(card()).toContain('这通没打通：401，API key 不对')); expect(card()).toContain('保存并连接'); expect(rail()).not.toContain('线通了'); expect(rail()).toContain('卡住了。401：API key 不对'); expect(view.container.textContent).not.toContain('已连接');
  await settle(); expect(view.queryByRole('dialog')).toBeNull();
  // 同一个连接再存一次：打着的时候红框已经收了，打通了才说已连接。
  h.phone.answer = { ok: true, reply: '在呢。', model: 'fixture-model' }; await openModel('model-0'); fireEvent.click(view.getByRole('button', { name: '保存并连接' })); await waitFor(() => expect(card()).toBe('')); expect(phase()).not.toBe('key 不对');
  await waitFor(() => expect(phase()).toBe('已连接')); fireEvent.click(view.getByRole('button', { name: '关闭组件详情' })); expect(rail()).toContain('在呢。'); expect(h.calls.filter(greets)).toHaveLength(2);
  await waitFor(() => expect(view.queryByRole('dialog', { name: '任务 1 完成' })).toBeTruthy(), { timeout: 8000 });
}, 30_000);

it.each([['connect-model', 2], ['compose-messages', 1], ['build-loop', 1]] as const)('%s 任务 %i 重新连接照旧只保存，不发消息', async (levelId, task) => {
  const { openModel, saveModel, view, h } = await openWorkbench(levelId, [256], false, false, false, task);
  await openModel('model-0'); expect(view.getByRole('region', { name: '模型连接' }).textContent).toContain('这里只保存，不发消息'); await saveModel(); expect(h.calls.filter(greets)).toHaveLength(0);
});

it('Ctrl+Enter presses Run, but not while typing in the details panel or while a dialog holds the page', async () => {
  const { view, openModel, saveModel } = await openWorkbench('connect-model', [256]);
  await openModel('model-0'); await saveModel();
  const run = view.getByRole('button', { name: '运行' }), pressed = vi.fn(); run.addEventListener('click', pressed);
  await waitFor(() => expect(run.hasAttribute('disabled')).toBe(false));
  await openModel('model-0');
  expect(view.queryByRole('dialog')).toBeNull(); expect(view.container.querySelector('aside[data-panel="inspector"]')).toBeTruthy();
  fireEvent.keyDown(view.getByLabelText('显示名称'), { key: 'Enter', ctrlKey: true }); expect(pressed).not.toHaveBeenCalled();
  fireEvent.click(view.getByRole('button', { name: '关闭组件详情' }));
  fireEvent.click(view.getByRole('button', { name: '运行设置' }));
  fireEvent.keyDown(document.body, { key: 'Enter', ctrlKey: true }); expect(pressed).not.toHaveBeenCalled();
  fireEvent.click(view.getByRole('button', { name: '关闭' }));
  fireEvent.keyDown(document.body, { key: 'Enter', ctrlKey: true }); expect(pressed).toHaveBeenCalledTimes(1);
});

it('preserves inherited invalid values until each instance is explicitly edited, without changing another model', async () => {
  const { view, load, upstream, before, openModel, saveModel } = await openWorkbench('call-tools', [512, 1024, 1536], true);
  expect((await load()).graph).toEqual(before.graph);
  fireEvent.click(view.getByRole('button', { name: '运行设置' }));
  expect(view.getByTestId('output-token-errors').textContent).toContain('LLM Call 2');
  expect(view.getByTestId('output-token-errors').textContent).toContain('LLM Call 3');
  expect(view.getByRole('button', { name: '运行' }).hasAttribute('disabled')).toBe(true);
  fireEvent.click(view.getByRole('button', { name: '关闭' }));
  await openModel('model-1'); fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '512' } }); await saveModel();
  expect((await load()).graph.nodes.find(n => n.id === 'model-2')!.config.maxOutputTokens).toBe(1536);
  fireEvent.click(view.getByRole('button', { name: '运行设置' }));
  expect(view.getByTestId('output-token-errors').textContent).toContain('LLM Call 3');
  fireEvent.click(view.getByRole('button', { name: '关闭' }));
  await openModel('model-2'); fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '512' } }); await saveModel();
  fireEvent.click(view.getByRole('button', { name: '运行设置' }));
  await waitFor(() => expect(view.queryByTestId('output-token-errors')).toBeNull());
  expect(compile('call-tools', (await load()).graph).ok).toBe(true); expect(upstream).toEqual(before);
});

it('shared declaration form follows the real restored graph after undo instead of stale draft metadata', async () => {
  const { view, load } = await openWorkbench('build-loop', [512]);
  fireEvent.click(view.container.querySelector('[data-add="tools.define"]')!);
  // 跟着任务走的关没有“查看任务”：从工具定义组件的详情里打开同一张表。
  const declaration = async () => { const id = (await load()).graph.nodes.find(n => n.kind === 'tools.define')!.id; fireEvent.click(view.container.querySelector(`[data-node-id="${id}"] .canvas-node-inspect`)!); fireEvent.click(await view.findByRole('button', { name: /^编辑工具定义/ })); };
  await declaration();
  const field = view.getByLabelText('工具用途', { exact: true });
  fireEvent.change(field, { target: { value: 'before undo' } });
  await waitFor(async () => expect((await load()).graph.nodes.find(n=>n.kind==='tools.define')!.config.tools).toEqual(expect.arrayContaining([expect.objectContaining({function:expect.objectContaining({description:'before undo'})})])));
  fireEvent.change(field, { target: { value: 'after edit' } });
  await waitFor(() => expect((field as HTMLTextAreaElement).value).toBe('after edit'));
  fireEvent.click(within(view.container.querySelector('.task-settings-dialog')!).getByRole('button', { name: '关闭' }));
  fireEvent.click(view.getByRole('button', { name: '关闭组件详情' }));
  fireEvent.click(view.getByRole('button', { name:'撤销' }));
  await declaration();
  await waitFor(() => expect((view.getByLabelText('工具用途', { exact: true }) as HTMLTextAreaElement).value).toBe('before undo'));
  expect((await load()).graph.nodes.find(n=>n.kind==='tools.define')!.config.tools).toEqual(expect.arrayContaining([expect.objectContaining({function:expect.objectContaining({description:'before undo'})})]));
});

it('pressing Run first saves an unsaved edit in the open details; an edit that cannot be saved stops the run and says why', async () => {
  const { view, load, openModel, saveModel, h } = await openWorkbench('connect-model', [256]);
  await openModel('model-0'); await saveModel();
  const run = view.getByRole('button', { name: '运行' }); await waitFor(() => expect(run.hasAttribute('disabled')).toBe(false));
  const tokens = async () => (await load()).graph.nodes.find(n => n.id === 'model-0')!.config.maxOutputTokens;
  await openModel('model-0'); const calls = h.calls.length;
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '0' } }); fireEvent.click(run);
  await waitFor(() => expect(view.container.querySelector('aside[data-panel="inspector"] .detail-footer')?.textContent).toContain('1–')); expect(await tokens()).toBe(256); expect(h.calls.length).toBe(calls);
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '128' } }); fireEvent.click(run);
  await waitFor(async () => expect(await tokens()).toBe(128)); await waitFor(() => expect(h.calls.length).toBeGreaterThan(calls));
});

it('a rejected component persistence barrier changes neither graph nor authorization', async () => {
  const { view, store, load, openModel, h } = await openWorkbench('connect-model', [512, 512]);
  await openModel('model-0'); await store.flush(); const before = await load(), calls = [...h.calls];
  vi.spyOn(store, 'save').mockRejectedValueOnce(Error('fixture persistence failure'));
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '256' } });
  fireEvent.click(view.getByRole('button', { name: '保存并连接' }));
  await view.findByText('fixture persistence failure'); expect((await load()).graph).toEqual(before.graph); expect(h.calls).toEqual(calls);
});

it('a lock arriving while the store awaits its turn rejects the whole component commit without late binding', async () => {
  const { view, store, load, openModel, h, props } = await openWorkbench('connect-model', [512, 512]);
  await openModel('model-0'); await store.flush(); const before = await load(), calls = [...h.calls];
  let release = () => {}; const gate = new Promise<void>(resolve => { release = resolve; });
  const original = store.save.bind(store), save = vi.spyOn(store, 'save').mockImplementationOnce(async (...args) => { await gate; return original(...args); });
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '256' } });
  fireEvent.click(view.getByRole('button', { name: '保存并连接' })); await waitFor(() => expect(save).toHaveBeenCalled());
  view.rerender(<CanvasWorkbench {...props} externalLocked />); await act(async () => release());
  await view.findByText('草稿或运行锁已变化，未保存旧配置。');
  // Repair the expected failed-store barrier only to inspect the persisted record.
  await store.save(workspaceId, 'connect-model', before); expect((await load()).graph).toEqual(before.graph); expect(h.calls).toEqual(calls);
});

it('an old shared instance imports into an uncommitted candidate, cancels without mutation, then commits that exact target', async () => {
  const { view, store, load, openModel, h } = await openWorkbench('connect-model', [512, 512]);
  await openModel('model-0'); await store.flush(); const before = await load();
  fireEvent.click(view.getByRole('button', { name: '导入凭据文件' })); await view.findByRole('region', { name: '确认导入' });
  const firstTarget = vi.mocked(h.bridge.importConnection).mock.calls[0]![0];
  expect(firstTarget.bindingId).not.toBe('model'); expect((await load()).graph).toEqual(before.graph);
  fireEvent.click(view.getByRole('button', { name: '取消导入' })); await waitFor(() => expect(h.pending.size).toBe(0)); expect((await load()).graph).toEqual(before.graph);
  fireEvent.click(view.getByRole('button', { name: '导入凭据文件' })); await view.findByRole('region', { name: '确认导入' });
  const target = vi.mocked(h.bridge.importConnection).mock.calls[1]![0]; expect(target.bindingId).not.toBe(firstTarget.bindingId);
  fireEvent.click(view.getByRole('button', { name: '确认导入并连接' }));
  await waitFor(() => expect(view.container.querySelector('.connection-phase')?.textContent).toBe('已连接'));
  const saved = await load(); expect(saved.graph.nodes.find(n => n.id === 'model-0')!.config.bindingId).toBe(target.bindingId);
  expect(saved.graph.nodes.find(n => n.id === 'model-1')!.config.bindingId).toBe('model');
  expect(vi.mocked(h.bridge.confirmImport).mock.lastCall?.[2]).toEqual(target);
  expect(h.bindings.get('model')!.state).toBe('bound'); expect(h.bindings.get(target.bindingId)!.state).toBe('bound');
});

it('a document switch after disk commit rolls back only the originating draft, never writes the newly selected graph into it', async () => {
  const { view, store, load, openModel, h, props } = await openWorkbench('connect-model', [512, 512]);
  const other = newCanvasLearningDraft(officialConnection(), 'other document', inheritedDocument([1024]));
  other.outputBudgetMigration = budgetChoice(other, `${workspaceId}/compose-messages`).outputBudgetMigration!;
  await store.save(workspaceId, 'compose-messages', other);
  await openModel('model-0'); await store.flush(); const before = await load();
  let release = () => {}, reached = false; const gate = new Promise<void>(resolve => { release = resolve; });
  const original = store.save.bind(store);
  vi.spyOn(store, 'save').mockImplementationOnce(async (...args) => { await original(...args); reached = true; await gate; });
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '256' } });
  fireEvent.click(view.getByRole('button', { name: '保存并连接' })); await waitFor(() => expect(reached).toBe(true));
  expect((await load()).graph).not.toEqual(before.graph);
  view.rerender(<CanvasWorkbench {...props} levelId="compose-messages" />);
  await view.findByRole('heading', { name: '组装消息' });
  await waitFor(() => expect(h.bridge.restoreConnection).toHaveBeenCalledTimes(2)); const authorized = vi.mocked(h.bridge.restoreConnection).mock.calls.length;
  await act(async () => release());
  await waitFor(async () => expect((await load()).graph).toEqual(before.graph));
  expect((await store.load(workspaceId, 'compose-messages'))!.graph).toEqual(other.graph);
  expect(h.bridge.restoreConnection).toHaveBeenCalledTimes(authorized);
});

it('stages, cancels, adopts and undoes exactly one old instance and its policy, then survives reopening', async () => {
  const {view,props,load,store,openModel} = await openWorkbench('connect-model',[256,128],true);
  await openModel('model-0'); const original = await load();
  fireEvent.click(view.getByRole('button',{name:'恢复默认值（32768）'}));
  expect((view.getByLabelText('单次回复上限') as HTMLInputElement).value).toBe('32768');
  expect((await load()).graph).toEqual(original.graph);
  // 关掉就自动保存，不用点“保存修改”（experience-interview.md 第四节第 11 条）。撤销能退回去。
  fireEvent.click(view.getByRole('button',{name:'关闭'}));
  await waitFor(async()=>expect((await load()).budgetPolicy).toBe(CANVAS_CURRENT_BUDGET));
  expect((await load()).graph.nodes.filter(n=>n.kind==='llm.call').map(n=>n.config.maxOutputTokens)).toEqual([32768,128]);
  await waitFor(()=>expect(view.queryByRole('button',{name:'关闭组件详情'})).toBeNull());
  fireEvent.click(view.getByRole('button',{name:'撤销'}));
  await waitFor(async()=>expect((await load()).budgetPolicy).toBe(CANVAS_LEGACY_BUDGET));
  expect((await load()).graph).toEqual(original.graph);
  await openModel('model-0');
  expect((view.getByLabelText('单次回复上限') as HTMLInputElement).value).toBe('256');
  // 填的值存不上：留在详情里说原因，可以接着改，也可以不要这次修改。
  fireEvent.change(view.getByLabelText('单次回复上限'),{target:{value:'0'}});
  fireEvent.click(view.getByRole('button',{name:'关闭组件详情'}));
  expect((await view.findByText(/^这处修改没存上：/)).textContent).toContain('1–');
  fireEvent.click(view.getByRole('button',{name:'继续编辑'})); expect((view.getByLabelText('单次回复上限') as HTMLInputElement).value).toBe('0');
  fireEvent.click(view.getByRole('button',{name:'关闭组件详情'})); await view.findByText(/^这处修改没存上：/);
  fireEvent.click(view.getByRole('button',{name:'放弃修改'}));
  await waitFor(()=>expect(view.queryByRole('button',{name:'关闭组件详情'})).toBeNull()); expect((await load()).graph).toEqual(original.graph);
  await openModel('model-0');
  expect((view.getByLabelText('单次回复上限') as HTMLInputElement).value).toBe('256');
  fireEvent.click(view.getByRole('button',{name:'恢复默认值（32768）'}));
  fireEvent.click(view.getByRole('button',{name:'保存修改'}));
  await waitFor(async()=>expect((await load()).budgetPolicy).toBe(CANVAS_CURRENT_BUDGET));
  expect((await load()).graph.nodes.filter(n=>n.kind==='llm.call').map(n=>n.config.maxOutputTokens)).toEqual([32768,128]);
  fireEvent.click(view.getByRole('button',{name:'关闭组件详情'}));
  fireEvent.click(view.getByRole('button',{name:'撤销'}));
  await waitFor(async()=>expect((await load()).budgetPolicy).toBe(CANVAS_LEGACY_BUDGET));
  expect((await load()).graph).toEqual(original.graph);
  await store.flush(); view.unmount();
  const reopened = render(<CanvasWorkbench {...props}/>);
  await reopened.findByRole('heading',{name:'连接模型'});
  expect((await load()).budgetPolicy).toBe(CANVAS_LEGACY_BUDGET);
  expect((await load()).graph).toEqual(original.graph);
});

it('adds the default to an old document in one undoable policy transaction and rolls both back on failed autosave', async () => {
  const {view,load,store} = await openWorkbench('connect-model',[256],true);
  const original = await load();
  fireEvent.click(view.container.querySelector('[data-add="llm.call"]')!);
  await waitFor(async()=>expect((await load()).budgetPolicy).toBe(CANVAS_CURRENT_BUDGET));
  expect((await load()).graph.nodes.filter(n=>n.kind==='llm.call').map(n=>n.config.maxOutputTokens)).toEqual([256,32768]);
  fireEvent.click(view.getByRole('button',{name:'撤销'}));
  await waitFor(async()=>expect((await load()).budgetPolicy).toBe(CANVAS_LEGACY_BUDGET));
  expect((await load()).graph).toEqual(original.graph);
  await store.flush(); vi.spyOn(store,'save').mockRejectedValueOnce(Error('atomic-add-failure'));
  fireEvent.click(view.container.querySelector('[data-add="llm.call"]')!);
  await waitFor(()=>expect(view.container.querySelector('.workbench-status')?.textContent).toBe('已恢复原配置'));
  expect((await load()).budgetPolicy).toBe(CANVAS_LEGACY_BUDGET); expect((await load()).graph).toEqual(original.graph);
});

it('rejects an adopted configuration on failed save without changing values, policy, or authorizations', async () => {
  const {view,load,store,openModel,h} = await openWorkbench('connect-model',[256,128],true);
  await openModel('model-0'); await store.flush(); const original = await load(), calls = [...h.calls];
  vi.spyOn(store,'save').mockRejectedValueOnce(Error('adoption-save-failed'));
  fireEvent.click(view.getByRole('button',{name:'恢复默认值（32768）'})); fireEvent.click(view.getByRole('button',{name:'保存修改'}));
  await view.findByText('adoption-save-failed');
  expect((await load()).budgetPolicy).toBe(original.budgetPolicy); expect((await load()).graph).toEqual(original.graph); expect(h.calls).toEqual(calls);
});

it.each([['connect-model', 512], ['compose-messages', 1024], ['call-tools', 512], ['build-loop', 2048]] as const)('automatically migrates %s after recovery, says nothing about it, and does not migrate again on reopening', async (level, tokens) => {
  const { view, props, load, store } = await openWorkbench(level, [tokens], true, true);
  await upgraded(load);
  expect((await load()).graph.nodes.find(n => n.kind === 'llm.call')!.config.maxOutputTokens).toBe(32768);
  expect((await load()).outputBudgetMigration?.changes).toEqual([{ nodeId: 'model-0', tokens }]);
  // 调好了不通知（experience-interview.md 第四节第 8 条）。
  expect(view.queryByText(/单次回复上限已调到/)).toBeNull(); expect(view.queryByRole('region', { name: '回复上限调整提示' })).toBeNull();
  await store.flush(); const stored = await load(); view.unmount();
  const reopened = render(<CanvasWorkbench {...props} />);
  await waitFor(() => expect(reopened.container.querySelector('.canvas-workbench')).toBeTruthy());
  await act(async () => { await Promise.resolve(); });
  expect(reopened.queryByText(/单次回复上限已调到/)).toBeNull(); expect(await load()).toEqual(stored);
});

it('上一版默认的 8192 换成现在的默认值，自己改过的不动，换好了不通知', async () => {
  const identity = `${workspaceId}/connect-model`;
  const { view, load } = await openWorkbench('connect-model', [8192, 4096], false, true, false, 2, { version: 'working-output-8192-v1', identity, state: 'upgraded', changes: [], previousPolicy: null, expectedSemantic: '' });
  const tokens = async () => (await load()).graph.nodes.filter(n => n.kind === 'llm.call').map(n => n.config.maxOutputTokens);
  await waitFor(async () => expect(await tokens()).toEqual([32768, 4096]));
  expect(view.queryByText(/单次回复上限已调到/)).toBeNull();
});

it('after the automatic migration, later input, layout and limit edits are the learner\'s own and stay', async () => {
  const { view, load, openModel } = await openWorkbench('build-loop', [512], true, true);
  await upgraded(load);
  fireEvent.click(view.getByRole('button', { name: '整理布局' }));
  // 通关以后从输入组件的详情里写自己的信。
  fireEvent.click(view.container.querySelector('[data-node-id="user"] .canvas-node-inspect')!);
  fireEvent.click(await view.findByRole('button', { name: '写自己的信' }));
  fireEvent.change(view.getByLabelText('您的信'), { target: { value: 'later real input' } });
  fireEvent.click(within(view.container.querySelector('.task-settings-dialog')!).getByRole('button', { name: '关闭' }));
  fireEvent.click(view.getByRole('button', { name: '关闭组件详情' }));
  await waitFor(async () => expect((await load()).currentInput).toBe('later real input'));
  expect((await load()).outputBudgetMigration?.state).toBe('upgraded');
  await openModel('model-0'); fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '256' } });
  fireEvent.click(view.getByRole('button', { name: '保存修改' }));
  await waitFor(async () => expect((await load()).graph.nodes.find(n => n.id === 'model-0')!.config.maxOutputTokens).toBe(256));
  expect((await load()).outputBudgetMigration?.state).toBe('invalidated');
});

it('defers under tutorial/startup-unknown and survives save failure without a successful marker', async () => {
  let release = (_: { run: null }) => {};
  vi.mocked(canvasApi.latestAttempt).mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  const { view, props, store, load } = await openWorkbench('connect-model', [512], true, true, true);
  expect((await load()).outputBudgetMigration).toBeUndefined();
  view.rerender(<CanvasWorkbench {...props} interactionSuspended={false} />);
  await act(async () => { await Promise.resolve(); }); expect((await load()).outputBudgetMigration).toBeUndefined();
  vi.spyOn(store, 'save').mockRejectedValueOnce(new Error('migration-fixture-disk-failure'));
  await act(async () => release({ run: null })); await view.findByText('migration-fixture-disk-failure');
  expect((await load()).outputBudgetMigration).toBeUndefined(); expect((await load()).graph.nodes.find(n => n.kind === 'llm.call')!.config.maxOutputTokens).toBe(512);
  fireEvent.click(view.getByRole('button', { name: '重试调整回复上限' }));
  await upgraded(load); expect(view.queryByRole('button', { name: '重试调整回复上限' })).toBeNull();
});

it('a late actual run lock rejects delayed automatic persistence; retry and ordinary canvas undo retain the processed marker', async () => {
  const { view, props, store, load } = await openWorkbench('connect-model', [512], true, true, true);
  const original = await load();
  let release = () => {}; const gate = new Promise<void>(resolve => { release = resolve; });
  const realSave = store.save.bind(store);
  const save = vi.spyOn(store, 'save').mockImplementationOnce(async (...args) => { await gate; return realSave(...args); });
  view.rerender(<CanvasWorkbench {...props} interactionSuspended={false} />);
  await waitFor(() => expect(save).toHaveBeenCalled());
  const leavingDuringWrite = new Event('beforeunload', { cancelable: true });
  fireEvent(window, leavingDuringWrite); expect(leavingDuringWrite.defaultPrevented).toBe(true);
  expect(view.container.querySelector('.canvas-workbench')!.hasAttribute('inert')).toBe(true);
  view.rerender(<CanvasWorkbench {...props} interactionSuspended={false} externalLocked />);
  await act(async () => release()); await view.findByText('草稿或运行锁已变化，未保存旧配置。');
  expect(await new CanvasWorkspaceStore().load(workspaceId, 'connect-model')).toEqual(original);
  view.rerender(<CanvasWorkbench {...props} interactionSuspended={false} />);
  fireEvent.click(view.getByRole('button', { name: '重试调整回复上限' })); await upgraded(load);
  await waitFor(() => expect(view.getByRole('button', { name: '撤销' }).hasAttribute('disabled')).toBe(false));
  const leavingAfterCommit = new Event('beforeunload', { cancelable: true });
  fireEvent(window, leavingAfterCommit); expect(leavingAfterCommit.defaultPrevented).toBe(false);
  expect(view.container.querySelector('.canvas-workbench')!.hasAttribute('inert')).toBe(false);
  fireEvent.click(view.getByRole('button', { name: '撤销' }));
  await waitFor(async () => expect((await load()).graph.nodes.find(n => n.kind === 'llm.call')!.config.maxOutputTokens).toBe(512));
  expect((await load()).budgetPolicy).toBe(CANVAS_LEGACY_BUDGET); expect((await load()).outputBudgetMigration?.state).toBe('invalidated');
  await store.flush(); view.unmount(); const reopened = render(<CanvasWorkbench {...props} interactionSuspended={false} />);
  // 撤销过的不会再被自动调一次，也没有通知。
  await waitFor(() => expect(reopened.container.querySelector('.canvas-workbench')).toBeTruthy()); expect(reopened.queryByRole('button', { name: '重试调整回复上限' })).toBeNull();
  expect((await load()).graph.nodes.find(n => n.kind === 'llm.call')!.config.maxOutputTokens).toBe(512);
});

it('with a panel open, one click moves it to another component and keeps the tab the learner chose', async () => {
  const { view, openModel } = await openWorkbench('connect-model', [512]);
  await openModel('model-0');
  const heading = () => view.container.querySelector('aside.component-details h2')?.textContent;
  expect(heading()).toBe('LLM Call');
  fireEvent.click(view.getByRole('tab', { name: '本轮详情' }));
  fireEvent.click(view.container.querySelector('.react-flow__node[data-id="out"]')!);
  await waitFor(() => expect(heading()).toBe('实际输出'));
  expect(view.getByRole('tab', { name: '本轮详情' }).getAttribute('aria-selected')).toBe('true');
  // Back to configuration on this one, and the next move keeps that instead.
  fireEvent.click(view.getByRole('tab', { name: '配置' }));
  fireEvent.click(view.container.querySelector('.react-flow__node[data-id="user"]')!);
  await waitFor(() => expect(heading()).toBe('本轮用户消息'));
  expect(view.getByRole('tab', { name: '配置' }).getAttribute('aria-selected')).toBe('true');
});