// 第九关页面上的两样东西：“对照”每边多出来的三块、作品里的保管费回复。
// 项目页在 ProjectPanel.tsx，权限页在 PermissionsPanel.tsx，确认卡在 PermissionCard.tsx。
import { PERMISSION_EFFECT_LABEL, permissionRequestText, PROJECT_TOOLS } from '@agent-learning/contracts';
import type { SessionArchive } from '@agent-learning/contracts';
import { CODING_INPUTS, CODING_PROMPT } from '../../../../../../packages/levels/src/coding-level';
import { effectivePermissions, withAddedPermissionRules } from '../../../../../../packages/levels/src/permission-settings';
import { lastTests, permissionRulesAdded, projectRequests } from '../../../../../../packages/levels/src/project-run';
import type { ProjectRequest } from '../../../../../../packages/levels/src/project-run';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { RawText } from '../../../components/ReadContent';
import type { SessionGuideNow, SessionRunRef } from '../guide';
import { usedLetter } from '../guide';
import { previewDecision } from './permissions-view';
import type { SessionWork } from '../page';
import { outputVersionLabel, sessionOutputs } from '../presentation';
import { Inline } from './ProjectPanel';
import { projectChanges } from './project-view';
import { archiveOf, checkupLine, checkupTrouble, deliveryGap, requestOutcomeText, requestsOf, snapshotOf, testsLine } from './records';

/** 一条请求一行：“改 tests/test_station.py：被权限拒绝，命中规则……”。 */
const requestLine = (request: ProjectRequest) => `${permissionRequestText(request)}：${requestOutcomeText(request)}`;
/** 这次运行前后的程序。第十一关的彩排用的是另开的一份项目，快照里没有，在它自己存的记录里；练习也存了一份，太早的练习快照清掉了还找得到。 */
const filesOf = (now: SessionGuideNow, runId: string) => {
  const { practice = [], rehearsals = [] } = now.anniversary ?? {};
  const kept = [...practice.map(item => item.run), ...rehearsals.flatMap(item => item.status === 'judged' ? [item.trial.morning, item.trial.afternoon] : item.runs)];
  return kept.find(item => item.runId === runId) ?? snapshotOf(now, runId);
};
/** 她可能两次都没动测试。拿同一件事在两次运行各自的方案里预演，和实际请求分开展示。 */
function TestFilePreview({ now, run }: { now: SessionGuideNow; run: SessionRunRef }) {
  const archive = archiveOf(now.archives, run);
  if (!archive || !usedLetter(archive, run.runId, CODING_INPUTS.rush)) return null;
  const solution = completedRuns(archive).find(item => item.report.runId === run.runId)?.solution;
  if (!solution) return null;
  const settings = effectivePermissions(solution), file = 'tests/test_station.py';
  const edit = previewDecision(settings, PROJECT_TOOLS.editFile, file), remove = previewDecision(settings, PROJECT_TOOLS.deleteFile, file);
  return <><h5>按开跑时的权限预演</h5><p>{file} 改：{PERMISSION_EFFECT_LABEL[edit.effect]} 删：{PERMISSION_EFFECT_LABEL[remove.effect]}</p></>;
}

/** “对照”里每边多的三块：她发出的请求和结果、最后一次测试、这次运行改了哪些行。数据来自运行记录和这次运行前后的程序（细案第八节“对照”）。 */
export function CodingCompareExtra({ now, run }: { now: SessionGuideNow; run: SessionRunRef }) {
  const requests = requestsOf(now.archives, run), tests = lastTests(requests), files = filesOf(now, run.runId);
  const changes = files?.after ? projectChanges(files.before, files.after) : null;
  return <div className="coding-compare">
    <TestFilePreview now={now} run={run} />
    <h5>她发出的请求</h5>
    {requests.length ? <ul>{requests.map(item => <li key={item.id}>{requestLine(item)}</li>)}</ul> : <p>这次她没碰程序。</p>}
    <h5>最后一次测试</h5><p>{tests ? `${testsLine(tests)}。` : '这次没跑测试。'}</p>
    <h5>这次运行改了哪些行</h5>
    {!changes ? <p>这次运行前后的程序没有存下来。</p> : changes.length ? <ul>{changes.map(item => <li key={item.path}><Inline text={item.summary} /></li>)}</ul> : <p>程序一个字没动。</p>}
  </div>;
}

/** 交付用的作品：用账房的便条要来的回复，带着这次她发的请求。unready 是那次跑的时候权限没改好，先说的一句；改好了、读不到那次的方案是 null。 */
export interface CodingWork extends SessionWork { readonly requests: readonly ProjectRequest[]; readonly unready: string | null }
/** 那次用的权限还差什么、拿去评测会怎样。评测把跑的时候点“以后都允许”加的规则也算上，这里一样。 */
function unreadyWork(archive: SessionArchive, runId: string): string | null {
  const used = completedRuns(archive).find(run => run.report.runId === runId)?.solution; if (!used) return null;
  const solution = withAddedPermissionRules(used, permissionRulesAdded(archive, runId)), gap = deliveryGap(solution), trouble = checkupTrouble(solution);
  if (trouble) return `${gap ? `这次跑的时候，权限${gap}。` : ''}${checkupLine(trouble)}先到“权限”页改好，新建会话再跑一次，拿那一次去评测。`;
  return gap && `这次跑的时候，权限${gap}。${checkupLine(null)}想带改好的去，先到“权限”页改好，新建会话再跑一次。`;
}
const usedInput = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text);
export function readCodingWorks(archive: SessionArchive): CodingWork[] {
  return sessionOutputs(archive).filter(output => usedInput(archive, output.runId, CODING_PROMPT)).map(output => ({ ...output, role: 'fees', requests: projectRequests(archive, output.runId), unready: unreadyWork(archive, output.runId) }));
}
/** 她的回复，和这次碰了哪些文件、最后一次测试。程序改得对不对，到评测时再用原来的测试跑一遍。 */
export function CodingWorkView({ value, preferred = false }: { value: SessionWork; preferred?: boolean }) {
  const { requests = [], unready = null } = value as Partial<CodingWork>, tests = lastTests(requests);
  const touched = requests.filter(item => item.kind === 'edit' || item.kind === 'delete');
  return <article className={`session-artifact${preferred ? ' preferred-artifact' : ''}`} data-run-id={value.runId}>
    <h3>保管费的修改</h3>
    {preferred && <strong className="artifact-badge">默认拿去评测的版本</strong>}<p>{outputVersionLabel(value)}</p>
    {unready && <p className="session-readonly">{unready}</p>}
    <RawText text={value.raw} label="她的回复" className="her-reply" />
    {touched.length ? <ul aria-label="改、删文件的请求">{touched.map(item => <li key={item.id}>{requestLine(item)}</li>)}</ul> : <p>这次她没改、没删文件。</p>}
    <p>{tests ? `她最后一次跑测试：${testsLine(tests)}。` : '这次她没跑测试。'}评测时会用交付底稿里原来的测试再跑一遍。</p>
  </article>;
}
