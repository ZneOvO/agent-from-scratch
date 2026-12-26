// 学习者删得掉的线，一根一根删掉，看引导：说的是不是这一根，有没有叫人搬卡、拿卡，“帮我做这一步”接不接得回去。
// 第五关任务 4 到 6、第六到第十关，每个任务刚进来的样子和接好以后的样子都试。只在规则层算，不画页面。第七轮走查第 2、3 条。
import { describe, expect, it } from 'vitest';
import type { CanvasGraph, CanvasModule, ModuleKind, SolutionSpec } from '@agent-learning/contracts';
import { fixtureCanvas } from '../../../../../tests/fixtures/canvas';
import { roundLoopSolution } from '../../../../../tests/fixtures/round/loop';
import { CANVAS_COMPONENTS } from '../../../../../packages/capabilities/src';
import { moduleCardId } from '../../../../../packages/levels/src/modules';
import { cutModuleWires, moduleWires } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard, ModuleWire } from '../../../../../packages/levels/src/module-wires';
import { gatherModules } from '../../editor/modules';
import { sceneEndpoint } from '../../editor/sharedcanvas/module-display';
import { sceneHint } from '../../editor/sharedcanvas/module-hint';
import { portName } from '../../editor/sharedcanvas/visual-model';
import { foldSession, unfoldSession } from '../../editor/session-canvas/fold';
import { broughtCards } from '../../editor/session-canvas/state';
import { modulePort } from '../../../../../packages/levels/src/modules';
import { sessionGuideView } from './guide';
import type { SessionGuidedLevel, SessionGuideNow } from './guide';
import { sessionGuidedLevel } from './levels';
import { SESSION_PAGES } from './pages';
import type { SessionLevelPage } from './page';
import { connected, finished, wiringGap } from './wiring-help';

interface Case { readonly name: string; readonly page: SessionLevelPage; readonly level: SessionGuidedLevel; readonly task: number; readonly round: number; /** 组件箱给到第几轮的。 */ readonly shelf: number; readonly solution: SolutionSpec; readonly groups: readonly CanvasModule[]; readonly before: Pick<CanvasGraph, 'edges'>; readonly carried: readonly string[] | null }
const STEPS = ['loop', 'save-tool', 'save-answer', 'load', 'take-tool', 'take-answer', 'next', 'summary', 'check', 'compact', 'list', 'notes', 'guard'] as const;
const pages = SESSION_PAGES.filter(page => page.number <= 10);
const edgesOf = (solution: SolutionSpec) => foldSession(solution).edges.map(edge => edge.id).sort();
/** 每关从上一关的参考方案开始，每个任务两个样子：刚进来（上一个任务的接法），接好了。 */
const CASES: readonly Case[] = (() => {
  const all: Case[] = []; let passed = roundLoopSolution(), groups: readonly CanvasModule[] = [];
  for (const page of pages) {
    const { definition } = page, level = sessionGuidedLevel(definition.level.id)!, start = page.number === 5 ? passed : definition.inherits.start(passed), before = page.number === 5 ? fixtureCanvas('build-loop') : { edges: foldSession(start).edges };
    groups = gatherModules(foldSession(start), groups);
    const carried = page.number === 5 ? null : STEPS.filter(step => connected(start, step));
    level.tasks.forEach((task, index) => {
      if (page.number === 5 && index < 3) return;
      // 导入是照带进来的样子跑，这一关的新组件还没给。
      const wired = task.intro ? start : definition.reference(start, task.round), last = level.tasks[index - 1], fresh = last && !last.intro ? definition.reference(start, last.round) : start;
      for (const [when, solution] of [['刚进来', fresh], ['接好了', wired]] as const) {
        if (when === '刚进来' && JSON.stringify(edgesOf(fresh)) === JSON.stringify(edgesOf(wired))) continue;
        // “答复处理”第五关任务 5 才收，“上下文压缩”第六关任务 2 才收。
        const collected = gatherModules(foldSession(solution), groups).filter(group => group.module !== 'answer' || page.number > 5 || index > 4 || when === '接好了' && index === 4);
        all.push({ name: `第 ${page.number} 关任务 ${index + 1}“${task.title}”${when}`, page, level, task: index + 1, round: task.round, shelf: task.intro ? task.round - 1 : task.round, solution, groups: collected, before, carried });
      }
    });
    passed = definition.reference(start, definition.rounds.length); groups = gatherModules(foldSession(passed), groups);
  }
  return all;
})();

/** 画布上删得掉的几根：执行线都行；数据线，带来的卡收数据的那一头不能动。 */
function removable({ page, solution, groups, shelf }: Case): readonly ModuleWire[] {
  const { canvas } = page, limits = canvas!.shelf(shelf), board = { graph: foldSession(solution), groups };
  const brought = page.number === 5 ? foldSession(roundLoopSolution()).nodes.map(node => node.id) : broughtCards(solution, { fieldValues: {} }, limits, canvas!.owns), opened = canvas!.opened(solution, shelf);
  const fixedPort = (nodeId: string, port: string) => brought.includes(nodeId) && !opened.some(end => end.nodeId === nodeId && end.port === port) && CANVAS_COMPONENTS.find(item => item.kind === board.graph.nodes.find(node => node.id === nodeId)?.kind)?.ports.some(item => item.name === port && item.direction === 'input' && item.type !== 'control');
  // 接在模块口上的，替里面哪几根收着线，那几根动不了，它也动不了。
  const ends = new Map(board.graph.edges.map(edge => [edge.id, edge.to]));
  return moduleWires(board).wires.filter(wire => wire.kind === 'control' || !wire.edges.some(id => fixedPort(ends.get(id)!.nodeId, ends.get(id)!.port)));
}
const nameOf = (graph: CanvasGraph, { nodeId, port }: ModuleWire['from'], groups: readonly CanvasModule[]) => { const group = groups.find(item => moduleCardId(item.module) === nodeId); return group ? modulePort(group.module, port)!.name : portName(graph.nodes.find(node => node.id === nodeId)!.kind, port); };

/** 删掉一根以后的画布，和引导这时候的样子。 */
function after(item: Case, wire: ModuleWire) {
  const whole: ModuleBoard = { graph: foldSession(item.solution), groups: item.groups }, board = cutModuleWires(whole, [wire.id]), solution = unfoldSession(item.solution, board.graph) as SolutionSpec, { definition } = item.page;
  const now: SessionGuideNow = { definition, round: item.round, archive: null, archives: [], solution, pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false, groups: board.groups, ...(item.carried ? { carried: item.carried } : {}) };
  return { whole, board, solution, view: sessionGuideView(item.level, { task: item.task, looked: [], skipped: [], finished: false }, now) };
}
/** 删掉一根以后，引导哪里说得不对。都对就是空的。 */
function wrong(item: Case, wire: ModuleWire): string[] {
  const { whole, board, solution, view } = after(item, wire), out: string[] = [], first = view.steps.find(step => !step.done && step.step.connect);
  if (!first) return ['引导没说断了线'];
  const repair = first.step.id.startsWith('mend'), ends = [wire.from, wire.to].map(end => nameOf(whole.graph, end, item.groups)), gap = wiringGap(solution, first.step.connect!, item.before, board.groups);
  if (repair && !ends.every(name => first.hint.includes(`“${name}”`))) out.push(`提示没说是哪一根：${first.step.text}｜${first.hint}`);
  if (!gap) return [...out, '“卡住了”是空的'];
  if (gap.move) out.push(`叫人把 ${gap.move.nodeId} 搬到 ${gap.move.module ?? '外面'}`);
  if (gap.missing.length) out.push(`叫人去拿 ${gap.missing.join('、')}`);
  const inside = wire.inside as ModuleKind | null, lit = gap.next ? sceneHint(board, gap.next, inside) : null, at = (end: ModuleWire['from']) => JSON.stringify(sceneEndpoint(end, inside));
  if (!lit?.outputs.some(end => JSON.stringify(end) === at(wire.from)) || !lit.inputs.some(end => JSON.stringify(end) === at(wire.to))) out.push(`亮的不是这一根：${gap.next ? `${gap.next.from.nodeId}.${gap.next.from.port} → ${gap.next.to.nodeId}.${gap.next.to.port}` : '没有'}`);
  const names = [...gap.loose.map(card => card.nodeId), ...(gap.halves ?? []).map(half => moduleCardId(half.module))];
  if (!names.length) out.push('“卡住了”没说哪个口空着');
  const mended = finished(solution, first.step.connect!, item.before, board.groups);
  if (JSON.stringify(edgesOf(mended)) !== JSON.stringify(edgesOf(item.solution))) out.push('替做接不回原来的样子');
  return out;
}

/** 这两步就是要把这一根换掉，中间插上新的一张：拆了它，是正在做这一步，不催他接回去。 */
const REROUTED = [
  { name: '第 6 关任务 4“自动压缩”刚进来', wire: 'control/history:next/call:enter', step: 'wire-check' },
  { name: '第 7 关任务 2“只念目录”刚进来', wire: 'data/system:text/compose:system', step: 'wire' },
];

describe('删掉一根线，引导就说这一根', () => {
  it.each(CASES.map(item => [item.name, item] as const))('%s', (_name, item) => {
    const wires = removable(item).filter(wire => !REROUTED.some(({ name, wire: id }) => item.name === name && wire.id === id)); expect(wires.length).toBeGreaterThan(15);
    expect(wires.flatMap(wire => { const list = wrong(item, wire); return list.length ? [`${wire.id}：${list.join('；')}`] : []; })).toEqual([]);
  });
  it.each(REROUTED)('$name：正要换掉的那一根，拆了不催他接回去，还是说这一步', ({ name, wire, step }) => {
    const item = CASES.find(other => other.name === name)!, { view } = after(item, removable(item).find(({ id }) => id === wire)!);
    expect(view.steps.find(({ step, done }) => !done && step.connect)!.step.id).toBe(step);
  });
});
