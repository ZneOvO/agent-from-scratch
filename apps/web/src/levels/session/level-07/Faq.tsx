import { useMemo } from 'react';
import { parseParcelsFaq } from '../../../../../../packages/levels/src/parcels-faq';
import { RawText } from '../../../components/ReadContent';
import { outputVersionLabel } from '../presentation';
import type { SessionWork } from '../page';

/** 模型写的问答，排成一问一答。格式不对就只给原文，并说清楚。 */
export function FaqView({ value, preferred = false }: { value: SessionWork; preferred?: boolean }) {
  const faq = useMemo(() => parseParcelsFaq(value.raw), [value.raw]), items = faq.ok && Array.isArray(faq.value.items) ? faq.value.items : [];
  return <article className={`session-artifact${preferred ? ' preferred-artifact' : ''}`} data-run-id={value.runId}>
    <h3>{faq.ok && typeof faq.value.title === 'string' ? faq.value.title : '这份问答的格式不对'}</h3>
    {preferred && <strong className="artifact-badge">默认拿去评测的版本</strong>}<p>{outputVersionLabel(value)}</p>
    {faq.ok ? <>
      {faq.value.kind !== 'faq' && <p>交出来的种类是 {String(faq.value.kind)}，不是问答。</p>}
      <ol>{items.map((item, index) => <li key={index}><strong>{String(item?.question ?? '')}</strong><p>{String(item?.answer ?? '')}</p><small>依据：{String(item?.basis ?? '')}（{String(item?.source ?? '')}）</small></li>)}</ol>
    </> : <ul>{faq.diagnostics.map((item, index) => <li key={index}>{item.message}</li>)}</ul>}
    <details><summary>模型写的原文</summary><RawText text={value.raw} label="问答原文" /></details>
  </article>;
}
