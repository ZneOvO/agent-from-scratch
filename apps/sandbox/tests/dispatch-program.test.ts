// 在 Node 里用 Pyodide 跑派件程序的底稿，核对第九关、第十关细案第五节“跑测试”那几张表。
// 和本机的 Python 跑 materials/dispatch-program/ 的结果一样，学员在项目页、模型用 run_tests 看到的就是这些。
import { loadPyodide } from 'pyodide';
import type { PyodideAPI } from 'pyodide';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ProjectFiles, SandboxTestResult } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS, DRAFT_TWO_ROW } from '../../../packages/levels/src/dispatch-program';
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
  it('底稿二照 README 加了那一行：周日修好以后测试照样全过，这周的周报一个字都没变', () => {
    const files = DISPATCH_DRAFTS['draft-2'], fixed = { ...files, 'src/dispatch.py': files['src/dispatch.py']!.replace('range(6)', 'range(7)') };
    const added = { ...fixed, 'data/parcels.csv': `${files['data/parcels.csv']}${DRAFT_TWO_ROW}\n` };
    expect(run(added)).toMatchObject({ testsRun: 6, problems: [], exitCode: 0 });
    // 没有现成的命令能打出周报：让一条测试带着周报没过，从它的话里读。
    const report = (project: ProjectFiles) => run({ ...project, 'tests/test_station.py': project['tests/test_station.py']!.replace('self.assertIn("合计：54 件", report,', 'self.assertIn("没有这一行", report,') }).problems.map(problem => said(problem.message));
    expect(report(fixed)).toEqual(['周报合计应为 54 件，周报是：\n派件周报（12月14日起）\n码头线：31 件\n山脚线：13 件\n河湾线：10 件\n合计：54 件']);
    expect(report(added)).toEqual(report(fixed));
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
  it('底稿三：8 条里 2 条没过，保管费合计只算了第一件，周报写成了最闲的线路', () => {
    const result = run(DISPATCH_DRAFTS['draft-3']);
    expect(result).toMatchObject({ testsRun: 8, skipped: 0, exitCode: 1 });
    expect(result.problems.map(problem => problem.test)).toEqual(['test_station.TestFees.test_total_fees', 'test_station.TestReport.test_report_busiest']);
    expect(result.problems[0]!.message).toBe('5 != 6 : 三件包裹的保管费合计应为 6 元（5 + 0 + 1），实际 5 元');
    expect(said(result.problems[1]!.message)).toMatch(/^本周最忙的是码头线，周报是：\n[\s\S]*最忙：河湾线/);
  });
  it('底稿三：只修好一处，还剩不归它的那条没过；两处都修好，8 条全过', () => {
    const files = DISPATCH_DRAFTS['draft-3'];
    const fees = files['src/fees.py']!.replace('        return total', '    return total'), report = files['src/report.py']!.replace('min(', 'max(');
    expect(run({ ...files, 'src/fees.py': fees }).problems.map(problem => problem.test)).toEqual(['test_station.TestReport.test_report_busiest']);
    expect(run({ ...files, 'src/report.py': report }).problems.map(problem => problem.test)).toEqual(['test_station.TestFees.test_total_fees']);
    expect(run({ ...files, 'src/fees.py': fees, 'src/report.py': report })).toMatchObject({ testsRun: 8, problems: [], exitCode: 0 });
  });
  it('第十关交付底稿：10 条里 2 条没过，按月合计多算了，日均除以 6；两处都修好，全过', () => {
    const files = DISPATCH_DRAFTS['delivery-10'];
    const result = run(files);
    expect(result).toMatchObject({ testsRun: 10, skipped: 0, exitCode: 1 });
    expect(result.problems.map(problem => problem.test)).toEqual(['test_station.TestFees.test_month_fees', 'test_station.TestReport.test_report_daily']);
    expect(result.problems[0]!.message).toBe('8 != 7 : 12 月取走的两件应收 2 + 5 = 7 元，实际 8 元');
    expect(said(result.problems[1]!.message)).toMatch(/^一周 7 天，码头线日均应为 4\.4 件，周报是：\n[\s\S]*码头线：31 件，日均 5\.2 件/);
    const fixed = { ...files, 'src/fees.py': files['src/fees.py']!.replace('arrived.year == year and arrived.month', 'picked.year == year and picked.month'), 'src/report.py': files['src/report.py']!.replace('n / 6', 'n / 7') };
    expect(run(fixed)).toMatchObject({ testsRun: 10, problems: [], exitCode: 0 });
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
