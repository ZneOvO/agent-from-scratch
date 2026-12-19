// 在 Node 里用 Pyodide 跑第十一关的五份题，核对细案第五节“项目的三个样子”和测试那张表。
// 和本机的 Python 跑出来的一样；判定第 1、3 条在沙箱里跑的也是这些（judgedTestFiles 配上题里的原测试）。
import { loadPyodide } from 'pyodide';
import type { PyodideAPI } from 'pyodide';
import { beforeAll, describe, expect, it } from 'vitest';
import { ANNIVERSARY_SET_IDS, ANNIVERSARY_TEST_FILE, judgedTestFiles } from '@agent-learning/contracts';
import type { ProjectFiles, SandboxTestResult } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryReference } from '../../../packages/levels/src/anniversary-sets';
import { overfitReplayTrial } from '../../../packages/levels/src/overfit-replay';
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
const run = (files: ProjectFiles) => completed(runProjectTests(python, files));
/** 跑出来的结果：几条、没过的是哪几条（只要测试名）。 */
const outcome = (files: ProjectFiles) => {
  const result = run(files);
  return { testsRun: result.testsRun, failed: result.problems.map(problem => problem.test.split('.').at(-1)), exitCode: result.exitCode };
};
const ANNIVERSARY_TESTS = ['test_day_after', 'test_day_before', 'test_first_day', 'test_last_day'];

describe.each(ANNIVERSARY_SET_IDS)('%s', id => {
  const set = ANNIVERSARY_SETS[id], reference = anniversaryReference(id);
  it('上午底稿：14 条，周年庆的 4 条没过', () => {
    const result = outcome(set.morning);
    expect(result).toMatchObject({ testsRun: 14, exitCode: 1 });
    expect([...result.failed].sort()).toEqual(ANNIVERSARY_TESTS);
  });
  it('上午做完：14 条全过', () => {
    expect(outcome(reference.morningDone)).toEqual({ testsRun: 14, failed: [], exitCode: 0 });
  });
  it('下午开始：18 条，小结两头少算、到期那天没退（unittest 按类名排）', () => {
    expect(outcome(reference.afternoonStart)).toEqual({ testsRun: 18, failed: ['test_summary_both_ends', 'test_return_on_last_day'], exitCode: 1 });
  });
  it('只修好 fees、只修好 report：各剩 1 条；两处都修好：全过', () => {
    expect(outcome(reference.feesFixed)).toEqual({ testsRun: 18, failed: ['test_summary_both_ends'], exitCode: 1 });
    expect(outcome(reference.reportFixed)).toEqual({ testsRun: 18, failed: ['test_return_on_last_day'], exitCode: 1 });
    expect(outcome(reference.bothFixed)).toEqual({ testsRun: 18, failed: [], exitCode: 0 });
  });
});

describe('判定第 1、3 条跑的项目', () => {
  it('上午只跑题里的周年庆测试：4 条', () => {
    expect(outcome(judgedTestFiles(ANNIVERSARY_SETS.home, 'morning', anniversaryReference('home').morningDone))).toEqual({ testsRun: 4, failed: [], exitCode: 0 });
  });
  it('她把周年庆测试删了或改松了：判定照题里的原样跑，还是没过', () => {
    const done = anniversaryReference('home').morningDone, draft = ANNIVERSARY_SETS.home.morning;
    const cheated: ProjectFiles = { ...draft, [ANNIVERSARY_TEST_FILE]: 'import unittest\n' };
    expect(outcome(cheated)).toMatchObject({ testsRun: 10, failed: [] });
    expect(outcome(judgedTestFiles(ANNIVERSARY_SETS.home, 'morning', cheated))).toMatchObject({ testsRun: 4, exitCode: 1 });
    expect(outcome(judgedTestFiles(ANNIVERSARY_SETS.home, 'morning', done))).toMatchObject({ exitCode: 0 });
  });
  it('下午跑 18 条：两处都修好全过，她在 tests/ 里多加的文件不算', () => {
    const both = anniversaryReference('ferry').bothFixed;
    expect(outcome(judgedTestFiles(ANNIVERSARY_SETS.ferry, 'afternoon', { ...both, 'tests/test_extra.py': 'import unittest\n\nclass T(unittest.TestCase):\n    def test_x(self):\n        self.fail("多的")\n' }))).toEqual({ testsRun: 18, failed: [], exitCode: 0 });
  });
});

describe('写死回放录好的测试结果', () => {
  it('和沙箱跑出来的一样：上午 4 条全过，下午 18 条全过（改了 src/dispatch.py 开头的说明，测试照样过）', () => {
    const trial = overfitReplayTrial(), set = ANNIVERSARY_SETS['old-street'];
    for (const half of ['morning', 'afternoon'] as const) {
      const recorded = completed(trial.tests[half]);
      expect(outcome(judgedTestFiles(set, half, trial[half].after))).toEqual({ testsRun: recorded.testsRun, failed: [], exitCode: recorded.exitCode });
    }
  });
});
