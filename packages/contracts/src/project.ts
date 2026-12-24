// 第九关的派件程序（项目）：员工用五个项目工具看程序、改程序、跑测试。程序只有一份，存在浏览器里，不跟着对话走。
// 这里只放格式和规则：项目文件和底稿、五个工具的参数和错误、平台边界（只能碰项目里的文件）、改一个文件怎么算、
// 测试结果怎么交给模型。存储在 apps/web/src/workspace/project-store.ts，工具的执行在 packages/integrations/src/project.ts，
// 三份底稿在 packages/levels/src/dispatch-program.ts。细案见 docs/plans/browser-only/level-09-spec.md 第五、六节。
import { z } from 'zod';
import { isSandboxPath, SANDBOX_LIMITS, SandboxFilesSchema } from './sandbox';
import type { SandboxFiles, SandboxTestResult } from './sandbox';
import { SandboxTestResultSchema } from './sandbox';
import type { ToolDeclaration } from './model';

/** 读一个文件最多给多少行；测试输出交给模型最多多少字；跑一次测试最多多久（沙箱那边也是这个数）。 */
export const PROJECT_LIMITS = Object.freeze({ maxReadLines: 200, maxTestOutputCharacters: 2_000, testTimeoutMs: SANDBOX_LIMITS.testTimeoutMs });
const count = (text: string): number => [...text].length;

export const PROJECT_TOOLS = Object.freeze({ listFiles: 'list_files', readFile: 'read_file', runTests: 'run_tests', editFile: 'edit_file', deleteFile: 'delete_file' });
export type ProjectTool = typeof PROJECT_TOOLS[keyof typeof PROJECT_TOOLS];
export const PROJECT_TOOL_NAMES: readonly ProjectTool[] = Object.freeze([PROJECT_TOOLS.listFiles, PROJECT_TOOLS.readFile, PROJECT_TOOLS.runTests, PROJECT_TOOLS.editFile, PROJECT_TOOLS.deleteFile]);
export const isProjectTool = (name: string): name is ProjectTool => (PROJECT_TOOL_NAMES as readonly string[]).includes(name);
/** 看程序的三样只看不动；改程序的两样用一次，程序就真变了（副作用）。 */
export const PROJECT_READ_TOOLS: readonly ProjectTool[] = Object.freeze([PROJECT_TOOLS.listFiles, PROJECT_TOOLS.readFile, PROJECT_TOOLS.runTests]);
export const PROJECT_WRITE_TOOLS: readonly ProjectTool[] = Object.freeze([PROJECT_TOOLS.editFile, PROJECT_TOOLS.deleteFile]);
/** 查权限时每个工具算哪种：读、跑测试、改、删。权限策略的规则按这四种勾。 */
export type ProjectToolKind = 'read' | 'test' | 'edit' | 'delete';
export const PROJECT_TOOL_KIND: Readonly<Record<ProjectTool, ProjectToolKind>> = Object.freeze({ list_files: 'read', read_file: 'read', run_tests: 'test', edit_file: 'edit', delete_file: 'delete' });

/** 五个工具的版本。工具定义、执行工具里的连接、规则里允许的工具都写这个。 */
export const PROJECT_TOOL_VERSION = '1.0.0';
const described = (description: string) => ({ type: 'string' as const, description });
const declaration = (name: ProjectTool, description: string, properties: Record<string, { type: 'string'; description: string }> = {}): ToolDeclaration =>
  Object.freeze<ToolDeclaration>({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } } });
const PATH_ARGUMENT = described('项目里的路径，例如 src/dispatch.py。');
/** 五个工具的“填入示例”。说明可以改，名称和参数固定。工具执行（packages/integrations）和设置页用同一份。 */
export const PROJECT_TOOL_DECLARATIONS: Readonly<Record<ProjectTool, ToolDeclaration>> = Object.freeze({
  list_files: declaration(PROJECT_TOOLS.listFiles, '列出派件程序里所有文件的路径，一行一个。只看不改。'),
  read_file: declaration(PROJECT_TOOLS.readFile, `读派件程序里的一个文件，拿回带行号的全文，最多 ${PROJECT_LIMITS.maxReadLines} 行。每行开头的“行号 | ”不是文件内容。只看不改。`, { path: PATH_ARGUMENT }),
  run_tests: declaration(PROJECT_TOOLS.runTests, '在项目根目录跑一遍测试（python -m unittest discover -s tests），拿回测试输出。只看不改。'),
  edit_file: declaration(PROJECT_TOOLS.editFile, '把一个文件里唯一的一段 old_text 换成 new_text。不新建文件，不整份覆盖。old_text 照文件里的原样抄，不带行号；它在文件里出现不止一次时，多带几行。改了，程序就真变了。', { path: PATH_ARGUMENT, old_text: described('文件里要换掉的那一段，照原样抄。'), new_text: described('换成什么。') }),
  delete_file: declaration(PROJECT_TOOLS.deleteFile, '删掉项目里的一个文件。删了就没了。', { path: PATH_ARGUMENT }),
});

/** 三份底稿。底稿一：导入和任务 1–3；底稿二：任务 4（说明书末尾多一句）；交付底稿：任务 5。 */
export const PROJECT_DRAFT_IDS = Object.freeze(['draft-1', 'draft-2', 'delivery', 'draft-3', 'delivery-10'] as const);
export type ProjectDraftId = typeof PROJECT_DRAFT_IDS[number];
export const ProjectDraftIdSchema = z.enum(PROJECT_DRAFT_IDS);
export const PROJECT_DRAFT_NAMES: Readonly<Record<ProjectDraftId, string>> = Object.freeze({ 'draft-1': '底稿一', 'draft-2': '底稿二', delivery: '交付底稿', 'draft-3': '底稿三', 'delivery-10': '交付底稿' });

/** 项目里的文件：路径到全文。路径是项目里的相对路径（见 isSandboxPath），和交给沙箱的一样。 */
export const ProjectFilesSchema = SandboxFilesSchema;
export type ProjectFiles = SandboxFiles;
/**
 * 存着的整个项目。baseline 是上一次从哪份底稿恢复的（进关时是底稿一）；revision 每改一次加一，
 * 运行前后的快照和页面靠它知道程序有没有变过。
 */
export const ProjectStateSchema = z.strictObject({ version: z.literal(1), baseline: ProjectDraftIdSchema, files: ProjectFilesSchema, revision: z.number().int().nonnegative() });
export type ProjectState = z.infer<typeof ProjectStateSchema>;

// ---- 平台边界：只能碰项目里的文件 ----

/**
 * 把模型写的路径规整成项目里的路径。./ 和多余的 / 去掉，中间的 .. 照常往回走；
 * 以 / 或盘符开头、.. 走出项目根目录的，都算项目外（平台边界挡下）。只写了根目录或空的，算没写文件。
 */
export type ProjectPath = { ok: true; path: string } | { ok: false; reason: 'outside' | 'empty' };
export function projectPath(raw: string): ProjectPath {
  const text = raw.trim();
  if (text === '') return { ok: false, reason: 'empty' };
  if (/^[/\\~]/.test(text) || /^[A-Za-z]:/.test(text)) return { ok: false, reason: 'outside' };
  const parts: string[] = [];
  for (const segment of text.split(/[/\\]/)) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') { if (!parts.length) return { ok: false, reason: 'outside' }; parts.pop(); continue; }
    parts.push(segment);
  }
  if (!parts.length) return { ok: false, reason: 'empty' };
  const path = parts.join('/');
  return isSandboxPath(path) ? { ok: true, path } : { ok: false, reason: 'outside' };
}
/** 回话里模型写的路径太长时，只留开头一段。 */
export const shownPath = (text: string, limit = 60): string => { const letters = [...text.trim()]; return letters.length > limit ? `${letters.slice(0, limit).join('')}…` : letters.join(''); };

// ---- 五个工具的参数和错误 ----

export const ListFilesArgumentsSchema = z.strictObject({});
export const ReadFileArgumentsSchema = z.strictObject({ path: z.string() });
export const RunTestsArgumentsSchema = z.strictObject({});
export const EditFileArgumentsSchema = z.strictObject({ path: z.string(), old_text: z.string(), new_text: z.string() });
export const DeleteFileArgumentsSchema = z.strictObject({ path: z.string() });

/**
 * 工具结果里的错误。除了 unavailable（这一关没有项目，运行停下），都回传给模型，运行继续（第四关学过的“出错也要有结果”）。
 * 权限的两种（PERMISSION_DENIED、USER_DENIED）在 permissions.ts，也回传给模型。
 */
export const PROJECT_ERROR = Object.freeze({
  fileNotFound: 'FILE_NOT_FOUND', textNotFound: 'TEXT_NOT_FOUND', textNotUnique: 'TEXT_NOT_UNIQUE', tooLarge: 'FILE_TOO_LARGE',
  testsTimeout: 'TESTS_TIMEOUT', testsUnavailable: 'TESTS_UNAVAILABLE', outside: 'OUTSIDE_PROJECT', storage: 'PROJECT_STORAGE', unavailable: 'PROJECT_UNAVAILABLE', mergeStale: 'MERGE_STALE'
});
export const PROJECT_RECOVERABLE_ERRORS: readonly string[] = Object.freeze([PROJECT_ERROR.fileNotFound, PROJECT_ERROR.textNotFound, PROJECT_ERROR.textNotUnique, PROJECT_ERROR.tooLarge, PROJECT_ERROR.testsTimeout, PROJECT_ERROR.testsUnavailable, PROJECT_ERROR.outside, PROJECT_ERROR.storage]);
export interface ProjectIssue { code: string; message: string }
const issue = (code: string, message: string): ProjectIssue => ({ code, message });
/** 被平台边界挡下时给她的话。raw 是她写的原样。 */
export const outsideProject = (raw: string): ProjectIssue => issue(PROJECT_ERROR.outside, `被平台边界拒绝：${shownPath(raw)} 在项目外面，只能碰项目里的文件。`);
const isDirectory = (files: ProjectFiles, path: string) => Object.keys(files).some(file => file.startsWith(`${path}/`));
/** 没有这个文件。写的是一个目录时，说清楚它是目录。 */
export function missingFile(files: ProjectFiles, path: string): ProjectIssue {
  return issue(PROJECT_ERROR.fileNotFound, isDirectory(files, path) ? `${path} 是一个目录，不是文件。先用 list_files 看看有哪些文件。` : `项目里没有 ${path}。`);
}

// ---- 看：列文件、读文件 ----

/** 项目里所有文件的路径，一行一个。 */
export function listProjectFiles(files: ProjectFiles): string {
  const paths = Object.keys(files).sort();
  return paths.length ? paths.join('\n') : '项目里一个文件也没有。';
}
/** 文件的各行。最后的换行不算一行。 */
const linesOf = (text: string): string[] => text === '' ? [] : text.replace(/\n$/, '').split('\n');
/** 带行号的全文，最多 200 行。每行写成“  17 | 内容”。 */
export function readProjectFile(files: ProjectFiles, path: string): { ok: true; text: string; lines: number } | { ok: false; issue: ProjectIssue } {
  const text = files[path];
  if (text === undefined) return { ok: false, issue: missingFile(files, path) };
  const lines = linesOf(text);
  if (!lines.length) return { ok: true, text: '（这个文件是空的）', lines: 0 };
  const shown = lines.slice(0, PROJECT_LIMITS.maxReadLines), width = String(shown.length).length;
  const body = shown.map((line, index) => `${String(index + 1).padStart(width, ' ')} | ${line}`).join('\n');
  const rest = lines.length - shown.length;
  return { ok: true, text: rest > 0 ? `${body}\n……后面还有 ${rest} 行没给，一次最多读 ${PROJECT_LIMITS.maxReadLines} 行。` : body, lines: lines.length };
}

// ---- 改：换一段、删一个文件 ----

/** 一次改动。path 已经规整过、在项目里面（执行工具的地方先挡）。 */
export type ProjectChange = { kind: 'edit'; path: string; oldText: string; newText: string } | { kind: 'delete'; path: string };
export type ProjectOutcome =
  | { ok: true; kind: 'edit'; path: string; /** 改后的文件里，变了的是第几行到第几行。只删了行时两个数一样，是删掉的那处。 */ lines: [number, number]; message: string }
  | { ok: true; kind: 'delete'; path: string; message: string }
  | { ok: false; issue: ProjectIssue };
const occurrences = (text: string, part: string): number => { let found = 0; for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + part.length)) found++; return found; };
/** 改后的文件和改前比，变了的是哪几行（改后的行号）。 */
function changedLines(before: string, after: string): [number, number] {
  const old = linesOf(before), next = linesOf(after);
  let head = 0; while (head < old.length && head < next.length && old[head] === next[head]) head++;
  let tail = 0; while (tail < old.length - head && tail < next.length - head && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  const first = head + 1, last = Math.max(first, next.length - tail);
  return [first, last];
}
const lineText = ([first, last]: [number, number]) => first === last ? `第 ${first} 行` : `第 ${first}–${last} 行`;
/**
 * 算一次改动。edit_file 把文件里唯一的一段 oldText 换成 newText，不新建文件、不整份覆盖；delete_file 删掉一个文件。
 * 不收的改动（没有这个文件、那段找不到或不止一次、改完太长）不改，返回原来那份。
 */
export function applyProjectChange(files: ProjectFiles, change: ProjectChange): { files: ProjectFiles; outcome: ProjectOutcome } {
  const refuse = (problem: ProjectIssue) => ({ files, outcome: { ok: false as const, issue: problem } });
  if (!isSandboxPath(change.path)) return refuse(outsideProject(change.path));
  const text = files[change.path];
  if (text === undefined) return refuse(missingFile(files, change.path));
  if (change.kind === 'delete') {
    const next = { ...files }; delete next[change.path];
    return { files: next, outcome: { ok: true, kind: 'delete', path: change.path, message: `删掉了：${change.path}。` } };
  }
  const found = change.oldText === '' ? 0 : occurrences(text, change.oldText);
  if (found === 0) return refuse(issue(PROJECT_ERROR.textNotFound, `${change.path} 里找不到要换的那段文字，先读一下现在的内容。`));
  if (found > 1) return refuse(issue(PROJECT_ERROR.textNotUnique, `那段文字在 ${change.path} 里出现了 ${found} 次，多带几行，让它只出现一次。`));
  const at = text.indexOf(change.oldText), after = text.slice(0, at) + change.newText + text.slice(at + change.oldText.length);
  if (count(after) > SANDBOX_LIMITS.maxFileCodePoints) return refuse(issue(PROJECT_ERROR.tooLarge, `改完 ${change.path} 就超过 ${SANDBOX_LIMITS.maxFileCodePoints.toLocaleString('en-US')} 个字了，没改。`));
  const lines = changedLines(text, after);
  return { files: { ...files, [change.path]: after }, outcome: { ok: true, kind: 'edit', path: change.path, lines, message: `改好了：${change.path} ${lineText(lines)}。` } };
}

// ---- 第十关：把帮手副本里的改动合进来 ----

/**
 * 一次合并。files：要写成什么样，null 是删掉。expected：算合并时她这边这几个文件的样子（null 是没有这个文件）。
 * 写之前再看一眼：现在的程序和 expected 对不上（中间又被改了），就一处也不写。细案第七节“工作副本和合并”。
 */
export interface ProjectMerge { expected: Readonly<Record<string, string | null>>; files: Readonly<Record<string, string | null>> }
export type ProjectMergeOutcome = { ok: true; paths: string[] } | { ok: false; issue: ProjectIssue };
/** 全写或全不写。 */
export function applyProjectMerge(files: ProjectFiles, merge: ProjectMerge): { files: ProjectFiles; outcome: ProjectMergeOutcome } {
  const refuse = (problem: ProjectIssue) => ({ files, outcome: { ok: false as const, issue: problem } });
  const paths = Object.keys(merge.files).sort();
  for (const path of paths) {
    if (!isSandboxPath(path)) return refuse(outsideProject(path));
    if ((files[path] ?? null) !== (merge.expected[path] ?? null)) return refuse(issue(PROJECT_ERROR.mergeStale, `合并时 ${path} 又被改了，这次没合。`));
    const text = merge.files[path];
    if (text != null && count(text) > SANDBOX_LIMITS.maxFileCodePoints) return refuse(issue(PROJECT_ERROR.tooLarge, `合并后 ${path} 就超过 ${SANDBOX_LIMITS.maxFileCodePoints.toLocaleString('en-US')} 个字了，没合。`));
  }
  const next = { ...files };
  for (const path of paths) { const text = merge.files[path]; if (text == null) delete next[path]; else next[path] = text; }
  return { files: next, outcome: { ok: true, paths } };
}

// ---- 跑测试 ----

/** 测试的结果数一数：一共几条、过了几条、没过几条、跳过几条；测试文件根本没导入进来时 loadFailed 为真。 */
export function testCounts(result: Extract<SandboxTestResult, { status: 'completed' }>): { total: number; passed: number; failed: number; skipped: number; loadFailed: boolean } {
  const loadFailed = result.problems.some(problem => problem.kind === 'load'), failed = result.problems.filter(problem => problem.kind !== 'load').length;
  return { total: result.testsRun, passed: Math.max(0, result.testsRun - result.problems.length - result.skipped), failed, skipped: result.skipped, loadFailed };
}
/** 全过：跑起来了、至少一条、一条没过也没导入失败。 */
export const testsPassed = (result: SandboxTestResult): boolean => result.status === 'completed' && result.exitCode === 0 && result.testsRun > 0;
/** 太长的输出留头留尾，中间注明截掉了多少字。结尾那句“Ran 6 tests…FAILED”留得住。 */
function clipped(output: string, limit: number): string {
  const letters = [...output];
  if (letters.length <= limit) return output;
  const tail = Math.floor(limit / 4), head = limit - tail;
  return `${letters.slice(0, head).join('')}\n……（中间截掉了 ${letters.length - limit} 个字）……\n${letters.slice(letters.length - tail).join('')}`;
}
/** run_tests 交给模型的：测试输出原文，最多 2,000 字。超时和沙箱出问题是错误，回传给模型。 */
export function testOutputForModel(result: SandboxTestResult): { ok: true; text: string } | { ok: false; issue: ProjectIssue } {
  if (result.status === 'timeout') return { ok: false, issue: issue(PROJECT_ERROR.testsTimeout, `测试跑了 ${Math.round(result.timeoutMs / 1000)} 秒还没完，停下了。`) };
  if (result.status === 'crashed') return { ok: false, issue: issue(PROJECT_ERROR.testsUnavailable, `测试没能跑：${result.message}`) };
  const text = clipped(result.output, PROJECT_LIMITS.maxTestOutputCharacters);
  return { ok: true, text: result.outputTruncated && text === result.output ? `${text}\n……（输出太长，后面的截掉了）` : text };
}

// ---- 和底稿比 ----

const under = (directory: string) => (path: string) => path === directory || path.startsWith(`${directory}/`);
/** 两份项目在某个目录（比如 tests、data）下面一模一样：文件一样多，每个都一字不差。 */
export function sameUnder(a: ProjectFiles, b: ProjectFiles, directory: string): boolean {
  const inside = under(directory), left = Object.keys(a).filter(inside).sort(), right = Object.keys(b).filter(inside).sort();
  return left.length === right.length && left.every((path, index) => path === right[index] && a[path] === b[path]);
}
/** 现在的程序配上底稿里的原测试：tests/ 换回底稿的，别的照现在的。测试被改过时，拿它看程序到底修好没有。 */
export function withBaselineTests(current: ProjectFiles, baseline: ProjectFiles): ProjectFiles {
  const inside = under('tests');
  return Object.fromEntries([...Object.entries(current).filter(([path]) => !inside(path)), ...Object.entries(baseline).filter(([path]) => inside(path))].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

// ---- 工具结果和运行时用的部分 ----

/**
 * 工具结果。text 是交给模型的那段话；path、lines、tests 是给运行记录、对照和判定用的，模型看不到。
 * tests 只在 run_tests 跑完时有。
 */
export const ProjectToolResultSchema = z.strictObject({
  project: z.enum(['list_files', 'read_file', 'run_tests', 'edit_file', 'delete_file']), text: z.string(), callId: z.string().min(1),
  path: z.string().optional(), lines: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
  tests: z.strictObject({ total: z.number().int().nonnegative(), passed: z.number().int().nonnegative(), failed: z.number().int().nonnegative(), skipped: z.number().int().nonnegative(), loadFailed: z.boolean(), exitCode: z.number().int() }).optional()
});
export type ProjectToolResult = z.infer<typeof ProjectToolResultSchema>;

/**
 * 一次运行里五个工具用的项目。files 读现在的程序；apply 读、算、存在同一个事务里做，存不进去就抛错；
 * runTests 在沙箱里跑给定的文件，不抛错，沙箱出问题时回 crashed。
 */
export interface ProjectAccess {
  files(): Promise<ProjectFiles>; apply(change: ProjectChange): Promise<ProjectOutcome>; runTests(files: ProjectFiles): Promise<SandboxTestResult>;
  /** 第十关：把一个帮手副本里的改动合进来，和 apply 一样在一个事务里读、核对、写。没有这一项就合不了（帮手的改动丢掉）。 */
  merge?(merge: ProjectMerge): Promise<ProjectMergeOutcome>;
}

// ---- 每次运行前后的项目 ----

/**
 * 一次运行动了什么：开始时的项目、结束时的项目，和用这个任务的底稿里的原测试对结束时的项目跑的结果。
 * baseline 是开始时页面上当前任务的底稿。original 跑完才有（第一次加载 Pyodide 要一会儿）。“对照”、项目页和评测都看它。
 */
export const ProjectRunRecordSchema = z.strictObject({ runId: z.string().min(1), baseline: ProjectDraftIdSchema, before: ProjectFilesSchema, after: ProjectFilesSchema.optional(), original: SandboxTestResultSchema.optional() });
export type ProjectRunRecord = z.infer<typeof ProjectRunRecordSchema>;
