// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { canvasEdge, canvasNode } from '../../../../../tests/fixtures/canvas';
import { emptyCanvas } from '../../editor/sharedcanvas/state';
import type { CanvasDocument } from '../../editor/sharedcanvas/state';
import { demoGraph } from '../../demo/graphs';
import { gatherModules } from '../../editor/modules';
import { reconcile, removeFromCanvas } from '../../editor/sharedcanvas/module-edit';
import { moduleOfCard } from '../../../../../packages/levels/src/modules';
import { moduleWires } from '../../../../../packages/levels/src/module-wires';
import { LOOP_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { StructuredValue } from './StructuredValue';
import { BranchChoice, Conversation, diagnosticText, leftoverWireHint, nodeName, PassageToFind, ToolResults, WireList } from './learner-views';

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

it('“发给模型的消息”后面写一起发过去的工具：名字和说明；这次没带工具，就没有这一格', () => {
  const tool = (name: string, description: string) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties: { url: { type: 'string' } } } } });
  const sent = (tools: unknown[]) => { cleanup(); return render(<Conversation call={{ activationId: 'a', request: { bindingId: 'b', messages: [{ role: 'system', content: '你在 AI 驿站接待客人。' }, { role: 'user', content: '一封信最重能寄多少？' }], maxOutputTokens: 100, tools, requiredCapabilities: [] }, response: { callId: 'c', message: { role: 'assistant', content: '我去查查。' }, completion: 'complete', finishReason: 'stop', usage: null } } as never} />).container; };
  const view = sent([tool('read_webpage', '读一个网页。'), tool('remember', '')]), block = view.querySelector('.detail-sent-tools')!;
  expect([...block.querySelectorAll('li')].map(row => row.textContent)).toEqual(['read_webpage：读一个网页。', 'remember']); expect(block.textContent).toContain('工具定义');
  // 排在几条消息后面、回复前面；它不是消息，气泡圈的那几条还是那几条。
  expect([...view.querySelector('section')!.children].map(part => part.className || part.textContent)).toEqual(['发给模型的消息', 'detail-messages', 'detail-sent-tools', '模型的回复', 'detail-messages']); expect(view.querySelectorAll('.detail-messages')[0]!.children).toHaveLength(2);
  expect(sent([]).textContent).not.toContain('工具定义');
});

it('对照两封信：在发给模型的消息里标清本次来信、历史问答和工牌，不把工具请求或这次回信标成历史', () => {
  const sources = (...roles: string[]) => {
    const messages = roles.map(role => ({ role, content: '内容' }));
    const view = render(<Conversation call={{ request: { messages }, response: { message: { role: 'assistant', content: '这次的回答' } } } as never} />);
    return [...view.container.querySelectorAll('.detail-messages li')].map(row => row.querySelector('.detail-origin')?.textContent ?? null);
  };
  expect(sources('user')).toEqual(['本次来信', null]);
  expect(sources('system', 'user', 'assistant', 'user')).toEqual(['工牌', '历史消息 · 来信', '历史消息 · 回信', '本次来信', null]);
  expect(sources('system', 'user', 'assistant', 'tool')).toEqual(['工牌', '本次来信', null, '本轮新增 · 工具结果', null]);
  const messages = [{ role: 'user', content: '来信' }, { role: 'assistant', tool_calls: [{ function: { name: 'read_webpage' } }] }, { role: 'tool', content: '原文' }];
  const ui = render(<Conversation call={{ request: { messages }, response: { message: { role: 'assistant', content: '答复' } } } as never} />);
  expect([...ui.container.querySelectorAll('.detail-origin')].map(item => item.textContent)).toEqual(['本次来信', '本轮新增 · 原始响应', '本轮新增 · 工具结果']);
});

it('判断组件按那次的执行出口和原来的线解释去向，展示请求或回信', () => {
  const { graph } = doc([['branch', 'branch.tools'], ['fetch', 'tools.execute'], ['end', 'output']], [
    ['ask', 'branch', 'true', 'fetch', 'enter', 'control'], ['reply', 'branch', 'false', 'end', 'enter', 'control'],
  ]);
  const show = (exit: string, message: object) => <BranchChoice graph={graph} nodeId="branch" exit={exit} inputs={{ toolRequests: { message: { role: 'assistant', ...message } } }} />;
  const view = render(show('true', { tool_calls: [{ function: { name: 'read_webpage' } }] }));
  expect(view.container.textContent).toContain('有请求 → Tool Use');
  expect(view.container.textContent).toContain('请求工具 read_webpage');
  view.rerender(show('false', { content: '平信最重 20 克' }));
  expect(view.container.textContent).toContain('无请求 → 实际输出');
  expect(view.container.textContent).toContain('平信最重 20 克');
  expect(view.container.textContent).not.toContain('read_webpage');
  graph.edges = [];
  view.rerender(show('false', { content: '回答' }));
  expect(view.container.textContent).not.toContain('实际输出');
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
  const results = [{ tool_call_id: 'a', status: 'success', value: { title: '搬家转寄办法', textContent: body } }], ui = (find: string | null) => <div data-panel style={{ overflowY: 'auto' }}><PassageToFind.Provider value={find ? { text: find } : null}><ToolResults results={results} /></PassageToFind.Provider></div>;
  const view = render(ui(passage)), panel = view.container.querySelector<HTMLElement>('[data-panel]')!, mark = () => view.container.querySelector('mark'), text = () => view.container.querySelector('.fetched-page-text')!.textContent;
  // 面板比正文矮，那一段在下面 900 像素处。
  Object.defineProperties(panel, { scrollHeight: { value: 2000 }, clientHeight: { value: 400 } }); panel.getBoundingClientRect = () => new DOMRect(0, 0, 300, 400);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 900, 300, 40));
  expect(mark()).toBeNull(); fireEvent.click(view.getByRole('button', { name: /^看全文/ })); expect(mark()?.textContent).toBe(passage); expect(text()).toBe(body); expect(panel.scrollTop).toBe(720);
  fireEvent.click(view.getByRole('button', { name: '收起' })); expect(mark()).toBeNull(); fireEvent.click(view.getByRole('button', { name: /^看全文/ })); expect(mark()).toBeTruthy();
  for (const find of [null, '正文里没有这一句']) { view.rerender(ui(find)); expect(mark()).toBeNull(); expect(text()).toBe(body); }
  vi.restoreAllMocks();
});

it('有找网址按钮时仍能自己读。主动定位才展开并标亮，收起后不记答案，没找到不放按钮', () => {
  const passage = '另见 https://example.com/page', body = `${'开头很长。'.repeat(32)}\n\n${'中间的细节。'.repeat(29)}\n\n${passage}`;
  const results = [{ tool_call_id: 'a', status: 'success', value: { title: '第一份资料', textContent: body } }];
  const ui = (text: string) => <PassageToFind.Provider value={{ text, action: '在第一份资料里找网址' }}><ToolResults results={results} /></PassageToFind.Provider>;
  const view = render(ui(passage)), mark = () => view.container.querySelector('mark');
  const toggle = (name: string | RegExp) => fireEvent.click(view.getByRole('button', { name }));
  expect(mark()).toBeNull(); toggle(/^看全文/); expect(mark()).toBeNull(); toggle('收起');
  toggle('在第一份资料里找网址'); expect(mark()?.textContent).toBe(passage);
  expect(view.container.querySelector('.fetched-page-text')!.textContent).toBe(body);
  toggle('收起'); toggle(/^看全文/); expect(mark()).toBeNull();
  toggle('在第一份资料里找网址'); expect(mark()?.textContent).toBe(passage);
  view.rerender(ui('另一段')); expect(view.queryByRole('button', { name: '在第一份资料里找网址' })).toBeNull(); expect(mark()).toBeNull();
});

it('“连线”写的是画布上看得见的：收在模块里的写模块卡，在模块里面看写输入块、输出块；断开给的是画布上那一段的编号', () => {
  const graph = demoGraph('build-loop'), value: CanvasDocument = { ...emptyCanvas(), graph }; value.editorState = { ...value.editorState, groups: gatherModules(graph, []) };
  const cut = vi.fn(), list = (nodeId: string, document = value) => { cleanup(); return [...render(<WireList document={document} nodeId={nodeId} onRemove={cut} />).container.querySelectorAll('li')]; }, texts = (nodeId: string, document = value) => list(nodeId, document).map(row => row.querySelector('span')!.textContent);
  expect(texts('call')).toContain('右边“工具请求”→ 工具执行的“工具请求”'); expect(texts('history')).toEqual(expect.arrayContaining(['左边“历史上下文”← 上下文组装的“消息列表”', '左边“再次执行”← 工具执行的“再转一圈”']));
  expect(texts('tool')).toEqual(expect.arrayContaining(['左边“工具请求”← 输入块的“工具请求”', '左边“进入”← 输入块的“进入”', '右边“工具结果”→ “工具执行”里的更新本轮上下文的“新增内容”'])); expect(texts('got')).toContain('右边“继续”→ 输出块的“再转一圈”');
  // 没收成模块的，一个字都没变。
  expect(texts('call', { ...value, editorState: { ...value.editorState, groups: [] } })).toContain('右边“工具请求”→ Tool Use的“工具请求”');
  const row = list('call').find(item => item.textContent!.includes('工具执行'))!; fireEvent.click(row.querySelector('button')!); expect(cut).toHaveBeenCalledExactlyOnceWith('data/call:toolRequests/module-tools:toolRequests');
  // 只接了外面那一头的，也列得出来、断得开。
  const half = removeFromCanvas(value, [], ['data/module-tools:toolRequests/tool:toolRequests']); expect(half.graph.edges.some(edge => edge.id === 'call-tool')).toBe(false); expect(texts('call', half)).toContain('右边“工具请求”→ 工具执行的“工具请求”');
});
it('两张“更新本轮上下文”：设置和报错里说它在哪里，不写画布上没有的编号；只有一张的只写名字；分不清的才留着编号；起过名字的用起的名字', () => {
  const graph = demoGraph('build-loop'), of = (level: 'call-tools' | 'build-loop', collected: boolean, names: Record<string, string> = {}): CanvasDocument => { const own = demoGraph(level), value = emptyCanvas(); return { ...value, graph: own, editorState: { ...value.editorState, displayNames: names, groups: collected ? gatherModules(own, []) : [] } }; };
  const kept = of('build-loop', true), loose = of('build-loop', false); expect([nodeName(kept, 'got'), nodeName(kept, 'said'), nodeName(kept, 'call'), nodeName(kept, 'gone')]).toEqual(['“工具执行”里的更新本轮上下文', '外面的更新本轮上下文', 'LLM Call', '已删除的组件']);
  expect(diagnosticText({ code: 'MISSING_INPUT', message: 'missing', nodeId: 'got', path: ['content'] }, kept)).toBe('“工具执行”里的更新本轮上下文 左边的“新增内容”还没连线。');
  expect(diagnosticText({ code: 'CANVAS_ENTRY_MULTIPLE', message: 'two starts', nodeId: 'said', path: ['nodes', 'said', 'entry', 'got'] }, kept)).toContain('外面的更新本轮上下文 和 “工具执行”里的更新本轮上下文 前面都没有接执行线');
  // 还没收成“工具执行”：两张都在外面，说接在谁后面；执行线也没接，才用编号。
  expect([nodeName(loose, 'said'), nodeName(loose, 'got')]).toEqual(['更新本轮上下文（接在“LLM Call”后面）', '更新本轮上下文（接在“Tool Use”后面）']);
  const bare = { ...loose, graph: { ...graph, edges: graph.edges.filter(edge => edge.kind === 'data') } }; expect([nodeName(bare, 'said'), nodeName(bare, 'got')]).toEqual(['更新本轮上下文 1', '更新本轮上下文 2']);
  expect(nodeName(of('build-loop', true, { got: '记结果' }), 'got')).toBe('记结果'); expect(kept.editorState.displayNames).toEqual({});
});
it('在设置里断开，和在画布上删那根线，结果一模一样：第三、四关每一根都试一遍', () => {
  for (const level of ['call-tools', 'build-loop'] as const) {
    const graph = demoGraph(level), value: CanvasDocument = { ...emptyCanvas(), graph }; value.editorState = { ...value.editorState, groups: gatherModules(graph, []) }; let tried = 0;
    for (const wire of moduleWires({ graph, groups: value.editorState.groups! }).wires) {
      // 画布删线直接用 removeFromCanvas；设置里断开，还要过一遍 reconcile。
      const deleted = removeFromCanvas(value, [], [wire.id]); expect(reconcile(value, { ...value, graph: deleted.graph, editorState: deleted.editorState }), wire.id).toEqual(deleted); tried++;
      // 断的是哪一段就少哪一段，隔着模块口的另一段还在。
      const left = moduleWires({ graph: deleted.graph, groups: deleted.editorState.groups! }).wires.map(item => item.id); expect(left).not.toContain(wire.id);
      for (const end of [wire.from, wire.to]) if (moduleOfCard(end.nodeId)) expect(left.some(id => id.includes(`${end.nodeId}:${end.port}`)), wire.id).toBe(true);
    }
    expect(tried).toBeGreaterThan(8);
  }
});
it('第四关的信连着格式一起数，说清哪些是格式；别的长文字照旧只说几个字', () => {
  const { text, format } = LOOP_LETTERS.moving, line = (value: string) => { cleanup(); return render(<StructuredValue value={value} />).container.querySelector('.detail-long p')!.textContent; };
  expect(line(text)).toBe(`共 ${text.length} 个字：前面 ${format.length} 个字是查阅要求和资料卡格式，客人自己写的在后面`); expect(line('长'.repeat(400))).toBe('共 400 个字');
});
