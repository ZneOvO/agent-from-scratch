import { expect, it } from 'vitest';
import { TEACHING_COMPONENTS, TEACHING_SINGLETON_KINDS, teachingQuantity, teachingQuantityDiagnostics } from '../../../../../packages/capabilities/src';
import { CanvasGraphSchema } from '@agent-learning/contracts';
import { addIndependentNode, CanvasHistory, connectDocument, defaultConfig, emptyCanvas, parseCanvasDocument, removeElements } from './state';
import { fixtureCanvas, canvasEdge } from '../../../../../tests/fixtures/canvas';

it.each(TEACHING_SINGLETON_KINDS)('%s rejects new/copy atomically and delete/readd follows linear undo including wires', kind => {
  const empty = emptyCanvas(), node = { id: 'first', kind, version: '2.0.0' as const, config: defaultConfig(kind) };
  const first = addIndependentNode(empty, node, 'new');
  first.graph.edges = [canvasEdge('wire', 'first', 'text', 'other', 'text')];
  first.editorState.positions.first = { x: 13, y: 34 }; first.editorState.edgeCurves.wire = [{ x: 80, y: 50 }];
  const before = structuredClone(first);
  for (const operation of ['new', 'copy'] as const) expect(() => addIndependentNode(first, { ...node, id: 'second' }, operation)).toThrow('仅允许一个');
  expect(first).toEqual(before); expect(teachingQuantity(first.graph, kind)).toMatchObject({ count: 1, canAdd: false });
  expect(teachingQuantity(empty.graph, kind).canAdd).toBe(true);
  const history = new CanvasHistory(), deleted = removeElements(first, ['first'], []);
  history.record(first, deleted);
  const readded = addIndependentNode(deleted, { ...node, id: 'second' }); history.record(deleted, readded);
  expect(history.undo(readded)).toEqual(deleted); expect(history.undo(deleted)).toEqual(first);
  expect(history.redo(first)).toEqual(deleted); expect(history.redo(deleted)).toEqual(readded);
});
it.each(TEACHING_COMPONENTS.filter(c => !TEACHING_SINGLETON_KINDS.includes(c.kind)).map(c => c.kind))('%s remains repeatable; model bindings remain independent', kind => {
  const node = { id: 'a', kind, version: '2.0.0' as const, config: defaultConfig(kind) };
  const first = addIndependentNode(emptyCanvas(), node, 'new');
  const second = addIndependentNode(first, { ...first.graph.nodes[0]!, id: 'b' }, 'copy');
  expect(second.graph.nodes).toHaveLength(2); expect(teachingQuantityDiagnostics(second.graph)).toEqual([]);
  if (kind === 'llm.call') { expect(second.graph.bindings).toHaveLength(2); expect(second.graph.nodes[0]!.config.bindingId).not.toBe(second.graph.nodes[1]!.config.bindingId); }
});
it('legacy duplicates remain schema-readable and fully restorable; diagnostics locate every duplicate', () => {
  const document = emptyCanvas(); document.graph = fixtureCanvas('build-loop');
  for (const kind of TEACHING_SINGLETON_KINDS) document.graph.nodes.push({ ...structuredClone(document.graph.nodes.find(n => n.kind === kind)!), id: `old-${kind}` });
  expect(CanvasGraphSchema.parse(document.graph)).toEqual(document.graph);
  expect(parseCanvasDocument(document)).toEqual(document);
  const diagnostics = teachingQuantityDiagnostics(document.graph); expect(diagnostics).toHaveLength(10);
  expect(new Set(diagnostics.map(d => d.nodeId)).size).toBe(10);
  const history = new CanvasHistory(), repaired = removeElements(document, document.graph.nodes.filter(n => n.id.startsWith('old-')).map(n => n.id), []);
  history.record(document, repaired); expect(teachingQuantityDiagnostics(repaired.graph)).toEqual([]); expect(history.undo(repaired)).toEqual(document);
});
it('one tools definition fans out to independent models while an input retains its single-source/type rules', () => {
  const document = emptyCanvas(); document.graph = fixtureCanvas('call-tools');
  const withModel = addIndependentNode(document, { ...structuredClone(document.graph.nodes.find(n => n.id === 'call')!), id: 'second-call' });
  const wired = connectDocument(withModel, canvasEdge('fanout', 'definitions', 'tools', 'second-call', 'tools'));
  expect(wired.graph.edges.filter(e => e.from.nodeId === 'definitions')).toHaveLength(2);
  expect(teachingQuantityDiagnostics(wired.graph)).toEqual([]);
  expect(() => connectDocument(wired, canvasEdge('wrong-type', 'current', 'text', 'second-call', 'tools'))).toThrow();
  const replaced = connectDocument(wired, canvasEdge('second-source', 'call', 'text', 'compose', 'currentInput'));
  expect(replaced.graph.edges.filter(e => e.to.nodeId === 'compose' && e.to.port === 'currentInput').map(e => e.id)).toEqual(['second-source']);
  expect(wired.graph.edges.some(e => e.id === 'current-compose')).toBe(true);
});
