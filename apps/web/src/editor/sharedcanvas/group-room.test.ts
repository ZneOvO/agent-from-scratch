import { expect, it } from 'vitest';
import type { CanvasEditorState, CanvasGraph, EditorGroup } from '@agent-learning/contracts';
import { demoGraph } from '../../demo/graphs';
import { setCollapsed, ungroup } from '../groups';
import { projectNodes } from './geometry';
import { closestCompatiblePort } from './gestures';
import { groupDisplay, wireGeometry } from './group-display';
import type { GroupDisplay } from './group-display';
import { displayBoxes, roomToOpen, shifted } from './group-room';
import { arrangeCanvas } from './layout';

const label = (id: string, port: string) => `${id} · ${port}`;
const show = (graph: CanvasGraph, editor: Pick<CanvasEditorState, 'positions' | 'edgeCurves' | 'groups'>) => groupDisplay(graph, editor, projectNodes(graph, {}, false, 1, 3), 1, label);
const crowded = (display: GroupDisplay) => { const boxes = displayBoxes(display); return boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y)); };
const STACK: EditorGroup = { id: 'g', name: '上下文组装', nodeIds: ['current', 'past', 'system', 'compose'], collapsed: true };
/** 组收着的时候点过“整理”：旁边的都挨着小卡片排。 */
function tidied(graph: CanvasGraph, groups: EditorGroup[]) {
  const start = { positions: arrangeCanvas(graph, {}), edgeCurves: {}, groups }, scene = show(graph, start), arranged = arrangeCanvas(scene.graph, scene.editor.positions, scene.projection), positions = { ...start.positions };
  for (const [id, at] of Object.entries(arranged)) { const card = scene.cards.find(item => item.id === id); if (!card) { positions[id] = at; continue; } for (const member of card.group.nodeIds) positions[member] = { x: positions[member]!.x + at.x - card.position.x, y: positions[member]!.y + at.y - card.position.y }; }
  return { positions, edgeCurves: {} as CanvasEditorState['edgeCurves'], groups };
}
it('收着的时候整理过，再展开：旁边的让开，谁也不压着谁；右边几样之间的距离不变，组里的不动', () => {
  for (const level of ['compose-messages', 'call-tools', 'build-loop'] as const) {
    const graph = demoGraph(level), editor = tidied(graph, [STACK]), before = show(graph, editor), opened = { ...editor, groups: setCollapsed([STACK], 'g', false) };
    expect(crowded(before), level).toEqual([]); expect(crowded(show(graph, opened)).length, `${level}：不让的话会压住`).toBeGreaterThan(0);
    const shifts = roomToOpen(before, show(graph, opened), 'g'), next = { ...opened, ...shifted(graph, opened, shifts) };
    expect(crowded(show(graph, next)), level).toEqual([]);
    for (const id of STACK.nodeIds) expect(next.positions[id], id).toEqual(editor.positions[id]);
    expect(next.positions.output!.x - next.positions.call!.x).toBe(editor.positions.output!.x - editor.positions.call!.x); expect(next.positions.call!.x).toBeGreaterThan(editor.positions.call!.x);
    // 反着挪回去，和原来一样。
    expect(shifted(graph, next, new Map([...shifts].map(([id, by]) => [id, { x: -by.x, y: -by.y }]))).positions).toEqual(editor.positions);
  }
});
it('拆开收着的组也一样让；本来就放得下，谁也不挪；组已经是展开的，也不挪', () => {
  const graph = demoGraph('compose-messages'), editor = tidied(graph, [STACK]), apart = { ...editor, groups: ungroup([STACK], 'g') };
  const shifts = roomToOpen(show(graph, editor), show(graph, apart), 'g'); expect(shifts.size).toBeGreaterThan(0); expect(crowded(show(graph, { ...apart, ...shifted(graph, apart, shifts) }))).toEqual([]);
  const wide = { positions: arrangeCanvas(graph, {}), edgeCurves: {}, groups: [STACK] }, open = { ...wide, groups: setCollapsed([STACK], 'g', false) };
  expect(roomToOpen(show(graph, wide), show(graph, open), 'g').size).toBe(0); expect(roomToOpen(show(graph, open), show(graph, open), 'g').size).toBe(0);
});
it('挨在下面的往下让，挨在上面的往上让；另一个收着的组整组一起挪；线的控制点跟着走', () => {
  const graph = demoGraph('call-tools'), other: EditorGroup = { id: 'h', name: '出口', nodeIds: ['tool', 'output'], collapsed: true };
  // 小卡片宽 264、高约 193：下面、上面、右边各贴着一样。
  const positions = { current: { x: 0, y: 0 }, system: { x: 0, y: 200 }, past: { x: 0, y: 400 }, compose: { x: 336, y: 100 }, definitions: { x: 0, y: 230 }, call: { x: 0, y: -260 }, tool: { x: 336, y: 0 }, output: { x: 672, y: 0 } };
  const editor = { positions, edgeCurves: { 'tool-output': [{ x: 640, y: 50 }], 'call-tool': [{ x: 300, y: -50 }] }, groups: [STACK, other] }, opened = { ...editor, groups: setCollapsed([STACK, other], 'g', false) };
  const shifts = roomToOpen(show(graph, editor), show(graph, opened), 'g'), next = { ...opened, ...shifted(graph, opened, shifts) };
  expect(shifts.get('definitions')).toMatchObject({ x: 0 }); expect(shifts.get('definitions')!.y).toBeGreaterThan(0); expect(shifts.get('call')!.y).toBeLessThan(0);
  expect(shifts.get('tool')).toEqual(shifts.get('output')); expect(shifts.get('tool')!.x).toBeGreaterThan(0); expect(crowded(show(graph, next))).toEqual([]);
  // 两头挪得一样远的线，控制点一起挪；两头挪得不一样的留在原处。
  expect(next.edgeCurves).toEqual({ 'tool-output': [{ x: 640 + shifts.get('tool')!.x, y: 50 }], 'call-tool': [{ x: 300, y: -50 }] });
});
it('组收着时拉线：整张卡片都算，接的是组里真组件的口，位置就在卡片上露出来的地方；没露出来的口接不到', () => {
  const graph = demoGraph('call-tools'), editor = tidied(graph, [STACK]), scene = show(graph, editor), card = scene.cards[0]!, projection = wireGeometry(graph, editor.positions, projectNodes(graph, {}, false, 1, 3), scene);
  const wire = graph.edges.find(edge => edge.to.nodeId === 'call' && edge.to.port === 'messages')!, shown = card.ports.find(port => port.nodeId === wire.from.nodeId && port.port === wire.from.port)!, anchor = card.geometry.ports.find(port => port.name === shown.name && port.direction === 'output')!;
  const draft = { fixed: { nodeId: 'call', port: 'messages', direction: 'input' }, moving: 'output', replacing: wire.id } as const;
  // 停在卡片左下角，离那个口远远超过 36px，也接得上。
  const { target } = closestCompatiblePort(graph, editor.positions, draft, { x: card.position.x + 6, y: card.position.y + card.geometry.height - 6 }, 1, undefined, undefined, projection);
  expect(target?.endpoint).toEqual({ ...wire.from, direction: 'output' }); expect(target?.distance).toBeGreaterThan(36);
  expect(target?.point).toEqual({ x: card.position.x + anchor.x, y: card.position.y + anchor.y });
  // 组里各样之间的口没露在卡片上：不在可接的口里。
  expect([...projection].filter(([id]) => STACK.nodeIds.includes(id)).flatMap(([id, own]) => own.ports.map(port => `${id}:${port.direction}:${port.name}`)).sort()).toEqual(card.ports.map(port => `${port.nodeId}:${port.direction}:${port.port}`).sort());
  // 没有收着的组，尺寸原样。
  const plain = projectNodes(graph, {}, false, 1, 3); expect(wireGeometry(graph, editor.positions, plain, show(graph, { ...editor, groups: [] }))).toBe(plain);
});
it('这一步要接的口收在组里：往里收的、往外给的都在卡片上露出来，不重复，也不带来线', () => {
  const graph = demoGraph('compose-messages'), editor = { positions: arrangeCanvas(graph, {}), edgeCurves: {}, groups: [STACK] }, geometry = projectNodes(graph, {}, false, 1, 3);
  const ports = (opened: Parameters<typeof groupDisplay>[5]) => groupDisplay(graph, editor, geometry, 1, label, opened).cards[0]!.ports.map(port => `${port.direction} ${port.nodeId}.${port.port}`), before = ports([]);
  expect(before).not.toContain('output system.text');
  const opened = ports([{ nodeId: 'system', port: 'text', direction: 'output' }, { nodeId: 'compose', port: 'system' }]);
  expect(opened.filter(item => !before.includes(item)).sort()).toEqual(['input compose.system', 'output system.text']); expect(ports([{ nodeId: 'compose', port: 'messages', direction: 'output' }, { nodeId: 'call', port: 'text', direction: 'output' }])).toEqual(before);
});
