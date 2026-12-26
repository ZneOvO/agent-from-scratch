// 第二到第四关点了运行，错的那根线在模块外面：标在外面那张模块卡的那个口上，说清差哪一头、该接到哪，不把人带到里面去。
// 怎么看是外面还是里面错了，用第五关起的那一套（../session/module-faults.ts）；这里只管把画布编译报的几种，换成它认得的说法。
// 两张卡之间的执行线断了，编译只说哪两张前面没接，常常报到不相干的卡上：换成标空着出口的那张。
import type { CanvasGraph, CanvasModule, Diagnostic } from '@agent-learning/contracts';
import { canvasStarts, isDataOnlyKind, teachingComponent } from '../../../../../packages/capabilities/src';
import { MODULES } from '../../../../../packages/levels/src/modules';
import { moduleHolding } from '../../../../../packages/levels/src/module-wires';
import type { ModulePortFault } from '../../editor/sharedcanvas/ModuleViews';
import { componentTitle, portName } from '../../editor/sharedcanvas/visual-model';
import { cardNamer } from '../session/card-names';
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
type Names = Readonly<Record<string, string>>;
const same = (a: WiringProblem, b: WiringProblem) => a.nodeId === b.nodeId && a.port === b.port && a.message === b.message;

const told = ({ nodeId, port, message, missing }: WiringProblem): Diagnostic => ({ code: MODULE_PORT, source: 'configuration', severity: 'error', retryable: false, path: [port ?? '', ...(missing ? [missing] : [])], nodeId, message });
/** 模块的执行口，外面接错了地方的几处。循环历史还没放上来的（第三关），没有该接的地方，不说。 */
const strayed = (graph: CanvasGraph, groups: readonly CanvasModule[], unreachable: readonly string[]): WiringProblem[] => graph.nodes.some(node => node.kind === 'history.loop') ? moduleFaults(graph, groups).astray(new Set(unreachable)) : [];

/** 做事的卡，哪个出口还没接到下一个。只差一根，才说该接到哪；不然不猜。 */
function openExits(graph: CanvasGraph, groups: readonly CanvasModule[], names: Names): Diagnostic[] {
  // 循环从循环历史转起来，没有循环就从 LLM Call 开始：它前面本来就不用接。
  const loop = graph.nodes.find(node => node.kind === 'history.loop'), start = loop ?? graph.nodes.find(node => node.kind === 'llm.call'), taken = new Set(graph.edges.flatMap(({ from, to }) => [`${from.nodeId}.${from.port}`, `${to.nodeId}.${to.port}`]));
  // 该有执行线接进来、现在空着的口。
  const waiting = [...canvasStarts(graph).filter(id => id !== start?.id).map(nodeId => ({ nodeId, port: 'enter' })), ...(loop && !taken.has(`${loop.id}.repeat`) ? [{ nodeId: loop.id, port: 'repeat' }] : [])];
  const exits = graph.nodes.filter(node => !isDataOnlyKind(node.kind)).flatMap(node => (teachingComponent(node.kind, node.version)?.ports ?? []).flatMap(({ name: port, type, direction }) => type === 'control' && direction === 'output' && !taken.has(`${node.id}.${port}`) ? [{ nodeId: node.id, port }] : []));
  const next = exits.length === 1 && waiting.length === 1 ? waiting[0]! : undefined;
  const kind = (id: string) => graph.nodes.find(node => node.id === id)!.kind, title = (id: string) => names[id] || componentTitle(kind(id)), called = cardNamer(graph, groups, names);
  return exits.map(({ nodeId, port }) => {
    // 同一种有两张的，叫法里已经说了在哪；只有一张的，在模块里也说一声是哪个模块。
    const inside = moduleHolding(groups, nodeId), name = called(nodeId, kind(nodeId)), card = name === title(nodeId) ? `${inside ? `“${MODULES[inside].name}”里的` : ''}“${name}”` : name;
    const said = waiting.some(end => end.nodeId === nodeId && end.port === 'enter') ? '没接执行线，“进入”也没接，走不到它。' : `还没接到下一个组件。${next && moduleHolding(groups, next.nodeId) === inside ? `把它接到“${title(next.nodeId)}”的“${portName(kind(next.nodeId), next.port)}”，那个口空着。` : ''}`;
    return { code: 'EXIT_COVERAGE', source: 'configuration', severity: 'error', retryable: false, path: [port], nodeId, message: `${card}的“${portName(kind(nodeId), port)}”${said}` };
  });
}

/** 编译查得过、可是“再转一圈”没转回循环历史的：跑起来不对，点运行时照样标出来。 */
export const strayModuleWires = (graph: CanvasGraph, groups: readonly CanvasModule[]): Diagnostic[] => strayed(graph, groups, []).map(told);

/** 每一条该标在哪：错的那一段在模块外面，换成模块卡的那个口；两张卡之间断了执行线的，换成空着出口的那张；别的原样。names 是学习者给卡起的名字。 */
export function placeProblems(graph: CanvasGraph, groups: readonly CanvasModule[], diagnostics: readonly Diagnostic[], names: Names = {}): readonly Diagnostic[] {
  const errors = diagnostics.filter(item => item.severity === 'error');
  if (!errors.length) return diagnostics.filter(item => item.code !== MODULE_PORT);
  const faults = moduleFaults(graph, groups), order = errors.filter(item => ORDER.includes(item.code)), found: WiringProblem[] = [];
  /** 已经说过的，不再说一遍：里面几张都要的那根线，外面漏了只漏一处。 */
  const once = (items: readonly WiringProblem[]) => items.filter(item => !found.some(other => same(item, other)) && !!found.push(item)).map(told);
  const rest = diagnostics.filter(item => !order.includes(item)).flatMap(item => {
    const half = item.nodeId === undefined ? undefined : FED[item.code]?.(item).map(port => faults.half(item.nodeId!, port)).find(Boolean);
    return half ? once([half]) : [item];
  });
  if (!order.length) return rest;
  // 先说只接了一头的，再说接错了地方的，再说两张卡之间断了的；都不是，才照编译的说。
  const halves = once(graph.nodes.flatMap(node => CONTROLS.flatMap(port => faults.half(node.id, port) ?? [])));
  if (halves.length) return [...rest, ...halves];
  const wrong = once(strayed(graph, groups, order.flatMap(item => item.code === 'UNREACHABLE_NODE' && item.nodeId ? [item.nodeId] : [])));
  if (wrong.length) return [...rest, ...wrong];
  const gaps = openExits(graph, groups, names);
  return [...rest, ...(gaps.length ? gaps : order.filter(item => item.code !== MODULE_PORT))];
}
/** 其中标在模块卡上的几处：哪张卡的哪个口。画布照它把那个口标红。 */
export const portFaults = (diagnostics: readonly Diagnostic[]): readonly ModulePortFault[] => diagnostics.flatMap(({ code, nodeId, path, message }) => code === MODULE_PORT && nodeId ? [{ nodeId, port: String(path[0]), message, inside: path[1] === 'inside' }] : []);
