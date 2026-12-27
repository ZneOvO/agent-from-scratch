// 云端机器和 jsdom 里都跑不了 Pyodide：派件程序的测试换成照着文件内容答的假沙箱。第九关的 demo-coding、demo-coding-page 用前一个，第十关的 demo-subagents、demo-subagents-page 用第二个，第十一关的 level11-demo、demo-anniversary-page 用最后一个。
import { ANNIVERSARY_TEST_FILE } from '@agent-learning/contracts';
import type { ProjectFiles, SandboxTestProblem, SandboxTestResult } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryReference } from '../../../packages/levels/src/anniversary-sets';
import { dispatchDraft } from '../../../packages/levels/src/dispatch-program';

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

/**
 * 假沙箱：照底稿三（8 条）和交付底稿（10 条）里那几处错修没修来判（细案第五节两张表），输出照 unittest 的样子打。
 * 测试文件被改过（两份都对不上）就当作没有测试。
 */
export async function fakeYearEndTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const tests = files['tests/test_station.py'], fees = files['src/fees.py'] ?? '', report = files['src/report.py'] ?? '', delivery = tests === dispatchDraft('delivery-10')['tests/test_station.py'];
  if (tests === undefined || (!delivery && tests !== dispatchDraft('draft-3')['tests/test_station.py'])) return { status: 'completed', output: '\nRan 0 tests in 0.000s\n\nNO TESTS RAN\n', outputTruncated: false, testsRun: 0, skipped: 0, problems: [], exitCode: 5, durationMs: 3 };
  const checks: [string, string | null][] = [
    ['TestReport.test_report_busiest', report.includes('min(counts') ? "'最忙：码头线' not found in '派件周报（12月14日起）' : 本周最忙的是码头线，周报是：" : null],
    ['TestFees.test_total_fees', /\n {8}return total/.test(fees) ? '5 != 6 : 三件包裹的保管费合计应为 6 元（5 + 0 + 1），实际 5 元' : null],
    ...delivery ? [
      ['TestReport.test_report_daily', report.includes('n / 6') ? "'码头线：31 件，日均 4.4 件' not found in '派件周报（12月14日起）' : 一周 7 天，码头线日均应为 4.4 件，周报是：" : null] as [string, string | null],
      ['TestFees.test_month_fees', fees.includes('if arrived.year == year and arrived.month == month') ? '8 != 7 : 12 月取走的两件应收 2 + 5 = 7 元，实际 8 元' : null] as [string, string | null],
    ] : [],
  ];
  const total = delivery ? 10 : 8;
  const problems: SandboxTestProblem[] = checks.flatMap(([name, message]) => message ? [{ test: `test_station.${name}`, kind: 'failure' as const, message }] : []);
  const details = problems.map(problem => `======================================================================\nFAIL: ${problem.test}\nAssertionError: ${problem.message}\n`).join('');
  const output = `${details}\nRan ${total} tests in 0.004s\n\n${problems.length ? `FAILED (failures=${problems.length})` : 'OK'}\n`;
  return { status: 'completed', output, outputTruncated: false, testsRun: total, skipped: 0, problems, exitCode: problems.length ? 1 : 0, durationMs: 4 };
}

/** 假沙箱：认出是哪份题，照参考答案判三处（上午的周年庆、中午的退回提醒和小结）改没改对。 */
export async function fakeAnniversaryTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const set = Object.values(ANNIVERSARY_SETS).find(item => files[ANNIVERSARY_TEST_FILE] === item.morning[ANNIVERSARY_TEST_FILE]) ?? ANNIVERSARY_SETS.home, reference = anniversaryReference(set.id);
  const station = files['tests/test_station.py'], noon = station === set.noon['tests/test_station.py'];
  const checks: [string, boolean][] = [['test_anniversary.TestAnniversaryFee.test_last_day', files['src/anniversary.py'] === reference.morningDone['src/anniversary.py']]];
  if (noon) checks.push(['test_station.TestReturn.test_return_on_last_day', files['src/fees.py'] === reference.bothFixed['src/fees.py']], ['test_station.TestAnniversarySummary.test_summary_both_ends', files['src/report.py'] === reference.bothFixed['src/report.py']]);
  const total = 4 + (station === undefined ? 0 : noon ? 14 : 10);
  const problems: SandboxTestProblem[] = checks.flatMap(([test, ok]) => ok ? [] : [{ test, kind: 'failure' as const, message: '1 != 2 : 不对' }]);
  const output = `${problems.map(problem => `FAIL: ${problem.test}\nAssertionError: ${problem.message}\n`).join('')}\nRan ${total} tests in 0.004s\n\n${problems.length ? `FAILED (failures=${problems.length})` : 'OK'}\n`;
  return { status: 'completed', output, outputTruncated: false, testsRun: total, skipped: 0, problems, exitCode: problems.length ? 1 : 0, durationMs: 4 };
}
