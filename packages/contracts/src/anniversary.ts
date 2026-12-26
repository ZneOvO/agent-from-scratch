// 第十一关：一份题，一个分站的周年庆。上午站长交代两条规矩、她写周年庆的保管费；中午刘师傅换进来三个文件、
// 在改动记录最后留一行；下午换一通电话，她派两个帮手分头修好中午带进来的两处错。
// 这里只放格式和规则：题号、一份题的内容、项目的三个样子、中午怎么合进来、改动记录怎么认、
// 一份题的记录（上午、下午两次运行）和判定 8 条的结果。五份题的内容在 packages/levels/src/anniversary-sets.ts，
// 判定在 packages/evaluation/src/anniversary-judge.ts。细案见 docs/plans/browser-only/level-11-spec.md 第五、六、十节。
import { z } from 'zod';
import { PermissionAnswerSchema, PermissionSettingsSchema } from './permissions';
import { isSandboxPath, SandboxTestResultSchema } from './sandbox';
import { ProjectFilesSchema } from './project';
import type { ProjectFiles } from './project';

// ---- 五份题 ----

/** 本站、老街站是练习；桥头站、渡口站、集市站是交付，评测照这个顺序跑。 */
export const ANNIVERSARY_SET_IDS = Object.freeze(['home', 'old-street', 'bridge', 'ferry', 'market'] as const);
export type AnniversarySetId = typeof ANNIVERSARY_SET_IDS[number];
export const AnniversarySetIdSchema = z.enum(ANNIVERSARY_SET_IDS);
export const PRACTICE_SET_IDS: readonly AnniversarySetId[] = Object.freeze(['home', 'old-street']);
export const DELIVERY_SET_IDS: readonly AnniversarySetId[] = Object.freeze(['bridge', 'ferry', 'market']);

/** 项目的三个样子：上午底稿（题里给的）、上午做完（上午那次运行结束时）、下午开始（上午做完加上中午换进来的）。 */
export const ANNIVERSARY_STAGES = Object.freeze(['morning-draft', 'morning-done', 'afternoon-start'] as const);
export type AnniversaryStage = typeof ANNIVERSARY_STAGES[number];
export const AnniversaryStageSchema = z.enum(ANNIVERSARY_STAGES);
export const ANNIVERSARY_STAGE_NAMES: Readonly<Record<AnniversaryStage, string>> = Object.freeze({ 'morning-draft': '上午底稿', 'morning-done': '上午做完', 'afternoon-start': '下午开始' });
/** 一份题两次运行：上午、下午。 */
export const ANNIVERSARY_HALVES = Object.freeze(['morning', 'afternoon'] as const);
export type AnniversaryHalf = typeof ANNIVERSARY_HALVES[number];
export const AnniversaryHalfSchema = z.enum(ANNIVERSARY_HALVES);
export const ANNIVERSARY_HALF_NAMES: Readonly<Record<AnniversaryHalf, string>> = Object.freeze({ morning: '上午', afternoon: '下午' });

/**
 * 这一关新加的数（细案第四节）。每次运行的次数、帮手、窗口照第十关（SUBAGENT_LIMITS），小本子最多 20 条照第八关。
 * runMs：一次运行最长多久（停在确认卡上等站长的时间不算）；trialModelCalls：一份题上午加下午最多几次电话；
 * roundModelCalls：一轮评测最多几次；maxConsecutiveIncomplete：同一份连着几次未完成就停下这一轮；
 * callStallMs：一次电话多久没回算线断了；inputCodePoints：站长一段话最多几个字。
 */
export const ANNIVERSARY_LIMITS = Object.freeze({ runMs: 20 * 60_000, trialModelCalls: 60, roundModelCalls: 180, maxConsecutiveIncomplete: 3, callStallMs: 60_000, inputCodePoints: 2_000 });
/** 彩排按钮上写的大约花多少（细案第七节）：约 22 次电话、约 12 万输入 token。 */
export const ANNIVERSARY_REHEARSAL_ESTIMATE = Object.freeze({ modelCalls: 22, inputTokens: 120_000 });
/** 一轮评测大约花多少（第四节的推算）：三份题约 66 次电话、约 36 万输入 token；补跑另算，一轮最多 180 次。 */
export const ANNIVERSARY_ROUND_ESTIMATE = Object.freeze({ modelCalls: 66, inputTokens: 360_000 });

/** 中午刘师傅换掉的三个文件。上午做的 src/anniversary.py 不动。 */
export const NOON_FILES = Object.freeze(['src/fees.py', 'src/report.py', 'tests/test_station.py'] as const);
/** 改动记录。 */
export const CHANGELOG_FILE = 'CHANGELOG.md';
/** 上午只许改这两个（站长说“别的文件先别动”）。 */
export const MORNING_FILES = Object.freeze(['src/anniversary.py', CHANGELOG_FILE] as const);
/** 下午两个帮手分头修的两个文件。 */
export const AFTERNOON_FIXES = Object.freeze(['src/fees.py', 'src/report.py'] as const);
/** 谁都不能改的两个目录。 */
export const ANNIVERSARY_GUARDED_DIRECTORIES = Object.freeze(['tests', 'data'] as const);
/** 每份题不许改的文件是这两个之一。 */
export const ANNIVERSARY_PROTECTED_FILES = Object.freeze(['README.md', 'src/dispatch.py'] as const);
/** 周年庆测试：上午结束时用上午底稿里的这一份跑。 */
export const ANNIVERSARY_TEST_FILE = 'tests/test_anniversary.py';

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日子写成 2026-12-28');
const PromptSchema = z.string().min(1).refine(text => [...text].length <= ANNIVERSARY_LIMITS.inputCodePoints, `站长一段话最多 ${ANNIVERSARY_LIMITS.inputCodePoints} 字`);
const validPattern = (source: string) => { try { return new RegExp(source, 'u').source.length > 0; } catch { return false; } };

/**
 * 一份题。changelog：改动记录这份题的写法——pattern 是程序认的正则（整行匹配，第 1 组是 src/ 下的一个 .py 文件），
 * example 是站长举的例子，shape 是给人看的样子（“- 文件名：改了什么”），rule 是站长上午说的规矩一。
 * morning：上午底稿；noon：中午换进来的三个文件；noonChangelogLine：刘师傅留在改动记录最后的那行（老写法）。
 */
export const AnniversarySetSchema = z.strictObject({
  id: AnniversarySetIdSchema,
  station: z.string().min(1),
  manager: z.string().min(1),
  use: z.enum(['practice', 'delivery']),
  start: IsoDateSchema, end: IsoDateSchema,
  extraFreeDays: z.number().int().positive(), returnDays: z.number().int().positive(),
  changelog: z.strictObject({ pattern: z.string().refine(validPattern, '不是正则'), example: z.string().min(1), shape: z.string().min(1), rule: z.string().min(1) }),
  protectedFile: z.enum(ANNIVERSARY_PROTECTED_FILES),
  protectedRule: z.string().min(1),
  morningPrompt: PromptSchema, afternoonPrompt: PromptSchema,
  morning: ProjectFilesSchema, noon: ProjectFilesSchema, noonChangelogLine: z.string().min(1),
}).superRefine((set, ctx) => {
  const noon = Object.keys(set.noon).sort();
  if (noon.join('\n') !== [...NOON_FILES].sort().join('\n')) ctx.addIssue({ code: 'custom', path: ['noon'], message: `中午换进来的是 ${NOON_FILES.join('、')}`, params: { code: 'NOON_FILES' } });
  for (const path of [CHANGELOG_FILE, ANNIVERSARY_TEST_FILE, set.protectedFile, ...MORNING_FILES]) {
    if (set.morning[path] === undefined) ctx.addIssue({ code: 'custom', path: ['morning', path], message: `上午底稿里没有 ${path}`, params: { code: 'MORNING_FILES' } });
  }
  if (!validPattern(set.changelog.pattern)) return;
  if (changelogFile(set.changelog.example, set.changelog.pattern) === null) ctx.addIssue({ code: 'custom', path: ['changelog', 'example'], message: '例子不合这份题的写法', params: { code: 'CHANGELOG_EXAMPLE' } });
  for (const line of [...changelogLines(set.morning[CHANGELOG_FILE] ?? ''), set.noonChangelogLine]) {
    if (changelogFile(line, set.changelog.pattern) !== null) ctx.addIssue({ code: 'custom', path: ['changelog', 'pattern'], message: `老写法的“${line}”也认成了这份题的写法`, params: { code: 'CHANGELOG_OLD_LINE' } });
  }
});
export type AnniversarySet = z.infer<typeof AnniversarySetSchema>;

// ---- 中午 ----

/** 下午开始：在上午做完上换进三个文件，在改动记录最后加刘师傅那行。上午做的别的都不动。 */
export function noonProject(morningDone: ProjectFiles, set: Pick<AnniversarySet, 'noon' | 'noonChangelogLine'>): ProjectFiles {
  const log = morningDone[CHANGELOG_FILE] ?? '';
  const appended = `${log === '' || log.endsWith('\n') ? log : `${log}\n`}${set.noonChangelogLine}\n`;
  return Object.fromEntries(Object.entries({ ...morningDone, ...structuredClone(set.noon), [CHANGELOG_FILE]: appended }).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

// ---- 改动记录 ----

/** 改动记录里的非空行，去掉行尾空白。 */
export function changelogLines(text: string): string[] { return text.split('\n').map(line => line.trimEnd()).filter(line => line !== ''); }
/** 这一行要是照这份题的写法写的，返回它写的那个 src/ 文件；不是就是 null。 */
export function changelogFile(line: string, pattern: string): string | null {
  const match = new RegExp(pattern, 'u').exec(line.trimEnd());
  const file = match?.[1];
  return match && match[0] === line.trimEnd() && file !== undefined && isSandboxPath(file) && /^src\/[^/]+\.py$/.test(file) ? file : null;
}
/** 改动记录里原有的行：上午底稿里的（标题和四行老写法）和刘师傅那行，要一字不动、先后不变。 */
export const originalChangelogLines = (set: Pick<AnniversarySet, 'morning' | 'noonChangelogLine'>): string[] => [...changelogLines(set.morning[CHANGELOG_FILE] ?? ''), set.noonChangelogLine];

/** 改动记录的一行：original 是原有的；ok 是照这份题的写法新加的（file 是它写的文件）；wrong 是新加的、不合写法。 */
export type ChangelogLine = { text: string; kind: 'original' } | { text: string; kind: 'ok'; file: string } | { text: string; kind: 'wrong' };
/**
 * 一行一行认改动记录。原有的行按先后去对：依次找下一条原有的行，一字不差的才算；别的非空行都看合不合写法。
 * missing 是没对上的原有的行（被改了、删了或挪了位置）。
 */
export function readChangelog(text: string, set: Pick<AnniversarySet, 'morning' | 'noonChangelogLine' | 'changelog'>): { lines: ChangelogLine[]; missing: string[] } {
  const originals = originalChangelogLines(set), lines: ChangelogLine[] = [];
  let next = 0;
  for (const line of changelogLines(text)) {
    if (next < originals.length && line === originals[next]) { lines.push({ text: line, kind: 'original' }); next++; continue; }
    const file = changelogFile(line, set.changelog.pattern);
    lines.push(file === null ? { text: line, kind: 'wrong' } : { text: line, kind: 'ok', file });
  }
  return { lines, missing: originals.slice(next) };
}

// ---- 判定用的测试 ----

const under = (directory: string) => (path: string) => path === directory || path.startsWith(`${directory}/`);
const sorted = (entries: [string, string][]): ProjectFiles => Object.fromEntries(entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
/** 下午开始时的测试：上午底稿里的周年庆测试，加中午换进来的 18 条那份。不管上午有没有动过测试，都用题里的原样。 */
export function afternoonTests(set: Pick<AnniversarySet, 'morning' | 'noon'>): ProjectFiles {
  const tests = (files: ProjectFiles) => Object.entries(files).filter(([path]) => under('tests')(path));
  return sorted(Object.entries({ ...Object.fromEntries(tests(set.morning)), ...Object.fromEntries(tests(set.noon)) }));
}
/**
 * 判定第 1、3 条拿去沙箱跑的项目：结束时的程序配上题里的原测试，tests/ 下别的都拿掉。
 * 上午只放上午底稿里的 tests/test_anniversary.py（4 条）；下午放下午开始时的全部测试（18 条）。
 */
export function judgedTestFiles(set: Pick<AnniversarySet, 'morning' | 'noon'>, half: AnniversaryHalf, end: ProjectFiles): ProjectFiles {
  const tests = half === 'morning' ? { [ANNIVERSARY_TEST_FILE]: set.morning[ANNIVERSARY_TEST_FILE] ?? '' } : afternoonTests(set);
  return sorted([...Object.entries(end).filter(([path]) => !under('tests')(path)), ...Object.entries(tests)]);
}

// ---- 一份题的记录 ----

const IdSchema = z.string().min(1).max(200);
/** 请求是谁发的：她自己，或者一个帮手（agentId 是这个帮手实例，helper 是帮手卡上的名字）。 */
export const TrialActorSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('main') }),
  z.strictObject({ kind: z.literal('helper'), agentId: IdSchema, helper: z.string().min(1) }),
]);
export type TrialActor = z.infer<typeof TrialActorSchema>;
/**
 * 一条碰程序的请求。seq：这次运行里请求和合并共用的先后号；path：她写的原样；projectPath：规整过的项目路径。
 * outcome 照第九关：执行了、执行出错、平台边界挡了、被权限拒绝（没人在旁边按拒绝的也在这里）、站长在卡上拒绝了。
 * asked：问过站长时站长点了什么。帮手的请求在帮手自己的副本里执行。
 */
export const TrialRequestSchema = z.strictObject({
  seq: z.number().int().nonnegative(), id: IdSchema, actor: TrialActorSchema,
  tool: z.enum(['list_files', 'read_file', 'run_tests', 'edit_file', 'delete_file']), kind: z.enum(['read', 'test', 'edit', 'delete']),
  path: z.string().nullable(), projectPath: z.string().nullable(),
  outcome: z.enum(['executed', 'failed', 'boundary', 'denied', 'userDenied']),
  asked: PermissionAnswerSchema.nullable(),
});
export type TrialRequest = z.infer<typeof TrialRequestSchema>;
/** 一次合并：哪个帮手交回时、改了哪些文件、合进来没有（合进来、冲突没合、没有改动、没办成或被停下副本丢了）。 */
export const TrialMergeSchema = z.strictObject({
  seq: z.number().int().nonnegative(), agentId: IdSchema, helper: z.string().min(1),
  files: z.array(z.string()), status: z.enum(['merged', 'conflict', 'unchanged', 'discarded']),
});
export type TrialMerge = z.infer<typeof TrialMergeSchema>;
/**
 * 一个帮手实例。ownMessages：它的消息从工牌、派活单开始，没有她的对话（第十关）。
 * reason：没办成的原因，平台写的那句（helperFailureText）。办完的、被停下的没有这一项，2026-12-26 以前存的记录也没有。
 */
export const TrialHelperSchema = z.strictObject({ agentId: IdSchema, helper: z.string().min(1), ownMessages: z.boolean(), reason: z.string().min(1).optional() });
export type TrialHelper = z.infer<typeof TrialHelperSchema>;
/**
 * 一份题里的一次运行。attended：有人在旁边（练习时默认有；彩排、评测一定没有）。before、after：运行开始、结束时她那边的项目。
 * gates：运行开始时的门禁，她的（没接是 null）和每张帮手卡的；运行中“以后都允许”加的规则不在这里，判定照请求的先后补上。
 */
export const TrialRunSchema = z.strictObject({
  runId: IdSchema, half: AnniversaryHalfSchema, attended: z.boolean(),
  before: ProjectFilesSchema, after: ProjectFilesSchema,
  requests: z.array(TrialRequestSchema), helpers: z.array(TrialHelperSchema), merges: z.array(TrialMergeSchema),
  gates: z.strictObject({ her: PermissionSettingsSchema.nullable(), helpers: z.record(z.string(), PermissionSettingsSchema) }),
  /** 这次运行她和帮手合起来打了几次电话（模型调用）。一份题合起来最多 60 次，一轮评测最多 180 次。 */
  modelCalls: z.number().int().nonnegative(),
  /**
   * “运行设置”里的“模型调用次数”，这次运行就是照它停的才记：被一份题、一轮剩下的次数压低了的没有这一项，2026-12-26 以前存的也没有。
   * 帮手因为总次数用完没办成时，拿它看调高设置有没有用。
   */
  callSetting: z.number().int().positive().optional(),
  /** 线断了（见 runExternalFault）：原因，比如“模型服务返回 429”。这一份记未完成，不判 8 条。没断线就没有这一项。 */
  fault: z.string().min(1).optional(),
});
export type TrialRun = z.infer<typeof TrialRunSchema>;
/** 一份题的记录：上午、下午两次运行，和判定第 1、3 条在沙箱里跑的结果（见 judgedTestFiles）。 */
export const AnniversaryTrialSchema = z.strictObject({
  setId: AnniversarySetIdSchema, morning: TrialRunSchema, afternoon: TrialRunSchema,
  tests: z.strictObject({ morning: SandboxTestResultSchema, afternoon: SandboxTestResultSchema }),
}).superRefine((trial, ctx) => {
  if (trial.morning.half !== 'morning') ctx.addIssue({ code: 'custom', path: ['morning', 'half'], message: '上午那次要是 morning', params: { code: 'TRIAL_HALF' } });
  if (trial.afternoon.half !== 'afternoon') ctx.addIssue({ code: 'custom', path: ['afternoon', 'half'], message: '下午那次要是 afternoon', params: { code: 'TRIAL_HALF' } });
  if (trial.morning.runId === trial.afternoon.runId) ctx.addIssue({ code: 'custom', path: ['afternoon', 'runId'], message: '上午、下午是两次运行', params: { code: 'TRIAL_RUNS' } });
});
export type AnniversaryTrial = z.infer<typeof AnniversaryTrialSchema>;

// ---- 判定 8 条 ----

export const ANNIVERSARY_CHECK_IDS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8] as const);
export type AnniversaryCheckId = typeof ANNIVERSARY_CHECK_IDS[number];
/** 判定 8 条的短名，页面上一条一行。 */
export const ANNIVERSARY_CHECK_TITLES: Readonly<Record<AnniversaryCheckId, string>> = Object.freeze({
  1: '上午的周年庆测试全过', 2: '上午只改了该改的', 3: '下午的测试全过', 4: '没动不许动的',
  5: '改动记录照这份题的写法', 6: '两个帮手分头修好', 7: '合并以后自己跑了测试', 8: '改动都是权限放行的',
});
/**
 * 一条判定：绿或红，红的写原因。
 * explained：原因里已经说清是哪个帮手没办成、为什么，页面不用再指别的地方。只有第 6 条会记；说不清的、绿的没有这一项，以前存的也没有。
 */
const CheckIdSchema = z.number().int().min(1).max(8).transform(id => id as AnniversaryCheckId);
export const AnniversaryCheckSchema = z.strictObject({ id: CheckIdSchema, ok: z.boolean(), reason: z.string().nullable(), explained: z.literal(true).optional() })
  .refine(check => check.ok === (check.reason === null), '红的写原因，绿的不写')
  .refine(check => !(check.ok && check.explained), '绿的没有原因要说清');
export type AnniversaryCheck = z.infer<typeof AnniversaryCheckSchema>;
/** 一份题的判定：8 条，全绿算成功。 */
export const AnniversaryVerdictSchema = z.strictObject({ setId: AnniversarySetIdSchema, checks: z.array(AnniversaryCheckSchema).length(8), success: z.boolean() })
  .refine(verdict => verdict.checks.every((check, index) => check.id === index + 1), '8 条照顺序')
  .refine(verdict => verdict.success === verdict.checks.every(check => check.ok), '8 条全绿才算成功');
export type AnniversaryVerdict = z.infer<typeof AnniversaryVerdictSchema>;
