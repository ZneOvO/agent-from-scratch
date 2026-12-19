// 第十关会话页上帮手那几块：时间线（她一行、每个帮手一行）、次数条、各人工作台、派活单和交回、运行中帮手在干什么。细案第八节“会话页”。
// 只读存档，不调用模型。算法在 helper-runs.ts。
import { useMemo, useState } from 'react';
import { HELPER_STATUS_LABEL } from '@agent-learning/contracts';
import type { DelegateArguments, DisplayEvent, RunReport, SessionArchive } from '@agent-learning/contracts';
import { RawText } from '../../../components/ReadContent';
import { CapturedRequest, LazyDetails } from '../parts';
import { delegateReturn, delegateSlip, helperReports, helperRequestContent, helperRequests, liveHelpers, runBudget, runLimits, runTimeline, runWorkbench } from './helper-runs';
import type { DelegateReturn, RunTimeline, TimelineRow } from './helper-runs';
import './helpers.css';

const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} 秒`;
const percent = (value: number, total: number) => `${Math.min(100, Math.max(0, (value / total) * 100))}%`;
const thousands = (value: number) => value.toLocaleString('en-US');

/** 她消息里的派活请求，显示成一张派活单。 */
export function DelegateSlipView({ slip }: { slip: DelegateArguments }) {
  return <div className="delegate-slip" role="group" aria-label={`派活单：给「${slip.helper}」`}>
    <p className="delegate-slip-head"><strong>派活单</strong> · 给「{slip.helper}」</p>
    <RawText text={slip.task} label="派活单原文" />
    {slip.memories.length > 0 && <p className="delegate-slip-note">带上的记忆：{slip.memories.join('、')}</p>}
  </div>;
}
/** 她收到的工具结果是帮手交回的：办完 / 没办成和原因。 */
export function DelegateReturnView({ value }: { value: DelegateReturn }) {
  return <div className="delegate-return" data-done={value.done} role="group" aria-label={`「${value.helper}」交回：${value.done ? '办完' : '没办成'}`}>
    <p className="delegate-slip-head"><strong>「{value.helper}」交回 · {value.done ? '办完' : '没办成'}</strong>{value.used && <span className="delegate-slip-note"> · 用了 {value.used.calls} 次电话、{value.used.tools} 次工具</span>}</p>
    {value.done ? <RawText text={value.text} label="交回原文" /> : <p>原因：{value.text}</p>}
    {!value.done && value.did.length > 0 && <p className="delegate-slip-note">做过：{value.did.join('；')}</p>}
    {value.done && value.merge !== null && <p className="delegate-slip-note">改了：{value.changed.length ? value.changed.join('、') : '没改文件'} · 合并：{value.merge}</p>}
    {!value.done && value.changed.length > 0 && <p className="delegate-slip-note">在副本里改过：{value.changed.join('、')}（副本丢掉了，没合并）</p>}
  </div>;
}
/** 会话里的一个工具请求：派活显示成派活单，别的照旧一行。 */
export function ToolRequestLine({ name, args, fallback }: { name: string; args: string; fallback: string }) {
  const slip = delegateSlip(name, args);
  return slip ? <DelegateSlipView slip={slip} /> : <p className="detail-tool-request">请求工具 {name}：{fallback}</p>;
}
/** 会话里的一条工具结果：帮手交回的读出来显示，读不出来返回 null，照旧显示原文。 */
export function delegateReturnOf(role: string, content: unknown): DelegateReturn | null {
  return role === 'tool' && typeof content === 'string' ? delegateReturn(content) : null;
}

/** 运行中：每个帮手现在在干什么。 */
export function LiveHelpers({ events }: { events: readonly DisplayEvent[] }) {
  const helpers = useMemo(() => liveHelpers(events), [events]);
  if (!helpers.length) return null;
  return <ul className="helper-live" aria-label="帮手现在在干什么">{helpers.map(run => <li key={run.agentId} data-status={run.status}>帮手「{run.helper}」{HELPER_STATUS_LABEL[run.status]} · 用了 {run.usedModelCalls} / {run.maxModelCalls} 次电话、{run.usedToolCalls} 次工具{run.reason ? ` · ${run.reason}` : ''}</li>)}</ul>;
}

function Timeline({ timeline, open, onOpen }: { timeline: RunTimeline; open: string | null; onOpen(id: string | null): void }) {
  return <section aria-label="时间线">
    <h4>时间线</h4>
    <p className="helper-legend"><span data-kind="model" />打电话<span data-kind="tool" />用工具<span data-kind="queued" />排队<span className="helper-cross">✕</span>被停下<span className="helper-legend-total">一共 {seconds(timeline.total)}</span></p>
    <ol className="helper-timeline">{timeline.rows.map((row, index) => <TimelineLine key={row.id} row={row} index={index} total={timeline.total} open={open === row.id} onOpen={() => onOpen(open === row.id ? null : row.id)} />)}</ol>
  </section>;
}
function TimelineLine({ row, index, total, open, onOpen }: { row: TimelineRow; index: number; total: number; open: boolean; onOpen(): void }) {
  const label = row.run ? `${open ? '收起' : '看'}${row.name}的消息` : null;
  return <li className="helper-timeline-row" data-person={index}>
    <span className="helper-timeline-name">{row.run ? <button type="button" aria-expanded={open} aria-label={label!} onClick={onOpen}>{row.name}</button> : <strong>{row.name}</strong>}{row.statusLabel && <small> · {row.statusLabel}</small>}</span>
    <span className="helper-timeline-track" aria-label={`${row.name}：${row.bars.length ? row.bars.map(bar => bar.label).join('、') : '没有调用'}`}>
      {row.bars.map((bar, at) => <i key={at} data-kind={bar.kind} title={`${bar.label} · ${seconds(bar.start)}–${seconds(bar.end)}`} style={{ left: percent(bar.start, total), width: `max(3px, ${percent(bar.end - bar.start, total)})` }} />)}
      {row.stopped && <b className="helper-cross" style={{ left: percent(row.end, total) }} aria-label="被停下">✕</b>}
    </span>
  </li>;
}

/** 点了时间线上帮手那一行：它的派活单、交回的话、每次打电话发出去的消息。 */
function HelperMessages({ archive, row }: { archive: SessionArchive; row: TimelineRow }) {
  const run = row.run!, requests = helperRequests(archive, run.agentId), returned = run.result ? delegateReturn(run.result) : null;
  return <section className="helper-messages" aria-label={`${row.name}的消息`}>
    <h4>{row.name}的消息</h4>
    <p className="delegate-slip-note">帮手的消息一开始只有工牌、派活单和带上的记忆，看不到她和站长的对话。</p>
    <DelegateSlipView slip={{ helper: run.helper, task: run.task, memories: run.memories }} />
    {requests.map((item, index) => <LazyDetails key={item.envelope.payload.envelopeId} title={`第 ${index + 1} 次打电话`}>{() => <CapturedRequest content={helperRequestContent(item)} callId={item.envelope.payload.callId ?? item.envelope.payload.envelopeId} />}</LazyDetails>)}
    {!requests.length && <p>这个帮手还没打过电话。</p>}
    {returned ? <DelegateReturnView value={returned} /> : <p>{run.reason ? `${HELPER_STATUS_LABEL[run.status]}：${run.reason}` : HELPER_STATUS_LABEL[run.status]}</p>}
  </section>;
}

function Budget({ archive, runId, report }: { archive: SessionArchive; runId: string; report: Parameters<typeof runBudget>[0] }) {
  const budget = useMemo(() => runBudget(report, runLimits(archive, runId)), [archive, report, runId]);
  const total = Math.max(budget.limit ?? 0, budget.usedModelCalls, 1);
  return <section aria-label="次数条">
    <h4>次数条</h4>
    <div className="helper-budget" role="img" aria-label={`一共 ${budget.limit ?? '?'} 次电话，用了 ${budget.usedModelCalls} 次`}>
      {budget.segments.map((segment, index) => segment.modelCalls > 0 && <i key={segment.id} data-person={index} style={{ width: percent(segment.modelCalls, total) }} title={`${segment.name}：${segment.modelCalls} 次`} />)}
      {budget.limit !== null && budget.limit >= budget.reserved && <span className="helper-budget-reserved" style={{ width: percent(budget.reserved, total) }}>留给她</span>}
    </div>
    <ul className="helper-budget-legend">{budget.segments.map((segment, index) => <li key={segment.id} data-person={index}><i />{segment.name}：{segment.modelCalls} 次电话、{segment.toolCalls} 次工具</li>)}</ul>
    <p className="delegate-slip-note">{budget.limit === null ? '' : `这趟一共最多 ${budget.limit} 次电话${budget.toolLimit === null ? '' : `、${budget.toolLimit} 次工具`}，她和帮手都从这里扣。`}最后 {budget.reserved} 次电话留给她收尾，帮手用不了。</p>
  </section>;
}

function Workbench({ archive, report }: { archive: SessionArchive; report: Parameters<typeof runBudget>[0] }) {
  const rows = useMemo(() => runWorkbench(archive, report, runLimits(archive, report.runId)?.contextWindowTokens ?? null), [archive, report]);
  return <section aria-label="各人工作台">
    <h4>各人工作台</h4>
    <table className="helper-workbench"><thead><tr><th>谁</th><th>一次电话最多带了</th><th>窗口</th></tr></thead><tbody>{rows.map((row, index) => <tr key={row.id} data-person={index}><th scope="row">{row.name}</th><td>{row.maxInputTokens === null ? '没记下' : `${thousands(row.maxInputTokens)} token`}{row.maxInputTokens !== null && row.windowTokens && <span className="helper-meter"><i style={{ width: percent(row.maxInputTokens, row.windowTokens) }} /></span>}</td><td>{row.windowTokens === null ? '—' : `${thousands(row.windowTokens)} token`}</td></tr>)}</tbody></table>
    <p className="delegate-slip-note">每个帮手的工作台单独算，放不下就停，交回“没办成：工作台放不下”。</p>
  </section>;
}

/** 一趟运行的帮手：时间线（点帮手那行看它的消息）、次数条、各人工作台。会话页和“对照”都用它；没派帮手的那趟没有时间线。 */
export function HelperRunDetail({ archive, report }: { archive: SessionArchive; report: RunReport }) {
  const [open, setOpen] = useState<string | null>(null);
  const timeline = useMemo(() => runTimeline(report), [report]);
  const row = timeline?.rows.find(item => item.id === open && item.run);
  return <>
    {timeline && <Timeline timeline={timeline} open={row ? row.id : null} onOpen={setOpen} />}
    {row && <HelperMessages archive={archive} row={row} />}
    <Budget archive={archive} runId={report.runId} report={report} />
    <Workbench archive={archive} report={report} />
  </>;
}

/** 会话页上“帮手”那一块：选一趟派过帮手的运行，看时间线、次数条和工作台。 */
export function HelperRuns({ archive }: { archive: SessionArchive }) {
  const reports = useMemo(() => helperReports(archive), [archive]);
  const [picked, setPicked] = useState<string | null>(null);
  const report = reports.find(item => item.runId === picked) ?? reports[0];
  if (!report) return null;
  return <section className="helper-runs session-detail" aria-label="帮手">
    <div className="helper-runs-head"><h3>帮手</h3>{reports.length > 1 && <label>看哪一趟<select aria-label="看哪一趟运行的帮手" value={report.runId} onChange={event => setPicked(event.target.value)}>{reports.map((item, index) => <option key={item.runId} value={item.runId}>{index === 0 ? '最近一趟' : `往前第 ${index} 趟`} · {item.helpers!.map(run => run.helper).join('、')}</option>)}</select></label>}</div>
    <HelperRunDetail key={report.runId} archive={archive} report={report} />
  </section>;
}
