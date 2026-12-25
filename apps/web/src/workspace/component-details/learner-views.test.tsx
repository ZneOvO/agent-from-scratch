// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { canvasEdge, canvasNode } from '../../../../../tests/fixtures/canvas';
import { emptyCanvas } from '../../editor/sharedcanvas/state';
import type { CanvasDocument } from '../../editor/sharedcanvas/state';
import { diagnosticText, leftoverWireHint, PassageToFind, ToolResults, WireList } from './learner-views';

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
  expect(diagnosticText({ code: 'CANVAS_ENTRY_MULTIPLE', message: 'two starts', nodeId: 'call', path: ['nodes', 'call', 'entry', 'tool'] }, canvas)).toBe('执行线还没接完：LLM Call 和 Tool Use 前面都没有接执行线，不知道先轮到谁。从前一个组件的“继续”，接到后一个的“进入”。');
  // 说不出是哪两个的，也还是一句完整的话。
  expect(diagnosticText({ code: 'CANVAS_ENTRY_MULTIPLE', message: 'two starts', path: [] }, canvas)).toBe('执行线还没接完，不知道先轮到谁。从前一个组件的“继续”，接到后一个的“进入”。');
  expect(diagnosticText({ code: 'CANVAS_ENTRY_CYCLE', message: 'cycle', path: [] }, canvas)).toContain('找不到从哪开始');
});

it('“消息组装”自己接自己：说清是哪张、哪两个口；别的绕成一圈，照旧说', () => {
  const own = doc([['past', 'input.history'], ['compose', 'messages.build'], ['call', 'llm.call']], [['a', 'compose', 'messages', 'compose', 'history'], ['b', 'compose', 'messages', 'call', 'messages']]);
  // 编译报在哪张卡上都一样。
  for (const nodeId of ['compose', 'call']) expect(diagnosticText({ code: 'DATA_CYCLE', message: 'cycle', nodeId }, own)).toBe('“消息组装”的“消息列表”接到了它自己的“历史消息”。删掉这根线，“历史消息”接左边那张历史消息。');
  expect(diagnosticText({ code: 'DATA_CYCLE', message: 'cycle', nodeId: 'call' }, doc([['call', 'llm.call']], []))).toContain('请用循环历史');
});
it('Tool Use 没收到工具请求时，说清是她没说要用工具，不说“还没有中文说明”', () => {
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
  const four = doc([['call', 'llm.call'], ['tools', 'tools.execute'], ['back', 'round.append'], ['out', 'output']], [['r', 'tools', 'results', 'out', 'toolResults'], ['t', 'call', 'text', 'out', 'text']]);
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

it('引导让人找的那一段：点“看全文”以后标亮并滚到它，正文一个字不变；收起、没让找、正文里没有，都不标', () => {
  const passage = '单子怎么填，写在《转寄单填写说明》里。', body = `${'这里是开头。'.repeat(30)}\n\n${passage}\n\n${'这里是后面。'.repeat(30)}`;
  const results = [{ tool_call_id: 'a', status: 'success', value: { title: '搬家转寄办法', textContent: body } }], ui = (find: string | null) => <div data-panel style={{ overflowY: 'auto' }}><PassageToFind.Provider value={find}><ToolResults results={results} /></PassageToFind.Provider></div>;
  const view = render(ui(passage)), panel = view.container.querySelector<HTMLElement>('[data-panel]')!, mark = () => view.container.querySelector('mark'), text = () => view.container.querySelector('.fetched-page-text')!.textContent;
  // 面板比正文矮，那一段在下面 900 像素处。
  Object.defineProperties(panel, { scrollHeight: { value: 2000 }, clientHeight: { value: 400 } }); panel.getBoundingClientRect = () => new DOMRect(0, 0, 300, 400);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 900, 300, 40));
  expect(mark()).toBeNull(); fireEvent.click(view.getByRole('button', { name: /^看全文/ })); expect(mark()?.textContent).toBe(passage); expect(text()).toBe(body); expect(panel.scrollTop).toBe(720);
  fireEvent.click(view.getByRole('button', { name: '收起' })); expect(mark()).toBeNull(); fireEvent.click(view.getByRole('button', { name: /^看全文/ })); expect(mark()).toBeTruthy();
  for (const find of [null, '正文里没有这一句']) { view.rerender(ui(find)); expect(mark()).toBeNull(); expect(text()).toBe(body); }
  vi.restoreAllMocks();
});
