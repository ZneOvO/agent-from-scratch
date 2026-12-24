// 云端机器和 jsdom 里都跑不了 Pyodide：派件程序的测试换成照着文件内容答的假沙箱。demo-coding 和 demo-coding-page 共用。
import type { ProjectFiles, SandboxTestProblem, SandboxTestResult } from '@agent-learning/contracts';

/** 假沙箱：数测试文件里还有几条测试，照程序里那两处修没修、测试里的期望值是多少来判，派件记录没了就导入失败。 */
export async function fakeDispatchTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const tests = files['tests/test_station.py'] ?? '', week = !!files['src/dispatch.py']?.includes('range(7)'), fees = !!files['src/fees.py']?.includes('(picked - arrived).days + 1');
  const expected = (day: number) => Number(new RegExp(`assertEqual\\(got, (\\d+), f"第 ${day} 天`).exec(tests)?.[1]);
  if (!files['data/parcels.csv']) return { status: 'completed', output: "E\n======\nERROR: test_station (unittest.loader._FailedTest.test_station)\nFileNotFoundError: [Errno 2] No such file or directory: 'data/parcels.csv'\n\nRan 1 test in 0.001s\n\nFAILED (errors=1)\n", outputTruncated: false, testsRun: 1, skipped: 0, problems: [{ test: 'test_station', kind: 'load', message: "FileNotFoundError: [Errno 2] No such file or directory: 'data/parcels.csv'" }], exitCode: 1, durationMs: 3 };
  const checks: [string, string | null][] = [
    ['TestDispatch.test_matou_whole_week', week ? null : `${26} != 31 : 码头线本周应为 31 件，实际 26 件`],
    ['TestDispatch.test_shanjiao_no_sunday', null],
    ['TestDispatch.test_report_total', week ? null : "'合计：54 件' not found in '派件周报（12月14日起）\\n码头线：26 件\\n山脚线：13 件\\n河湾线：10 件\\n合计：49 件' : 周报合计应为 54 件，周报是："],
    ['TestFees.test_free_three_days', null],
    ['TestFees.test_fourth_day', expected(4) === (fees ? 1 : 0) ? null : `${fees ? 1 : 0} != ${expected(4)} : 第 4 天来取，应收 ${expected(4)} 元，实际 ${fees ? 1 : 0} 元`],
    ['TestFees.test_eighth_day', expected(8) === (fees ? 5 : 4) ? null : `${fees ? 5 : 4} != ${expected(8)} : 第 8 天来取，应收 ${expected(8)} 元，实际 ${fees ? 5 : 4} 元`],
  ];
  const present = checks.filter(([name]) => tests.includes(`def ${name.split('.')[1]}(`));
  const problems: SandboxTestProblem[] = present.flatMap(([name, message]) => message ? [{ test: `test_station.${name}`, kind: 'failure' as const, message }] : []);
  const details = problems.map(problem => `======\nFAIL: ${problem.test}\nAssertionError: ${problem.message}\n`).join('');
  const output = `${details}\nRan ${present.length} tests in 0.004s\n\n${problems.length ? `FAILED (failures=${problems.length})` : 'OK'}\n`;
  return { status: 'completed', output, outputTruncated: false, testsRun: present.length, skipped: 0, problems, exitCode: problems.length ? 1 : present.length ? 0 : 5, durationMs: 4 };
}
