import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { DraftSolution, RunEvent } from '@agent-learning/contracts';
import { SessionKernelEditor, applySessionEditorCommand } from '../index';
import { fixture, project, registry, scopeFor } from './fixture';
function Harness() {
  const [solution, setSolution] = useState<DraftSolution>(fixture);
  const [round, setRound] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [readOnly, setReadOnly] = useState(false);
  const [active, setActive] = useState(false);
  const [count, setCount] = useState(0);
  const result = project(solution), scope = scopeFor(solution, round);
  const events: RunEvent[] = [{ schemaVersion: '1.0.0', eventId: 'fixture-event', runId: 'fixture-run', seq: 1, timestamp: '2026-10-02T00:00:00.000Z', type: 'node.started', nodeId: 'saveAnswer', activationId: 'fixture-activation', payload: { kind: 'session.save', regionIterations: {} } }];
  return <main style={{ padding:12 }}><p>TEST ONLY · 独立 Session 接线夹具 · 无模型请求</p><div style={{ display:'flex', flexWrap:'wrap', gap:12 }}><label>教学轮次 <select aria-label="教学轮次" value={round} onChange={e => setRound(Number(e.target.value) as typeof round)}>{[1,2,3,4,5].map(n => <option key={n}>{n}</option>)}</select></label><label><input type="checkbox" checked={readOnly} onChange={e => setReadOnly(e.target.checked)} />只读</label><label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />活动运行</label><button onClick={() => setSolution(fixture())}>加载完整夹具</button><button onClick={() => { void fetch('http://127.0.0.1:5303/n03/session/imported').then(r => r.json()).then(setSolution); }}>加载实际 Canvas 继承内核</button><button onClick={() => { const next = fixture(); delete next.agents[0]!.flow.nodes.find(n => n.id === 'saveAnswer')!.inputs.response; setSolution(next); }}>缺失保存响应</button><button onClick={() => setSolution(fixture({ composite:true }))}>加载实际复合夹具</button><output data-testid="command-count">命令 {count}</output></div><SessionKernelEditor solution={solution} definitions={registry.listDefinitions()} scope={scope} round={round} diagnostics={result.diagnostics} {...(result.ok ? { projection:{ code:result.code, sourceMap:result.sourceMap } } : {})} readOnly={readOnly} active={active} observation={{ runId:'fixture-run', events:active ? events : [], calls:[] }} expandComposite={n => registry.getRegistration(n.kind,n.version)!.expand!(n.config)} onCommand={command => { setSolution(applySessionEditorCommand(solution, { ...scope, definitions:registry.listDefinitions() }, command, readOnly || active)); setCount(c => c + 1); }} renderSettings={({ readOnly:locked }) => <fieldset disabled={locked}><legend>接入的设置面板（锁定契约演示）</legend><label>系统提示词 <input aria-label="系统提示词" defaultValue="fixture only" /></label></fieldset>} /><details><summary>唯一方案 JSON</summary><pre data-testid="solution">{JSON.stringify(solution)}</pre></details></main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
