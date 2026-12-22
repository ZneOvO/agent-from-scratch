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
  expect(text).toBe('有了判断和转圈，先去取资料还是先回信，得您来定。用执行线把做事的组件按先后接上。');
  expect(text).not.toMatch(/显示开发信息|[A-Za-z]{6,}/);
  // 起点自动定：两个起点时点出是哪两个，转成圈时说找不到从哪开始。
  const canvas = emptyCanvas();
  canvas.graph.nodes = [{ id: 'call', kind: 'llm.call', version: '2.0.0', config: {} }, { id: 'tool', kind: 'tools.execute', version: '2.0.0', config: {} }];
  expect(diagnosticText({ code: 'CANVAS_ENTRY_MULTIPLE', message: 'two starts', nodeId: 'call', path: ['nodes', 'call', 'entry', 'tool'] }, canvas)).toBe('有两个做事的组件都还没人轮到：LLM Call 和 Tool Use。用执行线把其中一个接到另一个后面。');
  expect(diagnosticText({ code: 'CANVAS_ENTRY_CYCLE', message: 'cycle', path: [] }, canvas)).toContain('找不到从哪开始');
});

it('Tool Use 没收到工具请求时，说清是她没填单子，不说“还没有中文说明”', () => {
  const canvas = doc([['tool', 'tools.execute']], []);
  const text = diagnosticText({ code: 'TOOL_BATCH_PROTOCOL', message: 'Batch requests must match every original assistant request in order.', nodeId: 'tool' }, canvas);
  expect(text).toContain('没有收到能执行的工具请求'); expect(text).toContain('资料的网址'); expect(text).not.toContain('还没有中文说明');
});

it('names the line left over from level one once the messages input is used', () => {
  const nodes: [string, string][] = [['input', 'input.current'], ['build', 'messages.build'], ['call', 'llm.call'], ['out', 'output']];
  expect(leftoverWireHint(doc(nodes, [['a', 'input', 'text', 'call', 'text'], ['b', 'call', 'text', 'out', 'text']]))).toBeUndefined();
  const hint = leftoverWireHint(doc(nodes, [['a', 'input', 'text', 'call', 'text'], ['m', 'build', 'messages', 'call', 'messages'], ['b', 'call', 'text', 'out', 'text']]));
  expect(hint).toContain('LLM Call 左边还留着上一关的“文本”线');
  expect(hint).toContain('删除这根线');
});

it('tells which output line to keep: tool results in level three, her reply in level four', () => {
  const three = doc([['call', 'llm.call'], ['tools', 'tools.execute'], ['out', 'output']], [['t', 'call', 'text', 'out', 'text'], ['r', 'tools', 'results', 'out', 'toolResults']]);
  expect(leftoverWireHint(three)).toMatch(/留“工具结果”.*连到 “文本”/);
  const four = doc([['call', 'llm.call'], ['tools', 'tools.execute'], ['back', 'messages.appendToolResults'], ['out', 'output']], [['r', 'tools', 'results', 'out', 'toolResults'], ['t', 'call', 'text', 'out', 'text']]);
  expect(leftoverWireHint(four)).toMatch(/留“文本”.*连到 “工具结果”/);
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
