// 第十一关的交付页：评测说明（开始前看）；三份题一份一行，点开是那份每次尝试的上午、下午两次运行和判定八条；中途可以停。
// 一轮怎么跑由调用的地方接（packages/evaluation 的 runAnniversaryRound），这里只显示记录、发出开始和停的请求。细案第八节“交付页”。
import type { AnniversaryRound, AnniversarySet, AnniversarySetId, AnniversaryVerdict, RoundAttempt } from '@agent-learning/contracts';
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
  /** 开始按钮下面多说的一句（演示里说成绩记为 test）。 */
  note?: string;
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

function Row({ row, set }: { row: SetRow; set: AnniversarySet }) {
  return <details className="delivery-row" data-status={row.status} open={row.status === 'running' || row.status === 'retrying' || undefined}>
    <summary><strong>{row.station}</strong><span className="delivery-status">{row.label}</span>{row.modelCalls > 0 && <small>叫了 {row.modelCalls} 次模型</small>}</summary>
    {row.revealed ? <dl className="delivery-set">{revealedSet(set).map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.text}</dd></div>)}</dl> : <p className="delivery-note">{HIDDEN_SET_NOTE}</p>}
    {row.attempts.length === 0 ? <p className="delivery-note">{row.status === 'waiting' ? '还没跑。' : '正在跑上午、下午两次，跑完在这里判 8 条。'}</p> : row.attempts.map((attempt, index) => <Attempt key={attempt.attemptId} attempt={attempt} index={index} />)}
  </details>;
}

export function AnniversaryDelivery({ round, sets, blocked, onStart, onStop, note }: AnniversaryDeliveryProps) {
  const rows = setRows(round, sets), running = round?.status === 'running';
  return <section className="anniversary-delivery" aria-label="交付">
    <details className="delivery-rules" data-look="rules" open={!round || undefined}>
      <summary>评测说明（开始前看）</summary>
      <ul>{deliveryRules(rows.map(row => row.station)).map(line => <li key={line}>{line}</li>)}</ul>
    </details>
    <div className="delivery-actions">
      {running ? <button className="danger" onClick={onStop}>停下评测</button> : <button className="primary" disabled={blocked !== null} onClick={onStart}>{round ? '重新评测' : '开始评测'}</button>}
      <small>{running ? '停了这一轮作废，不出结果，方案解锁。' : blocked ?? START_NOTE}</small>
    </div>
    {note && <p className="delivery-note">{note}</p>}
    <p className="delivery-summary" role="status" data-conclusion={round?.conclusion ?? round?.status ?? 'none'}>{roundSummary(round, sets)}</p>
    {running && <p className="delivery-note">评测时接线页、帮手页、权限页只能看不能改。</p>}
    <div className="delivery-rows">{rows.map(row => <Row key={row.setId} row={row} set={sets[row.setId]} />)}</div>
  </section>;
}
