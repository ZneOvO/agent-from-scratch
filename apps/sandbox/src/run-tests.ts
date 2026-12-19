// 在 Pyodide 里跑一个项目的测试：把文件写进 /project，照 python -m unittest discover -s tests 跑一遍，
// 把输出原文和每条没过的测试整理出来。沙箱的 Worker 和 Node 里的单元测试用的是同一份。
import { SANDBOX_LIMITS, SandboxTestResultSchema } from '../../../packages/contracts/src/sandbox';
import type { SandboxFiles, SandboxTestResult } from '../../../packages/contracts/src/sandbox';

/** 用到的那一点 Pyodide 接口。runPython 返回最后一个表达式的值，字符串原样变成 JS 字符串。 */
export interface PythonRuntime { runPython(code: string): unknown }

export const PROJECT_ROOT = '/project';
const RUNNER = '_agent_learning_run_tests';

// 每次都从空目录开始。沙箱每跑一次就换一个新的解释器（apps/sandbox/src/main.ts），
// 这里还是把上次导入过的项目模块忘掉，Node 里的测试会在同一个解释器里连跑几次。
const RUNNER_SOURCE = String.raw`
import importlib, io, json, os, shutil, sys, time, unittest

class _AgentLearningStream(io.StringIO):
    def __init__(self, limit):
        super().__init__()
        self.limit, self.size, self.truncated = limit, 0, False
    def write(self, text):
        text = str(text)
        room = self.limit - self.size
        if len(text) > room:
            self.truncated = True
            text = text[:max(room, 0)]
        self.size += len(text)
        super().write(text)
        return len(text)
    def isatty(self):
        return False

def _agent_learning_last_line(text):
    lines = [line for line in str(text).splitlines() if line.strip()]
    return lines[-1].strip() if lines else ''

def _agent_learning_problem(test, kind, err):
    value = err[1]
    if kind == 'failure':
        message = str(value)
    elif kind == 'load':
        message = _agent_learning_last_line(value)
    else:
        message = f'{type(value).__name__}: {value}'
    return {'test': test.id(), 'kind': kind, 'message': message}

class _AgentLearningResult(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.problems = []
    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.problems.append(_agent_learning_problem(test, 'failure', err))
    def addError(self, test, err):
        super().addError(test, err)
        load = type(test).__name__ == '_FailedTest'
        self.problems.append(_agent_learning_problem(test, 'load' if load else 'error', err))
    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            failed = issubclass(err[0], test.failureException)
            self.problems.append(_agent_learning_problem(subtest, 'failure' if failed else 'error', err))

def ${RUNNER}(files_json, root, max_output):
    files = json.loads(files_json)
    sys.dont_write_bytecode = True
    os.environ['NO_COLOR'] = '1'
    os.chdir('/')
    if os.path.isdir(root):
        shutil.rmtree(root)
    os.makedirs(root)
    for path, text in files.items():
        full = os.path.join(root, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, 'w', encoding='utf-8', newline='') as handle:
            handle.write(text)
    prefix = root.rstrip('/') + '/'
    for name, module in list(sys.modules.items()):
        file = getattr(module, '__file__', None) or ''
        paths = [str(path) for path in (getattr(module, '__path__', None) or [])]
        if file.startswith(prefix) or any(path.startswith(prefix) or path == root for path in paths):
            del sys.modules[name]
    importlib.invalidate_caches()
    os.chdir(root)
    sys.path[:] = [path for path in sys.path if path not in ('', root) and not path.startswith(prefix)]
    sys.path.insert(0, root)
    stream = _AgentLearningStream(max_output)
    saved = sys.stdout, sys.stderr
    sys.stdout = sys.stderr = stream
    started = time.monotonic()
    result, load_problem = None, None
    try:
        try:
            suite = unittest.TestLoader().discover('tests')
        except Exception as error:
            # 比如 tests 目录被删了。真的 python -m unittest 这时打出异常、退出码 1。
            message = f'{type(error).__name__}: {error}'
            stream.write(message + '\n')
            load_problem = {'test': 'tests', 'kind': 'load', 'message': message}
        else:
            result = unittest.TextTestRunner(stream=stream, verbosity=1, resultclass=_AgentLearningResult).run(suite)
    finally:
        sys.stdout, sys.stderr = saved
        os.chdir('/')
    if result is None or not result.wasSuccessful():
        exit_code = 1
    elif result.testsRun == 0 and len(result.skipped) == 0:
        exit_code = 5
    else:
        exit_code = 0
    return json.dumps({
        'status': 'completed',
        'output': stream.getvalue(),
        'outputTruncated': stream.truncated,
        'testsRun': result.testsRun if result else 0,
        'skipped': len(result.skipped) if result else 0,
        'problems': result.problems if result else [load_problem],
        'exitCode': exit_code,
        'durationMs': round((time.monotonic() - started) * 1000, 1),
    }, ensure_ascii=False)
`;

/** 在这个解释器里装上跑测试的函数。一个解释器装一次就行。 */
export function installTestRunner(python: PythonRuntime): void {
  python.runPython(RUNNER_SOURCE);
}

/** 跑一次。Python 这一层出了意外（解释器坏了、测试把运行器也弄坏了）就是 crashed，不抛出去。 */
export function runProjectTests(python: PythonRuntime, files: SandboxFiles, options: { root?: string; maxOutputChars?: number } = {}): SandboxTestResult {
  const root = options.root ?? PROJECT_ROOT, max = options.maxOutputChars ?? SANDBOX_LIMITS.maxOutputChars;
  // JSON 的字符串写法 Python 也认得，所以两层 JSON.stringify 就是一个合法的 Python 字符串。
  const call = `${RUNNER}(${JSON.stringify(JSON.stringify(files))}, ${JSON.stringify(root)}, ${max})`;
  try {
    const raw = python.runPython(call);
    if (typeof raw !== 'string') return { status: 'crashed', message: '跑测试的函数没有返回结果。' };
    const parsed = SandboxTestResultSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { status: 'crashed', message: '跑测试的函数返回的结果不对。' };
  } catch (error) {
    return { status: 'crashed', message: lastLine(error instanceof Error ? error.message : String(error)) || 'Python 解释器出错了。' };
  }
}

function lastLine(text: string): string {
  return text.split('\n').map(line => line.trim()).filter(Boolean).at(-1) ?? '';
}
