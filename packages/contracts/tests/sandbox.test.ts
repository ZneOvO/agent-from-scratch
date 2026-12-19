import { describe, expect, it } from 'vitest';
import { SANDBOX_CHANNEL, SANDBOX_LIMITS, SandboxRequestSchema, SandboxResponseSchema, isSandboxPath } from '../src/index';

describe('沙箱的文件路径', () => {
  it('只收项目里的相对路径', () => {
    for (const path of ['report.py', 'tests/test_report.py', 'data/派件记录.csv']) expect(isSandboxPath(path)).toBe(true);
    for (const path of ['', '/etc/passwd', '../secret.txt', 'tests/../../x', './a.py', 'a//b.py', 'a\\b.py', 'a\0b', 'x'.repeat(201)]) expect(isSandboxPath(path)).toBe(false);
  });
});

describe('主站发给沙箱的请求', () => {
  const run = (files: Record<string, string>, timeoutMs: number = SANDBOX_LIMITS.testTimeoutMs) => SandboxRequestSchema.safeParse({ channel: SANDBOX_CHANNEL, kind: 'run-tests', id: 'r1', files, timeoutMs });

  it('正常的跑测试请求', () => {
    expect(run({ 'tests/test_a.py': 'pass\n' }).success).toBe(true);
  });

  it('路径不对、文件太多太长、超时超过上限，都不收', () => {
    expect(run({ '../a.py': '' }).success).toBe(false);
    expect(run(Object.fromEntries(Array.from({ length: SANDBOX_LIMITS.maxFiles + 1 }, (_, index) => [`f${index}.py`, '']))).success).toBe(false);
    expect(run({ 'a.py': 'x'.repeat(SANDBOX_LIMITS.maxFileCodePoints + 1) }).success).toBe(false);
    expect(run({ 'a.py': '' }, SANDBOX_LIMITS.testTimeoutMs + 1).success).toBe(false);
  });

  it('别的频道、多出来的字段不收', () => {
    expect(SandboxRequestSchema.safeParse({ channel: 'other', kind: 'ping', id: 'p' }).success).toBe(false);
    expect(SandboxRequestSchema.safeParse({ channel: SANDBOX_CHANNEL, kind: 'ping', id: 'p', script: 'x' }).success).toBe(false);
  });
});

describe('沙箱的回话', () => {
  it('三种测试结果', () => {
    const results = [
      { status: 'completed', output: '', outputTruncated: false, testsRun: 0, skipped: 0, problems: [], exitCode: 5, durationMs: 1 },
      { status: 'timeout', timeoutMs: 10_000 },
      { status: 'crashed', message: 'Python 没能加载' },
    ];
    for (const result of results) expect(SandboxResponseSchema.safeParse({ channel: SANDBOX_CHANNEL, kind: 'tests-result', id: 'r', result }).success).toBe(true);
    expect(SandboxResponseSchema.safeParse({ channel: SANDBOX_CHANNEL, kind: 'tests-result', id: 'r', result: { status: 'passed' } }).success).toBe(false);
  });
});
