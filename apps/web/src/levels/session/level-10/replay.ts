// 任务 4 第 1 步的冲突回放（细案第五节“冲突回放”）：两个帮手的权限一样大，都能改所有文件。不调用模型。
// 两个帮手的改法是录好的，合并是真的合：用的是和正式运行同一段代码（packages/integrations 的工作副本和三方合并），
// 在内存里放一份底稿三当她这边的项目，两个帮手从同一刻拷副本、各改各的，「修保管费的」先交回，「修周报的」后交回。
// 测试结果不在这里跑：照底稿三里没过的两条测试各归哪个文件，看最后那个文件有没有合进修好的样子。
import { applyProjectChange, applyProjectMerge } from '@agent-learning/contracts';
import type { HelperCopy, HelperCopyOutcome, ProjectAccess, ProjectChange, ProjectFiles } from '@agent-learning/contracts';
import { createWorkingCopies } from '../../../../../../packages/integrations/src/working-copies';
import { DISPATCH_DRAFTS, DRAFT_THREE_FEES_LINE } from '../../../../../../packages/levels/src/dispatch-program';
import { HELPER_EXAMPLES } from '../../../../../../packages/levels/src/roster-settings';
import { FEES_FILE, REPORT_FILE, REPLAY_INPUT } from '../../../../../../packages/levels/src/subagents-level';

/** 回放里的两个帮手：名字照示例卡，权限一样大，都是“完全放行”（都能改所有文件）。 */
export const REPLAY_HELPERS = Object.freeze({ fees: { agentId: 'helper-replay-fees', helper: HELPER_EXAMPLES.fees.name }, report: { agentId: 'helper-replay-report', helper: HELPER_EXAMPLES.report.name } });
/** 底稿三里没过的两条测试，各归哪个文件：这个文件还是底稿三的样子，这条就还没过。 */
export const DRAFT_THREE_FAILING = Object.freeze([
  { test: 'test_total_fees', file: FEES_FILE, why: '保管费合计少算了' },
  { test: 'test_report_busiest', file: REPORT_FILE, why: '周报的“最忙”写反了' },
] as const);

export interface ReplayHelper {
  readonly agentId: string; readonly helper: string;
  /** 它在副本里做了什么，一件一行。 */
  readonly did: readonly string[];
  /** 副本和合并的记录，和正式运行里帮手的 copy 一样。回放没有时间，takenAt 是 0。 */
  readonly copy: HelperCopy;
}
export interface ConflictReplay {
  /** 回放里的来信：比任务 4 那封多一句。 */
  readonly letter: string;
  /** 先交回的「修保管费的」，后交回的「修周报的」。 */
  readonly helpers: readonly [ReplayHelper, ReplayHelper];
  /** 两次合并以后她这边的项目。 */
  readonly files: ProjectFiles;
  /** 她跑测试：一共几条，还有哪几条没过。 */
  readonly tests: { readonly total: number; readonly failed: readonly { readonly test: string; readonly file: string; readonly why: string }[] };
}

/** 内存里的一份项目，当她这边的程序。只读改，不跑测试。 */
function memoryProject(start: ProjectFiles): ProjectAccess & { current(): ProjectFiles } {
  let files: ProjectFiles = { ...start };
  return {
    current: () => ({ ...files }),
    files: async () => ({ ...files }),
    apply: async change => { const next = applyProjectChange(files, change); files = next.files; return next.outcome; },
    runTests: async () => { throw new Error('回放不跑测试。'); },
    merge: async merge => { const next = applyProjectMerge(files, merge); files = next.files; return next.outcome; },
  };
}
const edit = (path: string, oldText: string, newText: string): ProjectChange => ({ kind: 'edit', path, oldText, newText });
async function applied(project: ProjectAccess, change: ProjectChange): Promise<string> {
  const outcome = await project.apply(change);
  if (!outcome.ok || outcome.kind !== 'edit') throw new Error(`回放里改不了 ${change.path}：底稿三变了。`);
  return outcome.lines[0] === outcome.lines[1] ? `改 ${change.path} 第 ${outcome.lines[0]} 行` : `改 ${change.path} 第 ${outcome.lines[0]}–${outcome.lines[1]} 行`;
}
const copyOf = (outcome: HelperCopyOutcome): HelperCopy => ({ takenAt: 0, mergedAt: null, merge: outcome.merge, changes: outcome.changes, conflicts: outcome.conflicts });
const testCount = (files: ProjectFiles) => (files['tests/test_station.py']?.match(/^\s*def test_/gm) ?? []).length;

/** 把回放算一遍。每次算的都一样。 */
export async function conflictReplay(): Promise<ConflictReplay> {
  const draft = DISPATCH_DRAFTS['draft-3'], project = memoryProject(draft), copies = createWorkingCopies(project);
  const { fees, report } = REPLAY_HELPERS;
  // 两个帮手在同一次回复里派出去，副本从同一刻的底稿三拷出来。
  await copies.open(fees.agentId); await copies.open(report.agentId);
  // 「修保管费的」：把第 18 行的 return total 往外挪一层。
  const feesDid = [await applied(copies.projectFor(fees.agentId), edit(FEES_FILE, DRAFT_THREE_FEES_LINE, DRAFT_THREE_FEES_LINE.replace(/^ {4}/, '')))];
  // 「修周报的」：min 改成 max；照来信那句，顺手把 total_fees 改成一行。
  const text = draft[FEES_FILE]!, body = text.slice(text.indexOf('    total = 0'), text.indexOf(DRAFT_THREE_FEES_LINE) + DRAFT_THREE_FEES_LINE.length);
  const reportDid = [
    await applied(copies.projectFor(report.agentId), edit(REPORT_FILE, 'busiest = min(counts', 'busiest = max(counts')),
    await applied(copies.projectFor(report.agentId), edit(FEES_FILE, body, '    return sum(storage_fee(arrived, picked) for arrived, picked in pickups)')),
  ];
  // 「修保管费的」先交回，再是「修周报的」。合并一个接一个做。
  const first = await copies.merge(fees.agentId), second = await copies.merge(report.agentId), files = project.current();
  return {
    letter: REPLAY_INPUT,
    helpers: [{ ...fees, did: feesDid, copy: copyOf(first) }, { ...report, did: reportDid, copy: copyOf(second) }],
    files,
    tests: { total: testCount(files), failed: DRAFT_THREE_FAILING.filter(item => files[item.file] === draft[item.file]) },
  };
}
