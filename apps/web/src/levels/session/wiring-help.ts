// 会话关新画布上，接线的一步：做到没有、还差什么、替做一步。只有规则，不画界面。
// 接对没有看效果，不看是哪一张卡（packages/levels/src/session-roles.ts）；这里把它说成学习者看得见的口。
// 细案见 docs/plans/learner-experience/session-canvas-spec.md 第五节“卡住了给多少”、第六节。
import type { CanvasEndpoint, CanvasGraph, CanvasModule, Diagnostic, DraftSolution, ModuleKind, ModuleSegment, SolutionSpec } from '@agent-learning/contracts';
import { carriedLoop, finishSessionStep, sessionSteps } from '../../../../../packages/levels/src/session-roles';
import type { SessionStep } from '../../../../../packages/levels/src/session-roles';
import { applyContextStep, contextSteps, CONTEXT_STEPS } from '../../../../../packages/levels/src/context-roles';
import type { ContextStep } from '../../../../../packages/levels/src/context-roles';
import { isContextCard } from '../../../../../packages/levels/src/context-management';
import { applySystemStep, SYSTEM_STEPS, systemSteps } from '../../../../../packages/levels/src/system-chain';
import type { SystemStep } from '../../../../../packages/levels/src/system-chain';
import { GUARD_CARDS, SYSTEM_CARDS } from '../../../../../packages/levels/src/session-roles';
import { applyGuardStep, GUARD_STEPS, guardSteps } from '../../../../../packages/levels/src/permission-settings';
import type { GuardStep } from '../../../../../packages/levels/src/permission-settings';
import { MODULES, moduleCardId, moduleOfCard, modulePort } from '../../../../../packages/levels/src/modules';
import { moduleHolding, moduleWires, openModulePorts, replaceGraph } from '../../../../../packages/levels/src/module-wires';
import type { CardMove, ModuleWire } from '../../../../../packages/levels/src/module-wires';
import { foldSession, unfoldSession, wireId } from '../../editor/session-canvas/fold';
import { adoptCards } from '../guide/module-steps';
import { selfWires, selfWireText } from '../guide/self-wire';
import { portName } from '../../editor/sharedcanvas/visual-model';
import type { HintEnd } from '../../editor/sharedcanvas/TeachingCanvas';
import { missingWire } from './missing-wire';
import type { MissingWire } from './missing-wire';
import { endText } from './module-faults';
import { wiringProblems } from './wiring-problems';

/** 接线的一步：第五关六步里的一步，第六关三步里的一步，第七、八、九关各一步。 */
export type WiringStep = SessionStep | ContextStep | SystemStep | GuardStep;
/** 接线的一步接出什么：一步，或者一轮里的几步；loop 是第四关带来的那一圈。 */
export type SessionConnect = WiringStep | 'loop' | readonly WiringStep[];
export const isContextStep = (step: WiringStep): step is ContextStep => (CONTEXT_STEPS as readonly string[]).includes(step);
export const isSystemStep = (step: WiringStep): step is SystemStep => (SYSTEM_STEPS as readonly string[]).includes(step);
export const isGuardStep = (step: WiringStep): step is GuardStep => (GUARD_STEPS as readonly string[]).includes(step);
const finishStep = (solution: SolutionSpec, step: WiringStep): SolutionSpec => isGuardStep(step) ? applyGuardStep(solution) : isSystemStep(step) ? applySystemStep(solution, step) : isContextStep(step) ? applyContextStep(solution, step) : finishSessionStep(solution, step);
const flowOf = (solution: DraftSolution | SolutionSpec) => (solution as SolutionSpec).agents[0]!.flow;
const stepsDone = (flow: ReturnType<typeof flowOf>): Record<WiringStep, boolean> => ({ ...sessionSteps(flow), ...contextSteps(flow), ...systemSteps(flow), ...guardSteps(flow) });
/** 效果接出来没有。 */
export function connected(solution: SolutionSpec | null, connect: SessionConnect): boolean {
  if (!solution) return false;
  if (connect === 'loop') return carriedLoop(flowOf(solution));
  const done = stepsDone(flowOf(solution)); return (typeof connect === 'string' ? [connect] : connect).every(step => done[step]);
}
/** 画布打开时就有的线：第五关是第四关那张画布，第六关起是带进来的那份（workspace/session-start.ts 记的）。 */
export type WiresBefore = Pick<CanvasGraph, 'edges'>;
const found = new Map<string, MissingWire | null>();
/** 这一步是不是只差一根线，差的是哪一根。引导每画一次都要问，问过的记几份。 */
export function lastWire(solution: SolutionSpec, connect: SessionConnect, groups: readonly CanvasModule[]): MissingWire | null {
  const { nodes, edges } = flowOf(solution), key = JSON.stringify([connect, nodes.map(({ id, kind, inputs }) => [id, kind, inputs]), edges, groups.map(({ module, nodeIds, segments }) => [module, nodeIds, segments])]);
  let wire = found.get(key);
  if (wire === undefined) {
    // 补好这一步，不能把那一圈接坏了。
    const whole = carriedLoop(flowOf(solution));
    wire = missingWire(solution, groups, next => connected(next, connect) && (!whole || carriedLoop(flowOf(next))) ? Object.values(stepsDone(flowOf(next))).filter(Boolean).length + (carriedLoop(flowOf(next)) ? 1 : 0) : null);
    if (found.size > 8) found.clear();
    found.set(key, wire);
  }
  return wire;
}
const mended = (solution: SolutionSpec, { graph }: MissingWire) => unfoldSession(solution, { ...foldSession(solution), edges: graph.edges }) as SolutionSpec;
const spaced = (text: string) => text.replace(/([到了])(?=\w)/gu, '$1 ');
/** 只断了一根、只接错一根时，说清是哪一根。不止一根、说不准的是 null。 */
export function brokenWire(solution: SolutionSpec | null, connect: SessionConnect, groups: readonly CanvasModule[]): string | null {
  const last = solution && lastWire(solution, connect, groups); if (!last) return null;
  const graph = foldSession(solution), { wire, inside, instead } = last, where = inside ? `在“${MODULES[inside].name}”里：` : groups.length ? '在外面：' : '';
  if (instead) return `有一根线接错了。${where}${wrongText(graph, wire, instead, inside)}`;
  return spaced(`断了一根线。${where}${endText(graph, wire.from, inside)}，到${endText(graph, wire.to, inside)}。`);
}
/** 带来的线，断了的都照原样补上：口空着才补，已经改接到别处的不动。 */
function restored(solution: SolutionSpec, before: WiresBefore): SolutionSpec {
  const now = foldSession(solution), ids = new Set(now.nodes.map(node => node.id)), end = (edge: CanvasGraph['edges'][number]) => edge.kind === 'control' ? `${edge.from.nodeId} ${edge.from.port}` : `${edge.to.nodeId} ${edge.to.port}`, taken = new Set(now.edges.map(edge => `${edge.kind} ${end(edge)}`));
  const back = before.edges.filter(edge => ids.has(edge.from.nodeId) && ids.has(edge.to.nodeId) && !taken.has(`${edge.kind} ${end(edge)}`)).map(edge => ({ ...edge, id: wireId(edge.kind, edge.from, edge.to) }));
  return back.length ? unfoldSession(solution, { ...now, edges: [...now.edges, ...back] }) as SolutionSpec : solution;
}
/** 把第四关的那一圈接回去：断了的执行线先照第四关补上；还不行，就把执行线都照第四关摆，再把自己接好过的几步接回来。 */
function mendLoop(solution: SolutionSpec, before: WiresBefore): SolutionSpec {
  const now = foldSession(solution), old = before.edges.filter(edge => edge.kind === 'control'), exit = (edge: CanvasGraph['edges'][number]) => `${edge.from.nodeId} ${edge.from.port}`, ids = new Set(now.nodes.map(node => node.id));
  const taken = new Set(now.edges.filter(edge => edge.kind === 'control').map(exit)), usable = old.filter(edge => ids.has(edge.from.nodeId) && ids.has(edge.to.nodeId)).map(edge => ({ ...edge, id: wireId(edge.kind, edge.from, edge.to) }));
  const patched = unfoldSession(solution, { ...now, edges: [...now.edges, ...usable.filter(edge => !taken.has(exit(edge)))] }) as SolutionSpec;
  if (carriedLoop(flowOf(patched))) return patched;
  // 写摘要的那一串这一刻认不认得出，和那一圈断没断没关系；“检查用量”放在哪要看那一圈，断着的时候看卡在不在。
  const flow = flowOf(solution), kinds = new Set(flow.nodes.map(node => node.kind)), context = contextSteps(flow);
  const done: WiringStep[] = [...(Object.entries(sessionSteps(flowOf(patched))) as [SessionStep, boolean][]).filter(([, ok]) => ok).map(([step]) => step),
    ...(context.summary ? ['summary' as const] : []), ...(kinds.has('context.check') ? ['check' as const] : []),
    ...(context.summary && kinds.has('context.check') && flow.edges.some(edge => edge.exit === 'over' && flow.nodes.find(node => node.id === edge.to)?.kind === 'context.split') ? ['compact' as const] : [])];
  return done.reduce(finishStep, unfoldSession(solution, { ...now, edges: [...now.edges.filter(edge => edge.kind === 'data'), ...usable] }) as SolutionSpec);
}
/**
 * 这一步接好以后的方案。只差一根，就只接那一根；带来的线断了几根，照原样补回去；都不行，再照规则接：先用学习者已经拿的，没有才放新的。
 * before 是画布打开时就有的线，groups 是画布上收着的模块。
 */
export function finished(solution: SolutionSpec, connect: SessionConnect, before?: WiresBefore, groups: readonly CanvasModule[] = []): SolutionSpec {
  if (!connected(solution, connect)) {
    const last = lastWire(solution, connect, groups); if (last) return mended(solution, last);
    const back = before && restored(solution, before); if (back && connected(back, connect)) return back;
  }
  if (connect === 'loop') return before ? mendLoop(solution, before) : solution;
  return (typeof connect === 'string' ? [connect] : connect).reduce(finishStep, solution);
}
/** 替他接这一步。接完还是不成的，不动他的画布，抛出来，页面说一句为什么。 */
export function helped(...step: Parameters<typeof finished>): SolutionSpec {
  const next = finished(...step); if (!connected(next, step[1])) throw new Error('NOT_MENDED');
  return next;
}

export interface WiringGap {
  /** 自己拿的卡，还空着的口。点名字跳过去。 */
  readonly loose: readonly { readonly nodeId: string; readonly kind: string; readonly ports: readonly string[]; /** 左右两个口同名的卡（Skill 清单、长期记忆），说清是哪一边。 */ readonly sides?: readonly ('左边' | '右边')[] }[];
  /** 自己接自己的卡：两个口都不空，可是什么都给不出来。wrong 接在卡名后面，fix 是删掉以后两边该接什么（../guide/self-wire.ts）。 */
  readonly selfs?: readonly { readonly nodeId: string; readonly kind: string; readonly wrong: string; readonly fix: string }[];
  /** 口都接着，可是有一根接错了地方：标在哪张卡（或者模块卡）上，和点了运行说的是同一句话。 */
  readonly wrong?: readonly { readonly nodeId: string; /** 模块卡没有。 */ readonly kind?: string; readonly message: string }[];
  /** 这一步要用、还没从组件箱拿的几种。 */
  readonly missing: readonly string[];
  /** 下一对该接的口。要用的还没拿全，手上的又接完了，就是 null。 */
  readonly next: { readonly from: HintEnd; readonly to: HintEnd } | null;
  /** 画布上收着模块时才有：剩下的活在哪几个模块里面（先进第一个），外面还有没有。 */
  readonly layers?: { readonly inside: readonly ModuleKind[]; readonly outside: boolean };
  /** 他自己拿的一张放错了一层，留在那儿线就没有口可走：先把它收进该在的模块，或者拿到外面。at 是它现在在哪一层。 */
  readonly move?: CardMove & { readonly at: ModuleKind | null };
  /** 这一步要用、只接了一头的模块口。missing 是还差哪一头。 */
  readonly halves?: readonly { readonly module: ModuleKind; readonly port: string; readonly missing: 'outside' | 'inside'; readonly text: string }[];
}
/** 卡片上一定要接的口。“工具结果”不在里面：回信那条路上没有，空着就行。 */
const NEEDED: Readonly<Record<string, { readonly into: readonly string[]; readonly out: readonly string[] }>> = {
  'session.save': { into: ['enter', 'response'], out: ['next'] }, 'session.load': { into: [], out: ['history'] },
  'session.readSupplements': { into: ['enter'], out: ['take', 'empty', 'supplements'] }, 'round.append': { into: ['enter', 'content'], out: ['next'] },
  'session.nextTask': { into: ['enter', 'response'], out: ['task', 'empty'] },
  // 写摘要的那一串先单独放着：头一张的“进入”、最后一张的“下一步”，接进循环那一步才要。
  'context.split': { into: [], out: ['next', 'old', 'recent'] }, 'context.update': { into: ['enter', 'summary', 'recent'], out: [] },
  'context.check': { into: ['enter'], out: ['under', 'over'] },
  // 只给数据的两样：前面接上一段，后面交给消息组装。
  'skills.list': { into: ['system'], out: ['system'] }, 'memory.notes': { into: ['system'], out: ['system'] },
  // 只给数据：把权限交给 Tool Use。
  'tools.permissions': { into: [], out: ['permissions'] },
};
/** 学习者自己拿的那张 LLM Call：两头都要接。带来的那张不列，它的线是第四关的。 */
const OWN_CALL = { into: ['enter', 'messages'], out: ['next', 'text'] };
const key = ({ inside, kind, from, to }: ModuleSegment & { readonly inside: ModuleKind | null }) => [inside ?? '', kind, from.nodeId, from.port, to.nodeId, to.port].join(' ');
const same = (a: CanvasEndpoint, b: CanvasEndpoint) => a.nodeId === b.nodeId && a.port === b.port;
/**
 * 收着模块时，剩下的活分里外：照接好以后的样子画一遍，看哪几段现在还没有。
 * 替他新放的卡，该在哪个模块里就算在哪个里；他自己拿的卡放在哪就在哪，放在外面接得通的，不叫他搬。
 */
function moduleGap(now: CanvasGraph, adopted: readonly CanvasModule[], left: readonly ModuleWire[], groups: readonly CanvasModule[]): Pick<WiringGap, 'layers' | 'halves' | 'move'> {
  const inside = [...new Set(left.flatMap(wire => wire.inside ?? []))];
  // 只接了一头，差的那一头这一步也不要的，不提：写摘要的那一串，外面本来就可以先不接。
  const halves = openModulePorts({ graph: now, groups }).filter(({ module, port, missing }) => left.some(wire => (wire.inside === module) === (missing === 'inside') && [wire.from, wire.to].some(end => end.nodeId === moduleCardId(module) && end.port === port.id)));
  const astray = now.nodes.find(({ id }) => moduleHolding(adopted, id) !== moduleHolding(groups, id))?.id;
  return { layers: { inside, outside: left.some(wire => wire.inside === null) }, ...(astray === undefined ? {} : { move: { nodeId: astray, module: moduleHolding(adopted, astray), at: moduleHolding(groups, astray) } }), ...(halves.length ? { halves: halves.map(({ module, port, missing, text }) => ({ module, port: port.id, missing, text })) } : {}) };
}
/** 接错的一根，现在接到了哪、该接到哪。named：前面已经写了是哪张卡，只说口。 */
const wrongText = (graph: CanvasGraph, want: ModuleSegment, is: ModuleSegment, inside: ModuleKind | null, named = false): string => {
  const [at, got, due] = want.kind === 'control' ? [want.from, is.to, want.to] : [want.to, is.from, want.from], module = moduleOfCard(at.nodeId);
  const port = `“${module ? modulePort(module, at.port)!.name : portName(graph.nodes.find(node => node.id === at.nodeId)!.kind, at.port)}”`;
  return spaced(`${named ? port : endText(graph, at, inside)}接到了${endText(graph, got, inside)}，该接到${endText(graph, due, inside)}。`);
};
/**
 * 哪几根接错了地方：出口接着，可是没接到该去的那儿；收数据的口接着，来的不对。
 * 点了运行也说得清是这一根的，用那句话；说不清的（“从起点走不到”这类，说的是它后面的卡），照画布上看得见的说。
 */
function wrongWires(solution: SolutionSpec, now: CanvasGraph, left: readonly (ModuleSegment & { readonly inside: ModuleKind | null })[], groups: readonly CanvasModule[], diagnostics: readonly Diagnostic[]): NonNullable<WiringGap['wrong']> {
  const { wires } = moduleWires({ graph: now, groups }), wrong = left.flatMap(want => { const is = wires.find(wire => wire.inside === want.inside && wire.kind === want.kind && (want.kind === 'control' ? same(wire.from, want.from) && !same(wire.to, want.to) : same(wire.to, want.to) && !same(wire.from, want.from))); return is ? [{ is, want }] : []; });
  if (!wrong.length) return [];
  const named = (nodeId: string) => { const kind = now.nodes.find(node => node.id === nodeId)?.kind; return { nodeId, ...(kind ? { kind } : {}) }; };
  const lost = new Set(diagnostics.flatMap(item => item.code === 'UNREACHABLE_NODE' && item.nodeId ? [item.nodeId] : [])), told = wiringProblems(solution, diagnostics, false, groups).filter(item => item.port ? !item.missing : !lost.has(item.nodeId));
  const about = wrong.flatMap(({ want }) => told.filter(({ nodeId, port }) => [want.from, want.to].some(end => end.nodeId === nodeId && (!port || port === end.port)))).map(({ nodeId, message }) => ({ ...named(nodeId), message }));
  if (about.length) return about.filter((item, index) => about.findIndex(other => other.nodeId === item.nodeId && other.message === item.message) === index);
  return wrong.map(({ is, want }) => ({ ...named((want.kind === 'control' ? want.from : want.to).nodeId), message: wrongText(now, want, is, want.inside, true) }));
}
/**
 * 这一步还差什么。认不出那一圈、算不出该怎么接，是 null。groups 是画布上收着的模块：有收着的，才分里外说。
 * 只差一根线的，就只说这一根。diagnostics 是现在这份方案编译出来的：接错了地方的，拿它说哪根不对。
 */
export function wiringGap(solution: SolutionSpec, connect: SessionConnect, before?: WiresBefore, groups: readonly CanvasModule[] = [], diagnostics: readonly Diagnostic[] = []): WiringGap | null {
  // 口上接着线就不算空：接到模块的口上、方案里还没有的那半段也算。
  const now = foldSession(solution), modules = groups.length > 0, drawn = moduleWires({ graph: now, groups }), wires = modules ? [...drawn.wires, ...drawn.strays] : now.edges;
  const has = (node: string, port: string, side: 'from' | 'to') => wires.some(edge => edge[side].nodeId === node && edge[side].port === port);
  let goal: CanvasGraph, whole: SolutionSpec, last: MissingWire | null; try { last = connected(solution, connect) ? null : lastWire(solution, connect, groups); whole = last ? mended(solution, last) : finished(solution, connect, before, groups); goal = foldSession(whole); } catch { return null; }
  // 多出来的一张 LLM Call，只有写摘要那一串用得上；第五关用不上，不列。
  const summing = goal.nodes.some(node => node.kind === 'context.split'), ends = last && [last.wire.from, last.wire.to], due = (nodeId: string, port: string) => !ends || ends.some(end => end.nodeId === nodeId && end.port === port);
  const loose: WiringGap['loose'][number][] = now.nodes.flatMap(node => { const need = node.kind === 'llm.call' ? summing && flowOf(solution).nodes.some(item => item.id === node.id && isContextCard(flowOf(solution), item)) ? OWN_CALL : undefined : NEEDED[node.kind], into = need?.into.filter(port => !has(node.id, port, 'to') && due(node.id, port)) ?? [], out = need?.out.filter(port => !has(node.id, port, 'from') && due(node.id, port)) ?? [], ports = [...into, ...out];
    return ports.length ? [{ nodeId: node.id, kind: node.kind, ports, ...(SYSTEM_CARDS.includes(node.kind) ? { sides: [...into.map(() => '左边' as const), ...out.map(() => '右边' as const)] } : {}) }] : []; });
  // 断在带来的卡上：它不在上面那张表里，空着的那个口也写出来。执行线断了，先写线从哪出来。
  const control = last?.wire.kind === 'control', bare = last && !last.instead && (control ? last.wire.from : last.wire.to);
  if (bare && !moduleOfCard(bare.nodeId) && !loose.some(item => item.nodeId === bare.nodeId) && (control || !loose.length)) loose.unshift({ nodeId: bare.nodeId, kind: now.nodes.find(node => node.id === bare.nodeId)!.kind, ports: [bare.port] });
  const kindOf = new Map(goal.nodes.map(node => [node.id, node.kind])), here = new Set(now.nodes.map(node => node.id)), done = new Set(now.edges.map(edge => wireId(edge.kind, edge.from, edge.to)));
  // 先让执行线经过这张卡，再接它要的数据，最后接它往哪走。
  const own = new Set([...loose.map(item => item.nodeId), ...flowOf(whole).nodes.filter(node => node.kind.startsWith('session.') || SYSTEM_CARDS.includes(node.kind) || GUARD_CARDS.includes(node.kind) || isContextCard(flowOf(whole), node)).map(node => node.id)]), turn = (edge: CanvasGraph['edges'][number]) => edge.kind === 'data' ? SYSTEM_CARDS.includes(kindOf.get(edge.to.nodeId)!) ? 1 : 1.5 : own.has(edge.to.nodeId) ? 0 : 2;
  const wire = last?.edge ?? [...goal.edges].sort((left, right) => turn(left) - turn(right)).find(edge => !done.has(wireId(edge.kind, edge.from, edge.to)) && here.has(edge.from.nodeId) && here.has(edge.to.nodeId));
  const end = ({ nodeId, port }: CanvasGraph['edges'][number]['from']): HintEnd => ({ kind: kindOf.get(nodeId)!, port, nodeId });
  const selfs = selfWires(now).map(item => { const { wrong, fix } = selfWireText(item, now); return { nodeId: item.nodeId, kind: item.kind, wrong, fix }; });
  const missing = [...new Set(goal.nodes.filter(node => !here.has(node.id)).map(node => node.kind))];
  const adopted = modules ? adoptCards(now, goal, groups) : groups, have = new Set(drawn.wires.map(key)), left = moduleWires(replaceGraph(goal, adopted)).wires.filter(item => !have.has(key(item)));
  const layered = modules ? moduleGap(now, adopted, left, groups) : {}, open = loose.length || selfs.length || missing.length || layered.halves || layered.move, wrong = last ? last.instead ? wrongWires(solution, now, [{ ...last.wire, inside: last.inside }], groups, diagnostics) : [] : open ? [] : wrongWires(solution, now, left, groups, diagnostics);
  return { loose, ...(selfs.length ? { selfs } : {}), ...(wrong.length ? { wrong } : {}), missing, next: wire ? { from: end(wire.from), to: end(wire.to) } : null, ...layered };
}
/**
 * 接线的一步该先走到哪一层：人在的这一层还有活，就在这儿接着做；没有了，去有活的那个模块，或者回到外面。说不清是 undefined。
 * 人在外面、模块卡上正写着“外面还没接”的，先不叫他进去：圈着它写“双击进去”，两边就说反了。里外都还没动的，照旧叫他进去。
 * 有一张放错了一层，先去它那儿把它挪过去。
 */
export function gapLayer(gap: WiringGap | null | undefined, inside: ModuleKind | null): ModuleKind | null | undefined {
  if (!gap?.layers) return undefined;
  if (gap.move) return gap.move.at;
  const { inside: modules, outside } = gap.layers;
  if (inside !== null) return modules.includes(inside) ? inside : modules[0] ?? (outside ? null : undefined);
  if (gap.halves?.some(half => half.missing === 'outside')) return null;
  return modules[0] ?? (outside ? null : undefined);
}
/** 替他接的时候先走到哪一层看着：里面有活就进去，新放的卡在里面。 */
export const helpLayer = (gap: WiringGap | null | undefined, inside: ModuleKind | null): ModuleKind | null | undefined => gap?.move ? gap.move.module : inside === null && gap?.layers?.inside[0] ? gap.layers.inside[0] : gapLayer(gap, inside);
