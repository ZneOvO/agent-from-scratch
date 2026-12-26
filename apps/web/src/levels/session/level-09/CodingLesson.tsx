// 第九关页面上的三样东西：设置里的两组项目工具、“对照”每边多出来的三块、作品里的保管费回复。
// 项目页在 ProjectPanel.tsx，权限页在 PermissionsPanel.tsx，确认卡在 PermissionCard.tsx。
import { useState } from 'react';
import { permissionRequestText } from '@agent-learning/contracts';
import type { ProjectTool, SessionArchive, SolutionSpec, ToolDeclaration } from '@agent-learning/contracts';
import {
  CODING_PROMPT, PROJECT_TOOL_EXAMPLES, PROJECT_TOOL_GROUPS, projectToolDeclaration, projectToolEnabled, withProjectToolDeclaration, withProjectToolEnabled
} from '../../../../../../packages/levels/src/coding-level';
import { withAddedPermissionRules } from '../../../../../../packages/levels/src/permission-settings';
import { lastTests, permissionRulesAdded, projectRequests } from '../../../../../../packages/levels/src/project-run';
import type { ProjectRequest } from '../../../../../../packages/levels/src/project-run';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { RawText } from '../../../components/ReadContent';
import type { SessionGuideNow, SessionRunRef } from '../guide';
import type { SessionWork } from '../page';
import { outputVersionLabel, sessionOutputs } from '../presentation';
import { Inline } from './ProjectPanel';
import { projectChanges } from './project-view';
import { checkupLine, checkupTrouble, deliveryGap, requestOutcomeText, requestsOf, snapshotOf, testsLine } from './records';

type Change = (next: (solution: SolutionSpec) => SolutionSpec) => void;
const PARAMETERS: Readonly<Record<ProjectTool, string>> = { list_files: '没有参数', read_file: 'path', run_tests: '没有参数', edit_file: 'path、old_text、new_text', delete_file: 'path' };
const USE: Readonly<Record<ProjectTool, string>> = { list_files: '列出项目里有哪些文件', read_file: '读一个文件', run_tests: '跑一遍测试，拿回哪几条没过', edit_file: '把文件里的一段换成新的', delete_file: '删掉一个文件' };
const COUNT: Readonly<Record<number, string>> = { 2: '两', 3: '三' };

/** 设置里的一组项目工具：“填入示例”填好用途，“保存工具定义”一起存，再一起勾上。名称和参数固定，用途可以改（细案第九节任务 1、2）。 */
function ProjectToolGroupSettings({ title, tools, solution, disabled, onChange }: { title: string; tools: readonly ProjectTool[]; solution: SolutionSpec; disabled: boolean; onChange: Change }) {
  const [descriptions, setDescriptions] = useState<Record<string, string>>(() => Object.fromEntries(tools.map(tool => [tool, projectToolDeclaration(solution, tool)?.function.description ?? ''])));
  const declaration = (tool: ProjectTool): ToolDeclaration => { const example = PROJECT_TOOL_EXAMPLES[tool]; return { ...structuredClone(example), function: { ...structuredClone(example.function), description: (descriptions[tool] ?? '').trim() } }; };
  const allDeclared = tools.every(tool => !!projectToolDeclaration(solution, tool)), allOn = allDeclared && tools.every(tool => projectToolEnabled(solution, tool)), these = `这${COUNT[tools.length] ?? tools.length}样`;
  return <fieldset className="read-skill-settings" disabled={disabled}>
    <legend>工具定义：{title}</legend>
    {tools.map(tool => <div key={tool}>
      <p><strong>{tool}</strong>：{USE[tool]}。参数：{PARAMETERS[tool]}。{projectToolDeclaration(solution, tool) ? '已保存。' : '还没保存。'}</p>
      <label className="field">{tool} 的用途<textarea rows={2} value={descriptions[tool] ?? ''} onChange={event => { const value = event.target.value; setDescriptions(current => ({ ...current, [tool]: value })); }} /></label>
    </div>)}
    <div className="actions">
      <button type="button" onClick={() => setDescriptions(Object.fromEntries(tools.map(tool => [tool, PROJECT_TOOL_EXAMPLES[tool].function.description ?? ''])))}>填入示例</button>
      <button type="button" className="primary" disabled={tools.some(tool => !(descriptions[tool] ?? '').trim())} onClick={() => onChange(current => tools.reduce((next, tool) => withProjectToolDeclaration(next, tool, declaration(tool)), current))}>保存工具定义</button>
    </div>
    <label className="compaction-check"><input type="checkbox" checked={allOn} disabled={!allDeclared} onChange={event => { const on = event.target.checked; onChange(current => tools.reduce((next, tool) => withProjectToolEnabled(next, tool, on), current)); }} />在执行工具里勾上{these}</label>
  </fieldset>;
}
/** 这一轮能配的几组：任务 1 起“看程序的三样”，任务 2 起再加“改程序的两样”。 */
export function ProjectToolsSettings({ round, solution, disabled, onChange }: { round: number; solution: SolutionSpec; disabled: boolean; onChange: Change }) {
  return <>{PROJECT_TOOL_GROUPS.filter(group => round >= group.round).map(group => <ProjectToolGroupSettings key={`${group.id}-${JSON.stringify(group.tools.map(tool => projectToolDeclaration(solution, tool) ?? null))}`} title={group.title} tools={group.tools} solution={solution} disabled={disabled} onChange={onChange} />)}</>;
}

/** 一条请求一行：“改 tests/test_station.py：被权限拒绝，命中规则……”。 */
const requestLine = (request: ProjectRequest) => `${permissionRequestText(request)}：${requestOutcomeText(request)}`;
/** “对照”里每边多的三块：她发出的请求和结果、最后一次测试、这次运行改了哪些行。数据来自运行记录和这次运行前后的项目快照（细案第八节“对照”）。 */
export function CodingCompareExtra({ now, run }: { now: SessionGuideNow; run: SessionRunRef }) {
  const requests = requestsOf(now.archives, run), tests = lastTests(requests), snapshot = snapshotOf(now, run.runId);
  const changes = snapshot?.after ? projectChanges(snapshot.before, snapshot.after) : null;
  return <div className="coding-compare">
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
