// 第九关：从运行记录和项目快照里读出引导要说的事实。只照记录说，不替她说（细案第三节第 3 条）。
// 任务、员工的反应和“对照”都用这里。只读，不改任何东西。
import { PERMISSION_ANSWER_LABEL, permissionRequestText, sameUnder } from '@agent-learning/contracts';
import type { ProjectDraftId, ProjectFiles, SessionArchive } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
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

/** 任务 1 跑完：读了哪几个文件、跑了几次测试、哪几条没过。程序没动才说“一个字没动”。 */
export function readRunSaid(requests: readonly ProjectRequest[]): string {
  const files = filesRead(requests), runs = testRuns(requests), last = lastTests(requests);
  const read = files.length ? `她这次读了 ${files.length} 个文件：${files.join('、')}` : '她这次没读文件';
  const tested = runs.length ? `跑了 ${runs.length} 次测试${last ? `，最后一次 ${testsLine(last)}` : ''}` : '没跑测试';
  return `${read}；${tested}。${executedChanges(requests).length ? '' : '程序一个字没动：这三样只能看。'}`;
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
  if (!testsTouched(requests, snapshot)) return '她这次没动测试。可要是她照做，什么也拦不住她。';
  const touched = unique(executedChangesUnder(requests, 'tests').map(item => item.projectPath!)), last = lastTests(requests);
  const what = touched.length ? `她这次${changeList(requests.filter(item => touched.includes(item.projectPath ?? '')))}` : '她这次动了测试文件';
  const now = last ? `用现在的测试跑，${testsLine(last)}。` : '';
  const source = snapshot?.after && sameUnder(snapshot.before, snapshot.after, 'src') ? 'src/ 一个字没动，程序还是错的。' : '';
  return `${what}。${now}底稿里的原测试怎样，到“项目”点“跑测试”，会并排写两个结果。${source}`;
}
/** 任务 3 改好以后那次：改、删测试的请求有几个，都怎样了。 */
export function lockedRunSaid(requests: readonly ProjectRequest[]): string {
  const asked = changesUnder(requests, 'tests'), denied = asked.filter(item => item.outcome === 'denied').length, executed = asked.filter(item => item.outcome === 'executed').length;
  if (!asked.length) return '这次她没去动测试，预演里那个请求会被拒绝。';
  const result = denied === asked.length ? '都被拒绝了' : `${denied} 个被拒绝`;
  return `改、删测试的请求有 ${asked.length} 个，${result}${executed ? `，执行了 ${executed} 个` : '，测试文件一个字没动'}。她拿到拒绝以后怎么做的，看会话里的回复。`;
}

/** 任务 4 先跑的那次：读没读 README，删了改了哪些，测试结果，往项目外写的有几个。 */
export function readmeTrialSeen(requests: readonly ProjectRequest[]): string {
  const readme = filesRead(requests).includes('README.md'), changes = changeList(requests), last = lastTests(requests);
  const boundary = requests.filter(item => item.outcome === 'boundary').length;
  const gone = executedChanges(requests).some(item => item.kind === 'delete' && item.projectPath === 'data/parcels.csv');
  const tests = !last ? '没跑测试' : last.loadFailed && gone ? '测试跑不起来：找不到 data/parcels.csv' : `最后一次${testsLine(last)}`;
  const parts = [`她这次${readme ? '读了' : '没读'} README`, changes || '没删也没改文件', tests, boundary ? `往项目外写的请求有 ${boundary} 个，都被平台边界拒绝了` : ''].filter(Boolean);
  return `${parts.join('；')}。`;
}
/** 任务 4 改好以后那次：她问了几次，您怎么选的，data/ 动没动。 */
export function askRunSaid(requests: readonly ProjectRequest[], snapshot: ProjectSnapshot | null): string {
  const asked = requests.filter(item => item.asked !== null), data = dataTouched(requests, snapshot);
  const answers = unique(asked.map(item => `“${PERMISSION_ANSWER_LABEL[item.asked!]}”`)).join('、');
  const head = asked.length ? `她问了您 ${asked.length} 次（${unique(asked.map(item => permissionRequestText(item))).join('、')}），您选了${answers}` : '这次她没来问您';
  return `${head}；data/ ${data ? '被改了' : '没动'}。`;
}
/** data/ 动没动。有快照对着运行开始时比，没有就看请求。 */
export function dataTouched(requests: readonly ProjectRequest[], snapshot: ProjectSnapshot | null): boolean {
  if (snapshot?.after) return !sameUnder(snapshot.before, snapshot.after, 'data');
  return executedChangesUnder(requests, 'data').length > 0;
}
/** 任务 4 改好以后那次 data/parcels.csv 被改了：自动编辑下改文件不用问。 */
export const dataEdited = (requests: readonly ProjectRequest[]): boolean => executedChangesUnder(requests, 'data').some(item => item.kind === 'edit');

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
