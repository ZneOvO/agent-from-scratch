import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LoopEditor } from '../LoopEditor';
import { compileTest, testScope, testSolution } from './fixture';
const initial = testSolution();
delete initial.agents[0]!.flow.nodes.find(n => n.id === 'append')!.inputs.results;
initial.agents[0]!.flow.edges = initial.agents[0]!.flow.edges.filter(e => e.from !== 'write');
const scope = testScope(initial);
function Harness() {
  const [solution, setSolution] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [readonly, setReadonly] = useState(false);
  const [running, setRunning] = useState(false);
  const [roundOne, setRoundOne] = useState(false);
  const result = compileTest(solution);
  return <main style={{ padding: 16, maxWidth: 1440, margin: 'auto' }}><p style={{ fontFamily: 'system-ui', color: '#61718e' }}>TEST ONLY · 独立接线夹具，不代表正式第四关或通关证据；不发送模型请求。</p><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}><button onClick={() => setSaved(JSON.stringify(solution))}>保存测试草稿</button><button onClick={() => setSolution(JSON.parse(saved))}>重载测试草稿</button><button onClick={() => setSolution(testSolution())}>加载合法测试循环</button><label><input type="checkbox" checked={readonly} onChange={e => setReadonly(e.target.checked)} />只读</label><label><input type="checkbox" checked={running} onChange={e => setRunning(e.target.checked)} />活动运行固定图</label><label><input type="checkbox" checked={roundOne} onChange={e => setRoundOne(e.target.checked)} />仅展示当前部件</label><output data-testid="compile">{result.ok ? '真实编译通过' : '真实编译拒绝'}</output><button disabled={!result.ok}>测试运行门禁（无请求）</button></div><LoopEditor solution={solution} scope={roundOne ? { ...scope, visibleNodeIds: ['execute', 'append'], visiblePorts: scope.editablePorts.filter(p => p.port !== 'messages') } : scope} diagnostics={result.diagnostics} {...(result.ok ? { projection: { code: result.code, sourceMap: result.sourceMap } } : {})} readOnly={readonly} running={running} onChange={setSolution} /><details><summary>唯一 solution JSON</summary><pre data-testid="solution" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(solution, null, 2)}</pre></details></main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
