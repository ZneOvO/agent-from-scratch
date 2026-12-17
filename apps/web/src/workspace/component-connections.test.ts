import { describe, expect, it } from 'vitest';
import { TOOL_LOOP_FIXED_LIMITS } from '@agent-learning/contracts';
import { createMethodRevision } from '../../../../packages/authoring/src';
import { fixtureCanvas, fixtureEditor, fixtureModel } from '../../../../tests/fixtures/canvas';
import { addIndependentNode, CanvasHistory, parseCanvasDocument, removeElements } from '../editor/sharedcanvas/state';
import { metadataForMethod, modelBinding, retainConnectionHistory, selectionFor } from '../credentials/connection-metadata';
import type { ConnectionSelection } from '../credentials/connection-metadata';
import { officialConnection } from '../credentials/connection-controller';
import { applyConfigurationCommit, configurationCommitIsSemantic, configurationDraft, configurationRequest, withConnectionCommit } from './component-details/configuration';
import { newCanvasLearningDraft } from './canvas-store';
// 夹具画布上的连接关着思考，账号要和它一样才对得上。
const account = (id: string): ConnectionSelection => ({ connection: { ...officialConnection(id), options: { ...fixtureModel.options } }, preference: { savedConnectionId: id, autoRestore: true } });
function fixture() {
  const graph = fixtureCanvas('connect-model'); graph.nodes.push({ ...structuredClone(graph.nodes.find(node => node.id === 'call')!), id: 'second' });
  graph.bindings.push(modelBinding('historic-orphan', officialConnection('orphan-account')));
  return { graph, editorState: structuredClone(fixtureEditor), connectionSelections: { model: account('A') } };
}
function request(document = fixture(), selection = account('B'), id = 'independent-call') {
  const node = document.graph.nodes.find(node => node.id === 'call')!;
  const value = configurationRequest('document', document, node, configurationDraft(document, node), TOOL_LOOP_FIXED_LIMITS);
  if (typeof value === 'string') throw Error(value);
  return withConnectionCommit(document, value, selection, id);
}
describe('component connection documents and old method identities', () => {
  it('read/selection/drag preserves shared and orphan bindings and the exact method', async () => {
    const value = fixture(), original = structuredClone(value), before = await createMethodRevision('connect-model', value.graph, [], {}, TOOL_LOOP_FIXED_LIMITS);
    parseCanvasDocument(value); selectionFor(value.graph.bindings.find(binding => binding.kind === 'model')!, value);
    const moved = { ...value, editorState: { ...value.editorState, positions: { call: { x: 500, y: 100 } } } };
    expect((await createMethodRevision('connect-model', moved.graph, [], {}, TOOL_LOOP_FIXED_LIMITS)).methodHash).toBe(before.methodHash); expect(value).toEqual(original);
  });
  it('an explicit singular account remains precise even with identical historical accounts; a non-primary binding never borrows it', () => {
    const A = account('A').connection, B = account('B').connection, graph = fixture().graph;
    const source = { graph, connection: A, connectionHistory: [A, B] };
    expect(selectionFor(graph.bindings.find(binding => binding.kind === 'model')!, source).preference).toEqual({ savedConnectionId: 'A', autoRestore: true });
    expect(selectionFor(modelBinding('other', A), source).preference.savedConnectionId).toBeNull();
    expect(selectionFor(graph.bindings.find(binding => binding.kind === 'model')!, { connectionHistory: [A, B] }).preference.savedConnectionId).toBeNull();
  });
  it('commits only one old shared instance and its mapping atomically; undo restores the original graph and stable ids', async () => {
    const value = fixture(), change = request(value), history = new CanvasHistory(), next = applyConfigurationCommit('document', value, change, false);
    history.record(value, next); expect(next.graph.nodes.find(node => node.id === 'call')!.config.bindingId).toBe('independent-call'); expect(next.graph.nodes.find(node => node.id === 'second')!.config.bindingId).toBe('model');
    expect(next.graph.bindings.find(binding => binding.bindingId === 'model')).toEqual(value.graph.bindings[0]); expect(next.connectionSelections?.model).toEqual(account('A')); expect(next.connectionSelections?.['independent-call']).toEqual(account('B'));
    expect(configurationCommitIsSemantic(change)).toBe(true); expect((await createMethodRevision('connect-model', next.graph, [], {}, TOOL_LOOP_FIXED_LIMITS)).methodHash).not.toBe((await createMethodRevision('connect-model', value.graph, [], {}, TOOL_LOOP_FIXED_LIMITS)).methodHash);
    const undone = history.undo(next); expect(undone).toEqual(value); expect(history.redo(undone)).toEqual(next);
  });
  it('independent key/account rotation changes only external metadata and keeps graph/hash exact', async () => {
    const value = applyConfigurationCommit('document', fixture(), request(), false), node = value.graph.nodes.find(node => node.id === 'call')!;
    const base = configurationRequest('document', value, node, configurationDraft(value, node), TOOL_LOOP_FIXED_LIMITS); if (typeof base === 'string') throw Error(base);
    const change = withConnectionCommit(value, base, account('C')), next = applyConfigurationCommit('document', value, change, false);
    expect(configurationCommitIsSemantic(change)).toBe(false); expect(next.graph).toEqual(value.graph);
    expect((await createMethodRevision('connect-model', next.graph, [], {}, TOOL_LOOP_FIXED_LIMITS)).methodHash).toBe((await createMethodRevision('connect-model', value.graph, [], {}, TOOL_LOOP_FIXED_LIMITS)).methodHash);
  });
  it('add and duplicate own fresh stable bindings; clear removes only newly orphaned references and preserves historical orphans', () => {
    const value = fixture(), source = { ...value.graph.nodes.find(node => node.id === 'call')!, id: 'copy' }, added = addIndependentNode(value, source);
    const copiedId = String(added.graph.nodes.at(-1)!.config.bindingId); expect(copiedId).not.toBe('model'); expect(added.connectionSelections?.[copiedId]).toEqual(account('A'));
    const deleted = removeElements(added, ['copy'], []); expect(deleted.graph.bindings).toEqual(value.graph.bindings); expect(deleted.connectionSelections).toEqual(value.connectionSelections);
    const cleared = removeElements(added, added.graph.nodes.map(node => node.id), []); expect(cleared.graph.bindings.map(binding => binding.bindingId)).toEqual(['historic-orphan']);
    const rebuilt = addIndependentNode(cleared, { ...source, id: 'rebuilt' }); expect(rebuilt.graph.bindings).toHaveLength(2); expect(rebuilt.graph.nodes[0]!.config.bindingId).not.toBe(copiedId);
    const history = new CanvasHistory(); history.record(added, cleared); expect(history.undo(cleared)).toEqual(added);
  });
  it('rejects changed document/node/binding/selection and late locks without mutating the source', () => {
    const value = fixture(), change = request(value), before = structuredClone(value);
    expect(() => applyConfigurationCommit('other', value, change, false)).toThrow(); expect(() => applyConfigurationCommit('document', value, change, true)).toThrow();
    const bindingChanged = structuredClone(value); bindingChanged.graph.bindings.find(binding => binding.kind === 'model')!.model = 'changed'; expect(() => applyConfigurationCommit('document', bindingChanged, change, false)).toThrow('模型连接');
    const accountChanged = structuredClone(value); accountChanged.connectionSelections.model = account('C'); expect(() => applyConfigurationCommit('document', accountChanged, change, false)).toThrow('模型连接'); expect(value).toEqual(before);
  });
  it('rejects any secret, token, generation or runtime target in persisted selection structures', () => {
    for (const name of ['secret', 'token', 'generation', 'scopeId', 'selectionVersion']) {
      const value = fixture(); Object.assign(value.connectionSelections.model, { [name]: 'forbidden' }); expect(() => parseCanvasDocument(value)).toThrow();
    }
  });
  it('uses a completion source snapshot after account-only rotation; ambiguous old history stays pending', () => {
    let value = newCanvasLearningDraft(account('A').connection, ''); value.graph = fixture().graph; value.connectionSelections = { model: account('A') }; value = retainConnectionHistory(value);
    value.passedConnectionSelections = { 'method-original': structuredClone(value.connectionSelections!) };
    const changed = retainConnectionHistory({ ...value, connectionSelections: { model: account('B') } }, value), binding = modelBinding('model', account('A').connection);
    expect(selectionFor(binding, changed).preference.savedConnectionId).toBe('B');
    expect(selectionFor(binding, metadataForMethod(changed, 'method-original')).preference.savedConnectionId).toBe('A');
    expect(selectionFor(binding, metadataForMethod(changed, 'unknown-old-method')).preference.savedConnectionId).toBeNull();
    expect(changed.passedConnectionSelections).toEqual(value.passedConnectionSelections);
  });
});
