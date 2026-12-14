// Test-only host around the unchanged production TeachingCanvas. No real gateway.
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TeachingCanvas } from '../TeachingCanvas';
import type { CanvasDocument } from '../state';
import { createCanvasDraftStore } from '../persistence';
import { fixtureDocument } from './fixture';
import { extendedDocument, referenceDocument } from './interaction-fixtures';
import { routeCanvas } from '../routing';
const namespace = new URLSearchParams(location.search).get('profile') ?? 'canvas-visual-n02-pointer';
const store = createCanvasDraftStore(namespace);
// Matches the synthetic fixture service's public binding description, no credential.
const blankDocument = () => { const d=fixtureDocument(); d.graph.bindings=[{bindingId:'model',kind:'model',endpoint:'https://api.deepseek.com',model:'deepseek-flash',options:{thinking:'disabled'}}]; return d; };
const initial = await store.load() ?? blankDocument();
function Harness() {
  const [value, setValue] = useState(initial), [key, setKey] = useState(0), [locked, setLocked] = useState(false), [status, setStatus] = useState('已恢复');
  const [result, setResult] = useState<unknown>(null);
  const [suspended, setSuspended] = useState(false), [diagnostic, setDiagnostic] = useState(false);
  const serviceOrigin = new URLSearchParams(location.search).get('service') ?? 'http://127.0.0.1:3197';
  const changes = useRef<unknown[]>([]);
  const write = (next: CanvasDocument) => { setValue(next); setStatus('保存中'); void store.save(next).then(() => setStatus('已保存')); };
  const load = (next: CanvasDocument) => { setKey(k => k + 1); changes.current = []; write(next); };
  const routes = routeCanvas(value.graph, value.editorState);
  return <main style={{ height:'100vh',padding:10,boxSizing:'border-box',display:'flex',flexDirection:'column',gap:6 }}>
    <header style={{ display:'flex',gap:8,alignItems:'center',fontSize:12,flexWrap:'wrap' }}><strong>画布交互 · 隔离 fixture</strong>
      <button onClick={() => load(blankDocument())}>空图</button><button onClick={() => load(referenceDocument())}>参考 11/20</button><button onClick={() => load(extendedDocument())}>扩展 30/60</button><button onClick={() => load(extendedDocument(128, 512))}>上限 128/512</button>
      <button onClick={() => write({ ...value, editorState:{ ...value.editorState, viewport:{x:80,y:50,zoom:0.8} } })}>缩放 .8</button><button onClick={() => write({ ...value, editorState:{ ...value.editorState, viewport:{x:0,y:0,zoom:1} } })}>缩放 1</button>
      {[1.5, 2].map(zoom => <button key={zoom} onClick={() => write({ ...value, editorState: { ...value.editorState, viewport: { x: 80, y: 50, zoom } } })}>缩放 {zoom}</button>)}
      <select aria-label="近景组件" value="" onChange={event => { const position = value.editorState.positions[event.target.value], zoom = value.editorState.viewport.zoom; if (position) write({ ...value, editorState: { ...value.editorState, viewport: { x: 470 - position.x * zoom, y: 180 - position.y * zoom, zoom } } }); }}><option value="">近景组件</option>{value.graph.nodes.map(node => <option key={node.id} value={node.id}>{node.id}</option>)}</select>
      <button onClick={() => void store.flush().then(() => setStatus('保存完成'))}>等待保存</button>
      <button onClick={() => { void store.flush().then(() => fetch(`${serviceOrigin}/n02/run`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)})).then(r=>r.json()).then(setResult); }}>服务保存并运行</button>
      <label><input type="checkbox" checked={locked} onChange={e=>setLocked(e.target.checked)} />运行锁</label><label><input type="checkbox" checked={diagnostic} onChange={e => setDiagnostic(e.target.checked)} />诊断态</label><label><input type="checkbox" checked={suspended} onChange={e => setSuspended(e.target.checked)} />教学暂停</label><output data-testid="save-status">{status}</output>
    </header>
    <div style={{flex:1,minHeight:0}}><TeachingCanvas {...value} documentKey={`n02:${key}`} level={4} semanticLocked={locked} interactionSuspended={suspended} diagnostics={diagnostic ? [{ code: "FIXTURE", source: "configuration", retryable: false, severity: "error", nodeId: "llm", message: "隔离视觉诊断", path: [] }] : []} onInspectNode={(id,tab)=>{ changes.current.push({inspect:id,tab}); setStatus(`详情请求 ${id}`); }} onChange={(next,change)=>{changes.current.push(change); write(next);}} /></div>
    <script type="application/json" data-testid="snapshot">{JSON.stringify(value)}</script><script type="application/json" data-testid="changes">{JSON.stringify(changes.current)}</script><script type="application/json" data-testid="service-result">{JSON.stringify(result)}</script>
    <script type="application/json" data-testid="routes">{JSON.stringify({bounds:routes.bounds,edges:Object.fromEntries(routes.edges),expansions:routes.expansions})}</script>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
