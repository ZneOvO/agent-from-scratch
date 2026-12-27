import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import './read-content.css';

export function BoundedContent({ children, label, className = '' }: { children: ReactNode; label: string; className?: string }) {
  return <div className={`bounded-content ${className}`} role="region" aria-label={label} tabIndex={0}>{children}</div>;
}
const TEXT_PAGE = 12_000;
/** Every slice is display-only; edits, copies and downloads always use the source. wrap：文章、信、手册这类长句子，到边上自动换行；不写就横着滚。 */
export function RawText({ text, label = '原文', className = '', wrap = false }: { text: string; label?: string; className?: string; wrap?: boolean }) {
  const [page, setPage] = useState(0), [message, setMessage] = useState('');
  const count = Math.max(1, Math.ceil(text.length / TEXT_PAGE));
  const current = Math.min(page, count - 1);
  let from = current * TEXT_PAGE, to = Math.min(text.length, from + TEXT_PAGE);
  if (from && /[\uDC00-\uDFFF]/.test(text[from] ?? '')) from--;
  if (to < text.length && /[\uDC00-\uDFFF]/.test(text[to] ?? '')) to--;
  return <div className={`raw-text${wrap ? ' raw-text-wrap' : ''} ${className}`}><div className="reader-actions"><span>{label} · {text.length.toLocaleString()} 字符</span><button onClick={() => { void navigator.clipboard.writeText(text).then(() => setMessage('已复制完整原文。')).catch(() => setMessage('复制未完成，请使用原文选择或下载。')); }}>复制原文</button>{count > 1 && <><button disabled={!current} onClick={() => setPage(current - 1)}>上一段</button><span>{current + 1} / {count}</span><button disabled={current + 1 === count} onClick={() => setPage(current + 1)}>下一段</button></>}</div><BoundedContent label={label}><pre>{text.slice(from, to)}</pre></BoundedContent>{message && <p role="status">{message}</p>}</div>;
}

function summary(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return `数组 · ${value.length} 项`;
  if (typeof value === 'object') return `对象 · ${Object.keys(value).length} 字段`;
  if (typeof value === 'string') return `文本 · ${value.length.toLocaleString()} 字符 · ${value.slice(0, 80)}`;
  return String(value);
}
/** Only the selected path is mounted. No recursive stringify occurs during React rendering. */
export function JsonInspector({ value, label = '原始协议 / JSON' }: { value: unknown; label?: string }) {
  const [path, setPath] = useState<string[]>([]), [offset, setOffset] = useState(0);
  const [exporting, setExporting] = useState(false), [message, setMessage] = useState('');
  const worker = useRef<Worker | null>(null), workerUrl = useRef<string | null>(null);
  const cancel = () => { worker.current?.terminate(); worker.current = null; if (workerUrl.current) URL.revokeObjectURL(workerUrl.current); workerUrl.current = null; setExporting(false); };
  useEffect(() => () => { worker.current?.terminate(); if (workerUrl.current) URL.revokeObjectURL(workerUrl.current); }, []);
  let selected = value;
  for (const key of path) { if (!selected || typeof selected !== 'object' || !Object.hasOwn(selected, key)) { selected = undefined; break; } selected = Reflect.get(selected, key); }
  const keys = selected && typeof selected === 'object' ? Object.keys(selected) : [];
  const move = (next: string[]) => { setPath(next); setOffset(0); };
  const download = () => {
    if (exporting) return;
    setExporting(true); setMessage('正在本地生成完整 JSON，可随时取消；不会发送模型或工具请求。');
    // Static worker source: user content is transferred as data and is never evaluated.
    const code = `self.onmessage=async({data})=>{try{const text=JSON.stringify(data);const blob=new Blob([text],{type:'application/json'});const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());self.postMessage({blob,bytes:blob.size,sha256:[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('')});}catch{self.postMessage({error:true});}}`;
    workerUrl.current = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const active = new Worker(workerUrl.current); worker.current = active;
    active.onmessage = event => {
      if (worker.current !== active) return;
      const result = event.data as { blob?: Blob; bytes?: number; sha256?: string; error?: boolean };
      if (result.blob) { const url = URL.createObjectURL(result.blob), link = document.createElement('a'); link.href = url; link.download = 'agent-learning-original.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setMessage(`完整 JSON 已生成 · ${result.bytes} 字节 · SHA-256 ${result.sha256}`); }
      else setMessage('本地导出未完成，原始记录仍保留，可重试。');
      cancel();
    };
    active.onerror = () => { setMessage('本地导出未完成，原始记录仍保留，可重试。'); cancel(); };
    setTimeout(() => { if (worker.current === active) active.postMessage(value); }, 0);
  };
  return <section className="json-inspector" aria-label={label}><div className="reader-actions"><strong>{label}</strong><button onClick={() => move([])} disabled={!path.length}>根目录</button><button onClick={() => move(path.slice(0, -1))} disabled={!path.length}>返回上一级</button><button disabled={exporting} onClick={download}>下载完整 JSON</button>{exporting && <button onClick={() => { cancel(); setMessage('已取消本地导出；原始记录不变。'); }}>取消导出</button>}</div><p className="json-path">{path.length ? path.join(' / ') : '根目录'} · {summary(selected)}</p>{keys.length ? <BoundedContent label="JSON 字段列表"><ul>{keys.slice(offset, offset + 40).map(key => <li key={key}><button onClick={() => move([...path, key])}><strong>{key}</strong>{' '}<span>{summary(Reflect.get(selected as object, key))}</span></button></li>)}</ul></BoundedContent> : typeof selected === 'string' ? <RawText key={path.join('/')} text={selected} /> : <pre>{JSON.stringify(selected)}</pre>}{keys.length > 40 && <div className="reader-actions"><button disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 40))}>上一组字段</button><span>{offset + 1}–{Math.min(keys.length, offset + 40)} / {keys.length}</span><button disabled={offset + 40 >= keys.length} onClick={() => setOffset(offset + 40)}>下一组字段</button></div>}{message && <p role="status">{message}</p>}</section>;
}
