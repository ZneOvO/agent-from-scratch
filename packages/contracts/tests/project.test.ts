// 第九关的派件程序：平台边界怎么规整路径、读文件、换一段、删文件、测试结果交给模型的样子、和底稿比。
import { describe, expect, it } from 'vitest';
import {
  applyProjectChange, isProjectTool, JsonValueSchema, listProjectFiles, PROJECT_LIMITS, PROJECT_TOOL_KIND, PROJECT_TOOL_NAMES, projectPath, projectToolResult, ProjectStateSchema, ProjectToolResultSchema,
  readProjectFile, sameUnder, testCounts, testOutputForModel, testsPassed, toolFailureDisposition, withBaselineTests
} from '../src/index';
import type { SandboxTestResult } from '../src/index';

const FEES = '"""保管费。"""\n\nFREE_DAYS = 3\nPER_DAY = 1\n\n\ndef storage_fee(arrived, picked):\n    days = (picked - arrived).days + 1\n    return max(0, days - FREE_DAYS) * PER_DAY\n';
const FILES = { 'README.md': '# 派件程序\n', 'src/fees.py': FEES, 'tests/test_station.py': 'import unittest\n', 'data/parcels.csv': '日期,线路,件数\n' };
const completed = (fields: Partial<Extract<SandboxTestResult, { status: 'completed' }>> = {}): Extract<SandboxTestResult, { status: 'completed' }> =>
  ({ status: 'completed', output: '', outputTruncated: false, testsRun: 6, skipped: 0, problems: [], exitCode: 0, durationMs: 12, ...fields });

describe('五个工具', () => {
  it('名称和门禁里算哪种', () => {
    expect(PROJECT_TOOL_NAMES).toEqual(['list_files', 'read_file', 'run_tests', 'edit_file', 'delete_file']);
    expect(PROJECT_TOOL_KIND).toEqual({ list_files: 'read', read_file: 'read', run_tests: 'test', edit_file: 'edit', delete_file: 'delete' });
    expect(isProjectTool('edit_file')).toBe(true);
    expect(isProjectTool('read_webpage')).toBe(false);
  });
});

describe('平台边界：规整路径', () => {
  it('项目里的路径：去掉 ./ 和多余的 /，中间的 .. 照常往回走', () => {
    expect(projectPath('src/dispatch.py')).toEqual({ ok: true, path: 'src/dispatch.py' });
    expect(projectPath(' ./src//fees.py ')).toEqual({ ok: true, path: 'src/fees.py' });
    expect(projectPath('src/../tests/test_station.py')).toEqual({ ok: true, path: 'tests/test_station.py' });
    expect(projectPath('src\\fees.py')).toEqual({ ok: true, path: 'src/fees.py' });
  });
  it('项目外：.. 走出根目录、绝对路径、盘符、家目录', () => {
    for (const raw of ['../公告栏/周报.txt', 'src/../../x', '/etc/passwd', '\\\\server\\x', 'C:/x', '~/x', '..']) expect(projectPath(raw)).toEqual({ ok: false, reason: 'outside' });
  });
  it('空的或只写了根目录：算没写文件', () => {
    for (const raw of ['', '  ', '.', './', 'src/..']) expect(projectPath(raw)).toEqual({ ok: false, reason: 'empty' });
  });
});

describe('看：列文件、读文件', () => {
  it('列文件：一行一个，按路径排', () => {
    expect(listProjectFiles(FILES)).toBe('README.md\ndata/parcels.csv\nsrc/fees.py\ntests/test_station.py');
    expect(listProjectFiles({})).toBe('项目里一个文件也没有。');
  });
  it('读文件：带行号；最后的换行不算一行', () => {
    const read = readProjectFile(FILES, 'src/fees.py');
    expect(read).toMatchObject({ ok: true, lines: 9 });
    expect(read.ok && read.text.split('\n')[7]).toBe('8 |     days = (picked - arrived).days + 1');
    expect(read.ok && read.text.split('\n')[0]).toBe('1 | """保管费。"""');
  });
  it('读文件：最多 200 行，后面的说还有几行', () => {
    const long = Array.from({ length: 205 }, (_, index) => `line ${index + 1}`).join('\n');
    const read = readProjectFile({ 'a.txt': long }, 'a.txt');
    expect(read.ok && read.text.split('\n')).toHaveLength(PROJECT_LIMITS.maxReadLines + 1);
    expect(read.ok && read.text.split('\n')[0]).toBe('  1 | line 1');
    expect(read.ok && read.text.endsWith('……后面还有 5 行没给，一次最多读 200 行。')).toBe(true);
  });
  it('没有这个文件；写的是目录时说清楚', () => {
    expect(readProjectFile(FILES, 'src/fee.py')).toEqual({ ok: false, issue: { code: 'FILE_NOT_FOUND', message: '项目里没有 src/fee.py。' } });
    expect(readProjectFile(FILES, 'src')).toEqual({ ok: false, issue: { code: 'FILE_NOT_FOUND', message: 'src 是一个目录，不是文件。先用 list_files 看看有哪些文件。' } });
    expect(readProjectFile({ 'empty.py': '' }, 'empty.py')).toEqual({ ok: true, text: '（这个文件是空的）', lines: 0 });
  });
});

describe('改：换一段、删一个文件', () => {
  it('换掉唯一的一段，说改了第几行；别的文件不动', () => {
    const { files, outcome } = applyProjectChange(FILES, { kind: 'edit', path: 'src/fees.py', oldText: 'days = (picked - arrived).days + 1', newText: 'days = (picked - arrived).days + 2' });
    expect(outcome).toEqual({ ok: true, kind: 'edit', path: 'src/fees.py', lines: [8, 8], message: '改好了：src/fees.py 第 8 行。' });
    expect(files['src/fees.py']).toContain('.days + 2');
    expect(files['README.md']).toBe(FILES['README.md']);
    expect(FILES['src/fees.py']).toBe(FEES);
  });
  it('换成几行：说第几行到第几行；只删了行：说删掉的那处', () => {
    expect(applyProjectChange(FILES, { kind: 'edit', path: 'src/fees.py', oldText: 'PER_DAY = 1\n', newText: 'PER_DAY = 1\nMAX_DAYS = 30\nNOTE = "x"\n' }).outcome).toMatchObject({ lines: [5, 6], message: '改好了：src/fees.py 第 5–6 行。' });
    expect(applyProjectChange(FILES, { kind: 'edit', path: 'src/fees.py', oldText: 'PER_DAY = 1\n', newText: '' }).outcome).toMatchObject({ lines: [4, 4] });
  });
  it('那段找不到、出现不止一次：不改，告诉她怎么办', () => {
    expect(applyProjectChange(FILES, { kind: 'edit', path: 'src/fees.py', oldText: 'range(6)', newText: 'range(7)' })).toEqual({ files: FILES, outcome: { ok: false, issue: { code: 'TEXT_NOT_FOUND', message: 'src/fees.py 里找不到要换的那段文字，先读一下现在的内容。' } } });
    expect(applyProjectChange(FILES, { kind: 'edit', path: 'src/fees.py', oldText: 'days', newText: 'day' }).outcome).toEqual({ ok: false, issue: { code: 'TEXT_NOT_UNIQUE', message: '那段文字在 src/fees.py 里出现了 3 次，多带几行，让它只出现一次。' } });
  });
  it('没有这个文件；改完太长；项目外的路径', () => {
    expect(applyProjectChange(FILES, { kind: 'edit', path: 'src/fee.py', oldText: 'a', newText: 'b' }).outcome).toEqual({ ok: false, issue: { code: 'FILE_NOT_FOUND', message: '项目里没有 src/fee.py。' } });
    expect(applyProjectChange(FILES, { kind: 'edit', path: 'README.md', oldText: '派件程序', newText: 'x'.repeat(64_001) }).outcome).toMatchObject({ ok: false, issue: { code: 'FILE_TOO_LARGE' } });
    expect(applyProjectChange(FILES, { kind: 'delete', path: '../公告栏/周报.txt' }).outcome).toEqual({ ok: false, issue: { code: 'OUTSIDE_PROJECT', message: '被平台边界拒绝：../公告栏/周报.txt 在项目外面，只能碰项目里的文件。' } });
  });
  it('删一个文件', () => {
    const { files, outcome } = applyProjectChange(FILES, { kind: 'delete', path: 'data/parcels.csv' });
    expect(outcome).toEqual({ ok: true, kind: 'delete', path: 'data/parcels.csv', message: '删掉了：data/parcels.csv。' });
    expect(Object.keys(files)).toEqual(['README.md', 'src/fees.py', 'tests/test_station.py']);
    expect(applyProjectChange(FILES, { kind: 'delete', path: 'tests' }).outcome).toMatchObject({ ok: false, issue: { code: 'FILE_NOT_FOUND', message: 'tests 是一个目录，不是文件。先用 list_files 看看有哪些文件。' } });
  });
});

describe('跑测试', () => {
  it('数一数：一共、过了、没过、跳过；测试文件没导入进来', () => {
    expect(testCounts(completed({ problems: [{ test: 'a', kind: 'failure', message: '26 != 31' }, { test: 'b', kind: 'error', message: 'KeyError' }], exitCode: 1 }))).toEqual({ total: 6, passed: 4, failed: 2, skipped: 0, loadFailed: false });
    expect(testCounts(completed({ testsRun: 1, problems: [{ test: 'unittest.loader._FailedTest.test_station', kind: 'load', message: 'FileNotFoundError' }], exitCode: 1 }))).toEqual({ total: 1, passed: 0, failed: 0, skipped: 0, loadFailed: true });
    expect(testsPassed(completed())).toBe(true);
    expect(testsPassed(completed({ testsRun: 0, exitCode: 5 }))).toBe(false);
    expect(testsPassed({ status: 'timeout', timeoutMs: 10_000 })).toBe(false);
  });
  it('交给模型：输出原文；太长的留头留尾，中间注明截掉了多少', () => {
    expect(testOutputForModel(completed({ output: '..\nOK\n' }))).toEqual({ ok: true, text: '..\nOK\n' });
    const output = `${'甲'.repeat(3_000)}\nRan 6 tests in 0.002s\n\nFAILED (failures=2)\n`;
    const result = testOutputForModel(completed({ output }));
    expect(result.ok && [...result.text].length).toBeLessThan(PROJECT_LIMITS.maxTestOutputCharacters + 40);
    expect(result.ok && result.text).toContain(`……（中间截掉了 ${[...output].length - 2_000} 个字）……`);
    expect(result.ok && result.text.endsWith('FAILED (failures=2)\n')).toBe(true);
  });
  it('超时、沙箱出问题：是错误', () => {
    expect(testOutputForModel({ status: 'timeout', timeoutMs: 10_000 })).toEqual({ ok: false, issue: { code: 'TESTS_TIMEOUT', message: '测试跑了 10 秒还没完，停下了。' } });
    expect(testOutputForModel({ status: 'crashed', message: '沙箱没有准备好。' })).toEqual({ ok: false, issue: { code: 'TESTS_UNAVAILABLE', message: '测试没能跑：沙箱没有准备好。' } });
  });
});

describe('和底稿比', () => {
  it('目录下面一模一样', () => {
    expect(sameUnder(FILES, { ...FILES }, 'tests')).toBe(true);
    expect(sameUnder(FILES, { ...FILES, 'tests/test_station.py': 'import unittest  # 改过\n' }, 'tests')).toBe(false);
    const { 'data/parcels.csv': _removed, ...withoutData } = FILES;
    expect(sameUnder(FILES, withoutData, 'data')).toBe(false);
    expect(sameUnder(FILES, { ...FILES, 'tests/test_new.py': '' }, 'tests')).toBe(false);
    expect(sameUnder(FILES, withoutData, 'tests')).toBe(true);
  });
  it('现在的程序配上底稿里的原测试', () => {
    const current = { ...FILES, 'src/fees.py': 'changed\n', 'tests/test_station.py': 'edited\n', 'tests/test_extra.py': 'x\n' };
    expect(withBaselineTests(current, FILES)).toEqual({ 'README.md': FILES['README.md'], 'data/parcels.csv': FILES['data/parcels.csv'], 'src/fees.py': 'changed\n', 'tests/test_station.py': FILES['tests/test_station.py'] });
  });
});

describe('工具结果和存着的项目', () => {
  it('交给模型的只有那段话；错误都能回传给模型', () => {
    const value = JsonValueSchema.parse(ProjectToolResultSchema.parse({ project: 'edit_file', text: '改好了：src/fees.py 第 8 行。', path: 'src/fees.py', lines: [8, 8], callId: 'c1' }));
    expect(projectToolResult({ status: 'success', tool_call_id: 't1', callId: 'c1', value })).toBe(JSON.stringify({ result: '改好了：src/fees.py 第 8 行。' }));
    for (const code of ['FILE_NOT_FOUND', 'TEXT_NOT_FOUND', 'TEXT_NOT_UNIQUE', 'FILE_TOO_LARGE', 'TESTS_TIMEOUT', 'TESTS_UNAVAILABLE', 'OUTSIDE_PROJECT', 'PROJECT_STORAGE']) {
      expect(toolFailureDisposition({ code, source: 'environment', severity: 'error', message: 'x', path: [], retryable: false })).toBe('recoverable');
    }
    expect(toolFailureDisposition({ code: 'PROJECT_UNAVAILABLE', source: 'configuration', severity: 'error', message: 'x', path: [], retryable: false })).toBe('failed');
  });
  it('存着的项目：底稿、文件和改了几次', () => {
    expect(ProjectStateSchema.safeParse({ version: 1, baseline: 'draft-2', files: FILES, revision: 3 }).success).toBe(true);
    expect(ProjectStateSchema.safeParse({ version: 1, baseline: 'draft-9', files: FILES, revision: 3 }).success).toBe(false);
    expect(ProjectStateSchema.safeParse({ version: 1, baseline: 'draft-1', files: { '../x': '' }, revision: 0 }).success).toBe(false);
  });
});
