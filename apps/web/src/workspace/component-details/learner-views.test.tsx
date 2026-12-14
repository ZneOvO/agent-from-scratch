// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { canvasEdge, canvasNode } from '../../../../../tests/fixtures/canvas';
import { emptyCanvas } from '../../editor/sharedcanvas/state';
import type { CanvasDocument } from '../../editor/sharedcanvas/state';
import { diagnosticText, leftoverWireHint, WireList } from './learner-views';

afterEach(cleanup);
function doc(nodes: [string, string][], edges: [string, string, string, string, string, ('data' | 'control')?][]): CanvasDocument {
  const value = emptyCanvas();
  value.graph.nodes = nodes.map(([id, kind]) => canvasNode(id, kind));
  value.graph.edges = edges.map(([id, from, out, to, port, kind]) => canvasEdge(id, from, out, to, port, kind));
  return value;
}

it('explains the missing control lines of level four in plain words', () => {
  const text = diagnosticText({ code: 'EXPLICIT_CONTROL_REQUIRED', message: 'Loop, branch and history return require learner-connected control edges' }, emptyCanvas());
  expect(text).toContain('从这里开始运行');
  expect(text).toContain('“继续”连到下一个组件的“进入”');
  expect(text).not.toMatch(/显示开发信息|[A-Za-z]{6,}/);
});

it('names the line left over from level one once the messages input is used', () => {
  const nodes: [string, string][] = [['input', 'input.current'], ['build', 'messages.build'], ['call', 'llm.call'], ['out', 'output']];
  expect(leftoverWireHint(doc(nodes, [['a', 'input', 'text', 'call', 'text'], ['b', 'call', 'text', 'out', 'text']]))).toBeUndefined();
  const hint = leftoverWireHint(doc(nodes, [['a', 'input', 'text', 'call', 'text'], ['m', 'build', 'messages', 'call', 'messages'], ['b', 'call', 'text', 'out', 'text']]));
  expect(hint).toContain('LLM Call 左边还留着上一关的“文本”线');
  expect(hint).toContain('删除这根线');
});

it('tells which output line to keep: tool results in level three, messages in level four', () => {
  const three = doc([['call', 'llm.call'], ['tools', 'tools.execute'], ['out', 'output']], [['t', 'call', 'text', 'out', 'text'], ['r', 'tools', 'results', 'out', 'toolResults']]);
  expect(leftoverWireHint(three)).toMatch(/留“工具结果”.*连到 “文本”/);
  const four = doc([['tools', 'tools.execute'], ['back', 'messages.appendToolResults'], ['out', 'output']], [['r', 'tools', 'results', 'out', 'toolResults'], ['m', 'back', 'messages', 'out', 'messages']]);
  expect(leftoverWireHint(four)).toMatch(/留“消息列表”.*连到 “工具结果”/);
});

it('lets the learner disconnect a wire from the component panel list', () => {
  const remove = vi.fn();
  const value = doc([['input', 'input.current'], ['call', 'llm.call']], [['a', 'input', 'text', 'call', 'text']]);
  const view = render(<WireList document={value} nodeId="call" onRemove={remove} />);
  fireEvent.click(view.getByRole('button', { name: /断开：左边“文本”/ }));
  expect(remove).toHaveBeenCalledWith('a');
  view.rerender(<WireList document={value} nodeId="call" />);
  expect(view.queryByRole('button')).toBeNull();
});
