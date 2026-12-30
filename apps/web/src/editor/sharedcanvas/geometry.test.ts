import { expect, it } from 'vitest';
import { TEACHING_COMPONENTS } from '../../../../../packages/capabilities/src';
import { moduleGeometry, nodeGeometry, nodePortAnchor, portTargetSize, projectNodes } from './geometry';
import { referenceDocument } from './harness/interaction-fixtures';

it('小于 50% 只缩放全图，不再撑高卡片或扩大端口盖住相邻的线', () => {
  for (const component of TEACHING_COMPONENTS) {
    expect(nodeGeometry(component.ports, component.title, 0.2, component.kind)).toEqual(nodeGeometry(component.ports, component.title, 0.5, component.kind));
  }
  expect(portTargetSize(0.2)).toBe(portTargetSize(0.5));
});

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
it('模块卡：口的字写全，字再长也不截断；口和口之间放得下 24 像素的点击范围；里面装几样，卡都一样宽', () => {
  const port = (name: string, direction: 'input' | 'output') => ({ name, direction, type: 'text' as const, required: false });
  // 两边的字都很长：卡片变宽，左右的字碰不到一起。
  const long = '一个名字很长很长的口一二三四', wide = moduleGeometry([port(long, 'input'), port(long, 'output')], '工具执行');
  expect(wide.width).toBeGreaterThan(2 * long.length * 19 + 2 * wide.labelInset); expect(moduleGeometry([port('消息列表', 'output')], '上下文组装').width).toBe(moduleGeometry([port('进入', 'input')], '工具执行').width);
  for (const zoom of [0.5, 0.8, 1, 1.5]) { const card = moduleGeometry([port('进入', 'input'), port('工具请求', 'input'), port('再转一圈', 'output')], '工具执行', zoom), [first, second, out] = card.ports; expect(second!.y - first!.y).toBeGreaterThan(portTargetSize(zoom)); expect(out!.y).toBe(second!.y); expect(out!.x).toBe(card.width); expect(first!.y).toBeGreaterThan(card.headingHeight); }
});
