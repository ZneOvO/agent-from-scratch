import { CanvasEditorStateSchema, CanvasGraphSchema, SolutionSpecSchema, EditorStateSchema } from '@agent-learning/contracts';
import type { CanvasEditorState, CanvasGraph, CanvasSourceMap, EditorState, SolutionSpec } from '@agent-learning/contracts';
import { createLoopEditorState, loopEditorJson } from '../loop/editor-state';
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
  // 画布上合的组带到会话页（接线和合组细案第五节）：按来源表换成运行流程里的编号，没有了的成员去掉，剩不到两样就散了。
  const runtimeIds = new Set(solution.agents.flatMap(agent => agent.flow.nodes.map(node => node.id)));
  // 一样组件只能在一个组里：两个组换过去碰到同一样，先到的留着。
  const taken = new Set<string>();
  const carried = (source.editorState.groups ?? []).flatMap(group => {
    const nodeIds = [...new Set(group.nodeIds.flatMap(id => sourceMap.nodes.filter(mapping => mapping.userNodeId === id && runtimeIds.has(mapping.runtimeNodeId)).map(mapping => mapping.runtimeNodeId)))].filter(id => !taken.has(id));
    if (nodeIds.length < 2) return [];
    for (const id of nodeIds) taken.add(id);
    return [{ ...group, nodeIds }];
  });
  const wiring = carried.length ? { sessionWiring: loopEditorJson({ ...createLoopEditorState(), groups: carried }) } : {};
  return { solution, editorState: EditorStateSchema.parse({ ...previous, positions, fieldValues: { ...previous.fieldValues, canvasV2: JSON.parse(JSON.stringify(source)), ...wiring } }) };
}
/** Recover original visible graph/layout; never infer a reverse graph from edited L5 primitives. */
export function preservedCanvasFromSession(editorState: EditorState) {
  const value = editorState.fieldValues.canvasV2;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const graph = CanvasGraphSchema.safeParse(value.graph), state = CanvasEditorStateSchema.safeParse(value.editorState);
  return graph.success && state.success ? { graph: graph.data, editorState: state.data } : undefined;
}
