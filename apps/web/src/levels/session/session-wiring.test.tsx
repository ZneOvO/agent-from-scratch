// @vitest-environment jsdom
// 接线页交给画布的几样：把手、进了哪个模块、要圈的几张、“收成模块”上的牌子、第几轮；看以前的方案不带现在的半截线。
import { createRef } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CanvasEditorState, SolutionSpec } from '@agent-learning/contracts';
import { gatherModules } from '../../editor/modules';
import { foldSession, openSessionCanvas, SESSION_CANVAS_FIELD } from '../../editor/session-canvas';
import { definitions, wiredTo } from '../../editor/session-canvas/harness/fixture';
import { CanvasHistory } from '../../editor/sharedcanvas/state';
import type { CanvasTransactionHandle } from '../../editor/sharedcanvas';
import { levelFivePage } from './level-05/page';
import { SessionWiring, SessionWiringView } from './SessionWiring';
import type { SessionWiringProps } from './SessionWiring';

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; }); });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

const solution = wiredTo(1) as SolutionSpec, wiring = levelFivePage.canvas!, opened = openSessionCanvas(solution, { fieldValues: {} }), start = { ...opened, groups: gatherModules(foldSession(solution), []) };
const card = (id: string) => document.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)!;
function open(extra: Partial<SessionWiringProps> = {}) {
  let state: CanvasEditorState = start; const history = new CanvasHistory();
  const element = (more: Partial<SessionWiringProps> = {}) => <SessionWiring documentKey="w" wiring={wiring} level={5} solution={solution} fieldValues={{}} view={{ state, history, change: vi.fn() }} definitions={definitions} shelfRound={2} note={undefined} fresh={[]} locked={false} suspended={false} decoration={false} problems={[]} runtime={undefined} windowTokens={0} failure={null} flashKinds={[]} onFlashed={vi.fn()} hint={null} location={undefined} request={null} onRequestDone={vi.fn()} inset={0} onChange={change => { state = change.editorState; }} onConfigureModel={vi.fn()} onConfigure={vi.fn()} onConfigureSolution={vi.fn()} {...extra} {...more} />;
  const view = render(element()); return (more?: Partial<SessionWiringProps>) => view.rerender(element(more));
}

it('把手交给页面：页面能替他进模块、出来；进了哪个、出来了，页面都知道', () => {
  const canvas = createRef<CanvasTransactionHandle>(), onModuleChange = vi.fn(); open({ canvas, onModuleChange });
  act(() => { expect(canvas.current!.enterModule('tools')).toBe(true); }); expect(document.querySelector('.canvas-module-bar')).toBeTruthy(); expect(onModuleChange).toHaveBeenLastCalledWith('tools');
  act(() => { canvas.current!.leaveModule(); }); expect(document.querySelector('.canvas-module-bar')).toBeNull(); expect(onModuleChange).toHaveBeenLastCalledWith(null);
});
it('圈出来的几张和按钮上的牌子：给了就有，不给就没有；都不给，双击照样进得去', () => {
  const update = open({ spotlight: [{ nodeId: 'module-tools', label: '点这里' }], moduleHint: { label: '收在这里' } }), collect = () => document.querySelector('.canvas-module-collect')!.textContent;
  expect(card('module-tools').querySelector('.canvas-spot-tag')!.textContent).toBe('点这里'); expect(collect()).toBe('收成模块收在这里');
  update({ spotlight: [], moduleHint: null }); expect(document.querySelector('.canvas-spot-tag')).toBeNull(); expect(collect()).toBe('收成模块');
  cleanup(); open(); fireEvent.doubleClick(card('module-tools')); expect(document.querySelector('.canvas-module-bar')).toBeTruthy();
});
it('“原始响应”从任务 2 起才有：照组件箱的那个任务给', () => {
  const update = open({ shelfRound: 1 }); expect(card('module-tools').textContent).not.toContain('原始响应');
  update({ shelfRound: 2 }); expect(card('module-tools').textContent).toContain('原始响应');
});
it('漏在模块里面的口：标在模块卡上，点“需检查”进到里面接', () => {
  open({ problems: [{ nodeId: 'module-tools', port: 'enter', missing: 'inside', message: '“工具执行”的“进入”，里面还没用上。' }] });
  expect(card('module-tools').querySelector('.canvas-port[data-fault]')!.textContent).toBe('进入'); fireEvent.click(card('module-tools').querySelector('.canvas-module-failing')!); expect(document.querySelector('.canvas-module-bar')!.textContent).toContain('工具执行'); expect(document.querySelector('dialog')).toBeNull();
});
it('看以前的方案：卡和组照现在的摆、照样收着，现在只接了一头的线不带过去', () => {
  const half = start.groups.map(group => group.module === 'tools' ? { ...group, segments: [{ kind: 'data' as const, from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } }] } : group), now = { ...start, groups: [...half], displayNames: { call: '电话' } }, positions = { fieldValues: { [SESSION_CANVAS_FIELD]: JSON.parse(JSON.stringify(now)) } };
  render(<SessionWiringView documentKey="old" level={5} solution={solution} wiring={wiring} positions={positions as unknown as Parameters<typeof openSessionCanvas>[1]} definitions={definitions} />);
  expect(card('module-tools').textContent).toContain('2 样'); expect(card('module-context').textContent).toContain('4 样'); expect(card('call').textContent).toContain('电话'); expect(document.body.textContent).not.toContain('还没');
});
