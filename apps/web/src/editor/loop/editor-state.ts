import { z } from 'zod';
import type { DraftSolution } from '@agent-learning/contracts';
import { canEdit, definitionFor } from './adapter';
import type { LoopScope } from './adapter';

/** Persist under Draft.editorState.fieldValues, never under solution. */
export const LoopEditorStateSchema = z.strictObject({
  order: z.array(z.string()),
  selected: z.union([
    z.strictObject({ nodeId: z.string(), kind: z.enum(['output', 'exit']), port: z.string() }),
    z.strictObject({ referenceId: z.string() })
  ]).nullable(),
  replace: z.boolean(),
  showData: z.boolean()
});
export type LoopEditorState = z.infer<typeof LoopEditorStateSchema>;
export const createLoopEditorState = (): LoopEditorState => ({ order: [], selected: null, replace: false, showData: false });

/** A stale saved selection never authorizes a connection in a new scope. No writes. */
export function visibleSelection(state: LoopEditorState, solution: DraftSolution, scope: LoopScope): LoopEditorState['selected'] {
  const selected = state.selected;
  if (!selected) return null;
  if ('referenceId' in selected) return scope.references?.some(r => r.id === selected.referenceId) ? selected : null;
  if (!canEdit(scope, selected)) return null;
  const definition = definitionFor(solution, scope, selected.nodeId);
  if (selected.kind === 'exit') return definition?.exits.includes(selected.port) ? selected : null;
  return definition?.outputs.some(p => p.name === selected.port) ? selected : null;
}
