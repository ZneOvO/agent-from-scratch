import { useMemo } from 'react';
import { parseRainNotice } from '../../../../../../packages/levels/src/rain-notice';
import { RawText } from '../../../components/ReadContent';
import { outputVersionLabel } from '../presentation';
import type { SessionWork } from '../page';

/** 公告本身。作品页和对话里都用它。格式不对就什么都不画。 */
export function NoticeBody({ raw }: { raw: string }) {
  const notice = useMemo(() => parseRainNotice(raw), [raw]);
  return notice.ok && <>
    <p>写给：{notice.value.audience}</p>
    <ol>{notice.value.timeline.map((item, index) => <li key={index}><strong>{item.time}</strong> {item.event}<small>（{item.source}）</small></li>)}</ol>
    <p>最先断开：{notice.value.firstBrokenLine}。全部恢复：{notice.value.allRecoveredAt}。补偿：每人 {notice.value.compensationDays} 天免费寄信。</p>
    <p>{notice.value.signature}</p>
  </>;
}
export function noticeTitle(raw: string): string | null { const notice = parseRainNotice(raw); return notice.ok ? notice.value.title : null; }

/** 模型写的公告，排成贴出来的样子。格式不对就只给原文，并说清楚。 */
export function NoticeView({ value, preferred = false }: { value: SessionWork; preferred?: boolean }) {
  const notice = useMemo(() => parseRainNotice(value.raw), [value.raw]);
  return <article className={`session-artifact${preferred ? ' preferred-artifact' : ''}`} data-run-id={value.runId}>
    <h3>{notice.ok ? notice.value.title : '这份公告的格式不对'}</h3>
    {preferred && <strong className="artifact-badge">默认拿去评测的版本</strong>}<p>{outputVersionLabel(value)}</p>
    {notice.ok ? <NoticeBody raw={value.raw} /> : <ul>{notice.diagnostics.map((item, index) => <li key={index}>{item.message}</li>)}</ul>}
    <details><summary>模型写的原文</summary><RawText wrap text={value.raw} label="公告原文" /></details>
  </article>;
}
