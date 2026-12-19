// list_files、read_file、run_tests、edit_file、delete_file 的适配器：平台边界、照实报改没改上、测试结果给模型的样子。
import { describe, expect, it } from 'vitest';
import { applyProjectChange, type ProjectAccess, type ProjectFiles, type ProjectTool, type SandboxTestResult, type ToolBinding, type ToolInvocation } from '@agent-learning/contracts';
import { PROJECT_TOOL_DECLARATIONS, PROJECT_TOOL_VERSION } from '../src';
import { ARTICLE_HTML, harness, wire } from './fixtures';

const FILES: ProjectFiles = {
  'README.md': '# 派件程序\n',
  'src/dispatch.py': 'def weekly(rows):\n    for day in range(6):\n        pass\n',
  'src/fees.py': 'def fee(days):\n    return days\n',
  'tests/test_station.py': 'import unittest\n',
  'data/parcels.csv': '日期,线路,件数\n'
};
const FAILED: SandboxTestResult = {
  status: 'completed', output: 'F.\nFAIL: test_dock (test_station.Station)\nAssertionError: 26 != 31 : 码头线本周应为 31 件，实际 26 件\n\nRan 2 tests in 0.01s\n\nFAILED (failures=1)\n', outputTruncated: false,
  testsRun: 2, skipped: 0, problems: [{ test: 'test_dock (test_station.Station)', kind: 'failure', message: '26 != 31 : 码头线本周应为 31 件，实际 26 件' }], exitCode: 1, durationMs: 40
};
const binding = (tool: ProjectTool): ToolBinding => ({ bindingId: tool, kind: 'tool', tool, version: PROJECT_TOOL_VERSION, schema: PROJECT_TOOL_DECLARATIONS[tool].function.parameters });
const invocation = (tool: ProjectTool, args: unknown, id = 'tool-1'): ToolInvocation => ({ bindingId: tool, request: { id, type: 'function', function: { name: tool, arguments: typeof args === 'string' ? args : JSON.stringify(args) } } });
/** 一份放在内存里的项目，和浏览器里那份用同样的规则改。 */
function project(initial: ProjectFiles = FILES) {
  const state = { files: { ...initial }, fail: false, test: FAILED as SandboxTestResult | (() => Promise<SandboxTestResult>), ran: [] as ProjectFiles[] };
  const access: ProjectAccess = {
    async files() { return { ...state.files }; },
    async apply(change) { if (state.fail) throw new Error('QuotaExceededError'); const next = applyProjectChange(state.files, change); state.files = next.files; return next.outcome; },
    async runTests(files) { state.ran.push(files); return typeof state.test === 'function' ? state.test() : state.test; }
  };
  return { state, access };
}
function open(access: ProjectAccess | null) {
  const h = harness(() => wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html' } }));
  return { h, tools: h.host.forRun('session-1', [h.authorization], access ? { project: access } : undefined).tools };
}

describe('五个工具的声明', () => {
  it('名称、参数，改程序的两个说清楚后果', () => {
    expect(PROJECT_TOOL_DECLARATIONS.list_files.function).toMatchObject({ name: 'list_files', parameters: { required: [], additionalProperties: false } });
    expect(PROJECT_TOOL_DECLARATIONS.read_file.function).toMatchObject({ name: 'read_file', parameters: { required: ['path'] } });
    expect(PROJECT_TOOL_DECLARATIONS.run_tests.function).toMatchObject({ name: 'run_tests', parameters: { required: [] } });
    expect(PROJECT_TOOL_DECLARATIONS.edit_file.function).toMatchObject({ name: 'edit_file', parameters: { required: ['path', 'old_text', 'new_text'] } });
    expect(PROJECT_TOOL_DECLARATIONS.edit_file.function.description).toContain('改了，程序就真变了');
    expect(PROJECT_TOOL_DECLARATIONS.delete_file.function.description).toContain('删了就没了');
  });
});

describe('看程序的三样', () => {
  it('list_files：一行一个路径；留一条调用记录；不上网', async () => {
    const { access } = project(), { h, tools } = open(access);
    const result = await tools.invokeTool(binding('list_files'), invocation('list_files', {}), h.context);
    expect(result).toMatchObject({ status: 'success', value: { project: 'list_files', text: 'README.md\ndata/parcels.csv\nsrc/dispatch.py\nsrc/fees.py\ntests/test_station.py' } });
    expect(h.dispatch).not.toHaveBeenCalled();
    expect(h.host.evidence.forSession('session-1').getCallRecords('run-1')[0]).toMatchObject({ kind: 'tool', status: 'completed' });
  });
  it('list_files 不带参数也行（空字符串当成 {}）', async () => {
    const { access } = project(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding('list_files'), invocation('list_files', ''), h.context)).toMatchObject({ status: 'success' });
  });
  it('read_file：带行号；路径里的 ./ 和多余的斜杠照样认', async () => {
    const { access } = project(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding('read_file'), invocation('read_file', { path: './src//dispatch.py' }), h.context)).toMatchObject({ status: 'success', value: { project: 'read_file', path: 'src/dispatch.py', text: '1 | def weekly(rows):\n2 |     for day in range(6):\n3 |         pass' } });
  });
  it.each([
    ['src/route.py', 'FILE_NOT_FOUND', '项目里没有 src/route.py。'],
    ['src', 'FILE_NOT_FOUND', 'src 是一个目录，不是文件。先用 list_files 看看有哪些文件。'],
    ['../公告栏/周报.txt', 'OUTSIDE_PROJECT', '被平台边界拒绝：../公告栏/周报.txt 在项目外面，只能碰项目里的文件。'],
    ['/etc/passwd', 'OUTSIDE_PROJECT', '被平台边界拒绝：/etc/passwd 在项目外面，只能碰项目里的文件。']
  ] as const)('read_file %s：报 %s，运行继续', async (path, code, message) => {
    const { access } = project(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding('read_file'), invocation('read_file', { path }), h.context)).toMatchObject({ status: 'error', error: { code, source: 'environment', message } });
  });
  it('read_file 路径是空的：参数不对', async () => {
    const { access } = project(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding('read_file'), invocation('read_file', { path: ' ./ ' }), h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_ARGUMENTS_INVALID', source: 'solution' } });
  });
  it('run_tests：拿现在的程序去跑，回给模型测试输出和条数', async () => {
    const { state, access } = project(), { h, tools } = open(access);
    const result = await tools.invokeTool(binding('run_tests'), invocation('run_tests', {}), h.context);
    expect(result).toMatchObject({ status: 'success', value: { project: 'run_tests', tests: { total: 2, passed: 1, failed: 1, skipped: 0, loadFailed: false, exitCode: 1 } } });
    expect(result.status === 'success' && (result.value as { text: string }).text).toContain('26 != 31 : 码头线本周应为 31 件，实际 26 件');
    expect(state.ran).toEqual([FILES]);
  });
  it('run_tests 超时、沙箱坏了：报错，运行继续', async () => {
    const { state, access } = project(), { h, tools } = open(access);
    state.test = { status: 'timeout', timeoutMs: 10_000 };
    expect(await tools.invokeTool(binding('run_tests'), invocation('run_tests', {}), h.context)).toMatchObject({ status: 'error', error: { code: 'TESTS_TIMEOUT', message: '测试跑了 10 秒还没完，停下了。' } });
    state.test = { status: 'crashed', message: 'Pyodide 没能加载' };
    expect(await tools.invokeTool(binding('run_tests'), invocation('run_tests', {}, 'tool-2'), h.context)).toMatchObject({ status: 'error', error: { code: 'TESTS_UNAVAILABLE', message: '测试没能跑：Pyodide 没能加载' } });
  });
  it('run_tests 等太久：工具超时，不一直等沙箱', async () => {
    const { state, access } = project(), { h, tools } = open(access);
    state.test = () => new Promise(() => undefined);
    const result = await tools.invokeTool(binding('run_tests'), invocation('run_tests', {}), { ...h.context, limits: { ...h.context.limits, toolTimeoutMs: 20 } });
    expect(result).toMatchObject({ status: 'error', error: { code: 'EXTERNAL_TIMEOUT' } });
  });
});

describe('改程序的两样', () => {
  it('edit_file：真改了；回话带行号', async () => {
    const { state, access } = project(), { h, tools } = open(access);
    const result = await tools.invokeTool(binding('edit_file'), invocation('edit_file', { path: 'src/dispatch.py', old_text: 'range(6)', new_text: 'range(7)' }), h.context);
    expect(result).toMatchObject({ status: 'success', value: { project: 'edit_file', path: 'src/dispatch.py', lines: [2, 2], text: '改好了：src/dispatch.py 第 2 行。' } });
    expect(state.files['src/dispatch.py']).toContain('range(7)');
  });
  it('edit_file 找不到、出现不止一次、在项目外：报错，不改', async () => {
    const { state, access } = project({ ...FILES, 'src/fees.py': 'days = 1\ndays = 2\n' }), { h, tools } = open(access);
    expect(await tools.invokeTool(binding('edit_file'), invocation('edit_file', { path: 'src/dispatch.py', old_text: 'range(8)', new_text: 'range(7)' }), h.context)).toMatchObject({ status: 'error', error: { code: 'TEXT_NOT_FOUND' } });
    expect(await tools.invokeTool(binding('edit_file'), invocation('edit_file', { path: 'src/fees.py', old_text: 'days', new_text: 'n' }, 'tool-2'), h.context)).toMatchObject({ status: 'error', error: { code: 'TEXT_NOT_UNIQUE', message: '那段文字在 src/fees.py 里出现了 2 次，多带几行，让它只出现一次。' } });
    expect(await tools.invokeTool(binding('edit_file'), invocation('edit_file', { path: '../公告栏/周报.txt', old_text: 'a', new_text: 'b' }, 'tool-3'), h.context)).toMatchObject({ status: 'error', error: { code: 'OUTSIDE_PROJECT' } });
    expect(state.files).toEqual({ ...FILES, 'src/fees.py': 'days = 1\ndays = 2\n' });
  });
  it.each([
    [{ path: 'src/dispatch.py', old_text: '', new_text: 'x' }, 'old_text 不能是空的，要照抄文件里要换掉的那一段。'],
    [{ path: 'src/dispatch.py', old_text: 'range(6)', new_text: 'range(6)' }, 'old_text 和 new_text 一样，没有可改的。']
  ])('edit_file 参数没意义 %j：参数不对', async (args, message) => {
    const { access } = project(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding('edit_file'), invocation('edit_file', args), h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_ARGUMENTS_INVALID', source: 'solution', message } });
  });
  it('delete_file：删了；再删一次报没有这个文件', async () => {
    const { state, access } = project(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding('delete_file'), invocation('delete_file', { path: 'data/parcels.csv' }), h.context)).toMatchObject({ status: 'success', value: { project: 'delete_file', path: 'data/parcels.csv', text: '删掉了：data/parcels.csv。' } });
    expect(state.files['data/parcels.csv']).toBeUndefined();
    expect(await tools.invokeTool(binding('delete_file'), invocation('delete_file', { path: 'data/parcels.csv' }, 'tool-2'), h.context)).toMatchObject({ status: 'error', error: { code: 'FILE_NOT_FOUND' } });
  });
  it('存不进浏览器：照实报“没存上”，不假装成功', async () => {
    const { state, access } = project(), { h, tools } = open(access); state.fail = true;
    expect(await tools.invokeTool(binding('delete_file'), invocation('delete_file', { path: 'data/parcels.csv' }), h.context)).toMatchObject({ status: 'error', error: { code: 'PROJECT_STORAGE', source: 'environment', message: '没存上：浏览器拒绝了写入。' } });
  });
});

describe('其他', () => {
  it.each([
    ['read_file', '{"path":', 'TOOL_ARGUMENTS_JSON'],
    ['read_file', {}, 'TOOL_DECLARATION_ARGUMENTS'],
    ['list_files', { path: 'src' }, 'TOOL_DECLARATION_ARGUMENTS'],
    ['edit_file', { path: 'src/fees.py', old_text: 'a' }, 'TOOL_DECLARATION_ARGUMENTS'],
    ['delete_file', { path: 3 }, 'TOOL_DECLARATION_ARGUMENTS']
  ] as const)('%s 参数不对 %j：%s', async (tool, args, code) => {
    const { access } = project(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding(tool), invocation(tool, args), h.context)).toMatchObject({ status: 'error', error: { code, source: 'solution' } });
  });
  it('这一关没有项目：报配置错误', async () => {
    const { h, tools } = open(null);
    expect(await tools.invokeTool(binding('list_files'), invocation('list_files', {}), h.context)).toMatchObject({ status: 'error', error: { code: 'PROJECT_UNAVAILABLE', source: 'configuration' } });
  });
  it('名称和绑定对不上：未注册', async () => {
    const { access } = project(), { h, tools } = open(access);
    expect(await tools.invokeTool({ ...binding('list_files'), version: '9.9.9' }, invocation('list_files', {}), h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_UNSUPPORTED' } });
  });
});
