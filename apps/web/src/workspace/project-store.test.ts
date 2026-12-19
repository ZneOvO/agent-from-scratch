import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { PROJECT_ERROR } from '@agent-learning/contracts';
import type { SandboxTestResult } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from '../../../../packages/levels/src/dispatch-program';
import { MAX_PROJECT_SNAPSHOTS, ProjectStore } from './project-store';

const fresh = () => ({ store: new ProjectStore(), workspace: crypto.randomUUID() });
const SUNDAY = { kind: 'edit' as const, path: 'src/dispatch.py', oldText: 'range(6)', newText: 'range(7)' };

describe('派件程序存在浏览器里', () => {
  it('一开始是底稿一；改了关掉页面再打开还在；别的工作区和别的库看不到', async () => {
    const { store, workspace } = fresh();
    expect(await store.read(workspace)).toEqual({ version: 1, baseline: 'draft-1', files: DISPATCH_DRAFTS['draft-1'], revision: 0 });
    expect((await store.apply(workspace, SUNDAY)).outcome).toMatchObject({ ok: true, kind: 'edit', lines: [17, 17] });
    const reopened = await new ProjectStore().read(workspace);
    expect(reopened.revision).toBe(1);
    expect(reopened.files['src/dispatch.py']).toContain('range(7)');
    expect((await store.read(crypto.randomUUID())).files).toEqual(DISPATCH_DRAFTS['draft-1']);
    expect((await new ProjectStore(`demo-${crypto.randomUUID()}`).read(workspace)).revision).toBe(0);
  });
  it('不收的改动不写', async () => {
    const { store, workspace } = fresh();
    expect((await store.apply(workspace, { kind: 'edit', path: 'src/fees.py', oldText: 'days', newText: 'n' })).outcome).toMatchObject({ ok: false, issue: { code: PROJECT_ERROR.textNotUnique } });
    expect((await store.apply(workspace, { kind: 'delete', path: 'src/route.py' })).outcome).toMatchObject({ ok: false, issue: { code: PROJECT_ERROR.fileNotFound } });
    expect(await store.read(workspace)).toMatchObject({ revision: 0, files: DISPATCH_DRAFTS['draft-1'] });
  });
  it('两个窗口同时改两个文件，谁也不盖掉谁', async () => {
    const { workspace } = fresh(), a = new ProjectStore(), b = new ProjectStore();
    await Promise.all([a.apply(workspace, SUNDAY), b.apply(workspace, { kind: 'delete', path: 'README.md' })]);
    const state = await a.read(workspace);
    expect(state.revision).toBe(2);
    expect(state.files['src/dispatch.py']).toContain('range(7)');
    expect(state.files['README.md']).toBeUndefined();
  });
  it('恢复底稿：换成那份底稿，改动丢掉；底稿本身不会被改到', async () => {
    const { store, workspace } = fresh();
    await store.apply(workspace, { kind: 'delete', path: 'data/parcels.csv' });
    expect(await store.restore(workspace, 'delivery')).toEqual({ version: 1, baseline: 'delivery', files: DISPATCH_DRAFTS.delivery, revision: 2 });
    await store.apply(workspace, { kind: 'delete', path: 'src/fees.py' });
    expect(DISPATCH_DRAFTS.delivery['src/fees.py']).toBeDefined();
    expect((await store.restore(workspace, 'draft-1')).files).toEqual(DISPATCH_DRAFTS['draft-1']);
  });
  it('给一次运行用：读现在的程序，改动照样存进去，跑测试交给沙箱', async () => {
    const { store, workspace } = fresh(), ran: unknown[] = [];
    const result: SandboxTestResult = { status: 'timeout', timeoutMs: 10_000 };
    const access = store.forRun(workspace, async files => { ran.push(files); return result; });
    expect(await access.apply(SUNDAY)).toMatchObject({ ok: true });
    const files = await access.files();
    expect(files['src/dispatch.py']).toContain('range(7)');
    expect(await access.runTests(files)).toBe(result);
    expect(ran).toEqual([files]);
  });
  it('每次运行前后的快照：先存 before 再补 after；没有 before 的 after 不存；最多留 30 次', async () => {
    const { store, workspace } = fresh(), before = DISPATCH_DRAFTS['draft-1'];
    await store.snapshotBefore(workspace, 'run-1', before);
    const after = (await store.apply(workspace, SUNDAY)).state.files;
    await store.snapshotAfter(workspace, 'run-1', after);
    await store.snapshotAfter(workspace, 'run-x', after);
    expect(await store.snapshot(workspace, 'run-1')).toEqual({ runId: 'run-1', before, after });
    expect(await store.snapshot(workspace, 'run-x')).toBeNull();
    for (let index = 2; index <= MAX_PROJECT_SNAPSHOTS + 1; index += 1) await store.snapshotBefore(workspace, `run-${index}`, before);
    expect(await store.snapshot(workspace, 'run-1')).toBeNull();
    expect(await store.snapshot(workspace, `run-${MAX_PROJECT_SNAPSHOTS + 1}`)).toEqual({ runId: `run-${MAX_PROJECT_SNAPSHOTS + 1}`, before });
  });
  it('存着的东西读不懂：当成底稿一；读不懂的快照扔掉', async () => {
    const name = `broken-${crypto.randomUUID()}`, store = new ProjectStore(name), workspace = crypto.randomUUID();
    await store.read(workspace);
    const db = await openDB(name, 1);
    await db.put('projects', { version: 1, baseline: 'draft-9', files: {}, revision: 0 }, workspace);
    await db.put('snapshots', [{ runId: 'run-1', before: { '../x': '' } }, { runId: 'run-2', before: { 'a.py': '' } }, 'x'], workspace);
    db.close();
    expect(await store.read(workspace)).toMatchObject({ baseline: 'draft-1', revision: 0 });
    expect(await store.snapshot(workspace, 'run-1')).toBeNull();
    expect(await store.snapshot(workspace, 'run-2')).toEqual({ runId: 'run-2', before: { 'a.py': '' } });
  });
  it('浏览器拒绝写入：抛错，什么也没改', async () => {
    const { store, workspace } = fresh();
    const db = await (store as unknown as { db: Promise<{ transaction: (...args: unknown[]) => unknown }> }).db;
    const original = db.transaction.bind(db);
    db.transaction = () => { throw new DOMException('写不进去', 'QuotaExceededError'); };
    await expect(store.apply(workspace, SUNDAY)).rejects.toThrow('写不进去');
    db.transaction = original;
    expect((await store.read(workspace)).revision).toBe(0);
  });
});

describe('合进帮手副本里的改动（第十关）', () => {
  const draft = DISPATCH_DRAFTS['draft-1'];
  it('核对过她那边没变，全写进去；删掉写 null；改了一次', async () => {
    const { store, workspace } = fresh(), access = store.forRun(workspace, async () => ({}) as SandboxTestResult);
    const fees = draft['src/fees.py']!.replace('FREE_DAYS = 3', 'FREE_DAYS = 2');
    expect(await access.merge!({ expected: { 'src/fees.py': draft['src/fees.py']!, 'src/report.py': draft['src/report.py']! }, files: { 'src/fees.py': fees, 'src/report.py': null } })).toEqual({ ok: true, paths: ['src/fees.py', 'src/report.py'] });
    const state = await store.read(workspace);
    expect(state.revision).toBe(1);
    expect(state.files['src/fees.py']).toBe(fees);
    expect(state.files['src/report.py']).toBeUndefined();
  });
  it('她那边又改了：一个也不写', async () => {
    const { store, workspace } = fresh();
    await store.apply(workspace, SUNDAY);
    const outcome = await store.merge(workspace, { expected: { 'src/fees.py': draft['src/fees.py']!, 'src/dispatch.py': draft['src/dispatch.py']! }, files: { 'src/fees.py': 'x\n', 'src/dispatch.py': 'y\n' } });
    expect(outcome.outcome).toMatchObject({ ok: false, issue: { code: PROJECT_ERROR.mergeStale } });
    const state = await store.read(workspace);
    expect(state.revision).toBe(1);
    expect(state.files['src/fees.py']).toBe(draft['src/fees.py']);
  });
});
