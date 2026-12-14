import { DraftSolutionSchema, NonSensitiveJsonSchema } from '@agent-learning/contracts';
import type { Draft, JsonValue, LevelManifest } from '@agent-learning/contracts';
export type EditableSlot = LevelManifest['authoring']['rules']['editableSlots'][number];

function rootFor(draft: Draft, slot: EditableSlot): unknown {
  return slot.nodeId ? draft.solution.agents[0]?.flow.nodes.find(node => node.id === slot.nodeId) : draft.solution;
}
export function slotValue(draft: Draft, slot: EditableSlot): unknown {
  let value = rootFor(draft, slot);
  for (const key of slot.path) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
    value = Reflect.get(value, key);
  }
  return value;
}
/** Only declared paths are editable. Invalid intermediate JSON stays in non-sensitive editorState. */
export function editSlot(draft: Draft, slot: EditableSlot, value: JsonValue): Draft {
  if (slot.path.some(key => ['__proto__', 'prototype', 'constructor'].includes(key))) throw new Error('不支持此字段路径');
  NonSensitiveJsonSchema.parse(value);
  const next = structuredClone(draft);
  let target = rootFor(next, slot);
  if (!target || typeof target !== 'object' || !slot.path.length) throw new Error('字段位置不存在');
  for (const key of slot.path.slice(0, -1)) {
    if (!target || typeof target !== 'object' || !Object.hasOwn(target, key)) throw new Error('字段位置不存在');
    target = Reflect.get(target, key);
  }
  if (!target || typeof target !== 'object') throw new Error('字段位置不存在');
  Reflect.set(target, slot.path.at(-1)!, value);
  const parsed = DraftSolutionSchema.safeParse(next.solution);
  if (!parsed.success) throw new Error('字段格式不符合可保存的草稿结构');
  next.solution = parsed.data;
  delete next.editorState.fieldValues[slot.slotId];
  return next;
}
