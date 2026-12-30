// @vitest-environment jsdom
// 进出演示的门口：该提醒的提醒，带走只带方案，回来不盖掉自己搭的。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ApiClient } from '@agent-learning/contracts';
import { isUnset, officialConnection, unsetConnection } from '../src/credentials/connection-controller';
import { modelBinding } from '../src/credentials/connection-metadata';
import { carriedDraft, dropCarry, noteCarry, readCarry, undoCarry, wantCarry } from '../src/demo/carry';
import { demoDocument } from '../src/demo/director';
import { useCarryIn, useDemoDoor } from '../src/demo/door';
import { DEMO_STORAGE, demoEntry } from '../src/demo/entry';
import { demoGraph } from '../src/demo/graphs';
import { createStaffStore } from '../src/story';
import { CanvasWorkspaceStore, newCanvasLearningDraft } from '../src/workspace/canvas-store';
import type { CanvasLearningDraft } from '../src/workspace/canvas-store';
import type { PageBridge } from '../src/workspace/page-bridge';

const LEVEL = 'connect-model', WORKSPACE = 'learner';
const built = (guide = { task: 3, finished: true }, currentInput = '演示里的信'): CanvasLearningDraft => ({ ...newCanvasLearningDraft(officialConnection(), currentInput, demoDocument(demoGraph(LEVEL), 1)), teachingState: { guide } });
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** 带回来的样子：组件和线都在，模型服务空着，等学习者自己选。 */
const carriedGraph = () => { const graph = demoGraph(LEVEL); return { ...graph, bindings: graph.bindings.map(binding => modelBinding(binding.bindingId, unsetConnection())) }; };
it('只记跟着任务走的关；画布清空了就不记；记录坏了当没有', () => {
  noteCarry('session-control', { ...built(), graph: demoGraph('build-loop') }); expect(readCarry()).toBeNull();
  noteCarry(LEVEL, built()); expect(readCarry()).toMatchObject({ wanted: false, levels: { [LEVEL]: { task: 3, finished: true } } });
  // 记下来的只有方案和走到哪，没有连接、记录和占位 key。
  expect(Object.keys(JSON.parse(localStorage.getItem(DEMO_STORAGE.carry)!).levels[LEVEL]).sort()).toEqual(['budgetPolicy', 'edition', 'editorState', 'finished', 'graph', 'maxModelCalls', 'task']);
  wantCarry(true); expect(readCarry()!.wanted).toBe(true); dropCarry([LEVEL]); expect(readCarry()).toBeNull(); expect(localStorage.getItem(DEMO_STORAGE.carry)).toBeNull();
  noteCarry(LEVEL, built()); noteCarry(LEVEL, { ...built(), graph: { ...demoGraph(LEVEL), nodes: [], edges: [] } }); expect(readCarry()).toBeNull();
  for (const bad of ['{', '[]', '{"levels":{"connect-model":{"graph":1}}}', '{"levels":{"no-such-level":{}}}']) { localStorage.setItem(DEMO_STORAGE.carry, bad); expect(readCarry(), bad).toBeNull(); }
});
it('带来的方案停在最后一个任务，等自己再跑一次；没做完的接着做；换下的那份能换回来', () => {
  noteCarry(LEVEL, built()); const done = readCarry()!.levels[LEVEL]!, fresh = carriedDraft(done, LEVEL);
  expect(fresh.graph).toEqual(carriedGraph()); expect(isUnset(fresh.connection)).toBe(true); expect(fresh.teachingState.guide).toEqual({ task: 3, finished: false }); expect(fresh.beforeCarry).toBeUndefined();
  // 占位连接不跟过来：没有存过的连接可以接。
  expect(fresh.connectionSelections).toMatchObject({ model: { preference: { savedConnectionId: null, autoRestore: false } } });
  noteCarry(LEVEL, built({ task: 2, finished: false })); expect(carriedDraft(readCarry()!.levels[LEVEL]!, LEVEL).teachingState.guide).toMatchObject({ task: 2 });
  const mine = built({ task: 1, finished: false }, '我的信'); mine.graph = { ...mine.graph, nodes: mine.graph.nodes.slice(0, 1), edges: [], bindings: [] };
  const swapped = carriedDraft(done, LEVEL, mine); expect(swapped.graph.nodes).toHaveLength(3); expect(swapped.beforeCarry?.graph).toEqual(mine.graph);
  const back = undoCarry(swapped); expect(back.graph).toEqual(mine.graph); expect(back.teachingState).toEqual(mine.teachingState); expect(back.beforeCarry).toBeUndefined();
  expect(undoCarry(back)).toBe(back);
});
it('以前连过同一家、同一个模型，带回来接着用那个连接；连的是别家，就空着', () => {
  noteCarry(LEVEL, built()); const done = readCarry()!.levels[LEVEL]!, chosen = (connection: ReturnType<typeof officialConnection>) => ({ ...built(), connectionSelections: { model: { connection, preference: { savedConnectionId: connection.id, autoRestore: true } } } });
  const same = carriedDraft(done, LEVEL, chosen(officialConnection('mine')));
  expect(same.graph).toEqual(demoGraph(LEVEL)); expect(same.connectionSelections).toMatchObject({ model: { connection: { id: 'mine', provider: 'deepseek' }, preference: { autoRestore: true } } });
  const other = carriedDraft(done, LEVEL, chosen({ id: 'kimi', provider: 'Kimi', endpoint: 'https://api.moonshot.cn/v1', model: 'kimi-model', options: {} }));
  expect(other.graph).toEqual(carriedGraph()); expect(other.connectionSelections).toMatchObject({ model: { preference: { savedConnectionId: null, autoRestore: false } } });
});

function Door({ active, bound = false, saved = [], leave }: { active: boolean; bound?: boolean; saved?: string[]; leave(href: string): void }) {
  const api = { getSession: async () => ({ credentials: bound ? [{ bindingId: 'model', state: 'bound', generation: 1, origin: 'https://api.deepseek.com', expiresAt: null }] : [] }) } as unknown as ApiClient;
  const bridge = { listConnections: async () => saved.map(endpoint => ({ ...officialConnection(), endpoint })) } as unknown as PageBridge;
  const { entry, dialog } = useDemoDoor({ demo: demoEntry(active, '/learn/'), api, bridge, levelName: () => '第 1 关 · 连接模型', leave });
  return <><button onClick={() => entry!.go!(active ? entry!.exit : entry!.enter(LEVEL))}>走</button>{dialog}</>;
}
const go = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: '走' })); }); };
it.each([['没连模型', false, []], ['连着，而且记住了', true, ['https://api.deepseek.com/v1']]] as const)('去看演示：%s，直接走', async (_name, bound, saved) => {
  const leave = vi.fn(); render(<Door active={false} bound={bound} saved={[...saved]} leave={leave} />); await go();
  expect(leave).toHaveBeenCalledWith('/learn/?demo=connect-model'); expect(screen.queryByRole('dialog')).toBeNull();
});
it.each([[[]], [['https://api.moonshot.cn/v1']]])('去看演示：连着模型，这家的 key 没记住，先提醒一句（存过的：%j）', async saved => {
  const leave = vi.fn(); render(<Door active={false} bound saved={saved} leave={leave} />); await go();
  expect(leave).not.toHaveBeenCalled(); expect(screen.getByRole('dialog', { name: '回来以后要重新填 key' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '先不去' })); expect(screen.queryByRole('dialog')).toBeNull(); expect(leave).not.toHaveBeenCalled();
  await go(); fireEvent.click(screen.getByRole('button', { name: '去看演示' })); expect(leave).toHaveBeenCalledOnce();
});
it('退出演示：什么都没搭就直接走；搭过就列出要带的，再问一句', async () => {
  const leave = vi.fn(); render(<Door active leave={leave} />); await go(); expect(leave).toHaveBeenCalledExactlyOnceWith('/learn/?learn');
  noteCarry(LEVEL, built()); createStaffStore(DEMO_STORAGE.staff).set({ id: 'cat', name: '小橘' }); await go();
  const dialog = screen.getByRole('dialog', { name: '把演示里搭好的带走吗？' }); expect(dialog.textContent).toContain('第 1 关 · 连接模型3 个组件、2 根线'); expect(dialog.textContent).toContain('小橘');
  fireEvent.click(screen.getByRole('button', { name: '不带，直接退出' })); expect(readCarry()!.wanted).toBe(false); expect(leave).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: '带走' })); expect(readCarry()!.wanted).toBe(true);
});

function arrive(store: CanvasWorkspaceStore, passed = false) {
  const changed = vi.fn(), staff = createStaffStore(), held: { receive?: ReturnType<typeof useCarryIn>['receive'] } = {};
  function Home() { const carry = useCarryIn({ active: true, store, staff, levelName: () => '第 1 关 · 连接模型', passed: async () => passed, changed }); held.receive = carry.receive; return <>{carry.notice}{carry.dialog}</>; }
  render(<Home />); return { changed, staff, receive: (asked?: boolean) => act(async () => { await held.receive!(WORKSPACE, asked); }) };
}
const drafts = () => new CanvasWorkspaceStore(`carry-${crypto.randomUUID()}`);
it('回到学习页面：空着就直接放进去，员工也带上；没说带走就不动', async () => {
  const store = drafts(), home = arrive(store); noteCarry(LEVEL, built()); createStaffStore(DEMO_STORAGE.staff).set({ id: 'cat', name: '小橘' });
  await home.receive(); expect(await store.load(WORKSPACE, LEVEL)).toBeUndefined();
  wantCarry(true); await home.receive();
  expect((await store.load(WORKSPACE, LEVEL))!.graph).toEqual(carriedGraph()); expect(home.staff.get()).toEqual({ id: 'cat', name: '小橘' });
  expect(home.changed).toHaveBeenCalledOnce(); expect(screen.getByRole('status').textContent).toContain('演示里搭好的已经放进来了。用自己的 key 连接模型，跟着右边的引导接着做。'); expect(readCarry()).toBeNull();
});
it('自己已经搭了东西：默认留着；勾了才换，原来那份有备份；选过的员工不换', async () => {
  const store = drafts(), home = arrive(store), mine = built({ task: 2, finished: false }, '我的信'); mine.graph = { ...mine.graph, edges: [] };
  await store.save(WORKSPACE, LEVEL, mine); home.staff.set({ id: 'whale', name: '' }); createStaffStore(DEMO_STORAGE.staff).set({ id: 'cat', name: '' });
  noteCarry(LEVEL, built()); wantCarry(true); await home.receive();
  fireEvent.click(screen.getByRole('button', { name: '留着现在的' })); expect((await store.load(WORKSPACE, LEVEL))!.graph.edges).toHaveLength(0); expect(screen.queryByRole('dialog')).toBeNull();
  // 没换的还记着，课程目录里能再带。
  expect(readCarry()).toMatchObject({ wanted: false }); await home.receive(true);
  fireEvent.click(screen.getByRole('checkbox', { name: '换成演示里的' })); fireEvent.click(screen.getByRole('button', { name: '换进来' }));
  await waitFor(() => expect(home.changed).toHaveBeenCalledOnce());
  const after = (await store.load(WORKSPACE, LEVEL))!; expect(after.graph.edges).toHaveLength(2); expect(after.beforeCarry?.graph.edges).toHaveLength(0); expect(home.staff.get()?.id).toBe('whale');
});
it('重做过的关：以前在演示里搭的带不回来，前三关的还能带', () => {
  noteCarry(LEVEL, built()); noteCarry('build-loop', { ...built(), graph: demoGraph('build-loop') }); expect(Object.keys(readCarry()!.levels)).toEqual([LEVEL, 'build-loop']);
  // 以前记下来的没写第几版。
  const saved = JSON.parse(localStorage.getItem(DEMO_STORAGE.carry)!); for (const level of Object.values<{ edition?: number }>(saved.levels)) delete level.edition;
  localStorage.setItem(DEMO_STORAGE.carry, JSON.stringify(saved)); expect(Object.keys(readCarry()!.levels)).toEqual([LEVEL]);
});
it('已经通关的不动，也不问', async () => {
  const store = drafts(), home = arrive(store, true); await store.save(WORKSPACE, LEVEL, built()); noteCarry(LEVEL, built()); wantCarry(true); await home.receive();
  expect(screen.queryByRole('dialog')).toBeNull(); expect(home.changed).not.toHaveBeenCalled(); expect(readCarry()).toBeNull(); expect(screen.getByRole('status').textContent).toContain('已经通关了');
});
