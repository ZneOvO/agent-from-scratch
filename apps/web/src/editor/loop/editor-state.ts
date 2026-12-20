import { z } from 'zod';
import { EditorGroupSchema } from '@agent-learning/contracts';
import type { DraftSolution, JsonObject } from '@agent-learning/contracts';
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
  showData: z.boolean(),
  /** 合组：只改会话页的样子，不进方案。 */
  groups: z.array(EditorGroupSchema).max(64).optional()
});
export type LoopEditorState = z.infer<typeof LoopEditorStateSchema>;
export const createLoopEditorState = (): LoopEditorState => ({ order: [], selected: null, replace: false, showData: false });
/** 存进草稿 fieldValues 的样子：没有组就不写 groups，可选字段不留 undefined。 */
export function loopEditorJson(state: LoopEditorState): JsonObject {
  const { groups, ...rest } = state;
  return { ...rest, ...(groups?.length ? { groups: groups.map(({ opened, ...group }) => ({ ...group, ...(opened ? { opened } : {}) })) } : {}) };
}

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
