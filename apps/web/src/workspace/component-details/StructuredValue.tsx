import { useState } from 'react';
import { isPrivateDetailField, safeDetailValue } from './run-detail-model';
import { useShowDevInfo } from '../../ui/dev-info';

/** External values are text only. Large values are mounted on demand, never truncated. */
export function StructuredValue({ value, label = '内容', expanded = false }: { value: unknown; label?: string; expanded?: boolean }) {
  const [open, setOpen] = useState(expanded);
  const devInfo = useShowDevInfo();
  // Do not walk/serialize a collapsed tree. Every rendered level filters private keys.
  const clean = value;
  if (typeof clean === 'string') {
    if (clean.length <= 360) return <pre className="detail-text">{clean || '（空文本）'}</pre>;
    return <div className="detail-long"><p>共 {clean.length.toLocaleString()} 个字</p><button onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '收起' : '展开全文'}</button>{open && <pre className="detail-text">{clean}</pre>}</div>;
  }
  if (clean === null || typeof clean !== 'object') return <pre className="detail-text">{JSON.stringify(clean)}</pre>;
  const entries = Object.entries(clean).filter(([key]) => !isPrivateDetailField(key));
  return <details className="detail-structure" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{label}{devInfo ? ` · ${Array.isArray(clean) ? `${entries.length} 项` : `${entries.length} 个字段`}` : ''}</summary>
    {open && <div>{entries.length === 0 ? <pre>{Array.isArray(clean) ? '[]' : '{}'}</pre> : entries.map(([key, child]) => <div className="detail-property" key={key}><strong>{Array.isArray(clean) ? `第 ${Number(key) + 1} 项` : key}</strong><StructuredValue value={child} label={key} /></div>)}{devInfo && <RawValue value={clean} />}</div>}
  </details>;
}
function RawValue({ value }: { value: unknown }) {
  const [open, setOpen] = useState(false);
  return <details className="detail-raw" onToggle={e => setOpen(e.currentTarget.open)}><summary>完整原始 JSON</summary>{open && <pre className="detail-text">{JSON.stringify(safeDetailValue(value), null, 2)}</pre>}</details>;
}
