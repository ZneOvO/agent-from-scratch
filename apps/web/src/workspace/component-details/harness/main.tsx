import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { VERSIONS } from '@agent-learning/contracts';
import type { LimitSpec } from '@agent-learning/contracts';
import { TeachingCanvas } from '../../../editor/sharedcanvas';
import type { CanvasDocument, ComponentDetailsTab } from '../../../editor/sharedcanvas';
import { ComponentDetails, RunDetailReader, applyConfigurationCommit, buildRunDetailModel, scopeKey } from '..';
import type { DetailScope } from '..';
import { canvasRequest } from '../../canvas-api';
import type { CanvasRunView } from '../../canvas-api';
import '../../../style.css';
import './harness.css';
interface Scenario { id: string; label: string; runId: string; scope: DetailScope; document: CanvasDocument; limits: LimitSpec; target: CanvasRunView['target'] }
declare global { interface Window { detailsHarnessDocument: CanvasDocument } }
await canvasRequest('/sessions', { protocolVersion: VERSIONS.api });
const scenarios: Scenario[] = (await (await fetch('/fixture-details-scenarios')).json()).scenarios;
function App() {
  const [scenarioId, setScenarioId] = useState('normal'), scenario = scenarios.find(s => s.id === scenarioId)!;
  const [document, setDocument] = useState(() => structuredClone(scenario.document)), [locked, setLocked] = useState(false), [polls, setPolls] = useState(0), [commits, setCommits] = useState(0);
  const [inspection, setInspection] = useState<{ nodeId: string; tab: ComponentDetailsTab } | null>(null), [message, setMessage] = useState('');
  const reader = useMemo(() => new RunDetailReader(), []), state = useSyncExternalStore(reader.subscribe, reader.getSnapshot);
  useEffect(() => { window.detailsHarnessDocument = document; }, [document]);
  useEffect(() => { void reader.select(scenario.scope, scenario.runId); setDocument(structuredClone(scenario.document)); setInspection(null); }, [reader, scenario]);
  useEffect(() => { const interval = setInterval(() => { void reader.refresh(); setPolls(n => n + 1); }, 450); return () => { clearInterval(interval); reader.clear(); }; }, [reader]);
  const key = scopeKey(scenario.scope), model = inspection ? buildRunDetailModel({ nodeId: inspection.nodeId, document, scope: scenario.scope, read: state, currentTarget: scenario.target }) : null;
  return <main className="details-harness"><header><div><h1>组件配置与真实运行详情</h1><p>独立 React 自验 · 本地服务持久证据 · 替身外部请求</p></div><label>验证场景<select aria-label="验证场景" value={scenarioId} onChange={e => setScenarioId(e.target.value)}>{scenarios.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label><label><input type="checkbox" aria-label="验证运行锁" checked={locked} onChange={e => setLocked(e.target.checked)} />验证运行锁</label></header>
    <nav className="harness-components">{document.graph.nodes.map(node => <button key={node.id} data-inspect={node.id} onClick={() => setInspection({ nodeId: node.id, tab: 'configuration' })}>{node.kind}</button>)}<button onClick={() => { const call = document.graph.nodes.find(n => n.kind === 'llm.call')!; setDocument({ ...document, graph: { ...document.graph, nodes: [...document.graph.nodes, { ...structuredClone(call), id: 'new-call-instance' }] } }); }}>新增同类实例</button></nav>
    <TeachingCanvas documentKey={key} level={scenario.scope.levelId === 'connect-model' ? 1 : 4} {...document} semanticLocked={locked} onChange={next => setDocument(next)} onInspectNode={(nodeId, tab = 'configuration') => setInspection({ nodeId, tab })} />
    <output data-testid="harness-state">{JSON.stringify({ runId: state.run?.runId, status: state.run?.status, evidence: state.evidenceState, polls, commits, message, currentConfig: document.graph.nodes.find(n => n.id === 'call')?.config })}</output>
    {inspection && model && <ComponentDetails documentKey={key} nodeId={inspection.nodeId} document={document} locked={locked} view={model} initialTab={inspection.tab} shared={{ limits: scenario.limits, target: scenario.target, inputSourceLabel: scenario.target.kind === 'case' ? '服务端公开题目' : '当前教学输入', toolDeclarationSource: 'shared' }} onClose={() => setInspection(null)} onRequestCommit={request => { try { setDocument(applyConfigurationCommit(key, document, request, locked)); setCommits(n => n + 1); return { ok: true }; } catch (error) { return { ok: false, message: error instanceof Error ? error.message : '未提交' }; } }} onRequestSharedSettings={section => setMessage(`打开共享设置：${section}`)} onReadContent={(runId, ref) => reader.readContent(runId, ref)} />}
  </main>;
}
createRoot(window.document.getElementById('root')!).render(<App />);
