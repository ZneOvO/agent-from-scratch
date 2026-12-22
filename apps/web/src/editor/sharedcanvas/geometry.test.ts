import { expect, it } from 'vitest';
import { TEACHING_COMPONENTS } from '../../../../../packages/capabilities/src';
import { groupGeometry, groupPortParts, NODE_WIDTH, nodeGeometry, nodePortAnchor, portTargetSize } from './geometry';
import { referenceDocument } from './harness/interaction-fixtures';
import { projectNodes } from './geometry';

it('each projected port lies on the body boundary with a separate 24 screen pixel target', () => {
  for (const zoom of [0.5, 0.65, 0.8, 1, 1.25, 1.5]) for (const component of TEACHING_COMPONENTS) {
    const geometry = nodeGeometry(component.ports, component.title, zoom), target = portTargetSize(zoom);
    expect(geometry.ports).toHaveLength(component.ports.length);
    expect(target * zoom).toBeGreaterThanOrEqual(24);
    expect(target * zoom).toBeLessThan(24.03);
    for (const port of geometry.ports) {
      expect(port.x).toBe(port.direction === 'input' ? 0 : geometry.width);
      expect(nodePortAnchor({ x: 125, y: 77 }, geometry, port.name, port.direction)).toEqual({ x: port.x + 125, y: port.y + 77 });
      for (const other of geometry.ports.filter(p => p !== port && p.direction === port.direction)) expect(Math.abs(other.y - port.y)).toBeGreaterThan(target);
      expect(port.y - target / 2).toBeGreaterThanOrEqual(geometry.headingHeight);
      expect(port.y + target / 2).toBeLessThan(geometry.bodyHeight);
    }
  }
});
it('compacts unused controls, retains connected sockets, and reserves long-name space', () => {
  const doc = referenceDocument(), hidden = projectNodes(doc.graph, {}, false), all = projectNodes(doc.graph);
  // 只给数据的组件没有执行端口，藏不藏都一样高；循环历史是起点，“进入”没接，藏起来就矮一截。
  expect(hidden.get('user')!.height).toBe(all.get('user')!.height);
  expect(hidden.get('memory')!.height).toBeLessThan(all.get('memory')!.height);
  for (const e of doc.graph.edges) {
    expect(hidden.get(e.from.nodeId)!.ports.some(p => p.direction === 'output' && p.name === e.from.port)).toBe(true);
    expect(hidden.get(e.to.nodeId)!.ports.some(p => p.direction === 'input' && p.name === e.to.port)).toBe(true);
  }
  const long = projectNodes(doc.graph, { llm: '很长的组件名称，需要在配置详情中读取完整文字' });
  expect(long.get('llm')!.headingHeight).toBeGreaterThan(all.get('llm')!.headingHeight);
  expect(long.get('llm')!.width).toBeGreaterThan(all.get('llm')!.width);
});
it('收起的组：口分两行写全，字再长也不截断；口和口之间放得下 24 像素的点击范围；名字太长不会把卡片撑得没边', () => {
  expect(groupPortParts('消息组装 · 消息列表')).toEqual({ owner: '消息组装', port: '消息列表' }); expect(groupPortParts('A · B · 文本')).toEqual({ owner: 'A · B', port: '文本' }); expect(groupPortParts('文本')).toEqual({ owner: '', port: '文本' });
  const port = (name: string, direction: 'input' | 'output') => ({ name, direction, type: 'text' as const, required: false });
  expect(groupGeometry([port('消息组装 · 消息列表', 'output')], '叠好的消息', 4).width).toBe(NODE_WIDTH);
  // 两边都是很长的组件名：卡片变宽，左右的字碰不到一起。
  const long = '一个名字很长很长的组件一二三四', wide = groupGeometry([port(`${long} · 文本`, 'input'), port(`${long} · 文本`, 'output')], '组', 2);
  expect(wide.width).toBeGreaterThan(2 * long.length * 14 + 2 * wide.labelInset);
  expect(groupGeometry([], '长'.repeat(40), 2).width).toBeLessThanOrEqual(380);
  for (const zoom of [0.5, 0.8, 1, 1.5]) { const card = groupGeometry([port('甲 · 文本', 'input'), port('乙 · 文本', 'input'), port('丙 · 文本', 'output')], '组', 3, zoom), [first, second, out] = card.ports; expect(second!.y - first!.y).toBeGreaterThan(portTargetSize(zoom)); expect(out!.y).toBe(second!.y); expect(out!.x).toBe(card.width); expect(first!.y).toBeGreaterThan(card.headingHeight); }
});
