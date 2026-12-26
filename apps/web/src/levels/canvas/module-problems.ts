// 第二到第四关点了运行，错的那根线在模块外面：标在外面那张模块卡的那个口上，说清差哪一头、该接到哪，不把人带到里面去。
// 怎么看是外面还是里面错了，用第五关起的那一套（../session/module-faults.ts）；这里只管把画布编译报的几种，换成它认得的说法。
import type { CanvasGraph, CanvasModule, Diagnostic } from '@agent-learning/contracts';
import type { ModulePortFault } from '../../editor/sharedcanvas/ModuleViews';
import { moduleFaults } from '../session/module-faults';
import type { WiringProblem } from '../session/wiring-problems';

/** 标在模块卡的口上的那一种。话已经是给学习者看的，照原样写。 */
export const MODULE_PORT = 'MODULE_PORT';
/** 漏了一根数据线的几种：报在哪张卡上，要看它的哪几个口。 */
const FED: Readonly<Record<string, (item: Diagnostic) => readonly string[]>> = {
  MISSING_INPUT: item => [String(item.path.at(-1))],
  LLM_INPUT_EXCLUSIVE: () => ['messages', 'text'],
  OUTPUT_INPUT_EXCLUSIVE: () => ['text', 'toolResults'],
};
/** 执行线走不通的几种。编译报的常常不是断的那一张，所以报了就把整张画布的执行线看一遍。 */
const ORDER: readonly string[] = ['CANVAS_ENTRY_MULTIPLE', 'CANVAS_ENTRY_CYCLE', 'NO_REACHABLE_END', 'EXIT_COVERAGE', 'UNREACHABLE_NODE', 'INPUT_NOT_AVAILABLE', 'STATE_NOT_AVAILABLE', 'OUTPUT_NOT_GUARANTEED', MODULE_PORT];
const CONTROLS: readonly string[] = ['enter', 'repeat', 'next', 'true', 'false'];
const same = (a: WiringProblem, b: WiringProblem) => a.nodeId === b.nodeId && a.port === b.port && a.message === b.message;

const told = ({ nodeId, port, message, missing }: WiringProblem): Diagnostic => ({ code: MODULE_PORT, source: 'configuration', severity: 'error', retryable: false, path: [port ?? '', ...(missing ? [missing] : [])], nodeId, message });
/** 模块的执行口，外面接错了地方的几处。循环历史还没放上来的（第三关），没有该接的地方，不说。 */
const strayed = (graph: CanvasGraph, groups: readonly CanvasModule[], unreachable: readonly string[]): WiringProblem[] => graph.nodes.some(node => node.kind === 'history.loop') ? moduleFaults(graph, groups).astray(new Set(unreachable)) : [];

/** 编译查得过、可是“再转一圈”没转回循环历史的：跑起来不对，点运行时照样标出来。 */
export const strayModuleWires = (graph: CanvasGraph, groups: readonly CanvasModule[]): Diagnostic[] => strayed(graph, groups, []).map(told);

/** 每一条该标在哪：错的那一段在模块外面，换成模块卡的那个口；别的原样。没收着模块，一条都不动。 */
export function placeProblems(graph: CanvasGraph, groups: readonly CanvasModule[], diagnostics: readonly Diagnostic[]): readonly Diagnostic[] {
  const errors = diagnostics.filter(item => item.severity === 'error');
  if (!groups.length || !errors.length) return diagnostics.filter(item => item.code !== MODULE_PORT);
  const faults = moduleFaults(graph, groups), order = errors.filter(item => ORDER.includes(item.code)), found: WiringProblem[] = [];
  /** 已经说过的，不再说一遍：里面几张都要的那根线，外面漏了只漏一处。 */
  const once = (items: readonly WiringProblem[]) => items.filter(item => !found.some(other => same(item, other)) && !!found.push(item)).map(told);
  const rest = diagnostics.filter(item => !order.includes(item)).flatMap(item => {
    const half = item.nodeId === undefined ? undefined : FED[item.code]?.(item).map(port => faults.half(item.nodeId!, port)).find(Boolean);
    return half ? once([half]) : [item];
  });
  if (!order.length) return rest;
  // 先说只接了一头的，再说接错了地方的；都不是，才照编译的说。
  const halves = once(graph.nodes.flatMap(node => CONTROLS.flatMap(port => faults.half(node.id, port) ?? [])));
  if (halves.length) return [...rest, ...halves];
  const wrong = once(strayed(graph, groups, order.flatMap(item => item.code === 'UNREACHABLE_NODE' && item.nodeId ? [item.nodeId] : [])));
  return wrong.length ? [...rest, ...wrong] : [...rest, ...order.filter(item => item.code !== MODULE_PORT)];
}
/** 其中标在模块卡上的几处：哪张卡的哪个口。画布照它把那个口标红。 */
export const portFaults = (diagnostics: readonly Diagnostic[]): readonly ModulePortFault[] => diagnostics.flatMap(({ code, nodeId, path, message }) => code === MODULE_PORT && nodeId ? [{ nodeId, port: String(path[0]), message, inside: path[1] === 'inside' }] : []);
