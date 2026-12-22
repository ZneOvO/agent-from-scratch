// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { LoopEditor } from './LoopEditor';
import { createLoopEditorState, loopEditorJson, LoopEditorStateSchema } from './editor-state';
import type { LoopEditorState } from './editor-state';
import { testScope, testSolution } from './harness/fixture';
beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('会话页合组（接线和合组细案第五节）', () => {
  const setup = (solution = testSolution(), initial: LoopEditorState = createLoopEditorState()) => {
    const scope = testScope(solution), onChange = vi.fn(), onEditorStateChange = vi.fn();
    let state = initial;
    const component = () => <LoopEditor solution={solution} scope={scope} diagnostics={[]} editorState={state} onEditorStateChange={onEditorStateChange} onChange={onChange} />;
    const view = render(component());
    const accept = () => { state = onEditorStateChange.mock.lastCall![0]; view.rerender(component()); };
    const pick = (id: string) => fireEvent.click(view.container.querySelector(`[data-node-id=${id}] .loop-pick input`)!);
    return { view, accept, pick, onChange, onEditorStateChange, state: () => state, solution };
  };
  it('勾上连在一起的两样合成一组：收成一张卡片，往外的线接在卡片的口上，方案不动', () => {
    const { view, accept, pick, onChange, state, solution } = setup();
    const original = structuredClone(solution);
    pick('init'); pick('call');
    fireEvent.click(view.getByRole('button', { name: '合成一组（已选 2 样）' }));
    fireEvent.change(view.getByLabelText('这一组叫什么'), { target: { value: '起头' } });
    fireEvent.click(view.getByRole('button', { name: '合成一组' }));
    accept();
    expect(state().groups).toEqual([{ id: 'group-1', name: '起头', nodeIds: ['init', 'call'], collapsed: true }]);
    expect(view.getByRole('status').textContent).toContain('已合成一组“起头”');
    expect(view.container.querySelector('[data-node-id=init]')).toBeNull();
    const card = view.container.querySelector('[data-group-id=group-1]')!;
    expect(card.classList.contains('loop-group-card')).toBe(true);
    // 和画布上一个样：标题栏写名字和几样，下面是里面那几样，带图标。
    expect(card.querySelector('.loop-group-title')!.textContent).toBe('起头2 样组件');
    expect(card.querySelectorAll('.loop-group-members > li svg')).toHaveLength(2);
    // 穿过边界的线：write 接回 call 的“进入”，call 的“继续”接到 requests。组里 init → call 那根不露出来。
    expect(card.querySelector('[aria-label="call entry enter"]')).not.toBeNull();
    expect(card.querySelector('[aria-label="call exit next"]')).not.toBeNull();
    expect(card.querySelector('[aria-label="init exit next"]')).toBeNull();
    expect(onChange).not.toHaveBeenCalled(); expect(solution).toEqual(original);
    // 存下来再读回来还是这一组；没展开过的组不写 opened。
    expect(LoopEditorStateSchema.parse(JSON.parse(JSON.stringify(loopEditorJson(state())))).groups).toEqual(state().groups);
    fireEvent.click(view.getByRole('button', { name: '展开' }));
    accept();
    expect(state().groups![0]).toMatchObject({ collapsed: false, opened: true });
    const frame = view.getByRole('group', { name: '组“起头”' });
    expect(frame.querySelector('[data-node-id=init]')).not.toBeNull();
    expect(frame.querySelector('[data-node-id=call]')).not.toBeNull();
    fireEvent.click(view.getByRole('button', { name: '拆开' }));
    accept();
    expect(state().groups).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });
  it('没连成一片的几样不能合，说清楚为什么', () => {
    const { view, pick, onEditorStateChange } = setup();
    pick('init'); pick('finish');
    fireEvent.click(view.getByRole('button', { name: '合成一组（已选 2 样）' }));
    expect(view.getByRole('status').textContent).toContain('没有连成一片');
    expect(view.queryByLabelText('这一组叫什么')).toBeNull();
    expect(onEditorStateChange).not.toHaveBeenCalled();
  });
  it('要接的端口在收起的组里，先替学习者展开', () => {
    const solution = testSolution();
    delete solution.agents[0]!.flow.nodes.find(n => n.id === 'append')!.inputs.results;
    const { view, state, accept } = setup(solution, { ...createLoopEditorState(), groups: [{ id: 'group-1', name: '收尾', nodeIds: ['execute', 'append'], collapsed: true }] });
    accept();
    expect(state().groups![0]).toMatchObject({ collapsed: false, opened: true });
    expect(view.getByRole('status').textContent).toBe('要接的端口在组里，先替您展开了。');
    expect(view.container.querySelector('[data-node-id=append] [aria-label="append input results"]')).not.toBeNull();
  });
});
