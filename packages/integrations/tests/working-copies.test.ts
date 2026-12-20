// 第十关的工作副本和合并（细案第七节）：帮手在副本里改，她这边不动；办完交回时一个文件一个文件三方合并，
// 一个帮手全合或全不合；没办成的副本丢掉。
import { describe, expect, it } from 'vitest';
import { applyProjectChange, applyProjectMerge, PROJECT_ERROR } from '@agent-learning/contracts';
import type { ProjectAccess, ProjectFiles, ProjectMerge, ProjectMergeOutcome } from '@agent-learning/contracts';
import { changedLines, createWorkingCopies, mergeText } from '../src';

const FEES = 'def total_fees(pickups):\n    total = 0\n    for arrived, picked in pickups:\n        total += storage_fee(arrived, picked)\n        return total\n';
const REPORT = 'def busiest(days):\n    return min(days, key=days.get)\n';
const start = (): ProjectFiles => ({ 'src/fees.py': FEES, 'src/report.py': REPORT, 'tests/test_fees.py': 'import unittest\n' });

/** 她这边的项目：存在内存里，merge 照正式的 applyProjectMerge 做。stale 次数用完以前，合并都说“又被改了”。 */
function project(files = start(), stale = 0): ProjectAccess & { now(): ProjectFiles; merges: ProjectMerge[] } {
  let current = files;
  const merges: ProjectMerge[] = [];
  return {
    now: () => current, merges,
    files: async () => ({ ...current }),
    apply: async change => { const next = applyProjectChange(current, change); current = next.files; return next.outcome; },
    runTests: async files => ({ status: 'completed', exitCode: 0, testsRun: Object.keys(files).length, skipped: 0, problems: [], output: '' }) as never,
    merge: async (merge): Promise<ProjectMergeOutcome> => {
      merges.push(merge);
      if (stale > 0) { stale--; return { ok: false, issue: { code: PROJECT_ERROR.mergeStale, message: '又被改了' } }; }
      const next = applyProjectMerge(current, merge); current = next.files; return next.outcome;
    },
  };
}
const fixFees = { kind: 'edit' as const, path: 'src/fees.py', oldText: '        return total\n', newText: '    return total\n' };
const fixReport = { kind: 'edit' as const, path: 'src/report.py', oldText: 'min(', newText: 'max(' };

describe('工作副本', () => {
  it('帮手在副本里读、改、跑测试，她这边的项目不动；没开副本的照旧改她那边', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a');
    const copy = copies.projectFor('helper-a');
    expect((await copy.apply(fixFees)).ok).toBe(true);
    expect((await copy.files())['src/fees.py']).toContain('\n    return total\n');
    expect(mine.now()['src/fees.py']).toBe(FEES);
    expect(await copy.runTests(await copy.files())).toMatchObject({ testsRun: 3 });
    expect(copies.projectFor('main')).toBe(mine);
  });
  it('两个帮手各改一个文件：先后合进来，都在', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a'); await copies.open('helper-b');
    await copies.projectFor('helper-a').apply(fixFees);
    await copies.projectFor('helper-b').apply(fixReport);
    expect(await copies.merge('helper-a')).toMatchObject({ merge: 'merged', changes: [{ path: 'src/fees.py', lines: [5, 5] }] });
    expect(await copies.merge('helper-b')).toMatchObject({ merge: 'merged', changes: [{ path: 'src/report.py', lines: [2, 2] }] });
    expect(mine.now()['src/fees.py']).toContain('\n    return total\n');
    expect(mine.now()['src/report.py']).toContain('max(');
    expect(mine.now()['tests/test_fees.py']).toBe('import unittest\n');
  });
  it('同一个文件两边改得不一样：冲突，这个帮手的改动一处也不合（它改对的另一个文件也不合）', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a'); await copies.open('helper-b');
    await copies.projectFor('helper-a').apply(fixFees);
    const b = copies.projectFor('helper-b');
    await b.apply(fixReport);
    await b.apply({ kind: 'edit', path: 'src/fees.py', oldText: '    total = 0\n    for arrived, picked in pickups:\n        total += storage_fee(arrived, picked)\n        return total\n', newText: '    return sum(storage_fee(arrived, picked) for arrived, picked in pickups)\n' });
    expect((await copies.merge('helper-a')).merge).toBe('merged');
    const outcome = await copies.merge('helper-b');
    expect(outcome.merge).toBe('conflict');
    expect(outcome.changes.map(change => change.path)).toEqual(['src/fees.py', 'src/report.py']);
    expect(outcome.conflicts.map(item => item.path)).toEqual(['src/fees.py']);
    expect(outcome.conflicts[0]!.theirs).toContain('return sum(');
    // 逐段合并：冲突只指改到一块去的那几行（她这边第 2–5 行），不是整个文件。
    expect(outcome.conflicts[0]!.lines).toEqual([2, 5]);
    expect(outcome.conflicts[0]!.ours).toBe('    total = 0\n    for arrived, picked in pickups:\n        total += storage_fee(arrived, picked)\n    return total\n');
    expect(mine.now()['src/report.py']).toBe(REPORT);
    expect(mine.now()['src/fees.py']).toContain('\n    return total\n');
  });
  it('同一个文件、两边改的不是同一处：逐段合进来，两处都在', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a'); await copies.open('helper-b');
    await copies.projectFor('helper-a').apply(fixFees);
    await copies.projectFor('helper-b').apply({ kind: 'edit', path: 'src/fees.py', oldText: 'def total_fees(pickups):\n', newText: 'def total_fees(pickups):\n    """保管费合计。"""\n' });
    expect((await copies.merge('helper-a')).merge).toBe('merged');
    expect(await copies.merge('helper-b')).toMatchObject({ merge: 'merged', conflicts: [] });
    expect(mine.now()['src/fees.py']).toBe('def total_fees(pickups):\n    """保管费合计。"""\n    total = 0\n    for arrived, picked in pickups:\n        total += storage_fee(arrived, picked)\n    return total\n');
  });
  it('两边改成一样：算合上了，不用再写', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a');
    await copies.projectFor('helper-a').apply(fixFees);
    await mine.apply(fixFees);
    expect((await copies.merge('helper-a')).merge).toBe('merged');
    expect(mine.merges).toEqual([]);
  });
  it('副本没改：没有改动，不写', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a');
    expect(await copies.merge('helper-a')).toEqual({ merge: 'none', changes: [], conflicts: [] });
    expect(mine.merges).toEqual([]);
  });
  it('一边删了文件、另一边改了它：整个文件算冲突', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a');
    await copies.projectFor('helper-a').apply({ kind: 'delete', path: 'src/report.py' });
    await mine.apply(fixReport);
    const outcome = await copies.merge('helper-a');
    expect(outcome).toMatchObject({ merge: 'conflict', changes: [{ path: 'src/report.py', after: null, lines: null }], conflicts: [{ path: 'src/report.py', lines: [1, 2], theirs: null }] });
  });
  it('合并写进去时她那边又改了：重读再合一次', async () => {
    const mine = project(start(), 1), copies = createWorkingCopies(mine);
    await copies.open('helper-a');
    await copies.projectFor('helper-a').apply(fixFees);
    expect((await copies.merge('helper-a')).merge).toBe('merged');
    expect(mine.merges).toHaveLength(2);
  });
  it('一直写不进去：合并出错，抛给帮手的循环', async () => {
    const mine = project(start(), 5), copies = createWorkingCopies(mine);
    await copies.open('helper-a');
    await copies.projectFor('helper-a').apply(fixFees);
    await expect(copies.merge('helper-a')).rejects.toMatchObject({ diagnostic: { code: PROJECT_ERROR.mergeStale } });
  });
  it('没办成：副本丢掉，交回它改过什么，她这边不动', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a');
    await copies.projectFor('helper-a').apply(fixReport);
    expect(copies.discard('helper-a')).toMatchObject({ merge: 'discarded', changes: [{ path: 'src/report.py', before: REPORT }] });
    expect(copies.discard('helper-a')).toBeNull();
    expect(mine.now()['src/report.py']).toBe(REPORT);
    expect(copies.projectFor('helper-a')).toBe(mine);
  });
  it('合并一个接一个：两个同时交回，第二个看得到第一个合进来的', async () => {
    const mine = project(), copies = createWorkingCopies(mine);
    await copies.open('helper-a'); await copies.open('helper-b');
    await copies.projectFor('helper-a').apply(fixFees);
    await copies.projectFor('helper-b').apply(fixReport);
    const [a, b] = await Promise.all([copies.merge('helper-a'), copies.merge('helper-b')]);
    expect([a.merge, b.merge]).toEqual(['merged', 'merged']);
    expect(mine.merges.map(merge => Object.keys(merge.files))).toEqual([['src/fees.py'], ['src/report.py']]);
  });
});

describe('改了哪几行、文本合并', () => {
  it('改了第几行到第几行（副本里的行号）', () => {
    expect(changedLines('a\nb\nc\n', 'a\nB\nc\n')).toEqual([2, 2]);
    expect(changedLines('a\nb\nc\n', 'a\nb\nc\nd\ne\n')).toEqual([4, 5]);
    expect(changedLines('a\nb\nc\n', 'a\nc\n')).toEqual([2, 2]);
    expect(changedLines('a\n', '')).toEqual([1, 1]);
  });
  it('只有一边改了就用那一边，两边一样也算合上', () => {
    expect(mergeText('a\n', 'a\n', 'b\n')).toEqual({ ok: true, text: 'b\n' });
    expect(mergeText('a\n', 'b\n', 'a\n')).toEqual({ ok: true, text: 'b\n' });
    expect(mergeText('a\n', 'b\n', 'b\n')).toEqual({ ok: true, text: 'b\n' });
  });
  it('两边都改了：改的不是同一处就逐段合上，最后一行没有换行符也照原样', () => {
    expect(mergeText('a\nb\nc\nd\ne\n', 'A\nb\nc\nd\ne\n', 'a\nb\nc\nd\nE\n')).toEqual({ ok: true, text: 'A\nb\nc\nd\nE\n' });
    expect(mergeText('a\nb\nc\nd\ne', 'a\nB\nc\nd\ne', 'a\nb\nc\nd\nE')).toEqual({ ok: true, text: 'a\nB\nc\nd\nE' });
    // 两边有一处改得一样、另有一处只有一边改：也合得上。
    expect(mergeText('a\nb\nc\nd\ne\n', 'a\nB\nc\nd\nE\n', 'a\nB\nc\nd\ne\n')).toEqual({ ok: true, text: 'a\nB\nc\nd\nE\n' });
  });
  it('改到同一处、改得不一样：每一处冲突写她这边第几行和两边的样子', () => {
    expect(mergeText('a\nb\nc\nd\ne\n', 'a\nB\nc\nd\nE\n', 'a\nX\nc\nd\nY\n')).toEqual({ ok: false, conflicts: [
      { lines: [2, 2], ours: 'B\n', theirs: 'X\n' }, { lines: [5, 5], ours: 'E\n', theirs: 'Y\n' },
    ] });
    // 她这边删掉了那一行、帮手改了它：冲突指在删掉的位置上。
    expect(mergeText('a\nb\nc\n', 'a\nc\n', 'a\nX\nc\n')).toEqual({ ok: false, conflicts: [{ lines: [2, 2], ours: '', theirs: 'X\n' }] });
  });
});
