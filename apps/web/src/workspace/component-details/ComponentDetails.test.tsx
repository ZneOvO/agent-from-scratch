// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { fixtureCanvas, fixtureEditor } from '../../../../../tests/fixtures/canvas';
import { canvasBudgetLimits } from '../../../../../packages/levels/src';
import { ComponentDetails } from './ComponentDetails';
import type { ComponentDetailsProps } from './ComponentDetails';
import { applyConfigurationCommit, configurationCommitIsSemantic, configurationDraft, configurationRequest } from './configuration';
import type { ConfigurationCommitRequest } from './configuration';
import { safeDetailValue, visibleBinding } from './run-detail-model';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(cleanup);
function props(nodeId = 'call'): ComponentDetailsProps {
  return { documentKey: 'workspace:build-loop', nodeId, document: { graph: fixtureCanvas('build-loop'), editorState: structuredClone(fixtureEditor) }, shared: { limits: canvasBudgetLimits('build-loop'), target: { kind: 'teaching', round: 3, currentInput: 'current input', history: [] }, inputSourceLabel: '教学输入', toolDeclarationSource: 'shared' }, locked: false,
    view: { status: 'no-run', message: '尚未运行。', run: null, activations: [], configuration: null, difference: 'unknown' }, onRequestCommit: vi.fn(() => ({ ok: true as const })), onClose: vi.fn() };
}
it('every supported component exposes configuration, real ports, shared scope and the latest tab', () => {
  const base = props();
  for (const node of base.document.graph.nodes) {
    const view = render(<ComponentDetails {...base} nodeId={node.id} />);
    expect(view.getByRole('dialog')).toBeTruthy(); expect(view.getByRole('tab', { name: '配置' }).getAttribute('aria-selected')).toBe('true');
    expect(view.getByText('连线')).toBeTruthy(); expect(view.queryByText(/运行额度|组件身份与原始配置|完整原始 JSON/)).toBeNull();
    fireEvent.click(view.getByRole('tab', { name: '本轮详情' })); expect(view.getByText('尚未运行。')).toBeTruthy(); view.unmount();
  }
});
it('keeps invalid edits locally, commits all changes once, and cancellation makes no commit', async () => {
  const p = props(), before = structuredClone(p.document); let committed: ConfigurationCommitRequest | null = null;
  p.onRequestCommit = vi.fn((request: ConfigurationCommitRequest) => { committed = request; p.document = applyConfigurationCommit(p.documentKey, p.document, request, p.locked); return { ok: true as const }; });
  const view = render(<ComponentDetails {...p} />);
  fireEvent.change(view.getByLabelText('显示名称'), { target: { value: '我的模型' } }); fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '5000' } });
  fireEvent.click(view.getByRole('button', { name: '保存修改' })); expect(p.onRequestCommit).not.toHaveBeenCalled(); expect((view.getByLabelText('单次回复上限') as HTMLInputElement).value).toBe('5000'); expect(p.document).toEqual(before);
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '1024' } }); fireEvent.click(view.getByRole('button', { name: '保存修改' }));
  await waitFor(() => expect(p.onRequestCommit).toHaveBeenCalledTimes(1)); expect(committed).not.toBeNull(); expect(p.document.graph.nodes.find(n => n.id === 'call')!.config.maxOutputTokens).toBe(1024); expect(p.document.editorState.displayNames.call).toBe('我的模型');
  expect(p.document.graph.nodes.find(n => n.id === 'tool')).toEqual(before.graph.nodes.find(n => n.id === 'tool'));
  fireEvent.change(view.getByLabelText('显示名称'), { target: { value: '未提交' } }); fireEvent.click(view.getByRole('button', { name: '关闭' })); expect(p.onRequestCommit).toHaveBeenCalledTimes(1);
});
it('preserves focused input and unsubmitted text through polling and toggling tabs, and restores trigger focus on close', () => {
  const trigger = document.createElement('button'); document.body.append(trigger); trigger.focus(); const p = props('system'), view = render(<ComponentDetails {...p} />);
  const textarea = view.getByRole('textbox', { name: '系统提示' }); textarea.focus(); fireEvent.change(textarea, { target: { value: 'draft keeps its exact text' } });
  for (let i = 0; i < 6; i++) view.rerender(<ComponentDetails {...p} document={structuredClone(p.document)} view={{ ...p.view }} />);
  expect(document.activeElement).toBe(textarea); expect((textarea as HTMLTextAreaElement).value).toBe('draft keeps its exact text');
  fireEvent.click(view.getByRole('tab', { name: '本轮详情' })); fireEvent.click(view.getByRole('tab', { name: '配置' })); expect(view.getByRole('textbox', { name: '系统提示' })).toBe(textarea);
  fireEvent(view.getByRole('dialog'), new Event('cancel', { cancelable: true })); expect(p.onClose).toHaveBeenCalledTimes(1); expect(p.onRequestCommit).not.toHaveBeenCalled(); view.unmount(); expect(document.activeElement).toBe(trigger); trigger.remove();
});
it('enforces the semantic lock and preserves drafts when the lock arrives during editing', () => {
  const p = props('system'), view = render(<ComponentDetails {...p} />), textarea = view.getByRole('textbox', { name: '系统提示' });
  fireEvent.change(textarea, { target: { value: 'pending text' } }); view.rerender(<ComponentDetails {...p} locked />);
  expect(view.getByRole('button', { name: '保存修改' }).hasAttribute('disabled')).toBe(true); expect(textarea.closest('fieldset')?.disabled).toBe(true);
  fireEvent.click(view.getByRole('button', { name: '保存修改' })); expect(p.onRequestCommit).not.toHaveBeenCalled();
  view.rerender(<ComponentDetails {...p} locked={false} />); expect((textarea as HTMLTextAreaElement).value).toBe('pending text');
});
it('requests explicit shared edits and exposes no tool-name/arguments bypass fields', () => {
  const p = props('tool'), shared = vi.fn(); const view = render(<ComponentDetails {...p} onRequestSharedSettings={shared} />);
  expect(view.queryByLabelText('工具名称')).toBeNull(); expect(view.queryByLabelText('工具参数')).toBeNull(); fireEvent.click(view.getByRole('button', { name: '编辑工具定义' })); expect(shared).toHaveBeenCalledWith('tools'); expect(p.onClose).toHaveBeenCalled();
});
it('as a panel it holds no modal, closes on Escape, and keeps itself open for locating and shared settings', () => {
  const trigger = document.createElement('button'); document.body.append(trigger); trigger.focus();
  const p = props('tool'), shared = vi.fn(), locate = vi.fn(), showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
  const view = render(<ComponentDetails {...p} presentation="panel" onRequestSharedSettings={shared} onLocateNode={locate} />);
  expect(view.queryByRole('dialog')).toBeNull(); expect(showModal).not.toHaveBeenCalled();
  const panel = view.getByRole('complementary'); expect(panel.getAttribute('data-panel')).toBe('inspector');
  expect(document.activeElement).toBe(view.getByRole('tab', { name: '配置' }));
  fireEvent.click(view.getByRole('button', { name: '编辑工具定义' })); expect(shared).toHaveBeenCalledWith('tools');
  fireEvent.click(view.getByRole('button', { name: '在画布上找到它' })); expect(locate).toHaveBeenCalledWith('tool'); expect(p.onClose).not.toHaveBeenCalled();
  fireEvent.keyDown(view.getByRole('tab', { name: '配置' }), { key: 'Escape' }); expect(p.onClose).toHaveBeenCalledTimes(1);
  // Focus that already moved elsewhere is not pulled back; focus left nowhere returns to the opener.
  view.unmount(); expect(document.activeElement).toBe(trigger); showModal.mockRestore(); trigger.remove();
});
it('as a panel it reports unapplied edits, says why a save on leaving failed, and follows a tab request without losing them', () => {
  const p = props('system'), dirty = vi.fn(), leave = { reason: '系统提示太长了。', discard: vi.fn(), stay: vi.fn() };
  const ui = (extra: Partial<ComponentDetailsProps> = {}) => <ComponentDetails {...p} presentation="panel" onDirtyChange={dirty} {...extra} />;
  const view = render(ui()); expect(dirty).toHaveBeenLastCalledWith(false);
  fireEvent.change(view.getByRole('textbox', { name: '系统提示' }), { target: { value: 'typed here' } });
  expect(dirty).toHaveBeenLastCalledWith(true);
  // 关掉时会自动存，不用再写一句提醒（experience-interview.md 第十节第 18 条）；“保存修改”按钮还在。
  expect(view.container.textContent).not.toMatch(/自动保存|有修改/); expect(view.getByRole('button', { name: '保存修改' })).toBeTruthy();
  view.rerender(ui({ request: { tab: 'latest' } })); expect(view.getByRole('tab', { name: '本轮详情' }).getAttribute('aria-selected')).toBe('true');
  view.rerender(ui({ request: { tab: 'configuration' }, leavePrompt: leave }));
  expect((view.getByRole('textbox', { name: '系统提示' }) as HTMLTextAreaElement).value).toBe('typed here');
  expect(view.queryByRole('button', { name: '保存修改' })).toBeNull(); expect(view.getByRole('alert').textContent).toBe('这处修改没存上：系统提示太长了。');
  fireEvent.click(view.getByRole('button', { name: '继续编辑' })); expect(leave.stay).toHaveBeenCalledTimes(1);
  fireEvent.click(view.getByRole('button', { name: '放弃修改' })); expect(leave.discard).toHaveBeenCalledTimes(1);
  view.unmount(); expect(dirty).toHaveBeenLastCalledWith(false);
});
it('离开前外面可以替学习者存上（第 11 条）：存上了给空串，存不上给原因并翻回配置页', async () => {
  const p = props('call'), saver: NonNullable<ComponentDetailsProps['saver']> = { current: null }, commit = vi.fn(() => ({ ok: true as const }));
  const view = render(<ComponentDetails {...p} presentation="panel" saver={saver} onRequestCommit={commit} />);
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '0' } });
  fireEvent.click(view.getByRole('tab', { name: '本轮详情' }));
  let reason = ''; await act(async () => { reason = await saver.current!(); });
  expect(reason).not.toBe(''); expect(commit).not.toHaveBeenCalled();
  expect(view.getByRole('tab', { name: '配置' }).getAttribute('aria-selected')).toBe('true'); expect(view.getByText(reason)).toBeTruthy();
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '1024' } });
  await act(async () => { reason = await saver.current!(); });
  expect(reason).toBe(''); expect(commit).toHaveBeenCalledTimes(1); expect(view.getByText('已保存。')).toBeTruthy();
  // 运行中存不了，说清楚。
  fireEvent.change(view.getByLabelText('单次回复上限'), { target: { value: '512' } });
  view.rerender(<ComponentDetails {...p} presentation="panel" saver={saver} onRequestCommit={commit} locked />);
  await act(async () => { reason = await saver.current!(); });
  expect(reason).toContain('运行中'); expect(commit).toHaveBeenCalledTimes(1);
  view.unmount(); expect(saver.current).toBeNull();
});
it('画布上标了的问题，打开详情就列出来，两页都看得到（第 9、14 条）', () => {
  const p = props('call');
  const view = render(<ComponentDetails {...p} presentation="panel" issues={[{ run: false, text: 'LLM Call 左边的“消息列表”还没连线。' }]} />);
  expect(view.getByRole('alert', { name: '这个组件要处理的问题' }).textContent).toContain('这个组件有 1 处要改，改好才能运行');
  // 跑完核对没通过的：已经运行过了，不说“改好才能运行”。
  view.rerender(<ComponentDetails {...p} presentation="panel" issues={[{ run: false, judged: true, text: 'timesPerWeek 现在是 "3"，应该是数字 3。' }]} />);
  expect(view.getByRole('alert', { name: '这个组件要处理的问题' }).textContent).toContain('这次没通过，这个组件有 1 处要改'); expect(view.getByRole('alert', { name: '这个组件要处理的问题' }).textContent).not.toContain('才能运行');
  view.rerender(<ComponentDetails {...p} presentation="panel" issues={[{ run: false, text: 'LLM Call 左边的“消息列表”还没连线。' }]} />);
  expect(view.getByText('LLM Call 左边的“消息列表”还没连线。')).toBeTruthy();
  fireEvent.click(view.getByRole('tab', { name: '本轮详情' })); expect(view.getByText('LLM Call 左边的“消息列表”还没连线。')).toBeTruthy();
  view.rerender(<ComponentDetails {...p} presentation="panel" issues={[{ run: true, title: '这次没跑完：调用模型的次数用完了', text: '每次运行能调用模型的次数有上限。', steps: ['把次数调高。'] }]} />);
  const block = view.getByRole('alert', { name: '这个组件要处理的问题' });
  expect(block.dataset.kind).toBe('run'); expect(block.textContent).toContain('这次运行在这个组件上出了问题'); expect(block.textContent).toContain('把次数调高。');
  view.rerender(<ComponentDetails {...p} presentation="panel" issues={[]} />); expect(view.queryByRole('alert', { name: '这个组件要处理的问题' })).toBeNull();
});
it('as a panel it follows canvas changes to its node while nothing is typed, and never overwrites typed text', () => {
  const p = props('system'), view = render(<ComponentDetails {...p} presentation="panel" />);
  const changed = (text: string) => { const next = structuredClone(p.document); next.graph.nodes.find(n => n.id === 'system')!.config = { text }; return next; };
  view.rerender(<ComponentDetails {...p} presentation="panel" document={changed('from undo')} />);
  const textarea = view.getByRole('textbox', { name: '系统提示' }) as HTMLTextAreaElement; expect(textarea.value).toBe('from undo');
  fireEvent.change(textarea, { target: { value: 'my draft' } });
  view.rerender(<ComponentDetails {...p} presentation="panel" document={changed('later change')} />); expect(textarea.value).toBe('my draft');
});
it('the integration helper refuses stale document, node and lock before any atomic write', async () => {
  const p = props(); let request: ConfigurationCommitRequest | undefined;
  p.onRequestCommit = value => { request = value; return { ok: true }; }; const view = render(<ComponentDetails {...p} />); fireEvent.click(view.getByRole('button', { name: '保存修改' })); await waitFor(() => expect(request).toBeDefined());
  expect(() => applyConfigurationCommit('other-workspace', p.document, request!, false)).toThrow('工作区'); expect(() => applyConfigurationCommit(p.documentKey, p.document, request!, true)).toThrow('只读');
  const changed = structuredClone(p.document); changed.graph.nodes.find(n => n.id === 'call')!.config.maxOutputTokens = 128;
  expect(() => applyConfigurationCommit(p.documentKey, changed, request!, false)).toThrow('组件已变化');
});
it('never exposes credential fields or endpoint userinfo in structured readers', () => {
  expect(safeDetailValue({ api_key: 'private', authorization: 'Bearer private', receipt_tag: 'private', okay: { maxOutputTokens: 123, secret: 'private' } })).toEqual({ okay: { maxOutputTokens: 123 } });
  expect(visibleBinding({ endpoint: 'https://user:private@localhost/model?api_key=private#private', model: 'test' })).toEqual({ endpoint: 'https://localhost/model', model: 'test' });
});
it('keeps display-name-only commits outside semantic identity, while config edits are semantic', () => {
  const p = props(), node = p.document.graph.nodes.find(n => n.id === p.nodeId)!, draft = configurationDraft(p.document, node);
  const named = configurationRequest(p.documentKey, p.document, node, { ...draft, displayName: '名称变了' }, p.shared.limits);
  if (typeof named === 'string') throw Error(named);
  expect(configurationCommitIsSemantic(named)).toBe(false);
  expect(applyConfigurationCommit(p.documentKey, p.document, named, false).graph).toEqual(p.document.graph);
  expect(configurationCommitIsSemantic({ ...named, next: { ...named.next, config: { ...named.next.config, maxOutputTokens: 1024 } } })).toBe(true);
});
it('跟着任务走的关卡里，历史消息只列出来看，没有“查看和修改历史”；旧形式还能改', () => {
  const p = props('past'), shared = vi.fn(), history = [{ role: 'user' as const, content: '上一封信' }, { role: 'assistant' as const, content: '上一封回信' }];
  const guided = { ...p, shared: { ...p.shared, target: { kind: 'teaching' as const, round: 2, currentInput: '这次的信', history } }, letter: { title: '这次的来信', scope: '客人写的，不能改', text: '这次的信', history } };
  const view = render(<ComponentDetails {...guided} onRequestSharedSettings={shared} />);
  expect(view.getByText('上一封回信')).toBeTruthy(); expect(view.getByText('之前的信和回信，这里只能看')).toBeTruthy(); expect(view.queryByRole('button', { name: '查看和修改历史' })).toBeNull();
  view.unmount();
  const old = render(<ComponentDetails {...p} onRequestSharedSettings={shared} />); fireEvent.click(old.getByRole('button', { name: '查看和修改历史' })); expect(shared).toHaveBeenCalledWith('input');
});
it('跟着任务走的关卡到了正式题，历史消息直接列出题目给的聊天记录，不再让人去点没有的“查看任务”', () => {
  const p = props('past'), history = [{ role: 'user' as const, content: '题目里的上一封信' }, { role: 'assistant' as const, content: '题目里的上一封回信' }];
  const view = render(<ComponentDetails {...p} shared={{ ...p.shared, target: { kind: 'case', taskSetVersion: '7.0.0', caseId: 'case-a' } }} letter={{ title: '这次的来信', scope: '客人写的，不能改', text: '正式题的信', history }} />);
  expect(view.getByText('题目里的上一封回信')).toBeTruthy(); expect(view.queryByText(/查看任务/)).toBeNull();
  view.unmount();
  const empty = render(<ComponentDetails {...p} shared={{ ...p.shared, target: { kind: 'case', taskSetVersion: '7.0.0', caseId: 'case-a' } }} letter={{ title: '这次的来信', scope: '客人写的，不能改', text: '正式题的信', history: [] }} />);
  expect(empty.getByText('这封信之前没有聊天记录。')).toBeTruthy();
});
it('本轮详情报出正摆着第几次；请求里带着“第几次”就直接翻过去，学习者自己点的照样算', () => {
  const activation = (ordinal: number) => ({ activationId: `a${ordinal}`, runtimeNodeId: 'call', ordinal, sequence: ordinal, role: 'component', status: 'completed' as const, inputs: {}, outputs: {}, sources: {}, exit: null, regionIterations: [], ports: {}, modelCalls: [], toolCalls: [], records: [] });
  const run = { runId: 'run-1', status: 'completed', levelId: 'build-loop', target: { kind: 'teaching', round: 3 }, createdAt: '2026-12-21T00:00:00.000Z', report: null };
  const p = { ...props(), presentation: 'panel' as const, initialTab: 'latest' as const, view: { status: 'executed', message: '', run, activations: [1, 2, 3].map(activation), configuration: null, difference: 'same' } as unknown as ComponentDetailsProps['view'] };
  const turns: (number | null)[] = [], onTurnChange = (ordinal: number | null) => { turns.push(ordinal); };
  const view = render(<ComponentDetails {...p} request={{ tab: 'latest' }} onTurnChange={onTurnChange} />), pressed = () => view.getAllByRole('button', { pressed: true }).map(item => item.textContent);
  expect(turns.at(-1)).toBe(1); expect(pressed()).toEqual(['第 1 次 组件执行']);
  view.rerender(<ComponentDetails {...p} request={{ tab: 'latest', turn: 2, turnStamp: 1 }} onTurnChange={onTurnChange} />);
  expect(turns.at(-1)).toBe(2); expect(pressed()).toEqual(['第 2 次 组件执行']);
  fireEvent.click(view.getByRole('button', { name: /第 3 次/ })); expect(turns.at(-1)).toBe(3);
  // 同一个请求再来一次（学习者又点了“帮我做这一步”），翻回第 2 次。
  view.rerender(<ComponentDetails {...p} request={{ tab: 'latest', turn: 2, turnStamp: 2 }} onTurnChange={onTurnChange} />);
  expect(turns.at(-1)).toBe(2);
});
it('详情开着时，Shift、Ctrl、⌘ 传得出去，画布才能多选；Esc、Tab、空格、Delete 和按着 Ctrl 的快捷键只在详情里管用', () => {
  const heard = vi.fn(), listen = (event: KeyboardEvent) => heard(event.type, event.key); for (const type of ['keydown', 'keyup'] as const) document.addEventListener(type, listen);
  for (const presentation of ['panel', 'dialog'] as const) {
    const p = props('system'), view = render(<ComponentDetails {...p} presentation={presentation} />), field = view.getByRole('textbox', { name: '系统提示' }); heard.mockClear();
    for (const key of ['Shift', 'Control', 'Meta']) { fireEvent.keyDown(field, { key }); fireEvent.keyUp(field, { key }); }
    expect(heard.mock.calls, presentation).toEqual(['Shift', 'Control', 'Meta'].flatMap(key => [['keydown', key], ['keyup', key]]));
    heard.mockClear(); for (const key of ['Tab', ' ', 'Delete', 'Backspace', 'ArrowLeft', 'a', 'Enter']) fireEvent.keyDown(field, { key }); fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    expect(heard, presentation).not.toHaveBeenCalled(); expect(p.onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Escape' }); expect(heard, presentation).not.toHaveBeenCalled(); view.unmount();
  }
  for (const type of ['keydown', 'keyup'] as const) document.removeEventListener(type, listen);
});
it('详情里的灰框不拦滚轮：小框没有自己的拦截，滚到头整块面板接着滚；面板最外层还拦着，不会带着整页滚', () => {
  const rule = (file: string, selector: string) => { const css = readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8').replaceAll(/\s+/g, ''), at = css.indexOf(`${selector}{`); expect(at, `${file} ${selector}`).toBeGreaterThanOrEqual(0); return css.slice(at, css.indexOf('}', at)); };
  for (const [file, selector] of [['./component-details.css', '.detail-text'], ['../../style.css', '.bounded-content'], ['../../context/context.css', '.context-source']] as const) { expect(rule(file, selector)).toContain('overflow:auto'); expect(rule(file, selector)).not.toContain('overscroll-behavior'); }
  expect(rule('./component-details.css', '.detail-body')).toContain('overscroll-behavior:contain');
});
