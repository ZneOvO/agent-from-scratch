// 会话页右边的“帮手”：时间线（她一行、每个帮手一行）、次数条、各人的上下文、运行中帮手在干什么。点帮手的名字，打开它的消息。
// 只读存档，不调用模型。算法在 helper-runs.ts。
import { useMemo, useState } from 'react';
import { HELPER_STATUS_LABEL } from '@agent-learning/contracts';
import type { DelegateArguments, DisplayEvent, RunReport, SessionArchive } from '@agent-learning/contracts';
import { capturedRequestMessages } from '../presentation';
import { MarkdownText } from '../../../components/ModelReply';
import { RawText } from '../../../components/ReadContent';
import { CenterDialog } from '../../../ui/CenterDialog';
import { BlockList } from '../page/RequestBlocks';
import { LazyDetails } from '../parts';
import { delegateReturn, helperReports, helperRequestContent, helperRequests, liveHelpers, runBudget, runLimits, runTimeline, runWorkbench } from './helper-runs';
import type { DelegateReturn, RunTimeline, TimelineRow } from './helper-runs';
import './helpers.css';

const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} 秒`;
const percent = (value: number, total: number) => `${Math.min(100, Math.max(0, (value / total) * 100))}%`;
const thousands = (value: number) => value.toLocaleString('en-US');

/** 她消息里的派活请求，显示成一张派活单。 */
export function DelegateSlipView({ slip }: { slip: DelegateArguments }) {
  return <div className="delegate-slip" role="group" aria-label={`派活单：给「${slip.helper}」`}>
    <p className="delegate-slip-head"><strong>派活单</strong> · 给「{slip.helper}」</p>
    <RawText wrap text={slip.task} label="派活单原文" />
    {slip.memories.length > 0 && <p className="delegate-slip-note">带上的记忆：{slip.memories.join('、')}</p>}
  </div>;
}
/** 她收到的工具结果是帮手交回的：办完 / 没办成和原因。 */
export function DelegateReturnView({ value }: { value: DelegateReturn }) {
  return <div className="delegate-return" data-done={value.done} role="group" aria-label={`「${value.helper}」${value.done ? '已交回' : '交回：没办成'}`}>
    <p className="delegate-slip-head"><strong>「{value.helper}」{value.done ? '已交回' : '交回 · 没办成'}</strong>{value.used && <span className="delegate-slip-note"> · 叫模型 {value.used.calls} 次、请求用工具 {value.used.tools} 次</span>}</p>
    {value.done ? <div className="delegate-return-text"><MarkdownText text={value.text} /></div> : <p>原因：{value.text}</p>}
    {!value.done && value.did.length > 0 && <p className="delegate-slip-note">做过：{value.did.join('；')}</p>}
    {value.done && value.merge !== null && <p className="delegate-slip-note">改了：{value.changed.length ? value.changed.join('、') : '没改文件'} · 合并：{value.merge}</p>}
    {!value.done && value.changed.length > 0 && <p className="delegate-slip-note">在副本里改过：{value.changed.join('、')}（副本丢掉了，没合并）</p>}
  </div>;
}
/** 运行中：每个帮手现在在干什么。 */
export function LiveHelpers({ events }: { events: readonly DisplayEvent[] }) {
  const helpers = useMemo(() => liveHelpers(events), [events]);
  if (!helpers.length) return null;
  return <ul className="helper-live" aria-label="帮手现在在干什么">{helpers.map(run => <li key={run.agentId} data-status={run.status}>帮手「{run.helper}」{HELPER_STATUS_LABEL[run.status]} · 叫模型 {run.usedModelCalls}{run.maxModelCalls === null ? '' : ` / ${run.maxModelCalls}`} 次、请求用工具 {run.usedToolCalls} 次{run.reason ? ` · ${run.reason}` : ''}</li>)}</ul>;
}

/** longest：和别的一次并排看时，两边最长的那次多久。横线照它的比例画，短的就短；不写就撑满。 */
function Timeline({ timeline, longest = timeline.total, onOpen }: { timeline: RunTimeline; longest?: number | undefined; onOpen(id: string): void }) {
  return <section aria-label="时间线" data-look="timeline">
    <h4>时间线</h4>
    <p className="helper-legend"><span data-kind="model" />叫模型<span data-kind="tool" />用工具<span data-kind="queued" />排队{timeline.waited > 0 && <><span data-kind="asked" />等您点头</>}<span className="helper-cross">✕</span>被停下<span className="helper-legend-total">一共 {seconds(timeline.ran)}{timeline.waited > 0 && `，等您点头的 ${seconds(timeline.waited)}不算`}</span></p>
    <ol className="helper-timeline">{timeline.rows.map((row, index) => <TimelineLine key={row.id} row={row} index={index} timeline={timeline} length={percent(timeline.total, Math.max(longest, timeline.total))} onOpen={() => onOpen(row.id)} />)}</ol>
  </section>;
}
function TimelineLine({ row, index, timeline, length, onOpen }: { row: TimelineRow; index: number; timeline: RunTimeline; length: string; onOpen(): void }) {
  const { total } = timeline, when = ({ kind, start, end }: TimelineRow['bars'][number]) => kind === 'asked' ? `${seconds(end - start)}，不算进运行时长` : timeline.waited ? seconds(end - start) : `${seconds(start)}–${seconds(end)}`;
  return <li className="helper-timeline-row" data-person={index}>
    <span className="helper-timeline-name">{row.run ? <button type="button" className="text-button" aria-label={`看${row.name}的消息`} onClick={onOpen}>{row.name}</button> : <strong>{row.name}</strong>}{row.statusLabel && <small>{row.statusLabel}</small>}</span>
    <span className="helper-timeline-track" style={{ width: length }} aria-label={`${row.name}：${row.bars.length ? row.bars.map(bar => bar.label).join('、') : '没有调用'}`}>
      {row.bars.map((bar, at) => <i key={at} data-kind={bar.kind} title={`${bar.label} · ${when(bar)}`} style={{ left: percent(bar.start, total), width: `max(3px, ${percent(bar.end - bar.start, total)})` }} />)}
      {row.stopped && <b className="helper-cross" style={{ left: percent(row.end, total) }} aria-label="被停下">✕</b>}
    </span>
  </li>;
}

/** 点了时间线上帮手那一行：它的派活单、交回的话、每次叫模型递过去的消息。 */
function HelperMessages({ archive, row }: { archive: SessionArchive; row: TimelineRow }) {
  const run = row.run!, requests = helperRequests(archive, run.agentId), returned = run.result ? delegateReturn(run.result) : null;
  const calls = Math.max(run.usedModelCalls, returned?.used?.calls ?? 0);
  return <section className="helper-messages" aria-label={`${row.name}的消息`}>
    <p className="delegate-slip-note">帮手的消息一开始只有工牌、派活单和带上的记忆，看不到她和站长的对话。</p>
    <DelegateSlipView slip={{ helper: run.helper, task: run.task, memories: run.memories }} />
    {requests.map((item, index) => { const messages = capturedRequestMessages(helperRequestContent(item)); return <LazyDetails key={item.envelope.payload.envelopeId} title={`第 ${index + 1} 次叫它，递过去的东西`}>{() => messages ? <BlockList messages={messages} rules={{}} label={`第 ${index + 1} 次递给${row.name}的`} /> : <p>这一次递过去的东西读不出来了。</p>}</LazyDetails>; })}
    {!requests.length && <p>{calls ? `叫了 ${calls} 次模型。每次递给它的消息没有留下明细。` : '这次没有模型调用记录。'}</p>}
    {returned ? <DelegateReturnView value={returned} /> : <p>{run.reason ? `${row.statusLabel}：${run.reason}` : row.statusLabel}</p>}
  </section>;
}

function Budget({ archive, runId, report }: { archive: SessionArchive; runId: string; report: Parameters<typeof runBudget>[0] }) {
  const budget = useMemo(() => runBudget(report, runLimits(archive, runId)), [archive, report, runId]);
  const total = Math.max(budget.limit ?? 0, budget.usedModelCalls, 1);
  return <section aria-label="次数条">
    <h4>次数条</h4>
    <div className="helper-budget" role="img" aria-label={`一共能叫模型 ${budget.limit ?? '?'} 次，用了 ${budget.usedModelCalls} 次`}>
      {budget.segments.map((segment, index) => segment.modelCalls > 0 && <i key={segment.id} data-person={index} style={{ width: percent(segment.modelCalls, total) }} title={`${segment.name}：${segment.modelCalls} 次`} />)}
      {budget.limit !== null && budget.limit >= budget.reserved && <span className="helper-budget-reserved" style={{ width: percent(budget.reserved, total) }} title={`留给她：${budget.reserved} 次`} />}
    </div>
    <ul className="helper-budget-legend">{budget.segments.map((segment, index) => <li key={segment.id} data-person={index}><i />{segment.name}：叫模型 {segment.modelCalls} 次、请求用工具 {segment.toolCalls} 次</li>)}<li data-reserved><i />留给她：最后 {budget.reserved} 次</li></ul>
    <p className="delegate-slip-note">{budget.limit === null ? '' : `这次运行一共最多叫模型 ${budget.limit} 次${budget.toolLimit === null ? '' : `、请求用工具 ${budget.toolLimit} 次`}，她和帮手都从这里扣。`}工具请求被拦下也算一次，时间线只画实际调用。最后 {budget.reserved} 次模型调用留给她收尾。</p>
  </section>;
}

function Workbench({ archive, report }: { archive: SessionArchive; report: Parameters<typeof runBudget>[0] }) {
  const rows = useMemo(() => runWorkbench(archive, report, runLimits(archive, report.runId)?.contextWindowTokens ?? null), [archive, report]);
  return <section aria-label="各人的上下文">
    <h4>各人的上下文</h4>
    <table className="helper-workbench"><thead><tr><th>谁</th><th>一次最多递了</th><th>窗口</th></tr></thead><tbody>{rows.map((row, index) => <tr key={row.id} data-person={index}><th scope="row">{row.name}</th><td>{row.maxInputTokens === null ? '没记下' : `${thousands(row.maxInputTokens)} token${row.over ? '，放不下' : ''}`}{row.maxInputTokens !== null && row.windowTokens && <span className="helper-meter"><i style={{ width: percent(row.maxInputTokens, row.windowTokens) }} /></span>}</td><td>{row.windowTokens === null ? '—' : `${thousands(row.windowTokens)} token`}</td></tr>)}</tbody></table>
    <p className="delegate-slip-note">每个帮手的上下文单独算，放不下就停，交回“没办成：上下文放不下”。</p>
  </section>;
}

/** 一趟运行的帮手：时间线（点帮手的名字看它的消息）、次数条、各人的上下文。会话页和“对照”都用它；没派帮手的那趟没有时间线。beside 是“对照”里并排的另一次。 */
export function HelperRunDetail({ archive, report, beside }: { archive: SessionArchive; report: RunReport; beside?: RunReport | null | undefined }) {
  const [open, setOpen] = useState<string | null>(null);
  const timeline = useMemo(() => runTimeline(report), [report]), longest = useMemo(() => Math.max(timeline?.total ?? 0, beside ? runTimeline(beside)?.total ?? 0 : 0), [timeline, beside]);
  const row = timeline?.rows.find(item => item.id === open && item.run);
  return <>
    {timeline && <Timeline timeline={timeline} longest={longest} onOpen={setOpen} />}
    {row && <CenterDialog icon="message" title={`${row.name}的消息`} className="session-dialog requests-dialog" close={() => setOpen(null)}><HelperMessages archive={archive} row={row} /></CenterDialog>}
    <Budget archive={archive} runId={report.runId} report={report} />
    <Workbench archive={archive} report={report} />
  </>;
}

/** 会话页右边的“帮手”：正在跑就看每个帮手在干什么，跑完了选一次看时间线、次数条和各人的上下文。 */
export function HelperRuns({ archive, events = [] }: { archive: SessionArchive; /** 正在跑的这一次的事件。没有就空着。 */ events?: readonly DisplayEvent[] }) {
  const reports = useMemo(() => helperReports(archive), [archive]);
  const [picked, setPicked] = useState<string | null>(null);
  const report = reports.find(item => item.runId === picked) ?? reports[0], live = useMemo(() => liveHelpers(events).length > 0, [events]);
  if (live) return <section className="helper-runs" aria-label="帮手"><LiveHelpers events={events} /></section>;
  if (!report) return <p className="session-side-empty">还没派过帮手。派过以后，这里能看到谁先谁后、各用了几次。</p>;
  return <section className="helper-runs" aria-label="帮手">
    {reports.length > 1 && <label className="helper-runs-head">看哪一次<select aria-label="看哪一次运行的帮手" value={report.runId} onChange={event => setPicked(event.target.value)}>{reports.map((item, index) => <option key={item.runId} value={item.runId}>{index === 0 ? '最近一次' : `往前第 ${index} 次`} · {item.helpers!.map(run => run.helper).join('、')}</option>)}</select></label>}
    <HelperRunDetail key={report.runId} archive={archive} report={report} />
  </section>;
}
