/** Test-only host, same production SessionKernelEditor and original grid/port measurement. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SolutionSpecSchema } from '@agent-learning/contracts';
import type { DraftSolution } from '@agent-learning/contracts';
import { SessionKernelEditor, applySessionEditorCommand } from '../index';
import { fixture, project, registry, scopeFor } from './fixture';
import imported from './editability-imported.json';
import '../../../style.css';
import '../../sharedcanvas/canvas.css';
function Harness() {
  const [solution, setSolution] = useState<DraftSolution>(fixture), [source, setSource] = useState('legacy'), [round, setRound] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [readOnly, setReadOnly] = useState(false), [active, setActive] = useState(false), [suspended, setSuspended] = useState(false), [count, setCount] = useState(0);
  const result = project(solution), scope = scopeFor(solution, round);
  return <main style={{ padding: 12 }} data-source={source}><header style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
    <strong>n02 L5 隔离真实组件 / 零外部请求</strong>
    <button onClick={() => { setSolution(fixture()); setSource('legacy'); }}>legacy 内核</button><button onClick={() => { setSolution(SolutionSpecSchema.parse(imported)); setSource('canvas'); }}>Canvas 导入内核</button><button onClick={() => { setSolution(fixture({ composite: true })); setSource('composite'); }}>复合内核</button>
    <button onClick={() => { const next = structuredClone(solution), save = next.agents[0]!.flow.nodes.find(n => n.kind === 'session.save')!; delete save.inputs.response; setSolution(next); }}>缺失保存响应</button>
    <select aria-label="教学轮次" value={round} onChange={e => setRound(Number(e.target.value) as typeof round)}>{[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}</select>
    <label><input type="checkbox" checked={readOnly} onChange={e => setReadOnly(e.target.checked)} />只读</label><label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />运行锁</label><label><input type="checkbox" checked={suspended} onChange={e => setSuspended(e.target.checked)} />教学暂停</label><span data-testid="commands">{count}</span>
  </header><SessionKernelEditor key={source} solution={solution} definitions={registry.listDefinitions()} scope={scope} round={round} diagnostics={result.diagnostics} {...(result.ok ? { projection: { code: result.code, sourceMap: result.sourceMap } } : {})} readOnly={readOnly} active={active} interactionSuspended={suspended} expandComposite={n => registry.getRegistration(n.kind, n.version)!.expand!(n.config)} onCommand={command => { setSolution(applySessionEditorCommand(solution, { ...scope, definitions: registry.listDefinitions() }, command, readOnly || active || suspended)); setCount(c => c + 1); }} />
    <script type="application/json" data-testid="solution">{JSON.stringify(solution)}</script>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
