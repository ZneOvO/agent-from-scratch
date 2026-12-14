// Test-only host: all facts come from the real isolated orchestrator at the fixture service.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import type { ApiClient, RunObservation } from '@agent-learning/contracts';
import { TeachingCanvas } from '../TeachingCanvas';
import { emptyCanvas } from '../state';
import type { CanvasDocument } from '../state';
import { arrangeCanvas } from '../layout';
import { CanvasRuntimeObserver } from '../../../workspace/canvas-runtime-observer';
import type { CanvasEvidenceView } from '../../../workspace/canvas-api';
const origin = new URLSearchParams(location.search).get('service') ?? 'http://127.0.0.1:5303';
async function read<T>(path: string, post = false): Promise<T> { const r = await fetch(origin + path, { method: post ? 'POST' : 'GET' }); if (!r.ok) throw Error(await r.text()); return r.json(); }
const api: Pick<ApiClient, 'observeRun'> = { async *observeRun(id, after, signal) {
  let cursor = after;
  while (!signal.aborted) {
    const observation = await read<RunObservation>(`/n03/observe/${id}?after=${cursor}`);
    yield { protocolVersion: '1.0.0', observation }; cursor = observation.nextSeq;
    if (!['queued', 'running'].includes(observation.status)) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
} };
function Harness() {
  const [observer] = useState(() => new CanvasRuntimeObserver());
  const runtime = useSyncExternalStore(observer.subscribe, observer.getSnapshot);
  const [document, setDocument] = useState<CanvasDocument>(emptyCanvas), [snapshot, setSnapshot] = useState<CanvasEvidenceView>();
  const [host, setHost] = useState(true), [message, setMessage] = useState('隔离真实 fixture · 外部请求 0');
  useEffect(() => () => observer.detach(), [observer]);
  const start = async () => {
    setMessage('fixture 编排准备中');
    const value = await read<CanvasEvidenceView>('/n03/start', true); setSnapshot(value);
    const graph = value.run.method.canonicalSolution, editorState = { ...emptyCanvas().editorState, positions: arrangeCanvas(graph, {}) };
    setDocument({ graph, editorState });
    setMessage('真实 fixture 已启动；模型传输边界等待释放');
    void observer.watch(api, { workspaceId: value.run.workspaceId, documentId: 'fixture-loop', sessionId: 'isolated', methodId: value.run.method.methodHash }, value, async () => {
      const next = await read<CanvasEvidenceView>(`/n03/evidence/${value.run.runId}`); setSnapshot(next); return next;
    });
  };
  return <main style={{ height: '100vh', display: 'flex', flexDirection: 'column', padding: 10, boxSizing: 'border-box' }}>
    <header><button onClick={() => void start().catch(error => setMessage(String(error)))}>启动真实 fixture</button><button onClick={() => void read('/n03/release', true)}>释放模型 transport</button><button onClick={() => setHost(v => !v)}>切换宿主可见</button><button onClick={() => { const p = document.editorState.positions.call; if (p) setDocument(d => ({ ...d, editorState: { ...d.editorState, viewport: { x: 470 - p.x, y: 180 - p.y, zoom: 1 } } })); }}>近景模型</button><output>{message}</output></header>
    <div style={{ flex: 1, minHeight: 0 }}><TeachingCanvas {...document} documentKey="actual-runtime" level={4} decorationVisible={host} {...(runtime ? { runtime } : {})} semanticLocked onChange={setDocument} /></div>
    <script type="application/json" data-testid="runtime">{JSON.stringify(runtime)}</script><script type="application/json" data-testid="evidence">{JSON.stringify(snapshot)}</script><script type="application/json" data-testid="document">{JSON.stringify(document)}</script>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
