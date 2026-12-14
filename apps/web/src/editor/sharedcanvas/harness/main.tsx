import { useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { TeachingCanvas } from '../TeachingCanvas';
import { createCanvasDraftStore } from '../persistence';
import { createDesktopBridge } from '../../../desktop/bridge';
import { compileFixture, fixtureDocument } from './fixture';
import type { CanvasObservation } from '../state';
const store = createCanvasDraftStore('n04-native-fixture');
const bridge = createDesktopBridge();
bridge?.registerFlush(() => store.flush());
const initial = await store.load() ?? fixtureDocument();
function Harness() {
  const [value, setValue] = useState(initial); const changes = useRef<unknown[]>([]);
  const [saved, setSaved] = useState('已恢复');
  const [observation, setObservation] = useState<CanvasObservation>();
  const [locked, setLocked] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const compiled = compileFixture(value.graph);
  return <main style={{ height: '100vh', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}><header style={{ display: 'flex', gap: 12, alignItems: 'center', flexShrink: 0 }}><strong>自由搭建 · TEST ONLY</strong><span>正式 WebView2 · 合成网关 · 零外部请求</span><button onClick={() => { void store.flush().then(() => setSaved('保存完成')); }}>等待保存</button><output data-testid="save-status">{saved}</output><button disabled={!compiled.ok} onClick={() => { void fetch('/canvas-run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value.graph) }).then(response => response.json()).then(setObservation); }}>运行 fixture</button><label><input type="checkbox" checked={locked} onChange={e => setLocked(e.target.checked)} />运行锁</label><label><input type="checkbox" checked={showErrors} onChange={e => setShowErrors(e.target.checked)} />运行前诊断</label><output data-testid="compile">{compiled.ok ? '编译通过' : '未完成图'}</output></header><div style={{ flex: 1, minHeight: 0 }}><TeachingCanvas {...value} documentKey="fixture" level={3} semanticLocked={locked} {...(observation ? { observation } : {})} diagnostics={showErrors ? compiled.diagnostics : []} onChange={(next, change) => { changes.current.push({ ...change, nodes: next.graph.nodes.map(n => n.id), edges: next.graph.edges.map(e => e.id), curves: Object.keys(next.editorState.edgeCurves) }); setValue(next); setSaved('保存中'); void store.save(next).then(() => setSaved('已自动保存'), error => setSaved(String(error))); document.documentElement.dataset.lastChange = JSON.stringify(change); }} /></div><script type="application/json" data-testid="changes">{JSON.stringify(changes.current)}</script><script type="application/json" data-testid="snapshot">{JSON.stringify(value)}</script><script type="application/json" data-testid="observation">{JSON.stringify(observation ?? null)}</script></main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
