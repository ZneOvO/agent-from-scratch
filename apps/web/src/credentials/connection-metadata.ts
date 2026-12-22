import { z } from 'zod';
import { ModelBindingSchema, SecureEndpointSchema } from '@agent-learning/contracts';
import type { ModelBinding } from '@agent-learning/contracts';
import type { SavedConnection } from '../workspace/page-bridge';
import { isUnset, officialConnection, unsetConnection } from './connection-controller';
export const connectionOptions = (options: ModelBinding['options']): SavedConnection['options'] => Object.fromEntries(Object.entries(options).filter((entry): entry is [string, number | 'disabled' | 'enabled'] => entry[1] !== undefined));

/** Graph-external, non-secret selections. Never contains runtime targets or credentials. */
export const ConnectionSelectionSchema = z.strictObject({
  connection: z.strictObject({ id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/), provider: z.string().min(1).max(80), endpoint: SecureEndpointSchema, model: z.string().trim().min(1).max(256), options: ModelBindingSchema.shape.options }).transform((value): SavedConnection => ({ ...value, options: connectionOptions(value.options) })),
  preference: z.strictObject({ savedConnectionId: z.string().nullable(), autoRestore: z.boolean() }),
});
export const ConnectionSelectionsSchema = z.record(z.string(), ConnectionSelectionSchema);
export const ConnectionHistorySchema = z.record(z.string(), z.array(ConnectionSelectionSchema).max(80));
export const ConnectionSnapshotsSchema = z.record(z.string(), ConnectionSelectionsSchema);
export type ConnectionSelection = z.infer<typeof ConnectionSelectionSchema>;
export type ConnectionSelections = Record<string, ConnectionSelection>;
const canonicalOptions = (options: object) => JSON.stringify(Object.entries(options).filter(([, value]) => value !== undefined).sort(([a], [b]) => a.localeCompare(b)));
export const matchesBinding = (connection: SavedConnection, binding: ModelBinding) => connection.endpoint === binding.endpoint && connection.model === binding.model && canonicalOptions(connection.options) === canonicalOptions(binding.options);
export const modelBinding = (bindingId: string, connection: SavedConnection): ModelBinding => ModelBindingSchema.parse({ bindingId, kind: 'model', endpoint: connection.endpoint, model: connection.model, options: connection.options });
export const newBindingId = () => `model-${crypto.randomUUID()}`;
/** Compatibility lookup is deliberately unambiguous: identical metadata never chooses an account. */
export function connectionFor(binding: ModelBinding, choices: readonly SavedConnection[]): SavedConnection {
  const exact = [...new Map(choices.filter(value => matchesBinding(value, binding)).map(value => [value.id, value])).values()];
  if (isUnset(binding)) return unsetConnection(binding.bindingId);
  return exact.length === 1 ? exact[0]! : { ...officialConnection(binding.bindingId), provider: binding.endpoint === 'https://api.deepseek.com' ? 'deepseek' : 'custom', endpoint: binding.endpoint, model: binding.model, options: connectionOptions(binding.options) };
}
export interface LegacyConnectionMetadata { connection?: SavedConnection; connectionHistory?: readonly SavedConnection[]; connectionSelections?: ConnectionSelections; connectionHistoryByBinding?: Record<string, ConnectionSelection[]>; passedConnectionSelections?: Record<string, ConnectionSelections>; primaryBindingId?: string | undefined; graph?: { bindings: readonly import('@agent-learning/contracts').BindingSpec[] } }
/** Reads legacy singular metadata without mutating the document or its method. */
export function selectionFor(binding: ModelBinding, source: LegacyConnectionMetadata): ConnectionSelection {
  const selected = source.connectionSelections?.[binding.bindingId];
  if (selected && matchesBinding(selected.connection, binding)) return structuredClone(selected);
  const history = source.connectionHistoryByBinding?.[binding.bindingId]?.filter(value => matchesBinding(value.connection, binding)) ?? [];
  const historicalIds = new Set(history.map(value => value.preference.savedConnectionId));
  if (historicalIds.size === 1 && history.length) return structuredClone(history.at(-1)!);
  if (historicalIds.size > 1) return { connection: connectionFor(binding, []), preference: { savedConnectionId: null, autoRestore: false } };
  // Singular metadata was an explicit account choice for the old first controller.
  // History is only a recovery aid; a second identical account cannot erase that choice.
  const primary = source.primaryBindingId ?? source.graph?.bindings.find(value => value.kind === 'model')?.bindingId;
  if (!selected && source.connection && (primary === undefined || primary === binding.bindingId) && matchesBinding(source.connection, binding)) return ConnectionSelectionSchema.parse({ connection: source.connection, preference: { savedConnectionId: source.connection.id, autoRestore: true } });
  const choices = selected || primary && primary !== binding.bindingId ? [] : [...(source.connection ? [source.connection] : []), ...(source.connectionHistory ?? [])];
  const matching = [...new Map(choices.filter(value => matchesBinding(value, binding)).map(value => [value.id, value])).values()];
  const connection = connectionFor(binding, choices);
  return ConnectionSelectionSchema.parse({ connection, preference: { savedConnectionId: matching.length === 1 ? connection.id : null, autoRestore: matching.length === 1 } });
}
/** 学习者最近选的那家：先看还在用的，再看用过的。一家都没选过是 undefined。 */
export function chosenSelection(source: LegacyConnectionMetadata | undefined): ConnectionSelection | undefined {
  const real = (selection: ConnectionSelection | undefined) => selection && !isUnset(selection.connection) ? selection : undefined;
  const history = Object.values(source?.connectionHistoryByBinding ?? {}).map(values => real(values.at(-1)));
  const using = Object.entries(source?.connectionSelections ?? {}).filter(([id]) => source?.graph?.bindings.some(binding => binding.bindingId === id)).map(([, selection]) => real(selection));
  return [...history, ...using].filter(selection => selection !== undefined).at(-1);
}
/**
 * 空着的 LLM Call 接着用学习者上次选的那家，不用重选一遍：删掉再放一个，或者从演示带回来好几关。
 * 只补还没选过的，选过的不动；没有可用的就原样返回。没记住的 key 不在这里，还是要重新填。
 */
export function adoptConnection<T extends LegacyConnectionMetadata & { graph: { bindings: readonly import('@agent-learning/contracts').BindingSpec[] } }>(draft: T, chosen: ConnectionSelection | undefined): T {
  if (!chosen || !draft.graph.bindings.some(binding => binding.kind === 'model' && isUnset(binding))) return draft;
  const connectionSelections = { ...draft.connectionSelections };
  const bindings = draft.graph.bindings.map(binding => {
    if (binding.kind !== 'model' || !isUnset(binding)) return binding;
    // 没存过的连接按组件自己起名，后面才认得出“同一份授权”（local-backend/connection-selections.ts）。存过的保留它的名字。
    const saved = chosen.preference.savedConnectionId !== null && chosen.preference.savedConnectionId === chosen.connection.id;
    const connection = saved ? chosen.connection : { ...chosen.connection, id: binding.bindingId };
    connectionSelections[binding.bindingId] = ConnectionSelectionSchema.parse({ connection, preference: saved ? chosen.preference : { savedConnectionId: null, autoRestore: false } });
    return modelBinding(binding.bindingId, connection);
  });
  return { ...draft, graph: { ...draft.graph, bindings }, connectionSelections };
}
/** Explicit per-binding choices retain the source of an older passed configuration. */
export function retainConnectionHistory<T extends LegacyConnectionMetadata>(next: T, previous?: LegacyConnectionMetadata): T {
  const history = structuredClone(previous?.connectionHistoryByBinding ?? next.connectionHistoryByBinding ?? {});
  for (const map of [previous?.connectionSelections, next.connectionSelections]) for (const [id, selection] of Object.entries(map ?? {})) {
    const values = history[id] ?? [];
    history[id] = [...values.filter(value => JSON.stringify(value) !== JSON.stringify(selection)), ConnectionSelectionSchema.parse(selection)].slice(-80);
  }
  return { ...next, connectionHistoryByBinding: history };
}
export function metadataForMethod(source: LegacyConnectionMetadata, methodHash: string): LegacyConnectionMetadata {
  const exact = source.passedConnectionSelections?.[methodHash];
  if (exact) return { ...source, connectionSelections: exact };
  // A current choice after a Run is not evidence of the account used by an old completion.
  const { connectionSelections: _current, ...legacy } = source;
  return legacy;
}
