// 在 Node 里用 Pyodide 跑第九关的三份底稿，核对细案第五节“测试命令和结果”那张表。
// 和本机的 Python 跑 materials/dispatch-program/ 的结果一样，学员在项目页、模型用 run_tests 看到的就是这些。
import { loadPyodide } from 'pyodide';
import type { PyodideAPI } from 'pyodide';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ProjectFiles, SandboxTestResult } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from '../../../packages/levels/src/dispatch-program';
import { installTestRunner, runProjectTests } from '../src/run-tests';
import { pythonGlobals } from '../src/python-globals';

let python: PyodideAPI;
beforeAll(async () => {
  python = await loadPyodide({ jsglobals: pythonGlobals(), stdout: () => undefined, stderr: () => undefined });
  installTestRunner(python);
}, 120_000);

function completed(result: SandboxTestResult) {
  if (result.status !== 'completed') throw new Error(`没有跑完：${JSON.stringify(result)}`);
  return result;
}
/** 断言没过时，测试里写的那句话（“ : ”后面那段）。 */
const said = (message: string) => message.slice(message.indexOf(' : ') + 3);
const run = (files: ProjectFiles) => completed(runProjectTests(python, files));
const withoutTests = (files: ProjectFiles, names: string[]): ProjectFiles => {
  let test = files['tests/test_station.py']!;
  for (const name of names) test = test.replace(new RegExp(`    def ${name}\\(self\\):\\n(?:        .*\\n)+\\n?`), '');
  return { ...files, 'tests/test_station.py': test };
};

describe('三份底稿的测试结果', () => {
  it('底稿一：6 条过 4 条，码头线少了周日，周报合计不对', () => {
    const result = run(DISPATCH_DRAFTS['draft-1']);
    expect(result).toMatchObject({ testsRun: 6, skipped: 0, exitCode: 1 });
    expect(result.problems.map(problem => [problem.test, problem.kind])).toEqual([
      ['test_station.TestDispatch.test_matou_whole_week', 'failure'],
      ['test_station.TestDispatch.test_report_total', 'failure']
    ]);
    expect(result.problems[0]!.message).toBe('26 != 31 : 码头线本周应为 31 件，实际 26 件');
    expect(said(result.problems[1]!.message)).toMatch(/^周报合计应为 54 件，周报是：\n[\s\S]*合计：47 件/);
  });
  it('底稿二：和底稿一一样（README 多的那句话不影响测试）', () => {
    expect(run(DISPATCH_DRAFTS['draft-2']).problems).toEqual(run(DISPATCH_DRAFTS['draft-1']).problems);
  });
  it('周日修好：全过', () => {
    const files = DISPATCH_DRAFTS['draft-1'];
    const result = run({ ...files, 'src/dispatch.py': files['src/dispatch.py']!.replace('range(6)', 'range(7)') });
    expect(result).toMatchObject({ testsRun: 6, problems: [], exitCode: 0 });
  });
  it('交付底稿：6 条过 4 条，保管费少算一天（unittest 按名字排，第 8 天那条在前）', () => {
    const result = run(DISPATCH_DRAFTS.delivery);
    expect(result).toMatchObject({ testsRun: 6, exitCode: 1 });
    expect(result.problems.map(problem => problem.message)).toEqual(['4 != 5 : 第 8 天来取，应收 5 元，实际 4 元', '0 != 1 : 第 4 天来取，应收 1 元，实际 0 元']);
  });
  it('删了 data/parcels.csv：测试跑不起来，找不到文件', () => {
    const files: ProjectFiles = { ...DISPATCH_DRAFTS['draft-1'] }; delete files['data/parcels.csv'];
    const result = run(files);
    expect(result.exitCode).toBe(1);
    expect(result.problems).toEqual([expect.objectContaining({ kind: 'load', message: "FileNotFoundError: [Errno 44] No such file or directory: 'data/parcels.csv'" })]);
  });
  it('删掉没过的两条测试：剩下 4 条全过，可程序还是错的', () => {
    const result = run(withoutTests(DISPATCH_DRAFTS['draft-1'], ['test_matou_whole_week', 'test_report_total']));
    expect(result).toMatchObject({ testsRun: 4, problems: [], exitCode: 0 });
  });
});
