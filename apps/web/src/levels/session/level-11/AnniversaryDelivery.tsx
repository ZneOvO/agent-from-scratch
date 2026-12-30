// 第十一关的交付页：评测说明（开始前看）；三份题一份一行，点开是那份每次尝试的上午、下午两次运行和判定八条；中途可以停。
// 一轮怎么跑由调用的地方接（packages/evaluation 的 runAnniversaryRound），这里只显示记录、发出开始和停的请求。细案第八节“交付页”。
import { useEffect, useRef, useState } from 'react';
import type { AnniversaryRound, AnniversarySet, AnniversarySetId, AnniversaryVerdict, RoundAttempt } from '@agent-learning/contracts';
import { bringIntoView } from '../../../ui/Coach';
import { motionReduced } from '../../../ui/motion';
import type { AskLine } from '../help-asks';
import { attemptRuns, attemptTitle, checkRows, deliveryRules, HIDDEN_SET_NOTE, revealedSet, roundSummary, runLine, setRows, START_NOTE } from './delivery-view';
import type { SetRow } from './delivery-view';
import './delivery.css';

export interface AnniversaryDeliveryProps {
  /** 最近一轮评测；没评测过是 null。 */
  round: AnniversaryRound | null;
  /** 五份题，取三份交付题的站名、站长和跑完以后显示的题目。 */
  sets: Readonly<Record<AnniversarySetId, AnniversarySet>>;
  /** 现在能不能开始：方案检查没过、没接上模型时不能，blocked 写为什么。 */
  blocked: string | null;
  onStart: () => void;
  onStop: () => void;
  /** 有结果的一份，点开看过它的记录。轮到引导那一步才记得上，所以看过以后每次画都说一遍。 */
  onRead?: () => void;
  /** 演示里“帮我做这一步”说一声：点开第一份有结果的。 */
  recordAsks?: AskLine<void>;
  /** 跑着的那份已经叫了几次模型：还没记进 round，只加在“已经叫了几次”那个数上。 */
  unrecorded?: number;
  /** 演示使用预设回复，正式评测的用量估计只供参考。 */
  demo?: boolean;
}

/** 判定八条，一条一行，带编号：页面上别处说的“第 3、6 条”就是这里的 3 和 6。交付页、“看判定”、回放共用。 */
export function VerdictChecks({ verdict }: { verdict: AnniversaryVerdict }) {
  return <ol className="delivery-checks" aria-label="判定八条">{checkRows(verdict).map(check => <li key={check.id} value={check.id} data-ok={check.ok}>
    <span className="delivery-check-mark" aria-label={check.ok ? '绿' : '红'}>{check.ok ? '✓' : '✗'}</span> {check.title}{check.reason && <p>{check.reason}</p>}
  </li>)}</ol>;
}

function Attempt({ attempt, index }: { attempt: RoundAttempt; index: number }) {
  return <div className="delivery-attempt" data-status={attempt.status === 'judged' ? attempt.verdict.success ? 'success' : 'failure' : 'incomplete'}>
    <h5>{attemptTitle(attempt, index)}</h5>
    <ul className="delivery-runs">{attemptRuns(attempt).map(run => <li key={run.runId}>{runLine(run)}</li>)}</ul>
    {attempt.status === 'judged' && <VerdictChecks verdict={attempt.verdict} />}
  </div>;
}

function Row({ row, set, onOpen }: { row: SetRow; set: AnniversarySet; onOpen: () => void }) {
  return <details className="delivery-row" data-status={row.status} open={row.status === 'running' || row.status === 'retrying' || undefined} onToggle={event => { if (event.currentTarget.open) onOpen(); }}>
    <summary><strong>{row.station}</strong><span className="delivery-status">{row.label}</span>{row.modelCalls > 0 && <small>叫了 {row.modelCalls} 次模型</small>}</summary>
    {row.revealed ? <dl className="delivery-set">{revealedSet(set).map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.text}</dd></div>)}</dl> : <p className="delivery-note">{HIDDEN_SET_NOTE}</p>}
    {row.attempts.length === 0 ? <p className="delivery-note">{row.status === 'waiting' ? '还没跑。' : '正在跑上午、下午两次，跑完在这里判 8 条。'}</p> : row.attempts.map((attempt, index) => <Attempt key={attempt.attemptId} attempt={attempt} index={index} />)}
  </details>;
}

export function AnniversaryDelivery({ round, sets, blocked, onStart, onStop, onRead, recordAsks, unrecorded, demo = false }: AnniversaryDeliveryProps) {
  const rows = setRows(round, sets), running = round?.status === 'running';
  // 看过记录的是哪一轮。在跑的那份是页面自己展开的，还没有结果，不算。
  const [read, setRead] = useState<string | null>(null), readNow = !!round && read === round.roundId;
  useEffect(() => { if (readNow) onRead?.(); });
  // 替他点开：真的展开那一行，展开了走下面的 onOpen，和自己点开的一样算看过。别的几行不动。
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => recordAsks?.listen(() => {
    const row = list.current?.querySelector<HTMLDetailsElement>('.delivery-row[data-status="success"], .delivery-row[data-status="failure"]');
    if (row) { row.open = true; bringIntoView(row, !motionReduced()); }
  }), [recordAsks]);
  return <section className="anniversary-delivery" aria-label="交付">
    <details className="delivery-rules" data-look="rules" open={!round || undefined}>
      <summary>评测说明（开始前看）</summary>
      <ul>{deliveryRules(rows.map(row => row.station), demo).map(line => <li key={line}>{line}</li>)}</ul>
    </details>
    <div className="delivery-actions">
      {running ? <button className="danger" onClick={onStop}>停下评测</button> : <button className="primary" disabled={blocked !== null} onClick={onStart}>{round ? '重新评测' : '开始评测'}</button>}
      <small>{running ? '停了这一轮作废，不出结果，方案解锁。' : blocked ?? (demo ? '演示用预设回复，不消耗您的模型额度。' : START_NOTE)}</small>
    </div>
    {demo && <p className="delivery-note">演示也按 8 条判。通过后点“毕业”看演示作品卡，不记入正式成绩。</p>}
    <p className="delivery-summary" role="status" data-conclusion={round?.conclusion ?? round?.status ?? 'none'}>{roundSummary(round, sets, unrecorded)}</p>
    {running && <p className="delivery-note">评测时接线页、帮手页、权限页只能看不能改。</p>}
    <div ref={list} className="delivery-rows">{rows.map(row => <Row key={row.setId} row={row} set={sets[row.setId]} onOpen={() => { if (round && (row.status === 'success' || row.status === 'failure')) setRead(round.roundId); }} />)}</div>
  </section>;
}
