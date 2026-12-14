/** Test-only isolated host. All editing is the production renderer; no service/model/tool calls. */
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TeachingCanvas } from '../TeachingCanvas';
import type { CanvasLocation } from '../TeachingCanvas';
import { emptyCanvas, defaultConfig } from '../state';
import type { CanvasDocument } from '../state';
import { createCanvasDraftStore } from '../persistence';
import { referenceDocument } from './interaction-fixtures';
import { routeCanvas } from '../routing';
import { RuntimeProjector } from '../../../workspace/runtime-projection';
import type { RuntimeNodeState } from '../../../workspace/runtime-projection';
import '../../../style.css';

const query = new URLSearchParams(location.search), store = createCanvasDraftStore(query.get('profile') ?? `editability-${crypto.randomUUID()}`);
function smallDocument(): CanvasDocument {
  const value = emptyCanvas();
  value.graph.nodes = [['user', 'input.current'], ['a', 'llm.call'], ['b', 'llm.call']].map(([id, kind]) => ({ id: id!, kind: kind!, version: '2.0.0', config: defaultConfig(kind!) }));
  value.editorState.positions = { user: { x: 20, y: 20 }, a: { x: 340, y: 20 }, b: { x: 700, y: 20 } };
  return value;
}
const saved = await store.load(), initial = saved ?? smallDocument();
if (!saved && query.has('legacy')) initial.editorState.viewport = { x: 10, y: 10, zoom: Number(query.get('legacy')) };
function Harness() {
  const [value, setValue] = useState(initial), [generation, setGeneration] = useState(0), [level, setLevel] = useState<1 | 2 | 3 | 4>(4);
  const [locked, setLocked] = useState(false), [suspended, setSuspended] = useState(false), [status, setStatus] = useState('已恢复'), [inspected, setInspected] = useState('');
  const [location, setLocation] = useState<CanvasLocation>(), [state, setState] = useState<RuntimeNodeState>('idle');
  const changes = useRef<unknown[]>([]), [oldZoom, setOldZoom] = useState('0.2');
  const write = (next: CanvasDocument) => { setValue(next); setStatus('保存中'); void store.save(next).then(() => setStatus('已保存')); };
  const load = (next: CanvasDocument) => { setGeneration(g => g + 1); setLocation(undefined); changes.current = []; write(next); };
  const zoom = (amount: number) => write({ ...value, editorState: { ...value.editorState, viewport: { x: 10, y: 10, zoom: amount } } });
  const routes = routeCanvas(value.graph, value.editorState);
  const runtime = new RuntimeProjector({ workspaceId: 'isolated', documentId: 'n02', sessionId: '', methodId: '' }, 'visual-state-only', { version: '2.0.0', nodes: [], ports: [], edges: [], dataEdges: [] }, 'running').snapshot();
  runtime.nodes = Object.fromEntries(value.graph.nodes.map(node => [node.id, { state, activations: [] }]));
  return <main style={{ height: '100vh', padding: 8, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 4 }}>
    <header style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 12, height: 84, flexShrink: 0, overflowY: 'auto' }}>
      <strong>n02 隔离编辑证据</strong><button onClick={() => load(smallDocument())}>三节点</button><button onClick={() => load(referenceDocument())}>原11类图</button>
      <button onClick={() => { const d = smallDocument(); d.editorState.positions = { user: { x: 20, y: 20 }, a: { x: 180, y: 20 }, b: { x: 380, y: 20 } }; d.graph.edges = [{ id: 'dense-edge', kind: 'data', from: { nodeId: 'user', port: 'text' }, to: { nodeId: 'a', port: 'text' } }]; d.editorState.edgeCurves['dense-edge'] = [{ x: 310, y: 400 }]; load(d); }}>旧重叠布局</button>
      {[0.5, 0.65, 0.8, 1, 1.25, 1.5].map(amount => <button key={amount} onClick={() => zoom(amount)}>倍率 {amount}</button>)}
      <select aria-label="旧视角" value={oldZoom} onChange={e => setOldZoom(e.target.value)}>{[0.2, 0.5, 0.75, 2, 8].map(amount => <option key={amount}>{amount}</option>)}</select><button onClick={() => zoom(Number(oldZoom))}>恢复旧视角</button>
      <select aria-label="近景组件" value="" onChange={e => { const p = value.editorState.positions[e.target.value]; if (p) write({ ...value, editorState: { ...value.editorState, viewport: { x: 100 - p.x * value.editorState.viewport.zoom, y: 30 - p.y * value.editorState.viewport.zoom, zoom: value.editorState.viewport.zoom } } }); }}><option value="">近景组件</option>{value.graph.nodes.map(node => <option key={node.id}>{node.id}</option>)}</select>
      <select aria-label="定位组件" value="" onChange={e => setLocation({ nodeId: e.target.value })}><option value="">定位组件</option>{value.graph.nodes.map(node => <option key={node.id}>{node.id}</option>)}</select>
      <select aria-label="关卡" value={level} onChange={e => setLevel(Number(e.target.value) as typeof level)}>{[1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}</select>
      <select aria-label="视觉状态夹具" value={state} onChange={e => setState(e.target.value as RuntimeNodeState)}>{['idle', 'running', 'completed', 'failed'].map(s => <option key={s}>{s}</option>)}</select>
      <button onClick={() => { const id = value.editorState.selectedNodeIds[0] ?? value.graph.nodes[0]!.id; write({ ...value, editorState: { ...value.editorState, displayNames: { ...value.editorState.displayNames, [id]: '这是一个用于验证完整详情与两行排版的很长自定义组件名称' } } }); }}>长名称</button>
      <label><input type="checkbox" checked={locked} onChange={e => setLocked(e.target.checked)} />运行锁</label><label><input type="checkbox" checked={suspended} onChange={e => setSuspended(e.target.checked)} />教学暂停</label><button onClick={() => void store.flush().then(() => setStatus('保存完成'))}>等待保存</button><span data-testid="status">{status}</span><span data-testid="inspected">{inspected}</span>
    </header>
    <div style={{ flex: 1, minHeight: 0 }}><TeachingCanvas {...value} documentKey={`n02:${generation}`} level={level} {...(location ? { location } : {})} semanticLocked={locked} interactionSuspended={suspended} runtime={runtime} onInspectNode={id => setInspected(id)} onChange={(next, change) => { changes.current.push(change); write(next); }} /></div>
    <script type="application/json" data-testid="snapshot">{JSON.stringify(value)}</script><script type="application/json" data-testid="changes">{JSON.stringify(changes.current)}</script><script type="application/json" data-testid="routes">{JSON.stringify({ bounds: routes.bounds, edges: Object.fromEntries(routes.edges), expansions: routes.expansions })}</script>
    <script type="application/json" data-testid="original">{JSON.stringify(initial)}</script>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
