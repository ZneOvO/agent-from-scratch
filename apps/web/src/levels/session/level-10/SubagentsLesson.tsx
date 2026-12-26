// 第十关页面上的三样东西：“派发子代理”这个工具怎么加进来、“对照”每边多出来的几块、作品里的分头修程序。
// 最后一段 SubagentsSettings 是老接线页的工具设置，只有第十一关还在用，换新画布时删掉。
// 帮手页在 HelpersPanel.tsx，会话页的时间线和次数条在 HelperRuns.tsx，项目页的“副本和合并”在 CopiesView.tsx。
import { useState } from 'react';
import { DELEGATE_DECLARATION, DELEGATE_DESCRIPTION, DELEGATE_TOOL, helpersText } from '@agent-learning/contracts';
import type { FlowSpec, HelperRun, NodeSpec, SessionArchive, SolutionSpec, ToolDeclaration } from '@agent-learning/contracts';
import { projectRequests, testsAfterMerges } from '../../../../../../packages/levels/src/project-run';
import type { ProjectRequest } from '../../../../../../packages/levels/src/project-run';
import { delegateToolEnabled, rosterPlacement, withDelegateTool } from '../../../../../../packages/levels/src/roster-settings';
import { SUBAGENTS_PROMPT } from '../../../../../../packages/levels/src/subagents-level';
import { YEAR_END_MATERIALS, YEAR_END_SLUGS } from '../../../../../../packages/levels/src/year-end';
import { RawText } from '../../../components/ReadContent';
import type { SessionGuideNow, SessionRunRef } from '../guide';
import type { SessionWork } from '../page';
import type { OfferedTool, ToolOffer } from '../ToolOffers';
import { outputVersionLabel, sessionOutputs } from '../presentation';
import { CodingCompareExtra, ProjectToolsSettings } from '../level-09/CodingLesson';
import { archiveOf, testsLine } from '../level-09/records';
import { copyRuns } from './copy-view';
import { CopyRowView } from './CopiesView';
import { HelperRunDetail } from './HelperRuns';
import { helperRowNames } from './helper-runs';
import { reportOf, usedBooksLetter } from './records';
import '../level-09/project-panel.css';
import './helpers.css';

type Change = (next: (solution: SolutionSpec) => SolutionSpec) => void;

// ---- “派发子代理”的定义 ----

const toolList = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const isDelegate = (item: unknown) => !!item && typeof item === 'object' && (Reflect.get(item, 'function') as { name?: unknown } | undefined)?.name === DELEGATE_TOOL;
/** 放工具定义的地方：有“工具定义”组件就是它；老写法的方案把工具写在调用模型的配置里（和 roster-settings 里的一样）。 */
function holders(flow: FlowSpec): NodeSpec[] {
  const define = flow.nodes.filter(item => item.kind === 'tools.define');
  return define.length ? define : flow.nodes.filter(item => item.kind === 'llm.call' && toolList(item.config.tools).length > 0);
}
/** 方案里写好的“派发子代理”定义。还没写是 null。 */
export function delegateDeclaration(solution: SolutionSpec): ToolDeclaration | null {
  return (holders(solution.agents[0]!.flow).flatMap(holder => toolList(holder.config.tools)).find(isDelegate) as ToolDeclaration | undefined) ?? null;
}
/** 写好“派发子代理”的定义：名称和参数固定，用途照学习者写的。已经勾上的，执行工具里那份跟着换。 */
export function withDelegateDeclaration(source: SolutionSpec, description: string): SolutionSpec {
  const declaration = { ...structuredClone(DELEGATE_DECLARATION), function: { ...structuredClone(DELEGATE_DECLARATION.function), description } } as ToolDeclaration;
  const next = structuredClone(source);
  for (const holder of holders(next.agents[0]!.flow)) holder.config.tools = [...toolList(holder.config.tools).filter(item => !isDelegate(item)), structuredClone(declaration)] as NodeSpec['config'][string];
  return delegateToolEnabled(source) ? withDelegateTool(next, true) : next;
}
/** 勾上、取消“派发子代理”。取消时定义还留着，下次勾上不用再写。 */
export function withDelegateOn(source: SolutionSpec, on: boolean): SolutionSpec {
  if (on) return withDelegateTool(source, true);
  const written = delegateDeclaration(source), off = withDelegateTool(source, false);
  return written ? withDelegateDeclaration(off, written.function.description ?? '') : off;
}

/** 运行时接在“派发子代理”用途后面的名单（contracts 的 delegateDescription）。只能看，跟着帮手卡变。 */
const helperList = (solution: SolutionSpec) => ({ title: '发给模型时，后面自动接上', text: helpersText(rosterPlacement(solution).roster.helpers) || '还没有帮手。先到“帮手”页写一张帮手卡。' });
/** 点一下加进来：工具定义和执行工具一起。加进来以后用途还能改。 */
const delegateTool: OfferedTool = {
  name: DELEGATE_TOOL, example: DELEGATE_DECLARATION as ToolDeclaration, read: delegateDeclaration, extra: helperList,
  ready: solution => !!delegateDeclaration(solution) && delegateToolEnabled(solution),
  put: (solution, value) => value ? withDelegateOn(withDelegateDeclaration(solution, value.function.description ?? ''), true) : withDelegateTool(solution, false),
};
export const DELEGATE_OFFERS: readonly ToolOffer[] = [{ id: 'delegate', how: 'add', from: 1, title: '派发子代理：delegate', about: '她用它把一件活交给一个帮手。有哪些帮手，会自动写在它的说明后面。', tools: [delegateTool] }];

/** 老接线页的“工具定义：派发子代理”：“填入示例”填好用途，“保存工具定义”存下，再勾上。 */
function DelegateSettings({ solution, disabled, onChange }: { solution: SolutionSpec; disabled: boolean; onChange: Change }) {
  const written = delegateDeclaration(solution), on = !!written && delegateToolEnabled(solution);
  const [description, setDescription] = useState(written?.function.description ?? '');
  return <fieldset className="read-skill-settings" disabled={disabled}>
    <legend>工具定义：派发子代理</legend>
    <p><strong>{DELEGATE_TOOL}</strong>：把一件活交给一个帮手。有哪些帮手，会自动写在说明后面。参数：helper（交给谁）、task（派活单）、memories（带上哪几条记忆，最多 2 条）。{written ? '已保存。' : '还没保存。'}</p>
    <label className="field">{DELEGATE_TOOL} 的用途<textarea rows={3} value={description} onChange={event => setDescription(event.target.value)} /></label>
    <div className="actions">
      <button type="button" onClick={() => setDescription(DELEGATE_DESCRIPTION)}>填入示例</button>
      <button type="button" className="primary" disabled={!description.trim()} onClick={() => onChange(current => withDelegateDeclaration(current, description.trim()))}>保存工具定义</button>
    </div>
    <label className="compaction-check"><input type="checkbox" checked={on} disabled={!written} onChange={event => { const value = event.target.checked; onChange(current => withDelegateOn(current, value)); }} />在执行工具里勾上“派发子代理”</label>
  </fieldset>;
}
/** 老接线页的工具设置：两组项目工具，再加“派发子代理”。 */
export function SubagentsSettings({ solution, disabled, onChange }: { round: number; solution: SolutionSpec; disabled: boolean; onChange: Change }) {
  return <>
    <ProjectToolsSettings round={5} solution={solution} disabled={disabled} onChange={onChange} />
    <DelegateSettings key={JSON.stringify(delegateDeclaration(solution))} solution={solution} disabled={disabled} onChange={onChange} />
  </>;
}

// ---- 对照 ----

/** 平台的答案：每本提得最多的三件事和次数（细案第五节）。不判分，只给站长自己对。 */
function AnswerTable() {
  return <table className="helper-workbench" aria-label="平台的答案表">
    <thead><tr><th scope="col">哪本</th><th scope="col">提得最多的三件事</th></tr></thead>
    <tbody>{YEAR_END_SLUGS.map(slug => { const material = YEAR_END_MATERIALS[slug]; return <tr key={slug}><th scope="row">{material.line}</th><td>{material.topics.map(item => `${item.label} ${item.count} 次`).join('；')}</td></tr>; })}</tbody>
  </table>;
}
/**
 * “对照”里每边多的几块（细案第八节“对照”）：时间线、次数条、各人的消息（点帮手那行看它的）；
 * 读书的那几次放平台的答案表和她的汇总；改程序的那几次放副本和合并，和第九关那三块（她的请求、最后一次测试、改了哪些行）。
 */
export function SubagentsCompareExtra({ now, run }: { now: SessionGuideNow; run: SessionRunRef }) {
  const archive = archiveOf(now.archives, run), report = reportOf(now.archives, run);
  if (!archive || !report) return <p>这次运行的记录找不到了。</p>;
  const helpers = report.helpers ?? [], copies = copyRuns([report])[0]?.rows ?? [], books = usedBooksLetter(archive, run.runId);
  const reply = sessionOutputs(archive).find(output => output.runId === run.runId)?.raw ?? null;
  const coding = copies.length > 0 || projectRequests(archive, run.runId).length > 0;
  return <div className="subagents-compare helper-runs">
    {!helpers.length && <p>这次她没派帮手，都是自己做的。</p>}
    <HelperRunDetail archive={archive} report={report} />
    {books && <>
      <h4>平台的答案和她的汇总</h4>
      <AnswerTable />
      {reply ? <RawText text={reply} label="她的汇总" className="her-reply" /> : <p>这次她没写完汇总。</p>}
    </>}
    {copies.length > 0 && <><h4>副本和合并</h4>{copies.map(row => <CopyRowView key={row.agentId} row={row} />)}</>}
    {coding && <CodingCompareExtra now={now} run={run} />}
  </div>;
}

// ---- 作品 ----

/** 交付用的作品：用刘师傅的便条要来的回复，带着这次她发的请求和派出去的帮手。 */
export interface SubagentsWork extends SessionWork { readonly requests: readonly ProjectRequest[]; readonly helpers: readonly HelperRun[]; readonly afterMerges: ReturnType<typeof testsAfterMerges> }
const usedInput = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text);
export function readSubagentsWorks(archive: SessionArchive): SubagentsWork[] {
  return sessionOutputs(archive).filter(output => usedInput(archive, output.runId, SUBAGENTS_PROMPT)).map(output => ({
    ...output, role: 'split-fix', requests: projectRequests(archive, output.runId), helpers: output.report.helpers ?? [], afterMerges: testsAfterMerges(archive, output.runId),
  }));
}
const mergeLabel = (run: HelperRun) => !run.copy ? '没拿副本' : run.copy.merge === 'merged' ? `合进来了（${run.copy.changes.map(change => change.path).join('、') || '没改文件'}）` : run.copy.merge === 'conflict' ? '合不上，一处也没合' : run.copy.merge === 'none' ? '副本没改' : '副本丢掉了，没合';
/** 她的回复、派出去的帮手各合进来没有、合并以后她跑的测试。程序改得对不对，到评测时再用原来的测试跑一遍。 */
export function SubagentsWorkView({ value, preferred = false }: { value: SessionWork; preferred?: boolean }) {
  const work = 'helpers' in value ? value as SubagentsWork : null, helpers = work?.helpers ?? [], names = helperRowNames(helpers), after = work?.afterMerges ?? null;
  return <article className={`session-artifact${preferred ? ' preferred-artifact' : ''}`} data-run-id={value.runId}>
    <h3>分头修程序</h3>
    {preferred && <strong className="artifact-badge">默认拿去评测的版本</strong>}<p>{outputVersionLabel(value)}</p>
    <RawText text={value.raw} label="她的回复" className="her-reply" />
    {helpers.length ? <ul aria-label="派出去的帮手">{helpers.map((run, index) => <li key={run.agentId}>帮手{names[index]}：{run.status === 'done' ? '办完' : run.status === 'failed' ? `没办成${run.reason ? `，${run.reason}` : ''}` : run.status === 'stopped' ? '被停下' : '没交回'} · {mergeLabel(run)}</li>)}</ul> : <p>这次她没派帮手。</p>}
    <p>{!after ? '没有帮手的改动合进来。' : after.tests ? `她在最后一次合并以后跑了测试：${testsLine(after.tests)}。` : '她在最后一次合并以后没跑测试。'}评测时会用交付底稿里原来的测试再跑一遍。</p>
  </article>;
}
