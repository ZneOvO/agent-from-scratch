import { useMemo } from 'react';
import { parseParcelsFaq } from '../../../../../../packages/levels/src/parcels-faq';
import { RawText } from '../../../components/ReadContent';
import { outputVersionLabel } from '../presentation';
import type { SessionWork } from '../page';
import type { NoticeCard } from '../page/chat-items';

/** 一问一答。作品页和对话里都用它。格式不对就什么都不画。 */
export function FaqBody({ raw }: { raw: string }) {
  const items = useMemo(() => { const faq = parseParcelsFaq(raw); return faq.ok && Array.isArray(faq.value.items) ? faq.value.items : []; }, [raw]);
  return <ol>{items.map((item, index) => <li key={index}><strong>{String(item?.question ?? '')}</strong><p>{String(item?.answer ?? '')}</p><small>依据：{String(item?.basis ?? '')}（{String(item?.source ?? '')}）</small></li>)}</ol>;
}
export function faqTitle(raw: string): string | null { const faq = parseParcelsFaq(raw); return faq.ok && typeof faq.value.title === 'string' ? faq.value.title : null; }

/** 告示一条一条：先写结论，再解释，再举例。第七关任务 2 那份，交的时候不用它，只在对话里看。 */
export function readNoticeCard(raw: string): NoticeCard | null {
  let value: unknown; try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object' || (value as { kind?: unknown }).kind !== 'notice') return null;
  const { title, items } = value as { title?: unknown; items?: unknown }, text = (item: unknown) => typeof item === 'string' ? item : '';
  if (typeof title !== 'string' || !Array.isArray(items)) return null;
  const rows = items.map(item => { const { point, explain, example, source } = (item ?? {}) as Record<string, unknown>; return { point: text(point), explain: text(explain), example: text(example), source: text(source) }; });
  return rows.length && rows.every(row => row.point) ? { title, items: rows } : null;
}

/** 模型写的问答，排成一问一答。格式不对就只给原文，并说清楚。 */
export function FaqView({ value, preferred = false }: { value: SessionWork; preferred?: boolean }) {
  const faq = useMemo(() => parseParcelsFaq(value.raw), [value.raw]);
  return <article className={`session-artifact${preferred ? ' preferred-artifact' : ''}`} data-run-id={value.runId}>
    <h3>{faq.ok && typeof faq.value.title === 'string' ? faq.value.title : '这份问答的格式不对'}</h3>
    {preferred && <strong className="artifact-badge">默认拿去评测的版本</strong>}<p>{outputVersionLabel(value)}</p>
    {faq.ok ? <>
      {faq.value.kind !== 'faq' && <p>交出来的种类是 {String(faq.value.kind)}，不是问答。</p>}
      <FaqBody raw={value.raw} />
    </> : <ul>{faq.diagnostics.map((item, index) => <li key={index}>{item.message}</li>)}</ul>}
    <details><summary>模型写的原文</summary><RawText wrap text={value.raw} label="问答原文" /></details>
  </article>;
}
