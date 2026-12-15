import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { CanvasHistory, emptyCanvas, nodeObservations, removeElements } from './state';
import { preserveCanvasForSession, preservedCanvasFromSession } from './session-adapter';
import { compileFixture, fixtureDocument } from './harness/fixture';
import type { CanvasDocument, CanvasObservation } from './state';
import type { EditorState } from '@agent-learning/contracts';
const chain = (): CanvasDocument => { const value = fixtureDocument(); value.graph.nodes = [{ id: 'input', kind: 'input.current', version: '2.0.0', config: {} }, { id: 'out', kind: 'output', version: '2.0.0', config: {} }]; value.graph.edges = [{ id: 'wire', kind: 'data', from: { nodeId: 'input', port: 'text' }, to: { nodeId: 'out', port: 'text' } }]; value.editorState.positions = { input: { x: 19, y: 27 }, out: { x: 400, y: 40 } }; value.editorState.edgeCurves.wire = [{ x: 200, y: 100 }]; return value; };
describe('canvas state boundary', () => {
  it('groups movement into one undo transaction and restores deleted wiring/curves', () => {
    const before = chain(), history = new CanvasHistory();
    history.begin(before); const moved = structuredClone(before); moved.editorState.positions.input = { x: 700, y: 320 }; history.record(before, moved); history.end(moved);
    const deleted = removeElements(moved, ['input'], []); history.record(moved, deleted);
    expect(deleted.graph.edges).toEqual([]); expect(deleted.editorState.edgeCurves).toEqual({});
    expect(history.undo(deleted)).toEqual(moved); expect(history.undo(moved)).toEqual(before); expect(history.redo(before)).toEqual(moved);
    expect(before.graph.edges).toHaveLength(1);
  });
  it('refuses mismatched Run evidence and maps distinct loop activations by runtime source', () => {
    const observation: CanvasObservation = { runId: 'chosen', status: 'completed', sourceMap: { version: '2.0.0', nodes: [{ userNodeId: 'loop', runtimeNodeId: 'loop/update', role: 'history-update' }], ports: [], edges: [], dataEdges: [] }, evidence: { version: '2.0.0', runId: 'old', activations: [{ activationId: 'first', nodeId: 'loop/update', inputs: { value: 'old-output' }, outputs: {}, sources: {}, exit: 'next', regionIterations: {} }], controlEdges: [], modelCalls: [], toolCalls: [] } };
    expect(nodeObservations(observation, 'loop')).toEqual([]);
    observation.evidence.runId = 'chosen'; observation.evidence.activations.push({ ...observation.evidence.activations[0]!, activationId: 'second' });
    expect(nodeObservations(observation, 'loop').map(a => a.activationId)).toEqual(['first', 'second']); expect(nodeObservations(observation, 'unexecuted')).toEqual([]);
  });
  it('preserves L5 control fields, selection and existing positions while retaining original canvas', () => {
    const canvas = chain(), compiled = compileFixture(canvas.graph); expect(compiled.ok).toBe(true); if (!compiled.ok) throw new Error('compile');
    const previous: EditorState = { view: 'session', selectedNodeId: 'save', collapsedNodeIds: ['save'], positions: { out: { x: 900, y: 600 } }, fieldValues: { loopEditor: { order: ['save'], selected: null, replace: false, showData: true }, sessionTopic: 'arithmetic' }, autoHistoryEnabled: true };
    const before = structuredClone(previous), adapted = preserveCanvasForSession(canvas.graph, canvas.editorState, compiled.solution, compiled.sourceMap, previous);
    expect(adapted.solution).toEqual(compiled.solution); expect(adapted.editorState.positions.out).toEqual(previous.positions.out); expect(adapted.editorState.fieldValues.loopEditor).toEqual(previous.fieldValues.loopEditor); expect(adapted.editorState.selectedNodeId).toBe('save'); expect(adapted.editorState.autoHistoryEnabled).toBe(true); expect(preservedCanvasFromSession(adapted.editorState)).toEqual({ graph: canvas.graph, editorState: canvas.editorState }); expect(previous).toEqual(before);
  });
  it('starts empty and never invents loop entry/repeat wiring', () => { const value = emptyCanvas(); expect(value.graph.nodes).toEqual([]); expect(value.graph.edges).toEqual([]); expect(value.graph.entryNodeId).toBeNull(); });
});
