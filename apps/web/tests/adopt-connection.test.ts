// 空着的 LLM Call 接着用学习者上次选的那家：删掉再放一个，或者从演示带回来好几关，都不用重选。
import { expect, it } from 'vitest';
import type { CanvasNode } from '@agent-learning/contracts';
import { isUnset, unsetConnection } from '../src/credentials/connection-controller';
import { adoptConnection, chosenSelection, matchesBinding, modelBinding, retainConnectionHistory } from '../src/credentials/connection-metadata';
import type { ConnectionSelection } from '../src/credentials/connection-metadata';
import { addIndependentNode, emptyCanvas, removeElements } from '../src/editor/sharedcanvas/state';

const kimi = (id: string, saved = false): ConnectionSelection => ({ connection: { id, provider: 'Kimi', endpoint: 'https://api.moonshot.cn/v1', model: 'kimi-model', options: { thinking: 'enabled' } }, preference: { savedConnectionId: saved ? id : null, autoRestore: saved } });
const call = (id: string): CanvasNode => ({ id, kind: 'llm.call', version: '2.0.0', config: { bindingId: 'model', maxOutputTokens: 1024, tools: [], requiredCapabilities: [] } });
/** 画布上有一个 LLM Call，学习者选好了 Kimi。 */
function connected(selection: (id: string) => ConnectionSelection) {
  const added = addIndependentNode(emptyCanvas(), call('first'), 'new'), id = added.graph.bindings[0]!.bindingId;
  return retainConnectionHistory({ ...added, graph: { ...added.graph, bindings: [modelBinding(id, selection(id).connection)] }, connectionSelections: { [id]: selection(id) } });
}

it('第一次放上去空着：一家都没选过，没有可接的', () => {
  const added = addIndependentNode(emptyCanvas(), call('first'), 'new');
  expect(isUnset(added.graph.bindings[0] as { endpoint: string })).toBe(true); expect(chosenSelection(added)).toBeUndefined(); expect(adoptConnection(added, chosenSelection(added))).toBe(added);
});
it('删掉再放一个：接着用刚才那家，连接按新组件起名；记住过的连接保留名字，能自动连上', () => {
  for (const saved of [false, true]) {
    const before = connected(id => kimi(saved ? 'saved-1' : id, saved)), removed = retainConnectionHistory(removeElements(before, ['first'], []), before);
    expect(removed.graph.bindings).toEqual([]);
    const again = adoptConnection({ ...removed, ...addIndependentNode(removed, call('second'), 'new') }, chosenSelection(removed)), binding = again.graph.bindings[0]!, selection = again.connectionSelections![binding.bindingId]!;
    expect(binding).toMatchObject({ endpoint: 'https://api.moonshot.cn/v1', model: 'kimi-model', options: { thinking: 'enabled' } }); expect(matchesBinding(selection.connection, binding as never)).toBe(true);
    expect([selection.connection.id, selection.preference]).toEqual(saved ? ['saved-1', { savedConnectionId: 'saved-1', autoRestore: true }] : [binding.bindingId, { savedConnectionId: null, autoRestore: false }]);
  }
});
it('只补空着的，选过的不动；带回来的后几关接上一关选的那家', () => {
  const mine = connected(kimi); expect(adoptConnection(mine, kimi('other'))).toBe(mine);
  const carried = { ...emptyCanvas(), graph: { ...emptyCanvas().graph, bindings: [modelBinding('model', unsetConnection())] }, connectionSelections: { model: { connection: unsetConnection(), preference: { savedConnectionId: null, autoRestore: false } } } };
  expect(chosenSelection(carried)).toBeUndefined();
  expect(adoptConnection(carried, chosenSelection(mine)).graph.bindings[0]).toMatchObject({ bindingId: 'model', endpoint: 'https://api.moonshot.cn/v1', model: 'kimi-model' });
});
