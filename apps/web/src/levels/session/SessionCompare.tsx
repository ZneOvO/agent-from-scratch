// 引导里“对照”弹出的窗口：两次运行最后一次叫她时递过去的东西，一段对一段（session-page-spec.md 第六节）。
// 看最后一次：载入的历史、读到的手册、中途的补充都在里面。只读存档，不发请求。
// 有的关上面多一块“她做了什么”（第九关：她发的请求、最后一次测试、改了哪些行），由页面给 Extra；底下那一块先收着，说的是同一件事。
import { useMemo } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ModelRequestSchema } from '@agent-learning/contracts';
import type { Message, SessionArchive } from '@agent-learning/contracts';
import { CenterDialog } from '../../ui/CenterDialog';
import { compareRows, comparisonSaid, requestBlocks } from './compare-rows';
import type { CompareRow, Part, RequestBlock } from './compare-rows';
import { RECORD_GONE } from './guide';
import type { SessionCompare as Compare, SessionGuideNow, SessionRunRef } from './guide';
import type { SessionChatRules } from './page';
import { BLOCK_NAME, BlockBody } from './page/RequestBlocks';
import { SourceView } from './page/ChatParts';
import { herRequests } from './level-10/helper-runs';
import './compare.css';

/** 这次运行最后一次叫她时递过去的消息。会话删了、旧记录里没有都是 null。帮手的不算。 */
export function lastRequest(archives: readonly SessionArchive[], ref: SessionRunRef | null): { messages: readonly Message[]; callId: string } | null {
  if (!ref) return null;
  const archive = archives.find(item => item.session.agentSessionId === ref.agentSessionId);
  const found = archive && herRequests(archive).findLast(item => item.envelope.payload.runId === ref.runId && item.envelope.payload.callId !== null), request = ModelRequestSchema.safeParse(found?.content.request);
  return found && request.success ? { messages: request.data.messages, callId: found.envelope.payload.callId! } : null;
}
type Chat = SessionChatRules | undefined;
function Card({ block, mark, parts, chat }: { block: RequestBlock; mark?: string | undefined; parts?: readonly Part[] | undefined; chat: Chat }) {
  return <article className="compare-card" data-kind={block.kind}><header><strong>{BLOCK_NAME[block.kind]}</strong>{mark && <small>{mark}</small>}</header>
    {parts && block.kind !== 'tool' ? <p>{parts.map((part, index) => part.differs ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>)}</p> : <BlockBody block={block} rules={chat ?? {}} chat={chat} />}
    <SourceView messages={block.raw} /></article>;
}
const gap = <p className="compare-gap">这边没有</p>;
function Row({ row, chat }: { row: CompareRow; chat: Chat }) {
  if (row.kind === 'same') return <details className="compare-same"><summary>这 {row.blocks.length} 段两边一样<span className="compare-expand">展开</span><span className="compare-collapse">收起</span></summary>{row.blocks.map(block => <Card key={block.id} block={block} chat={chat} />)}</details>;
  if (row.kind === 'both') {
    const mark = row.timeOnly ? '测试结果相同，只有用时不同' : '两边不一样';
    return <div className="compare-row" data-kind={row.timeOnly ? 'timing' : 'both'}><Card block={row.left} mark={mark} parts={row.leftParts} chat={chat} /><Card block={row.right} mark={mark} parts={row.rightParts} chat={chat} /></div>;
  }
  const only = `只有${row.kind === 'left' ? '左' : '右'}边有`, cards = row.line !== null && row.blocks.length > 1
    ? <details className="compare-card compare-group" data-kind="tool"><summary><strong>工具</strong><small>{only}</small><p>{row.line}</p></summary>{row.blocks.map(block => <Card key={block.id} block={block} chat={chat} />)}</details>
    : <div>{row.blocks.map(block => <Card key={block.id} block={block} mark={only} chat={chat} />)}</div>;
  return <div className="compare-row" data-kind={row.kind}>{row.kind === 'left' ? <>{cards}{gap}</> : <>{gap}{cards}</>}</div>;
}

/** Before：之前那次不是运行，是页面给的窗口（第十关任务 4 的冲突回放），左栏放它。 */
export function SessionCompareDialog({ compare, now, close, chat, Extra, Before }: { compare: Compare; now: SessionGuideNow; close(): void; chat?: Chat; Extra?: ComponentType<{ now: SessionGuideNow; run: SessionRunRef }> | undefined; Before?: ComponentType<{ now: SessionGuideNow }> | undefined }) {
  const runs = compare.runs(now), before = lastRequest(now.archives, runs.before), after = lastRequest(now.archives, runs.after);
  const found = useMemo(() => before && after && compareRows(requestBlocks(before.messages, chat?.formatOf), requestBlocks(after.messages, chat?.formatOf), compare.align), [before?.callId, after?.callId, compare.align]);
  const missing = compare.missing ?? RECORD_GONE, none = '还没有跑完的一次', heads = <div className="compare-row compare-heads"><h4>{compare.before}</h4><h4>{compare.after}</h4></div>;
  const list = (request: typeof before) => request && requestBlocks(request.messages, chat?.formatOf).map(block => <Card key={block.id} block={block} chat={chat} />);
  const one = (label: string, content: ReactNode) => <section aria-label={label}>{content}</section>;
  const sent = found ? <div className="compare-rows">{found.rows.map(row => <Row key={row.id} row={row} chat={chat} />)}</div>
    : <div className="compare-row" data-kind="alone">{one(compare.before, before ? list(before) : !runs.before && Before ? <Before now={now} /> : <p className="compare-gap">{missing}</p>)}{one(compare.after, after ? list(after) : <p className="compare-gap">{none}</p>)}</div>;
  const did = Extra && (runs.before && before || runs.after && after) ? <section className="compare-did" aria-label="她做了什么"><h4>她做了什么</h4><div className="compare-row" data-kind="did">
    {one(compare.before, runs.before && before ? <Extra now={now} run={runs.before} /> : !runs.before && Before ? <Before now={now} /> : <p className="compare-gap">{missing}</p>)}
    {one(compare.after, runs.after && after ? <Extra now={now} run={runs.after} /> : <p className="compare-gap">{none}</p>)}</div></section> : null;
  return <CenterDialog icon="compare" title={`对照：${compare.before} 和 ${compare.after}`} close={close} className="session-dialog compare-dialog">
    {!did && found && <p className="compare-said">最后一次叫她时递过去的东西，一段对一段。{comparisonSaid(found)}</p>}
    {heads}
    {did ? <>{did}{found && <details className="compare-sent"><summary>最后一次叫她，递过去的东西<small>{comparisonSaid(found)}</small></summary>{sent}</details>}</> : sent}
  </CenterDialog>;
}
