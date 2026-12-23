// 只在开发时打开：单独看会话关的画布（第 4 步才换进页面）。地址后面写 ?round=4&start=new 选任务，start=new 是刚进这个任务，不写是接好了。
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { DraftSolution } from '@agent-learning/contracts';
import '../../../style.css';
import type { SessionRound } from '../../../../../../packages/levels/src';
import { applySessionEditorCommand } from '../../session/adapter';
import { CanvasSurroundings } from '../../sharedcanvas/TeachingCanvas';
import { SessionCanvas, canvasScope, sessionRuntime } from '../index';
import { definitions, openRound, wiredTo } from './fixture';

const query = new URLSearchParams(location.search), round = Number(query.get('round') ?? 5) as SessionRound, fresh = query.get('start') === 'new';
const opened = openRound(round, wiredTo(fresh ? Math.max(1, round - 1) as SessionRound : round));
/** 照执行线走两圈：第一圈有请求，第二圈没有。 */
function lights(solution: DraftSolution) {
  const flow = solution.agents[0]!.flow, path: { id: string; exit: string }[] = []; let id = flow.entryNodeId, asked = false;
  while (path.length < 60) {
    const kind = flow.nodes.find(node => node.id === id)!.kind, ways = flow.edges.filter(edge => edge.from === id);
    const exit = kind === 'branch.tools' ? asked ? 'false' : 'true' : kind.startsWith('session.') && ways.some(way => way.exit === 'empty') ? 'empty' : 'next';
    if (kind === 'branch.tools') asked = true;
    path.push({ id, exit }); const next = ways.find(way => way.exit === exit); if (!next) break; id = next.to;
  }
  const run = { schemaVersion: '1.0.0' as const, runId: 'harness', timestamp: '2026-12-23T00:00:00.000Z' };
  return sessionRuntime(solution, flow.nodes.map(node => ({ nodeId: node.id, userNodeId: node.id })), { scope: { workspaceId: 'w', documentId: 'd', sessionId: 's', methodId: 'm' }, runId: 'harness', status: 'completed', source: 'history',
    events: path.flatMap(({ id: nodeId, exit }, index) => [{ ...run, eventId: `s${index}`, seq: index * 2 + 1, type: 'node.started' as const, nodeId, activationId: `a${index}`, payload: { kind: 'k', regionIterations: {} } }, { ...run, eventId: `c${index}`, seq: index * 2 + 2, type: 'node.completed' as const, nodeId, activationId: `a${index}`, payload: { exit, outputs: {} } }]) });
}
function Harness() {
  const [solution, setSolution] = useState(opened.solution), [editorState, setEditor] = useState(opened.editorState), [ran, setRan] = useState(false), runtime = useMemo(() => ran ? lights(solution) : undefined, [ran, solution]);
  return <main style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}><div style={{ flex: 1, minHeight: 0 }}><CanvasSurroundings.Provider value={{ sideInset: 384 }}>
    <SessionCanvas documentKey={`harness-${round}`} solution={solution} editorState={editorState} definitions={definitions} session={opened.session} freshKinds={Object.keys(opened.session.limits).filter(kind => kind !== 'round.append')} onInspectNode={() => {}} {...(runtime ? { runtime } : {})}
      toolbarEnd={<button onClick={() => setRan(value => !value)}>{ran ? '收起亮灯' : '看亮灯'}</button>}
      onChange={change => { setEditor(change.editorState); if (change.command) setSolution(now => applySessionEditorCommand(now, canvasScope(now, definitions, opened.session.limits, opened.session.brought, opened.session.opened), change.command!)); }} />
  </CanvasSurroundings.Provider></div></main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
