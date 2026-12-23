// @vitest-environment jsdom
// 第四关重做以后：以前的方案、对话、练习进度都不接着用，可也不删；打开第四关或后面几关时说一次。细案第十六节。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnniversaryLedger } from '../src/workspace/anniversary-ledger';
import { CanvasStore } from '../src/local-backend/store';
import { SESSION_LEVELS } from '../../../packages/levels/src';
import { officialConnection } from '../src/credentials/connection-controller';
import { DEMO_STORAGE } from '../src/demo/entry';
import { CanvasWorkspaceStore, newCanvasLearningDraft } from '../src/workspace/canvas-store';
import { REDESIGN_NOTICE, useRedesignNotice } from '../src/workspace/redesign-notice';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { makeSession } from './session-material';

const WORKSPACE = 'learner', current = SESSION_LEVELS[0]!.level, closes: (() => Promise<void>)[] = [];
const letter = (text: string) => newCanvasLearningDraft(officialConnection(), text);
beforeEach(() => { HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} })); });
afterEach(async () => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); for (const close of closes.splice(0)) await close(); });
/** 一台电脑：画布草稿和会话各一个库。old 里写着升版以前留下了什么。 */
async function computer(old: { levels?: string[]; session?: boolean } = {}) {
  const drafts = `drafts-${crypto.randomUUID()}`, canvasStore = new CanvasWorkspaceStore(drafts), store = new IndexedWorkspace(crypto.randomUUID()); closes.push(() => store.close());
  await canvasStore.load(WORKSPACE, 'connect-model'); const raw = await openDB(drafts); closes.push(async () => raw.close());
  for (const level of old.levels ?? []) await raw.put('drafts', letter(`以前的${level}`), `${WORKSPACE}/${level}`);
  const sessions = new IndexedSessionStore(store); if (old.session) await sessions.create(makeSession('old', WORKSPACE));
  return { canvasStore, store, sessions, raw };
}
type Computer = Awaited<ReturnType<typeof computer>>;
function page({ canvasStore, store }: Computer, demo = false) {
  const held: { opened?: (levelId: string) => Promise<void> } = {};
  function Home() { const notice = useRedesignNotice({ demo, store, canvasStore, workspaceId: async () => WORKSPACE }); held.opened = notice.opened; return notice.dialog; }
  render(<Home />); return (levelId: string) => act(() => held.opened!(levelId));
}

describe('以前的东西不接着用，也不删', () => {
  it('第四关的草稿另存一格，读不到以前那份；前三关的照旧', async () => {
    const { canvasStore, raw } = await computer({ levels: ['call-tools', 'build-loop'] });
    expect((await canvasStore.load(WORKSPACE, 'call-tools'))?.currentInput).toBe('以前的call-tools'); expect(await canvasStore.load(WORKSPACE, 'build-loop')).toBeUndefined();
    expect(await canvasStore.hasEarlier(WORKSPACE, 'build-loop')).toBe(true); expect(await canvasStore.hasEarlier(WORKSPACE, 'call-tools')).toBe(false); expect(await canvasStore.hasEarlier('someone-else', 'build-loop')).toBe(false);
    await canvasStore.save(WORKSPACE, 'build-loop', letter('现在的')); expect((await canvasStore.load(WORKSPACE, 'build-loop'))?.currentInput).toBe('现在的');
    expect(await raw.get('drafts', `${WORKSPACE}/build-loop`)).toMatchObject({ currentInput: '以前的build-loop' });
  });
  it('会话只列关卡现在这一版的，以前的还在库里', async () => {
    const { store, sessions } = await computer({ session: true }); expect(await store.hasEarlier(SESSION_LEVELS.map(item => item.level))).toBe(true);
    await sessions.create({ ...makeSession('new', WORKSPACE), levelVersion: current.version });
    expect((await sessions.list(WORKSPACE, current)).map(item => item.agentSessionId)).toEqual(['new']); expect(await (await store.db).count('agentSessions')).toBe(2);
  });
  it('第四关的练习进度从头算；前三关的还在', async () => {
    const databaseName = `canvas-${crypto.randomUUID()}`, options = { workspaceId: crypto.randomUUID(), origin: 'test', databaseName, claim: async () => true } as const;
    (await CanvasStore.open(options)).close(); const raw = await openDB(databaseName); for (const levelId of ['call-tools', 'build-loop']) await raw.put('teaching', { levelId, completedRounds: 2 }); raw.close();
    const store = await CanvasStore.open(options); expect(await store.teaching('call-tools')).toBe(2); expect(await store.teaching('build-loop')).toBe(0); store.close();
  });
  it('第十一关的练习记录按关卡版本分开存', async () => {
    const name = `ledger-${crypto.randomUUID()}`, ledger = new AnniversaryLedger(name), record = { rehearsalId: 'r1', setId: 'station', at: '2026-12-20T00:00:00.000Z', status: 'incomplete', half: 'morning', reason: '线断了', runs: [] };
    await ledger.read(WORKSPACE); const raw = await openDB(name); await raw.put('ledger', { practice: [], rehearsals: [record] }, WORKSPACE);
    expect((await ledger.read(WORKSPACE)).rehearsals).toEqual([]); expect((await raw.get('ledger', WORKSPACE)).rehearsals).toHaveLength(1); raw.close();
  });
});

describe('打开时说一次', () => {
  it.each(['build-loop', 'session-control', 'integrated'])('有以前的方案：打开 %s 时说清楚；知道了以后不再说', async levelId => {
    const home = await computer({ levels: ['build-loop'] }), open = page(home); await open('call-tools'); expect(screen.queryByRole('dialog')).toBeNull();
    await open(levelId); const dialog = screen.getByRole('dialog', { name: '第四关重新设计了' });
    expect(dialog.textContent).toContain('第四关和后面几关要重做。以前搭的方案和对话接不上了。'); expect(dialog.textContent).toContain('模型连接还在，不用重填。');
    fireEvent.click(screen.getByRole('button', { name: '知道了' })); expect(screen.queryByRole('dialog')).toBeNull(); expect(localStorage.getItem(REDESIGN_NOTICE)).toBeTruthy();
    await open(levelId); expect(screen.queryByRole('dialog')).toBeNull(); cleanup(); await page(home)(levelId); expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('只剩以前的对话也说；没有以前的东西就不说', async () => {
    await page(await computer({ session: true }))('context-management'); expect(screen.getByRole('dialog', { name: '第四关重新设计了' })).toBeTruthy(); cleanup();
    await page(await computer({ levels: ['connect-model', 'compose-messages', 'call-tools'] }))('build-loop'); expect(screen.queryByRole('dialog')).toBeNull(); expect(localStorage.getItem(REDESIGN_NOTICE)).toBeNull();
  });
  it('只说那一次：重做以后才开始学的人，再升版也不弹；旧的照样读不到', async () => {
    const home = await computer(); await home.raw.put('drafts', letter('第 2 版的画布'), `${WORKSPACE}/build-loop@2`); await home.sessions.create({ ...makeSession('second', WORKSPACE), levelVersion: '2.0.0' });
    const open = page(home); await open('build-loop'); await open('session-control'); expect(screen.queryByRole('dialog')).toBeNull(); expect(localStorage.getItem(REDESIGN_NOTICE)).toBeNull();
    expect(await home.canvasStore.load(WORKSPACE, 'build-loop')).toBeUndefined(); expect(await home.sessions.list(WORKSPACE, current)).toEqual([]);
  });
  it('演示和自己的学习页面各说各的', async () => {
    const demo = page(await computer({ levels: ['build-loop'] }), true); await demo('build-loop'); fireEvent.click(screen.getByRole('button', { name: '关闭' })); expect(localStorage.getItem(DEMO_STORAGE.redesign)).toBeTruthy(); cleanup();
    await page(await computer({ levels: ['build-loop'] }))('build-loop'); expect(screen.getByRole('dialog', { name: '第四关重新设计了' })).toBeTruthy();
  });
});
