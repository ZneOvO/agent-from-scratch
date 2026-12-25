import { CanvasEditorStateSchema, CanvasGraphSchema, SolutionSpecSchema, EditorStateSchema } from '@agent-learning/contracts';
import type { CanvasEditorState, CanvasGraph, CanvasSourceMap, EditorState, SolutionSpec } from '@agent-learning/contracts';
/** This is a layout/preservation adapter, never a compiler or a completion attestation.
 * Pass the successful compiler's solution + sourceMap for the SAME approved graph.
 * Existing L5 scope/command validation remains the only authority for L5 edits.
 */
export function preserveCanvasForSession(graph: CanvasGraph, editorState: CanvasEditorState, projectedSolution: SolutionSpec, sourceMap: CanvasSourceMap, previous: EditorState) {
  const source = { graph: CanvasGraphSchema.parse(graph), editorState: CanvasEditorStateSchema.parse(editorState) };
  const solution = SolutionSpecSchema.parse(projectedSolution);
  const positions = { ...previous.positions };
  for (const mapping of sourceMap.nodes) {
    const point = editorState.positions[mapping.userNodeId];
    if (point && !positions[mapping.runtimeNodeId]) positions[mapping.runtimeNodeId] = { ...point };
  }
  return { solution, editorState: EditorStateSchema.parse({ ...previous, positions, fieldValues: { ...previous.fieldValues, canvasV2: JSON.parse(JSON.stringify(source)) } }) };
}
/** Recover original visible graph/layout; never infer a reverse graph from edited L5 primitives. */
export function preservedCanvasFromSession(editorState: EditorState) {
  const value = editorState.fieldValues.canvasV2;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const graph = CanvasGraphSchema.safeParse(value.graph), state = CanvasEditorStateSchema.safeParse(value.editorState);
  return graph.success && state.success ? { graph: graph.data, editorState: state.data } : undefined;
}
