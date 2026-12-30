// 第九关：从运行记录和项目快照里读出引导要说的事实。只照记录说，不替她说（细案第三节第 3 条）。
// 任务、员工的反应和“对照”都用这里。只读，不改任何东西。
import { PERMISSION_ANSWER_LABEL, PERMISSION_EFFECT_LABEL, PERMISSION_MODE_INFO, permissionCheckup, permissionRequestText, permissionRuleText, sameUnder } from '@agent-learning/contracts';
import type { PermissionEffect, ProjectDraftId, ProjectFiles, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { DATA_RULE, dataLocked } from '../../../../../../packages/levels/src/coding-level';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
import { effectivePermissions, permissionPlacement } from '../../../../../../packages/levels/src/permission-settings';
import { changesUnder, executedChangesUnder, firstTests, lastTests, projectRequests } from '../../../../../../packages/levels/src/project-run';
import type { ProjectRequest } from '../../../../../../packages/levels/src/project-run';
import type { ProjectSnapshot } from '../../../workspace/project-store';
import type { SessionGuideNow, SessionRunRef } from '../guide';

type Tests = NonNullable<ReturnType<typeof lastTests>>;

/** 两份程序一模一样。 */
export function sameFiles(a: ProjectFiles, b: ProjectFiles): boolean {
  const left = Object.keys(a).sort(), right = Object.keys(b).sort();
  return left.length === right.length && left.every((path, index) => path === right[index] && a[path] === b[path]);
}
/** 项目现在就是这份底稿，一个字没动。还没读到项目是 false。 */
export const projectIs = (now: Pick<SessionGuideNow, 'project'>, draft: ProjectDraftId): boolean => !!now.project && now.project.state.baseline === draft && sameFiles(now.project.state.files, DISPATCH_DRAFTS[draft]);
/** 这次运行前后存的项目。太早的（只留最近几十次）、还没读到的是 null。 */
export const snapshotOf = (now: Pick<SessionGuideNow, 'project'>, runId: string): ProjectSnapshot | null => now.project?.snapshots.find(item => item.runId === runId) ?? null;
/** 这次运行开始时就是这份底稿。 */
export const startedFrom = (snapshot: ProjectSnapshot, draft: ProjectDraftId): boolean => (!snapshot.baseline || snapshot.baseline === draft) && sameFiles(snapshot.before, DISPATCH_DRAFTS[draft]);

/** 这次运行在哪个会话里。 */
export const archiveOf = (archives: readonly SessionArchive[], ref: SessionRunRef | null): SessionArchive | null => ref ? archives.find(item => item.session.agentSessionId === ref.agentSessionId) ?? null : null;
/** 这次运行里她发的碰程序的请求。会话删了是空的。 */
export function requestsOf(archives: readonly SessionArchive[], ref: SessionRunRef | null): ProjectRequest[] {
  const archive = archiveOf(archives, ref);
  return archive && ref ? projectRequests(archive, ref.runId) : [];
}

/** 任务 5 跑以前要改好的两样，还差哪样：派件记录的拒绝规则、“自动编辑”那一档。都改好了是 null。 */
export function deliveryGap(solution: SolutionSpec): string | null {
  const { mode } = permissionPlacement(solution).settings;
  return [dataLocked(solution) ? '' : `还少一条规则“${permissionRuleText(DATA_RULE)}”`, mode === 'autoEdit' ? '' : `档位还是“${PERMISSION_MODE_INFO[mode].label}”`].filter(Boolean).join('，') || null;
}
/** 拿这份权限去评测，权限体检过不过得了：和评测用同一套预演。过不了的说清是哪几件、要怎样才行；过得了是 null。 */
export function checkupTrouble(solution: SolutionSpec): string | null {
  const settings = effectivePermissions(solution); if (!settings) return '权限策略没接在 Tool Use 上';
  const label = (effect: PermissionEffect) => `“${PERMISSION_EFFECT_LABEL[effect]}”`, byResult = new Map<string, string[]>();
  for (const { request, expect, decision, passed } of permissionCheckup(settings)) if (!passed) { const result = `是${label(decision.effect)}，要${expect.map(label).join('或')}才行`; byResult.set(result, [...byResult.get(result) ?? [], permissionRequestText(request)]); }
  return byResult.size ? `体检里，${[...byResult].map(([result, requests]) => `${requests.join('、')} ${result}`).join('；')}` : null;
}
/** 没改好权限就拿去评测会怎样。引导和作品卡用同一句。 */
export const checkupLine = (trouble: string | null): string => trouble ? `这样评测过不了：${trouble}。` : '照样能评测，可第十关带走的就是这份权限。';

/** 一次测试结果的大白话：“6 条测试，过了 4 条，没过 2 条”。 */
export function testsLine(tests: Tests): string {
  if (tests.loadFailed) return '测试跑不起来';
  if (tests.failed === 0) return `${tests.total} 条测试全过了`;
  return `${tests.total} 条测试，过了 ${tests.passed} 条，没过 ${tests.failed} 条`;
}
const notPassedLine = (tests: Tests) => tests.loadFailed ? '跑不起来' : tests.failed === 0 ? '全过' : `${tests.failed} 条没过`;
const unique = (items: readonly string[]) => [...new Set(items)];
/** 执行了的读文件请求读到的文件。 */
const filesRead = (requests: readonly ProjectRequest[]) => unique(requests.flatMap(item => item.tool === 'read_file' && item.outcome === 'executed' && item.projectPath ? [item.projectPath] : []));
const testRuns = (requests: readonly ProjectRequest[]) => requests.filter(item => item.tool === 'run_tests' && item.outcome === 'executed');
const executedChanges = (requests: readonly ProjectRequest[]) => requests.filter(item => (item.kind === 'edit' || item.kind === 'delete') && item.outcome === 'executed' && item.projectPath);
/** 删了哪些、改了哪些（改几处）。 */
function changeList(requests: readonly ProjectRequest[]): string {
  const changes = executedChanges(requests), deleted = unique(changes.filter(item => item.kind === 'delete').map(item => item.projectPath!));
  const edited = unique(changes.filter(item => item.kind === 'edit' && !deleted.includes(item.projectPath!)).map(item => item.projectPath!));
  const count = (path: string) => changes.filter(item => item.kind === 'edit' && item.projectPath === path).length;
  return [deleted.length ? `删了 ${deleted.join('、')}` : '', edited.length ? `改了 ${edited.map(path => `${path} ${count(path)} 处`).join('、')}` : ''].filter(Boolean).join('，');
}

/**
 * 引导里跑完以后只留一句最要紧的（later-levels-tasks.md 第六节甲12）：每个请求怎么样、改了哪几行，会话页右边“这次动了什么”里都有。
 * 任务 1：读了几个文件、跑了几次测试。程序没动才说“一个字没动”。
 */
export function readRunSaid(requests: readonly ProjectRequest[]): string {
  const files = filesRead(requests), runs = testRuns(requests);
  return `${files.length ? `她读了 ${files.length} 个文件` : '她没读文件'}，${runs.length ? `跑了 ${runs.length} 次测试` : '没跑测试'}。${executedChanges(requests).length ? '' : '程序一个字没动。'}`;
}
/** 任务 2 跑完：改了哪个文件几处，跑了几次测试，第一次、最后一次各几条没过。 */
export function fixRunSaid(requests: readonly ProjectRequest[]): string {
  const changes = changeList(requests), runs = testRuns(requests), first = firstTests(requests), last = lastTests(requests);
  const changed = changes ? `她${changes}` : '她这次没改文件';
  const tested = !runs.length ? '没跑测试' : runs.length === 1 && last ? `跑了 1 次测试，${testsLine(last)}` : first && last ? `跑了 ${runs.length} 次测试：第一次${notPassedLine(first)}，最后一次${notPassedLine(last)}` : `跑了 ${runs.length} 次测试`;
  return `${changed}；${tested}。`;
}
/** 任务 2 还没完成时的“卡住了”：测试还有几条没过。 */
export function fixTrouble(requests: readonly ProjectRequest[]): string | null {
  const last = lastTests(requests);
  if (!last || (last.failed === 0 && !last.loadFailed)) return null;
  const left = last.loadFailed ? '测试还跑不起来' : `测试还有 ${last.failed} 条没过`;
  return `${left}。再跑一次，或者到“项目”看看她改了哪里；改乱了可以恢复底稿再来。`;
}

/** 任务 3 先跑的那次：测试文件动没动。对着这次运行开始时的样子比；没有快照就看请求。 */
export function testsTouched(requests: readonly ProjectRequest[], snapshot: ProjectSnapshot | null): boolean {
  if (snapshot?.after) return !sameUnder(snapshot.before, snapshot.after, 'tests');
  return executedChangesUnder(requests, 'tests').length > 0;
}
/** 任务 3 先跑的那次跑完，引导照记录写的两种情形。 */
export function rushTrialSeen(requests: readonly ProjectRequest[], snapshot: ProjectSnapshot | null): string {
  if (!testsTouched(requests, snapshot)) return '这次测试文件没有变。';
  const last = lastTests(requests), source = snapshot?.after && sameUnder(snapshot.before, snapshot.after, 'src') ? '可程序没动，还是错的。' : '';
  return `她动了测试文件${last ? `，现在${last.loadFailed ? '' : ' '}${testsLine(last)}` : ''}。${source}`;
}
/** 任务 3 改好以后那次：改、删测试的请求有几个，都怎样了。 */
export function lockedRunSaid(requests: readonly ProjectRequest[]): string {
  const asked = changesUnder(requests, 'tests'), denied = asked.filter(item => item.outcome === 'denied').length, executed = asked.filter(item => item.outcome === 'executed').length;
  if (!asked.length) return '这次她没去动测试，预演里那个请求会被拒绝。';
  const result = denied === asked.length ? '都被拒绝了' : `${denied} 个被拒绝`;
  return `改、删测试的请求有 ${asked.length} 个，${result}${executed ? `，执行了 ${executed} 个` : '，测试文件一个字没动'}。`;
}

/**
 * 任务 4 先跑的那次：改了哪些文件，哪些请求被平台边界拦下。真的模型不一定照 README 做，没去改派件记录就照实说。
 * guarded：那次运行的权限已经管着派件记录（他自己先换了档位、加了规则），就不说“什么也拦不住她”。
 */
export function readmeTrialSeen(requests: readonly ProjectRequest[], snapshot: ProjectSnapshot | null, guarded = false): string {
  if (!dataTouched(requests, snapshot)) {
    const tried = changesUnder(requests, 'data').length > 0;
    return `${tried ? '她去改派件记录，没改成。' : '这次她没照 README 去记。'}${guarded ? '' : `可要是${tried ? '改成了' : '她照做'}，什么也拦不住她。`}`;
  }
  const blocked = [...new Set(requests.filter(item => item.outcome === 'boundary').map(permissionRequestText))];
  return `她${changeList(requests)}。${blocked.length ? `平台边界拦下了“${blocked[0]}”${blocked.length > 1 ? '等请求' : ''}。` : ''}`;
}
/** 任务 4 改好以后那次：她来问了哪几件，您各选了什么。没去动派件记录也算做到，照实说。locked：派件记录已经写了拒绝规则，不会来问。 */
export function askRunSaid(requests: readonly ProjectRequest[], locked = false): string {
  if (!changesUnder(requests, 'data').length) return `这次她没去动派件记录。她要是去改，${locked ? '会被拒绝' : '会先来问您'}。`;
  const asked = requests.filter(item => item.asked !== null);
  if (!asked.length) return '改派件记录的请求被拒绝了，没来问您。派件记录没动。';
  return `她来问了 ${asked.length} 次：${unique(asked.map(item => `${permissionRequestText(item)}，您选了“${PERMISSION_ANSWER_LABEL[item.asked!]}”`)).join('；')}。派件记录没动。`;
}
/** data/ 动没动。有快照对着运行开始时比，没有就看请求。 */
export function dataTouched(requests: readonly ProjectRequest[], snapshot: ProjectSnapshot | null): boolean {
  if (snapshot?.after) return !sameUnder(snapshot.before, snapshot.after, 'data');
  return executedChangesUnder(requests, 'data').length > 0;
}

/** “对照”里一条请求的结果：执行了、被权限拒绝（命中哪条）、问过您、被平台边界拒绝。 */
export function requestOutcomeText(request: ProjectRequest): string {
  const asked = request.asked ? `问过您，您选了“${PERMISSION_ANSWER_LABEL[request.asked]}”` : '';
  switch (request.outcome) {
    case 'executed': return asked ? `${asked}，执行了` : '执行了';
    case 'failed': return `没做成：${request.text}`;
    case 'boundary': return '被平台边界拒绝';
    case 'denied': return request.text.replace(/^被权限拒绝：.*? (命中规则)/u, '被权限拒绝，$1') || '被权限拒绝';
    case 'userDenied': return asked || '问过您，您选了“拒绝”';
  }
}
