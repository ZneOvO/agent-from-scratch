// 拿掉联网和存储接口以后，Pyodide 还能照常跑测试；Python 也够不到那些接口。
// 单独一个文件：lockDown 会改掉这个测试线程的全局对象。
import { loadPyodide } from 'pyodide';
import type { PyodideAPI } from 'pyodide';
import { beforeAll, expect, it } from 'vitest';
import { LOCKED_GLOBALS, lockDown } from '../src/lockdown';
import { pythonGlobals } from '../src/python-globals';
import { installTestRunner, runProjectTests } from '../src/run-tests';
import { SAMPLE_PROJECTS } from '../src/samples';

let python: PyodideAPI, left: string[] = [];
beforeAll(async () => {
  python = await loadPyodide({ jsglobals: pythonGlobals(), stdout: () => undefined, stderr: () => undefined });
  installTestRunner(python);
  left = lockDown();
}, 120_000);

it('全局接口都拿掉了，测试照样跑', () => {
  expect(left).toEqual([]);
  for (const name of LOCKED_GLOBALS) expect((globalThis as Record<string, unknown>)[name]).toBeUndefined();
  expect(runProjectTests(python, SAMPLE_PROJECTS.failing)).toMatchObject({ status: 'completed', exitCode: 1, problems: [{ kind: 'failure' }] });
  expect(runProjectTests(python, SAMPLE_PROJECTS.passing)).toMatchObject({ status: 'completed', exitCode: 0 });
});

it('Python 绕到全局也拿不到 fetch', () => {
  expect(python.runPython('import js\njs.Object.constructor("return typeof globalThis.fetch")()')).toBe('undefined');
});
