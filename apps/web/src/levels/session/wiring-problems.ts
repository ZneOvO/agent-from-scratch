// 点了“开始运行”，接线跑不起来：哪张卡不对、怎么改，用学习者的话说。
// 编译器一处接错会连着报好几条（走不到、状态没存过……），照样列出来，标红的是一串不相干的卡。这里只留根上的那一处。
import type { CanvasGraph, CanvasModule, Diagnostic, SolutionSpec } from '@agent-learning/contracts';
import { findSessionLoop, sessionCardRoutes, unturned } from '../../../../../packages/levels/src/session-roles';
import { cardOf, foldSession } from '../../editor/session-canvas';
import { isContextCard } from '../../../../../packages/levels/src/context-management';
import { contextProblems, onward, TO_DONE } from './context-problems';
import { moduleHolding, moduleWires } from '../../../../../packages/levels/src/module-wires';
import { collected, endText, moduleFaults } from './module-faults';
import { selfWires, selfWireText } from '../guide/self-wire';
import { loopDiagnosticText } from '../../editor/session-canvas/names';
import { portName } from '../../editor/sharedcanvas/visual-model';

export interface WiringProblem {
  /** 标在哪张卡上。错的那根线在模块外面，就是模块卡（moduleCardId）。 */
  readonly nodeId: string;
  readonly message: string;
  /** 标在模块卡上的才有：是哪个口。 */
  readonly port?: string;
  /** 这个口漏在里面：点“需检查”进去接。 */
  readonly missing?: 'inside';
  /** 执行线走错了地方，错的那一段可能在模块外面。early：“检查用量”放得太早；back：压缩完没转回去。 */
  readonly path?: 'early' | 'back';
}
/** 外面接错的已经找到了（outer），就只说它；不然看哪张卡把新添的几条带去了别处。 */
function lostTurns(solution: SolutionSpec, graph: CanvasGraph, groups: readonly CanvasModule[], outer: WiringProblem[]): WiringProblem[] {
  return outer.length ? outer : unturned(solution.agents[0]!.flow).flatMap(({ id, exit }) => {
    const inside = moduleHolding(groups, id), to = moduleWires({ graph, groups }).wires.find(wire => wire.kind === 'control' && wire.from.nodeId === id && wire.from.port === exit)?.to;
    return to ? [{ nodeId: id, message: `“${portName(graph.nodes.find(node => node.id === id)!.kind, exit)}”接到了${endText(graph, to, inside).replace(/^(?=\w)/u, ' ')}，新添的几条没人收走。${inside ? '接到“再转一圈”。' : '要再转一圈，接循环历史的“再次执行”。'}` }] : [];
  });
}
/** 一样的话只说一次：里面几张都要的那根线，外面漏了，只漏一处。 */
const once = (items: readonly WiringProblem[]) => items.filter((item, index) => items.findIndex(other => other.nodeId === item.nodeId && other.port === item.port && other.message === item.message) === index);
/**
 * 每一条都算在画布上的哪张卡上、怎么说。compacting：点的是“压缩”，写摘要的那一串还没接进循环也要查。
 * groups 是画布上收着的模块：错的那根线在外面，就标在模块卡的那个口上（module-faults.ts）；错在里面的，标在里面那张卡上。
 */
export function wiringProblems(solution: SolutionSpec, diagnostics: readonly Diagnostic[], compacting = false, groups: readonly CanvasModule[] = []): WiringProblem[] {
  const graph = foldSession(solution), faults = groups.length ? moduleFaults(graph, groups) : null, unreachable = new Set(diagnostics.flatMap(item => item.code === 'UNREACHABLE_NODE' && item.nodeId ? [item.nodeId] : []));
  // 有几种接法编译查得过，可是跑起来不对（例如“应用摘要”接回了“进入”），所以先查，不等编译报错。
  const context = contextProblems(solution, compacting, groups);
  if (context.length) {
    const outer = context.some(item => item.path) ? faults?.astray(unreachable, context.find(item => item.path === 'early')?.nodeId) ?? [] : [];
    return outer.length ? [...context.filter(item => !item.path), ...outer] : context;
  }
  const flow = solution.agents[0]!.flow, card = cardOf(solution), loop = findSessionLoop(flow), kindOf = (id: string) => flow.nodes.find(node => node.id === id)?.kind;
  const errors = diagnostics.filter(item => item.severity === 'error' && item.nodeId && kindOf(item.nodeId)), pick = (...codes: string[]) => errors.filter(item => codes.includes(item.code));
  const told = (items: readonly Diagnostic[]) => items.map(item => ({ nodeId: card(item.nodeId!), message: loopDiagnosticText(item, solution) }));
  // 写摘要的那一串单独放着时，编译只提醒，不挡主流程；点“压缩”就要它，提醒也算。
  const reminded = compacting ? diagnostics.filter(item => item.severity === 'warning' && flow.nodes.some(node => node.id === item.nodeId && isContextCard(flow, node))) : [];
  if (reminded.length) return told(reminded);
  // 没查过的一张都不标：没接完不算错。查得过的也照样看两样：模块的执行口在外面接错了地方；加进了新内容，却没转回循环历史。
  // 只要有别的路转得回去，编译就查得过，可是走这条路的时候，新添的几条没人收走，或者回信没寄出去。
  if (!errors.length) return faults ? lostTurns(solution, graph, groups, faults.astray(unreachable)) : [];
  // 只给数据的几张绕成了圈：排不出先后，编译把别的只给数据的卡也都报了一遍。只标圈上的；自己接自己的，说清是哪两个口。
  const cyclic = pick('DATA_CYCLE');
  if (cyclic.length) {
    const selfs = selfWires(graph).filter(item => cyclic.some(({ nodeId }) => nodeId === item.nodeId));
    if (selfs.length) return selfs.map(item => ({ nodeId: item.nodeId, message: selfWireText(item, graph).whole }));
    const feeds = (id: string) => graph.edges.flatMap(edge => edge.kind === 'data' && edge.to.nodeId === id ? [edge.from.nodeId] : []), upstream = (id: string) => { const seen = new Set<string>(), queue = feeds(id); for (let next = queue.pop(); next; next = queue.pop()) if (!seen.has(next)) { seen.add(next); queue.push(...feeds(next)); } return seen; };
    return told(cyclic.filter(({ nodeId }) => upstream(nodeId!).has(nodeId!)));
  }
  // 没接全的：说得最清楚，先补它。
  const open = pick('MISSING_INPUT', 'EXIT_COVERAGE', 'UNKNOWN_EXIT', 'INPUT_TYPE', 'MODEL_BINDING', 'MODEL_CAPABILITY_REQUIREMENT', 'OUTPUT_REFERENCE', 'CAPABILITY_NOT_ALLOWED', 'GROUP_ENTRY', 'GROUP_EXIT', 'GROUP_MODEL_CALL', 'GROUP_OLD_CONTENT', 'GROUP_TASK_INPUT');
  if (open.length) return once(open.flatMap(item => faults?.half(card(item.nodeId!), String(item.path.at(-1))) ?? told([item])));
  // 都接了，可是外面有一根接错了地方：里面那一串走不到、数据没有，都是它带出来的。
  const outer = faults?.astray(unreachable) ?? [];
  if (outer.length) return outer;
  if (loop) {
    // 转回去接错了口：新添的几条没人收走。“检查用量”本来就放在叫她之前，它接 LLM Call 是对的。
    const astray = flow.edges.filter(edge => !edge.from.startsWith(`${loop.reader}/`) && edge.from !== loop.reader && [loop.start, loop.reader, loop.call].includes(edge.to) && !(edge.to === loop.call && kindOf(edge.from) === 'context.check'));
    if (astray.length) return astray.map(edge => ({ nodeId: edge.from, message: `“${portName(kindOf(edge.from), edge.exit)}”接到了${edge.to === loop.call ? ' LLM Call' : '循环历史的“进入”'}，新添的几条没人收走。要再转一圈，接循环历史的“再次执行”。` }));
    // 压缩完没转回去，直接接到了后面的卡：那几张要的东西，这条路上都没有。根子在“应用摘要”往哪走。
    const updated = flow.nodes.find(node => node.kind === 'context.update' && flow.edges.some(edge => edge.to === node.id))?.id, back = updated && flow.edges.find(edge => edge.from === updated)?.to;
    if (updated && back && back !== loop.again) {
      const behind = new Set([back, ...onward(flow, loop, back)]);
      if (pick('INPUT_NOT_AVAILABLE', 'OUTPUT_NOT_GUARANTEED').some(item => behind.has(item.nodeId!))) return [{ nodeId: updated, message: `换好了要再转一圈，${collected(groups, updated) ? TO_DONE : '接“再次执行”。'}` }];
    }
    const routes = sessionCardRoutes(flow), missing = pick('INPUT_NOT_AVAILABLE').filter(item => ['session.save', 'round.append', 'session.nextTask'].includes(kindOf(item.nodeId!)!) && item.nodeId !== undefined);
    const own = missing.flatMap(item => {
      const id = item.nodeId!, port = String(item.path.at(-1)), ref = flow.nodes.find(node => node.id === id)!.inputs[port], from = ref?.kind === 'output' ? kindOf(ref.nodeId) : undefined;
      if (from === 'tools.execute') return [{ nodeId: id, message: routes[id] === 'answer' ? '走到这里的路上没去取资料，没有工具结果。去掉这根线。' : '两条路都走到这张，没去取资料的那条路上没有工具结果。一条路用一张，再拿一张。' }];
      if (from === 'session.readSupplements') return [{ nodeId: id, message: '有的路走到这张，没经过给它“补充内容”的那张“读取补充”。一处用一张“更新本轮上下文”，再拿一张。' }];
      return [];
    });
    if (own.length) return own;
  }
  const lost = pick('UNREACHABLE_NODE').filter(item => !['round.context', 'state.write', 'history.read'].includes(kindOf(item.nodeId!)!));
  if (lost.length) return told(lost);
  const rest = pick('INPUT_NOT_AVAILABLE', 'OUTPUT_NOT_GUARANTEED');
  if (rest.length) return told(rest);
  // 说不出是哪一根，就指着循环历史说：循环是从它这里转起来的。
  return loop ? [{ nodeId: loop.reader, message: '这一圈转不起来。看看每条路最后是不是都到了“再次执行”，或者“实际输出”。' }] : told(errors);
}
