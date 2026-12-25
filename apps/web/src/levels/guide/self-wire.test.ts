// 自己接自己的线：哪几种卡会这样，话怎么说。能接上，不拦。
import { expect, it } from 'vitest';
import { canvasConnectionError, CANVAS_COMPONENTS, isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { canvasEdge, canvasNode } from '../../../../../tests/fixtures/canvas';
import { emptyCanvas } from '../../editor/sharedcanvas/state';
import { selfWires, selfWireText } from './self-wire';

const graphOf = (kinds: readonly string[], ...edges: [string, string, string, string][]) => ({ ...emptyCanvas().graph, nodes: kinds.map(kind => canvasNode(kind, kind)), edges: edges.map(([from, out, to, into], index) => canvasEdge(`e${index}`, from, out, to, into)) });

it('左右两边对得上、只给数据的，就这三种；接得上，也认得出来', () => {
  const found = CANVAS_COMPONENTS.filter(item => isDataOnlyKind(item.kind)).flatMap(({ kind, ports }) => ports.filter(port => port.direction === 'output').flatMap(out => ports.filter(port => port.direction === 'input').flatMap(into => {
    const graph = graphOf([kind], [kind, out.name, kind, into.name]); return canvasConnectionError(graph, graph.edges[0]!) ? [] : selfWires(graph).map(item => `${item.kind}：${item.from} → ${item.to}`);
  })));
  expect(found).toEqual(['messages.build：messages → history', 'skills.list：system → system', 'memory.notes：system → system']);
});
it('说清是哪张卡、哪两个口，删掉以后两边该接什么', () => {
  const said = (kinds: readonly string[], kind: string, out: string, into: string) => { const graph = graphOf(kinds, [kind, out, kind, into]); return selfWireText(selfWires(graph)[0]!, graph).whole; };
  expect(said(['system.prompt', 'messages.build', 'skills.list'], 'skills.list', 'system', 'system')).toBe('“Skill 清单”的右边接到了它自己的左边。删掉这根线，左边接系统提示，右边接消息组装。');
  expect(said(['system.prompt', 'messages.build', 'skills.list', 'memory.notes'], 'memory.notes', 'system', 'system')).toBe('“长期记忆”的右边接到了它自己的左边。删掉这根线，左边接 Skill 清单，右边接消息组装。');
  expect(said(['system.prompt', 'messages.build', 'skills.list', 'memory.notes'], 'skills.list', 'system', 'system')).toBe('“Skill 清单”的右边接到了它自己的左边。删掉这根线，左边接系统提示，右边接长期记忆。');
  expect(said(['messages.build', 'session.load'], 'messages.build', 'messages', 'history')).toBe('“消息组装”的“消息列表”接到了它自己的“历史消息”。删掉这根线，“历史消息”接载入会话。');
  expect(said(['messages.build', 'input.history'], 'messages.build', 'messages', 'history')).toBe('“消息组装”的“消息列表”接到了它自己的“历史消息”。删掉这根线，“历史消息”接左边那张历史消息。');
});
it('接给别的卡的、做事的卡，不算', () => {
  expect(selfWires(graphOf(['skills.list', 'messages.build', 'llm.call'], ['skills.list', 'system', 'messages.build', 'system'], ['llm.call', 'text', 'llm.call', 'text']))).toEqual([]);
});
