import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { MEMORY_ERROR } from '@agent-learning/contracts';
import type { MemorySource } from '@agent-learning/contracts';
import { anniversaryBook, MemoryStore, trialBook } from './memory-store';

const run = (quote: string): MemorySource => ({ by: 'run', sessionId: 's1', runId: 'r1', quote, at: '2026-12-17T14:05:00.000Z' });
const fresh = () => ({ store: new MemoryStore(), workspace: crypto.randomUUID() });

describe('记忆存在浏览器里', () => {
  it('一开始是空的；记下的关掉页面再打开还在；别的工作区和别的库看不到', async () => {
    const { store, workspace } = fresh();
    expect((await store.read(workspace)).entries).toEqual([]);
    expect((await store.apply(workspace, { kind: 'remember', content: '回信开头写您好', source: run('开头写您好') })).outcome).toMatchObject({ ok: true, id: 'm1' });
    expect((await new MemoryStore().read(workspace)).entries.map(entry => entry.content)).toEqual(['回信开头写您好']);
    expect((await store.read(crypto.randomUUID())).entries).toEqual([]);
    expect((await new MemoryStore(`demo-${crypto.randomUUID()}`).read(workspace)).entries).toEqual([]);
  });
  it('不收的改动不写', async () => {
    const { store, workspace } = fresh();
    await store.apply(workspace, { kind: 'remember', content: '回信开头写您好', source: run('开头写您好') });
    const before = await store.read(workspace);
    expect((await store.apply(workspace, { kind: 'forget', id: 'm5', source: run('开头写您好') })).outcome).toMatchObject({ ok: false, issue: { code: MEMORY_ERROR.notFound } });
    expect(await store.read(workspace)).toEqual(before);
  });
  it('两个窗口同时记，谁也不盖掉谁', async () => {
    const { workspace } = fresh(), a = new MemoryStore(), b = new MemoryStore();
    await Promise.all([a.apply(workspace, { kind: 'remember', content: '甲的习惯一条', source: run('甲的习惯一条') }), b.apply(workspace, { kind: 'remember', content: '乙的习惯一条', source: run('乙的习惯一条') })]);
    const book = await a.read(workspace);
    expect(book.entries.map(entry => entry.content).sort()).toEqual(['乙的习惯一条', '甲的习惯一条']); expect(book.entries.map(entry => entry.id).sort()).toEqual(['m1', 'm2']);
  });
  it('给一次运行用：带着站长的消息，改动照样存进去', async () => {
    const { store, workspace } = fresh(), access = store.forRun(workspace, '开头写您好', '第3本');
    expect(access.message).toBe('开头写您好');
    expect(await access.apply({ kind: 'remember', content: '回信开头写您好', source: run('开头写您好') })).toMatchObject({ ok: true, outcome: 'added' });
    expect((await store.read(workspace)).entries[0]?.source).toEqual({ ...run('开头写您好'), sessionId: '第3本' });
  });
  it('存着的东西读不懂：当成空本子', async () => {
    const name = `broken-${crypto.randomUUID()}`, store = new MemoryStore(name), workspace = crypto.randomUUID();
    await store.read(workspace);
    const db = await openDB(name, 1); await db.put('books', { version: 9 }, workspace); db.close();
    expect((await store.read(workspace)).entries).toEqual([]);
  });
  it('第十一关一份题一本：和第八关那本、别的题都分开；清空只清这一本', async () => {
    const { store, workspace } = fresh(), home = anniversaryBook(workspace, 'home'), oldStreet = anniversaryBook(workspace, 'old-street');
    await store.apply(workspace, { kind: 'remember', content: '回信开头写您好', source: run('开头写您好') });
    await store.apply(home, { kind: 'remember', content: '改动记录开头写“- ”', source: run('开头写“- ”') });
    expect((await store.read(home)).entries.map(entry => entry.content)).toEqual(['改动记录开头写“- ”']);
    expect((await store.read(oldStreet)).entries).toEqual([]);
    expect((await store.read(anniversaryBook(crypto.randomUUID(), 'home'))).entries).toEqual([]);
    await store.clear(home);
    expect((await store.read(home)).entries).toEqual([]);
    expect((await store.read(workspace)).entries.map(entry => entry.content)).toEqual(['回信开头写您好']);
    expect((await store.apply(home, { kind: 'remember', content: '改动记录开头写“- ”', source: run('开头写“- ”') })).outcome).toMatchObject({ ok: true, id: 'm1' });
  });
  it('彩排、评测每次一本新的空本子：不带练习那本记的，两次彩排也不通', async () => {
    const { store, workspace } = fresh(), home = anniversaryBook(workspace, 'home');
    await store.apply(home, { kind: 'remember', content: '改动记录开头写“- ”', source: run('开头写“- ”') });
    const first = trialBook(workspace, 'home', 'rehearsal', 'r1'), second = trialBook(workspace, 'home', 'rehearsal', 'r2');
    expect(new Set([home, first, second, trialBook(workspace, 'home', 'evaluation', 'r1')]).size).toBe(4);
    expect((await store.read(first)).entries).toEqual([]);
    await store.apply(first, { kind: 'remember', content: '改动记录开头写“- ”', source: run('开头写“- ”') });
    expect((await store.read(second)).entries).toEqual([]);
    expect((await store.read(home)).entries).toHaveLength(1);
  });
});
