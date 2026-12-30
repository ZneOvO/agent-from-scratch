import { useState } from 'react';
import { LOOP_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { isPrivateDetailField, safeDetailValue } from './run-detail-model';
import { useShowDevInfo } from '../../ui/dev-info';

/** 第四关的信开头带着查阅要求和资料卡格式，别处都收在信下面。这里数的是整封，要说清，不然和看到的信对不上。 */
function lengthOf(text: string): string {
  const format = Object.values(LOOP_LETTERS).flatMap(letter => 'format' in letter ? [letter.format] : []).find(format => text.startsWith(format)), count = (value: string) => value.length.toLocaleString();
  return `共 ${count(text)} 个字${format ? `：前面 ${count(format)} 个字是查阅要求和资料卡格式，客人自己写的在后面` : ''}`;
}
/** External values are text only. Large values are mounted on demand, never truncated. */
export function StructuredValue({ value, label = '内容', expanded = false }: { value: unknown; label?: string; expanded?: boolean }) {
  const [open, setOpen] = useState(expanded);
  const devInfo = useShowDevInfo();
  // Do not walk/serialize a collapsed tree. Every rendered level filters private keys.
  const clean = value;
  if (typeof clean === 'string') {
    if (clean.length <= 360) return <pre className="detail-text">{clean || '（空文本）'}</pre>;
    return <div className="detail-long"><p>{lengthOf(clean)}</p><button onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '收起' : '展开全文'}</button>{open && <pre className="detail-text">{clean}</pre>}</div>;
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
