/** TEST ONLY. Real React renderer with isolated in-memory fixtures; no service or external requests. */
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TEACHING_COMPONENTS } from '../../../../../../packages/capabilities/src';
import { TeachingCanvas } from '../TeachingCanvas';
import { defaultConfig, emptyCanvas } from '../state';
import type { CanvasObservation } from '../state';
import '../../../style.css';

const initial = emptyCanvas();
initial.graph.nodes = TEACHING_COMPONENTS.map((component, i) => ({ id: `visual-${i}`, kind: component.kind, config: defaultConfig(component.kind), version: '2.0.0' }));
initial.graph.entryNodeId = 'visual-0';
initial.editorState.positions = Object.fromEntries(initial.graph.nodes.map((node, i) => [node.id, { x: 60 + i % 4 * 285, y: 35 + Math.floor(i / 4) * 245 }]));
initial.editorState.viewport = { x: 0, y: 0, zoom: 0.9 };
initial.editorState.selectedNodeIds = ['visual-4'];
const observation: CanvasObservation = {
  runId: 'visual-run', status: 'running',
  sourceMap: { version: '2.0.0', nodes: initial.graph.nodes.map(n => ({ runtimeNodeId: n.id, userNodeId: n.id, role: 'fixture' })), ports: [], edges: [], dataEdges: [] },
  evidence: { version: '2.0.0', runId: 'visual-run', activations: [
    { activationId: 'a0', nodeId: 'visual-0', inputs: { text: '隔离视觉fixture' }, outputs: { text: '隔离视觉fixture' }, sources: {}, exit: 'next', regionIterations: {} },
    { activationId: 'a4', nodeId: 'visual-4', inputs: { text: '隔离视觉fixture' }, outputs: null, sources: {}, exit: null, regionIterations: {} },
  ], controlEdges: [], modelCalls: [], toolCalls: [] },
};
function Harness() {
  const [value, setValue] = useState(initial);
  const [poll, setPoll] = useState(0);
  const [inspected, setInspected] = useState('');
  const changes = useRef(0);
  useEffect(() => { const timer = setInterval(() => setPoll(n => n + 1), 200); return () => clearInterval(timer); }, []);
  return <main style={{ height: '100vh', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}><header style={{ display: 'flex', gap: 16, alignItems: 'center' }}><strong>暖色工坊 · n01 真实组件自验</strong><span>隔离 fixture · 11 种组件 · 零外部请求</span><output data-testid="poll">轮询 {poll}</output><button onClick={() => setValue(current => ({ ...current, editorState: { ...current.editorState, viewport: { x: 0, y: 0, zoom: 0.8 } } }))}>编辑下限 80%</button><button onClick={() => setValue(current => ({ ...current, editorState: { ...current.editorState, viewport: { x: 0, y: 0, zoom: 0.5 } } }))}>历史 50% 视角</button></header><div style={{ flex: 1, minHeight: 0 }}><TeachingCanvas {...value} level={4} documentKey="n01-isolated-visual" observation={observation} diagnostics={[{ code: 'VISUAL_FIXTURE', source: 'configuration', retryable: false, severity: 'error', nodeId: 'visual-6', message: '隔离 fixture：工具请求尚未连接', path: [] }]} onInspectNode={(id, tab) => setInspected(`${id}:${tab}`)} onChange={next => { changes.current++; setValue(next); }} /></div><output data-testid="inspection">{inspected}</output><script type="application/json" data-testid="snapshot">{JSON.stringify(value)}</script><script type="application/json" data-testid="changes">{changes.current}</script></main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
