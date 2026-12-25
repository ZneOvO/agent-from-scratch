// @vitest-environment jsdom
// 从组件箱拿到外面的卡摆在哪：上面的小工具条、下面的“收进‘X’”按钮也占地方，不压着别的卡，也不被别的卡压着。
// 第五到第九关每一种能拿的都在外面拿一遍，照 1920×1080 的窗口量。
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CanvasEditorState, SolutionSpec } from '@agent-learning/contracts';
import { codingDefinition, contextReference, memoryReference, sessionRoundReference, skillsReference } from '../../../../../packages/levels/src';
import { applySessionEditorCommand } from '../../editor/session/adapter';
import { gatherModules } from '../../editor/modules';
import { foldSession, openSessionCanvas } from '../../editor/session-canvas';
import { definitions, passedLevelFour } from '../../editor/session-canvas/harness/fixture';
import { CanvasHistory } from '../../editor/sharedcanvas/state';
import { SESSION_PAGES } from './pages';
import { SessionWiring } from './SessionWiring';

/** 画布去掉右边的引导有这么大。 */
const SCREEN = { width: 1325, height: 995 };
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(SCREEN.width); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(SCREEN.height);
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const five = (round: 1 | 2 | 3 | 4 | 5) => sessionRoundReference(passedLevelFour(), round), six = contextReference(five(5), 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4);
/** 第几关、第几个任务的组件箱、那时候的方案、在外面拿哪几种。 */
const CASES: readonly (readonly [level: number, round: number, solution: SolutionSpec, kinds: readonly string[]])[] = [
  [5, 2, five(1), ['session.save', 'session.save', 'session.save']], [5, 3, five(2), ['session.load']], [5, 4, five(3), ['session.readSupplements', 'round.append', 'session.readSupplements', 'round.append']], [5, 5, five(4), ['session.nextTask']],
  [6, 2, contextReference(five(5), 1), ['context.split', 'llm.call', 'context.update']], [6, 4, contextReference(five(5), 3), ['context.check']], [7, 1, six, ['skills.list']], [8, 3, seven, ['memory.notes']], [9, 3, codingDefinition.advance(eight, 1), ['tools.permissions']],
];
interface Box { readonly id: string; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
/** 小工具条、按钮不跟着画布缩小，照 canvas.css 里 .canvas-node-actions、.canvas-join 的大小换算。引导叫他点的那种按钮大一号，按大的量。 */
const STRIP = { gap: 8, height: 36, width: 112 }, BUTTON = { gap: 18, height: 34, width: 178 };
const over = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
function open(level: number, round: number, solution: SolutionSpec) {
  const page = SESSION_PAGES.find(item => item.number === level)!, start: CanvasEditorState = { ...openSessionCanvas(solution, { fieldValues: {} }), groups: gatherModules(foldSession(solution), []) }, history = new CanvasHistory(); let zoom = 1;
  const Page = () => {
    const [now, setNow] = useState({ solution, state: start }); zoom = now.state.viewport.zoom;
    return <SessionWiring documentKey="room" wiring={page.canvas!} level={level} solution={now.solution} fieldValues={{}} view={{ state: now.state, history, change: vi.fn() }} definitions={definitions} shelfRound={round} note={undefined} fresh={[]} locked={false} suspended={false} decoration={false} problems={[]} runtime={undefined} windowTokens={0} failure={null} flashKinds={[]} onFlashed={vi.fn()} hint={null} location={undefined} request={null} onRequestDone={vi.fn()} inset={0} onConfigureModel={vi.fn()} onConfigure={vi.fn()} onConfigureSolution={vi.fn()}
      onChange={({ command, scope, editorState }) => setNow(before => ({ solution: command && scope ? applySessionEditorCommand(before.solution, scope, command) as SolutionSpec : before.solution, state: editorState }))} />;
  };
  const view = render(<Page />), nodes = () => [...view.container.querySelectorAll<HTMLElement>('.react-flow__node')], press = (name: string) => fireEvent.click(view.getByRole('button', { name }));
  const boxes = (): Box[] => nodes().map(node => { const [, x, y] = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(node.style.transform)!; return { id: node.dataset.id!, x: Number(x), y: Number(y), width: Number.parseFloat(node.style.width), height: Number.parseFloat(node.style.height) }; });
  /** 这张卡上面的小工具条、下面的按钮占的地方。没有按钮的只有工具条。 */
  const around = (box: Box): Box[] => {
    const part = ({ gap, height, width }: typeof STRIP, below: boolean): Box => ({ id: `${box.id} 的${below ? '按钮' : '小工具条'}`, x: box.x + box.width / 2 - width / zoom / 2, y: below ? box.y + box.height + gap : box.y - gap - height / zoom, width: width / zoom, height: height / zoom });
    return [part(STRIP, false), ...(nodes().find(node => node.dataset.id === box.id)!.querySelector('.canvas-join') ? [part(BUTTON, true)] : [])];
  };
  return { press, boxes, around, take: (kind: string) => { const had = boxes().map(box => box.id); act(() => { fireEvent.click(view.container.querySelector(`[data-add="${kind}"]`)!); }); return boxes().find(box => !had.includes(box.id))!.id; } };
}
/** 新拿的这张压着谁、被谁压着。别的卡自己的按钮也算。 */
function clashes({ boxes, around }: ReturnType<typeof open>, id: string): string[] {
  const all = boxes(), mine = all.find(box => box.id === id)!, others = all.filter(box => box.id !== id), taken = others.flatMap(box => around(box).slice(1));
  return [mine, ...around(mine)].flatMap(part => [...others, ...taken].filter(box => over(part, box)).map(box => `${part.id} 和 ${box.id}`));
}

it.each(CASES)('第 %i 关任务 %i：在外面拿的每一张，连同小工具条和按钮，都不和别的卡叠着', (level, round, solution, kinds) => {
  const page = open(level, round, solution); page.press('整理布局'); const found: string[] = [];
  for (const kind of kinds) found.push(...clashes(page, page.take(kind)));
  expect(found).toEqual([]);
});
it('缩得很小的时候按钮显得更大，也让得开', () => {
  const page = open(7, 1, six); page.press('整理布局'); for (let i = 0; i < 3; i++) page.press('缩小画布'); expect(clashes(page, page.take('skills.list'))).toEqual([]);
});
it('在模块里面拿的照旧：外面那几张一张都不动', () => {
  const page = open(7, 1, six); page.press('整理布局'); const before = page.boxes(); fireEvent.doubleClick(document.querySelector('[data-id="module-context"]')!); page.take('skills.list'); fireEvent.click(document.querySelector('.canvas-module-back')!); expect(page.boxes()).toEqual(before);
});
