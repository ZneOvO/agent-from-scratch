import { describe, expect, it } from 'vitest';
import type { SandboxTestResult } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
import { changedFragment, fileChange, loadReason, projectChanges, testView } from './project-view';

const DRAFT = DISPATCH_DRAFTS['draft-1'];
const completed = (problems: { test: string; kind: 'failure' | 'error' | 'load'; message: string }[], testsRun = 6, extra: Partial<Extract<SandboxTestResult, { status: 'completed' }>> = {}): SandboxTestResult =>
  ({ status: 'completed', output: '', outputTruncated: false, testsRun, skipped: 0, problems, exitCode: problems.length ? 1 : 0, durationMs: 10, ...extra });

describe('改了哪些行', () => {
  it('修好周日：一句话说出第 17 行原来和现在', () => {
    const current = { ...DRAFT, 'src/dispatch.py': DRAFT['src/dispatch.py']!.replace('range(6)', 'range(7)') };
    const [change] = projectChanges(DRAFT, current);
    expect(projectChanges(DRAFT, current)).toHaveLength(1);
    expect(change).toMatchObject({ path: 'src/dispatch.py', kind: 'changed', summary: 'src/dispatch.py 改了 1 行：第 17 行，原来是 `range(6)`，现在是 `range(7)`。' });
    expect(change!.kind === 'changed' && change!.blocks[0]!.lines.map(line => [line.kind, line.old, line.new])).toEqual([['removed', 17, null], ['added', null, 17]]);
  });
  it('单行只改了缩进，说清改了几个空格；空白、制表符和文件末尾换行也不留空', () => {
    const edit = (a: string, b: string) => fileChange('fees.py', a, b)?.summary;
    expect(edit('        return total\n', '    return total\n')).toBe('fees.py 第 1 行的缩进从 8 个空格改成了 4 个空格。');
    expect(edit('x = 1\n', '    x = 1\n')).toContain('从 0 个空格改成了 4 个空格');
    expect(edit('\tx = 1\n', '    x = 1\n')).toContain('只调整了行首的缩进');
    expect(edit('x = 1\n', 'x = 1   \n')).toContain('只改了空白字符');
    expect(edit('x = 1', 'x = 1\n')).toBe('fees.py 只改了文件末尾的换行。');
    expect(edit('x = 1\n', 'x  = 1\n')).toContain('只改了空白字符');
    expect(edit('  x = 1\n', '\tx = 1\n')).toContain('只调整了行首的缩进');
  });
  it('交付底稿补上 + 1：说“加上了”', () => {
    const delivery = DISPATCH_DRAFTS.delivery, fixed = delivery['src/fees.py']!.replace('days = (picked - arrived).days\n', 'days = (picked - arrived).days + 1\n');
    expect(fileChange('src/fees.py', delivery['src/fees.py'], fixed)?.summary).toBe('src/fees.py 改了 1 行：第 9 行，加上了 `+ 1`。');
  });
  it('一行里改了好几处、改得很长：整行摆出来', () => {
    expect(changedFragment('    for day in range(6):', '    for day in range(7):')).toEqual({ before: 'range(6)', after: 'range(7)' });
    expect(changedFragment('a = 1', 'a = 1 + 2')).toEqual({ before: '', after: '+ 2' });
    expect(changedFragment('    days = {monday + timedelta(days=i) for i in range(6)}', '    days = {monday + timedelta(days=i) for i in range(7)}')).toEqual({ before: 'range(6)', after: 'range(7)' });
    expect(changedFragment('f(a, g(1))', 'f(a, g(2))')).toEqual({ before: 'g(1)', after: 'g(2)' });
    const x = 'x'.repeat(50), y = 'y'.repeat(50);
    expect(fileChange('a.py', `a = '${x}'\n`, `a = '${y}'\n`)?.summary).toBe(`a.py 改了 1 行：第 1 行，原来是 \`a = '${x}'\`，现在是 \`a = '${y}'\`。`);
  });
  it('改了好几段、删了几行：数行数，写在哪', () => {
    expect(fileChange('a.py', 'a\nb\nc\nd\ne\n', 'a\nB\nc\ne\n')?.summary).toBe('a.py 改了 2 行：第 2 行、删了原来的第 4 行。');
    expect(fileChange('a.py', 'a\nb\n', 'a\nb\nc\nd\n')?.summary).toBe('a.py 改了 2 行：第 3–4 行。');
  });
  it('删掉的文件、新加的文件、只差末尾换行；没改的不算', () => {
    const current = { ...DRAFT }; delete current['data/parcels.csv'];
    expect(projectChanges(DRAFT, current)).toEqual([{ path: 'data/parcels.csv', kind: 'deleted', summary: 'data/parcels.csv 这个文件被删了。' }]);
    expect(fileChange('b.py', undefined, 'x\ny\n')).toMatchObject({ kind: 'added', summary: 'b.py 这个文件是新加的，有 2 行。' });
    expect(fileChange('a.py', 'x\n', 'x')?.summary).toBe('a.py 只改了文件末尾的换行。');
    expect(projectChanges(DRAFT, { ...DRAFT })).toEqual([]);
  });
});

describe('测试结果的大白话', () => {
  it('没过的：条数，和测试里写的那句话；周报原文放在补充里', () => {
    const view = testView(completed([
      { test: 'test_station.TestDispatch.test_matou_whole_week', kind: 'failure', message: '26 != 31 : 码头线本周应为 31 件，实际 26 件' },
      { test: 'test_station.TestDispatch.test_report_total', kind: 'failure', message: "'合计：54 件' not found in '派件周报\\n合计：47 件\\n' : 周报合计应为 54 件，周报是：\n派件周报\n合计：47 件" }
    ]));
    expect(view).toEqual({ tone: 'failed', headline: '6 条测试，过了 4 条，没过 2 条。', lines: [{ text: '码头线本周应为 31 件，实际 26 件。' }, { text: '周报合计应为 54 件，周报是：', detail: '派件周报\n合计：47 件' }] });
  });
  it('全过；跳过的也说', () => {
    expect(testView(completed([]))).toEqual({ tone: 'passed', headline: '6 条测试，全过了。', lines: [] });
    expect(testView(completed([], 6, { skipped: 1 })).headline).toBe('6 条测试，全过了，跳过 1 条。');
  });
  it('跑不起来：找不到哪个文件', () => {
    expect(testView(completed([{ test: 'unittest.loader._FailedTest.test_station', kind: 'load', message: "FileNotFoundError: [Errno 44] No such file or directory: 'data/parcels.csv'" }], 1))).toEqual({ tone: 'broken', headline: '测试没能跑起来：找不到 data/parcels.csv。', lines: [] });
    expect(loadReason("ModuleNotFoundError: No module named 'src.fees'")).toBe('找不到 src/fees.py');
    expect(loadReason('SyntaxError: invalid syntax')).toBe('SyntaxError: invalid syntax');
  });
  it('出错、一条也没找到、超时、沙箱坏了', () => {
    expect(testView(completed([{ test: 'test_station.TestFees.test_fourth_day', kind: 'error', message: 'ZeroDivisionError: division by zero' }])).lines).toEqual([{ text: 'test_fourth_day 出错了：ZeroDivisionError: division by zero' }]);
    expect(testView(completed([], 0, { exitCode: 5 })).headline).toBe('一条测试也没找到。');
    expect(testView({ status: 'timeout', timeoutMs: 10_000 }).headline).toBe('测试跑了 10 秒还没完，停下了。');
    expect(testView({ status: 'crashed', message: 'Pyodide 没能加载' }).headline).toBe('测试没能跑：Pyodide 没能加载');
  });
});
