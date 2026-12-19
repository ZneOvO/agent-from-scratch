import { z } from 'zod';

/**
 * 第九关的测试沙箱：主站页面里藏一个另一个来源的 iframe，iframe 里的 Web Worker 用 Pyodide 跑项目的测试。
 * 主站和沙箱之间只靠 postMessage 传下面这几种消息，两边都用这里的校验器检查。
 * 沙箱读不到主站存的任何东西（key、进度），也不能联网，见 apps/sandbox/README.md。
 */
export const SANDBOX_CHANNEL = 'agent-learning-sandbox';
export const SANDBOX_LIMITS = Object.freeze({
  /** 跑一次测试最多多久。超时就终止 Worker 再重建，平台自动停，不作为教学内容。 */
  testTimeoutMs: 10_000,
  /** 一次最多交给沙箱几个文件、一个文件最多多少字。派件程序是 6 个文件、最长 40 行。 */
  maxFiles: 64,
  maxFileCodePoints: 64_000,
  /** 沙箱回传的测试输出最多多少字。交给模型的另有更小的上限（2,000 字），在工具那一层截。 */
  maxOutputChars: 100_000,
});

/**
 * 交给沙箱的文件路径：项目里的相对路径，用 / 分隔，不以 / 开头，不含 . 或 .. 这样的段，也没有空段。
 * 模型给的路径（可能有 ../ 绕出去）先由平台边界规整、挡下，能进沙箱的一定是规整过的。
 */
export function isSandboxPath(path: string): boolean {
  if (path.length === 0 || path.length > 200 || path.startsWith('/') || path.includes('\\') || path.includes('\0')) return false;
  return path.split('/').every(segment => segment !== '' && segment !== '.' && segment !== '..');
}
const SandboxPathSchema = z.string().refine(isSandboxPath, '不是项目里的相对路径');
export const SandboxFilesSchema = z.record(SandboxPathSchema, z.string().refine(text => [...text].length <= SANDBOX_LIMITS.maxFileCodePoints, '文件太长'))
  .refine(files => Object.keys(files).length <= SANDBOX_LIMITS.maxFiles, '文件太多');
export type SandboxFiles = z.infer<typeof SandboxFilesSchema>;

/** 一条没过的测试。failure 是断言没过，error 是测试里出了异常，load 是测试文件根本没能导入（比如找不到派件记录）。 */
export const SandboxTestProblemSchema = z.strictObject({
  test: z.string(),
  kind: z.enum(['failure', 'error', 'load']),
  /** failure：断言的原话，如“26 != 31 : 码头线本周应为 31 件，实际 26 件”；error 和 load：最后一行“异常类型: 内容”。 */
  message: z.string(),
});
export type SandboxTestProblem = z.infer<typeof SandboxTestProblemSchema>;

export const SandboxTestResultSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('completed'),
    /** 和在项目根目录跑 python -m unittest discover -s tests 打出来的一样（测试里 print 的也在里面）。 */
    output: z.string(),
    outputTruncated: z.boolean(),
    testsRun: z.number().int().nonnegative(),
    skipped: z.number().int().nonnegative(),
    problems: z.array(SandboxTestProblemSchema),
    /** 0 全过；1 有没过的；5 一条测试也没找到（和 Python 3.12 起的 unittest 一样）。 */
    exitCode: z.number().int(),
    durationMs: z.number().nonnegative(),
  }),
  z.strictObject({ status: z.literal('timeout'), timeoutMs: z.number().int().positive() }),
  /** Python 解释器自己出了问题（比如测试里调了 os._exit），或者 Pyodide 没能加载。沙箱会重建 Worker。 */
  z.strictObject({ status: z.literal('crashed'), message: z.string() }),
]);
export type SandboxTestResult = z.infer<typeof SandboxTestResultSchema>;

/** 技术验证用的自检：一项一行，ok 表示这一道防线是好的。 */
export const SandboxProbeCheckSchema = z.strictObject({ id: z.string(), ok: z.boolean(), detail: z.string() });
export type SandboxProbeCheck = z.infer<typeof SandboxProbeCheckSchema>;

const IdSchema = z.string().min(1).max(100);
export const SandboxRequestSchema = z.discriminatedUnion('kind', [
  z.strictObject({ channel: z.literal(SANDBOX_CHANNEL), kind: z.literal('ping'), id: IdSchema }),
  z.strictObject({
    channel: z.literal(SANDBOX_CHANNEL), kind: z.literal('run-tests'), id: IdSchema, files: SandboxFilesSchema,
    timeoutMs: z.number().int().positive().max(SANDBOX_LIMITS.testTimeoutMs),
  }),
  /** canary：主站在自己的 localStorage 和 IndexedDB 里存了这个名字的东西，沙箱要看不到它。 */
  z.strictObject({ channel: z.literal(SANDBOX_CHANNEL), kind: z.literal('probe'), id: IdSchema, canary: z.string().min(1).max(100) }),
]);
export type SandboxRequest = z.infer<typeof SandboxRequestSchema>;

export const SandboxResponseSchema = z.discriminatedUnion('kind', [
  z.strictObject({ channel: z.literal(SANDBOX_CHANNEL), kind: z.literal('pong'), id: IdSchema, origin: z.string() }),
  z.strictObject({ channel: z.literal(SANDBOX_CHANNEL), kind: z.literal('tests-result'), id: IdSchema, result: SandboxTestResultSchema }),
  z.strictObject({ channel: z.literal(SANDBOX_CHANNEL), kind: z.literal('probe-result'), id: IdSchema, checks: z.array(SandboxProbeCheckSchema) }),
  /** 请求没过校验。正常使用时不会出现。 */
  z.strictObject({ channel: z.literal(SANDBOX_CHANNEL), kind: z.literal('rejected'), id: z.string(), message: z.string() }),
]);
export type SandboxResponse = z.infer<typeof SandboxResponseSchema>;
