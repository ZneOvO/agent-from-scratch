// @vitest-environment jsdom
// 演示里“帮我做这一步”放了一张卡以后，画面怎么动（walk-7-fixes.md 补 4）：一屏放得下，就缩小到每张卡都露着；
// 放不下，或者学习者自己挪过、缩放过画面，照旧只把新卡挪到眼前。照 1920×1080 的窗口量。
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CanvasEditorState, SolutionSpec } from '@agent-learning/contracts';
import { codingReference, contextReference, memoryReference, sessionRoundReference, skillsReference, subagentsReference } from '../../../../../packages/levels/src';
import { applySessionEditorCommand } from '../../editor/session/adapter';
import { gatherModules } from '../../editor/modules';
import { foldSession, openSessionCanvas } from '../../editor/session-canvas';
import { definitions, passedLevelFour } from '../../editor/session-canvas/harness/fixture';
import { CanvasHistory } from '../../editor/sharedcanvas/state';
import { SESSION_PAGES } from './pages';
import { SessionWiring } from './SessionWiring';
import type { WiringRequest } from './SessionWiring';
import { helped } from './wiring-help';
import type { SessionConnect } from './wiring-help';

/** 画布去掉右边的引导有这么大，底下的工具条占 76。 */
const SCREEN = { width: 1325, height: 995 - 76 };
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(SCREEN.width); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(995);
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const five = (round: 1 | 2 | 3 | 4 | 5) => sessionRoundReference(passedLevelFour(), round), six = (round: number) => contextReference(five(5), round);
const ten = () => subagentsReference(codingReference(memoryReference(skillsReference(six(5), 3), 4), 5), 5);
interface Box { readonly id: string; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
/** 打开接线页。away 是切到“会话”页再回来：画布重新装一遍，摆法和撤销记录在外面留着。 */
function open(level: number, round: number, solution: SolutionSpec, { loose = [], change = state => state }: { /** 还没收成模块的几个。 */ loose?: readonly string[]; change?: (state: CanvasEditorState) => CanvasEditorState } = {}) {
  const page = SESSION_PAGES.find(item => item.number === level)!, start = change({ ...openSessionCanvas(solution, { fieldValues: {} }), groups: gatherModules(foldSession(solution), []).filter(group => !loose.includes(group.module!)) }); let history = new CanvasHistory(), seen = start, solved = solution, turn: (shown: boolean) => void, ask: (request: WiringRequest) => void, asked = 0, refused = false;
  const Page = () => {
    const [now, setNow] = useState({ solution, state: start }), [shown, setShown] = useState(true), [request, setRequest] = useState<WiringRequest | null>(null); seen = now.state; solved = now.solution; turn = setShown; ask = setRequest;
    return shown && <SessionWiring documentKey="help" wiring={page.canvas!} level={level} solution={now.solution} fieldValues={{}} view={{ state: now.state, history, change: vi.fn() }} definitions={definitions} shelfRound={round} note={undefined} fresh={[]} locked={false} suspended={false} decoration={false} problems={[]} runtime={undefined} windowTokens={0} failure={null} flashKinds={[]} onFlashed={vi.fn()} hint={null} location={undefined} request={request} onRequestDone={no => { refused = no; setRequest(null); }} inset={0} onConfigureModel={vi.fn()} onConfigure={vi.fn()} onConfigureSolution={vi.fn()}
      onChange={({ command, scope, editorState }) => setNow(before => ({ solution: command && scope ? applySessionEditorCommand(before.solution, scope, command) as SolutionSpec : before.solution, state: editorState }))} />;
  };
  const view = render(<Page />), press = (name: string) => fireEvent.click(view.getByRole('button', { name })), node = (id: string) => view.container.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)!;
  const boxes = (): Box[] => [...view.container.querySelectorAll<HTMLElement>('.react-flow__node')].map(item => { const [, x, y] = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(item.style.transform)!; return { id: item.dataset.id!, x: Number(x), y: Number(y), width: Number.parseFloat(item.style.width), height: Number.parseFloat(item.style.height) }; });
  const back = () => { act(() => turn(false)); act(() => turn(true)); };
  return {
    press, node, boxes, viewport: () => seen.viewport, positions: () => seen.positions, wires: () => solved.agents[0]!.flow.edges.length, away: back,
    /** 刷新：撤销记录也没了，只剩存下来的摆法。 */
    reload: () => { history = new CanvasHistory(); back(); },
    /** 点“帮我做这一步”，返回新放的几张。 */
    help(connect: SessionConnect) { const had = boxes().map(box => box.id); act(() => ask({ id: ++asked, solve: now => helped(now, connect, undefined, seen.groups ?? []) })); expect(refused).toBe(false); return boxes().map(box => box.id).filter(id => !had.includes(id)); },
    /** 被组件箱、引导、工具条盖住的。 */
    hidden: () => { const { x, y, zoom } = seen.viewport; return boxes().filter(box => box.x * zoom + x < 0 || box.y * zoom + y < 0 || (box.x + box.width) * zoom + x > SCREEN.width || (box.y + box.height) * zoom + y > SCREEN.height).map(box => box.id); },
  };
}
type Page = ReturnType<typeof open>;
/** 哪一关、第几个任务、那时候的方案、替做的是哪一步。 */
const CASES: readonly (readonly [level: number, round: number, solution: () => SolutionSpec, connect: SessionConnect, loose: readonly string[]])[] = [[5, 2, () => five(1), 'save-answer', []], [6, 2, () => six(1), 'summary', []], [6, 4, () => six(3), 'check', ['compaction']]];

const TURNS: readonly (readonly [string, (page: Page) => void])[] = [['一直在接线页', () => {}], ['切到“会话”页再回来', page => page.away()], ['刷新以后', page => page.reload()]];

describe.each(TURNS)('画面没人动过，%s', (_name, turn) => {
  it.each(CASES)('第 %i 关任务 %i：替做放了卡，画面缩小到每张都露着，原来那几张摆在哪还在哪', (level, round, solution, connect, loose) => {
    const page = open(level, round, solution(), { loose }); expect(page.hidden()).toEqual([]); const { zoom } = page.viewport(), before = page.positions(); turn(page);
    expect(page.help(connect).length).toBeGreaterThan(0); expect(page.hidden()).toEqual([]); expect(page.positions()).toMatchObject(before);
    expect(page.viewport().zoom).toBeLessThan(zoom); expect(page.viewport().zoom).toBeGreaterThanOrEqual(0.5);
  });
});

it.each(TURNS)('他自己放大过画面，%s：替做放了卡，不替他缩小，只把新卡挪到眼前', (_name, turn) => {
  const page = open(5, 2, five(1)); page.press('放大画布'); const { zoom } = page.viewport(); turn(page);
  const [id] = page.help('save-answer'); expect(page.viewport().zoom).toBe(zoom); expect(page.hidden()).not.toContain(id); expect(page.hidden().length).toBeGreaterThan(0);
});
it('他放大以后又点了“整理”或者“适配画布”，画面又归画布管：替做放了卡，缩小到全露着', () => {
  for (const name of ['整理布局', '适配画布']) { const page = open(5, 2, five(1)); page.press('放大画布'); page.press(name); page.away(); page.help('save-answer'); expect(page.hidden(), name).toEqual([]); cleanup(); }
});
it('缩到最小也放不下：照旧，不改缩放，只把新卡挪到眼前', () => {
  const page = open(5, 2, five(1), { change: state => ({ ...state, positions: { ...state.positions, definitions: { x: -4000, y: 300 } } }) }), { zoom } = page.viewport(); expect(page.hidden().length).toBeGreaterThan(0);
  const [id] = page.help('save-answer'); expect(page.viewport().zoom).toBe(zoom); expect(page.hidden()).not.toContain(id);
});
it('在模块里面替做的，和以前一样：进到里面，里面全露着；出来以后外面的画面一点没动', () => {
  const page = open(5, 2, five(1)), view = page.viewport(); expect(page.help('save-tool').length).toBeGreaterThan(0); expect(document.querySelector('.canvas-module-bar')!.textContent).toContain('工具执行');
  fireEvent.click(document.querySelector('.canvas-module-back')!); expect(page.viewport()).toEqual(view); expect(page.hidden()).toEqual([]);
});
it('第十关替他把断了的线接回去，保留整理好的八列和当前缩放', () => {
  const solution = ten(), { flow } = solution.agents[0]!, cut = flow.edges.findIndex(edge => edge.from === 'call'); expect(cut).toBeGreaterThanOrEqual(0); flow.edges.splice(cut, 1);
  const page = open(10, 5, solution); page.press('整理布局'); const view = page.viewport(), had = page.wires(); expect(page.help('loop')).toEqual([]); expect(page.wires()).toBe(had + 1); expect(page.viewport()).toEqual(view); expect(page.hidden()).toEqual([]); expect(new Set(page.boxes().map(box => box.x)).size).toBe(8);
});
