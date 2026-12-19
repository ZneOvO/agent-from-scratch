// 在 Node 里用 Pyodide 跑一遍沙箱的测试运行器。浏览器里的 Worker、超时、断网由端到端测试和自检页验证。
import { loadPyodide } from 'pyodide';
import type { PyodideAPI } from 'pyodide';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SandboxTestResult } from '@agent-learning/contracts';
import { installTestRunner, runProjectTests } from '../src/run-tests';
import { pythonGlobals } from '../src/python-globals';
import { SAMPLE_PROJECTS } from '../src/samples';

let python: PyodideAPI;
beforeAll(async () => {
  // 和沙箱的 Worker 一样，只给 Python 那几样全局。
  python = await loadPyodide({ jsglobals: pythonGlobals(), stdout: () => undefined, stderr: () => undefined });
  installTestRunner(python);
}, 120_000);

function completed(result: SandboxTestResult) {
  if (result.status !== 'completed') throw new Error(`没有跑完：${JSON.stringify(result)}`);
  return result;
}

describe('跑项目的测试', () => {
  it('都过了：退出码 0，输出和 unittest 的一样', () => {
    const result = completed(runProjectTests(python, SAMPLE_PROJECTS.passing));
    expect(result).toMatchObject({ exitCode: 0, testsRun: 2, skipped: 0, problems: [], outputTruncated: false });
    expect(result.output).toMatch(/Ran 2 tests in [\d.]+s\n\nOK\n$/);
  });

  it('断言没过：带着断言的原话', () => {
    const result = completed(runProjectTests(python, SAMPLE_PROJECTS.failing));
    expect(result.exitCode).toBe(1);
    expect(result.problems).toEqual([{ test: 'test_report.CountTest.test_dock_route', kind: 'failure', message: '2 != 3 : 码头线应为 3 件' }]);
    expect(result.output).toContain('FAILED (failures=1)');
  });

  it('测试文件导入不了：算 load，给最后一行', () => {
    const result = completed(runProjectTests(python, SAMPLE_PROJECTS.loadError));
    expect(result.exitCode).toBe(1);
    expect(result.problems).toEqual([expect.objectContaining({ kind: 'load', message: "ModuleNotFoundError: No module named 'missing_module'" })]);
  });

  it('测试里出异常、print、sys.exit 都留在结果里', () => {
    const result = completed(runProjectTests(python, {
      'tests/test_misc.py': 'import sys\nimport unittest\n\n\nclass MiscTest(unittest.TestCase):\n'
        + '    def test_print(self):\n        print("看得到我")\n'
        + '    def test_error(self):\n        1 / 0\n'
        + '    def test_exit(self):\n        sys.exit(3)\n',
    }));
    expect(result.testsRun).toBe(3);
    expect(result.output).toContain('看得到我');
    expect(result.problems.map(problem => [problem.kind, problem.message]).sort()).toEqual([['error', 'SystemExit: 3'], ['error', 'ZeroDivisionError: division by zero']]);
  });

  it('改过的程序重新导入，上次的文件不留下', () => {
    completed(runProjectTests(python, SAMPLE_PROJECTS.passing));
    const changed = { ...SAMPLE_PROJECTS.passing, 'report.py': 'def count_by_route(path):\n    return {}\n' };
    expect(completed(runProjectTests(python, changed)).problems).toHaveLength(2);
    const leftover = completed(runProjectTests(python, {
      'tests/test_clean.py': 'import os\nimport unittest\n\n\nclass CleanTest(unittest.TestCase):\n    def test_clean(self):\n        self.assertEqual(sorted(os.listdir(".")), ["tests"])\n',
    }));
    expect(leftover).toMatchObject({ exitCode: 0, problems: [] });
  });

  it('一条测试也没有：退出码 5', () => {
    expect(completed(runProjectTests(python, { 'report.py': 'x = 1\n', 'tests/helpers.py': 'y = 2\n' }))).toMatchObject({ exitCode: 5, testsRun: 0, problems: [] });
  });

  it('连 tests 目录都没有：退出码 1，算 load', () => {
    const result = completed(runProjectTests(python, { 'report.py': 'x = 1\n' }));
    expect(result).toMatchObject({ exitCode: 1, testsRun: 0, problems: [{ test: 'tests', kind: 'load', message: "ImportError: Start directory is not importable: 'tests'" }] });
    expect(result.output).toContain('Start directory is not importable');
  });

  it('输出有上限', () => {
    const result = completed(runProjectTests(python, {
      'tests/test_loud.py': 'import unittest\n\n\nclass LoudTest(unittest.TestCase):\n    def test_loud(self):\n        print("啊" * 500)\n',
    }, { maxOutputChars: 100 }));
    expect(result.outputTruncated).toBe(true);
    expect(result.output.length).toBeLessThanOrEqual(100);
  });
});

describe('Python 能碰到的 JavaScript', () => {
  it('js 模块里没有联网的接口', () => {
    expect(python.runPython('import js\n[name for name in ("fetch", "XMLHttpRequest", "WebSocket", "eval", "process", "require") if hasattr(js, name)]').toJs()).toEqual([]);
  });

  it('pyodide.http 连不出去', () => {
    expect(() => python.runPython('import pyodide.http\npyodide.http.open_url("https://example.com/")')).toThrow();
  });
});
