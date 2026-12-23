// 会话关里按“接在哪、起什么作用”认组件，不看编号。细案见 docs/plans/learner-experience/session-canvas-spec.md 第六节、附录三。
// 三件事都从这里来：每一步做到没有（sessionSteps）、第四关带来的那一圈还在不在（carriedLoop）、替做一步（applySessionStep）。
// 只认新的做法：“本轮新增上下文”（round.context）、“更新本轮上下文”（round.append）、“读取补充”（session.readSupplements）。
// 第五到十一关的参考方案都从这里搭（session-control.ts 的 sessionRoundReference）。
import type { FlowSpec, InputRef, NodeSpec, SolutionSpec } from '@agent-learning/contracts';

/** 任务 2 到 5 要接的几步。 */
export type SessionStep = 'save-tool' | 'save-answer' | 'load' | 'take-tool' | 'take-answer' | 'next';
export const SESSION_STEPS: readonly SessionStep[] = ['save-tool', 'save-answer', 'load', 'take-tool', 'take-answer', 'next'];
/** 第四关带来的那一圈。again 是“再次执行”；start 是叫她之前的入口，走到那里就从头来了。 */
export interface SessionLoop { reader: string; call: string; execute: string; branch: string; finish: string; messages: string; round: string; again: string; start: string }
/** 一条路上走过的组件，和各自从哪个出口出去。end 是走到了哪；没走到头（线没接完、绕圈、从头来）是 null。 */
interface Route { steps: readonly { id: string; exit: string }[]; end: 'again' | 'finish' | null }

/** 岔路口的出口。每个都要接上，少一个也算没走通。 */
const FORKS: Readonly<Record<string, readonly string[]>> = { 'branch.tools': ['true', 'false'], 'session.readSupplements': ['take', 'empty'], 'session.nextTask': ['task', 'empty'] };
const kindOf = (flow: FlowSpec, id: string): string | undefined => flow.nodes.find(node => node.id === id)?.kind;
const inputOf = (flow: FlowSpec, id: string, port: string): InputRef | undefined => flow.nodes.find(node => node.id === id)?.inputs[port];
const comesFrom = (ref: InputRef | undefined, nodeId: string, port?: string): boolean => ref?.kind === 'output' && ref.nodeId === nodeId && (!port || ref.port === port);
const target = (flow: FlowSpec, from: string, exit: string): string | undefined => flow.edges.find(edge => edge.from === from && edge.exit === exit)?.to;

/** 认出第四关带来的那一圈：从循环历史找起，谁读它、谁提请求、哪个判断通到 Tool Use。认不出来是 null。 */
export function findSessionLoop(flow: FlowSpec): SessionLoop | null {
  const only = (kind: string) => { const found = flow.nodes.filter(node => node.kind === kind); return found.length === 1 ? found[0]!.id : undefined; };
  const reader = only('history.read'), execute = only('tools.execute'), finish = only('finish'), round = only('round.context');
  if (!reader || !execute || !finish || !round) return null;
  const again = `${reader}/update`, start = `${reader}/init`, first = inputOf(flow, start, 'value');
  const call = flow.nodes.find(node => node.kind === 'llm.call' && comesFrom(node.inputs.messages, reader))?.id;
  if (!call || first?.kind !== 'output' || !comesFrom(inputOf(flow, execute, 'toolRequests'), call) || !comesFrom(inputOf(flow, again, 'value'), round)) return null;
  // 第四关可以多放一个判断。认的是“有请求”直直通到 Tool Use 的那一个。
  const reachesTool = (from: string | undefined): boolean => {
    const seen = new Set<string>();
    for (let id = from; id && !seen.has(id); id = target(flow, id, 'next')) { if (id === execute) return true; seen.add(id); }
    return false;
  };
  const branches = flow.nodes.filter(node => node.kind === 'branch.tools' && reachesTool(target(flow, node.id, 'true')));
  return branches.length === 1 ? { reader, call, execute, branch: branches[0]!.id, finish, messages: first.nodeId, round, again, start } : null;
}

/** 从一个出口出发的每条路。 */
function routesFrom(flow: FlowSpec, loop: SessionLoop, from: string, exit: string): Route[] {
  const walk = (id: string | undefined, steps: Route['steps']): Route[] => {
    if (id === loop.again) return [{ steps, end: 'again' }];
    if (id === loop.finish) return [{ steps, end: 'finish' }];
    if (!id || id === loop.start || steps.some(step => step.id === id)) return [{ steps, end: null }];
    return (FORKS[kindOf(flow, id) ?? ''] ?? ['next']).flatMap(way => walk(target(flow, id, way), [...steps, { id, exit: way }]));
  };
  return walk(target(flow, from, exit), []);
}

/** 一圈里的几种路，和“这张卡要的东西，走到它的每条路上都有”。 */
function survey(flow: FlowSpec, loop: SessionLoop) {
  const all = routesFrom(flow, loop, loop.call, 'next');
  const supplied = (id: string) => all.every(route => {
    const at = route.steps.findIndex(step => step.id === id);
    // 只有 Tool Use 和读取补充交出的东西，会有的路上有、有的路上没有。
    return at < 0 || Object.values(flow.nodes.find(node => node.id === id)?.inputs ?? {}).every(ref => ref.kind !== 'output' || !['tools.execute', 'session.readSupplements'].includes(kindOf(flow, ref.nodeId) ?? '') || route.steps.slice(0, at).some(step => step.id === ref.nodeId));
  });
  /** 这条路上第一张合条件的卡，在第几个。 */
  const find = (route: Route, kind: string, fits: (id: string) => boolean) => route.steps.findIndex(step => kindOf(flow, step.id) === kind && fits(step.id) && supplied(step.id));
  return { all, find, tool: routesFrom(flow, loop, loop.execute, 'next'), answer: routesFrom(flow, loop, loop.branch, 'false') };
}

/**
 * 第四关搭好的两张“更新本轮上下文”还在：她的话先加，工具结果后加。少了就要插一步“接回去”。
 * 只看走到头的路。学习者正接到一半的，不算断。
 */
export function carriedLoop(flow: FlowSpec): boolean {
  const loop = findSessionLoop(flow);
  if (!loop) return false;
  const { all, find } = survey(flow, loop);
  return all.filter(route => route.end === 'again').every(route => {
    const said = find(route, 'round.append', id => comesFrom(inputOf(flow, id, 'content'), loop.call, 'response'));
    const got = find(route, 'round.append', id => comesFrom(inputOf(flow, id, 'content'), loop.execute, 'results'));
    return said >= 0 && (!route.steps.some(step => step.id === loop.execute) || got > said);
  });
}

/**
 * 每一步接出效果没有。顺着执行线，每条路都要成立；用的是哪一张卡不管。
 * 一处没接完，别处的勾不跟着退：记一笔、看补充这两样，只要求它自己后面接着东西，后面新插的卡接到一半不算它的错。
 */
export function sessionSteps(flow: FlowSpec): Record<SessionStep, boolean> {
  const done: Record<SessionStep, boolean> = { 'save-tool': false, 'save-answer': false, load: false, 'take-tool': false, 'take-answer': false, next: false };
  const loop = findSessionLoop(flow);
  if (!loop) return done;
  const { find, tool, answer } = survey(flow, loop), input = (id: string, port: string) => inputOf(flow, id, port);
  /** 走到了说好的地方；或者还没走到头，但不是断在第 at 张自己身上。 */
  const goesOn = (route: Route, at: number, end: Route['end']) => at >= 0 && (route.end === end || route.end === null && at < route.steps.length - 1);
  const saved = (route: Route, results: boolean) => find(route, 'session.save', id => comesFrom(input(id, 'response'), loop.call, 'response') && (!results || comesFrom(input(id, 'results'), loop.execute, 'results')));
  const read = (route: Route) => find(route, 'session.readSupplements', () => true);
  const nextAt = (route: Route) => find(route, 'session.nextTask', id => comesFrom(input(id, 'response'), loop.call, 'response'));
  /** 看过补充：有就加进去再转回来，没有就去 otherwise。 */
  const taken = (route: Route, otherwise: 'again' | 'finish') => {
    const at = read(route), step = route.steps[at];
    if (!step) return false;
    // 后面已经插了检查下一任务的，再往后归它那一步管。
    if (step.exit === 'empty') return goesOn(route, at, otherwise) || otherwise === 'finish' && nextAt(route) > at;
    return route.end === 'again' && find(route, 'round.append', id => comesFrom(input(id, 'content'), step.id, 'supplements')) > at;
  };
  const history = input(loop.messages, 'history');
  done['save-tool'] = tool.every(route => goesOn(route, saved(route, true), 'again'));
  // 回信记好以后寄出去。看到了补充的那条路例外，它要再转一圈。
  done['save-answer'] = answer.every(route => { const at = saved(route, false); return goesOn(route, at, 'finish') || at >= 0 && route.end === 'again' && read(route) >= 0; });
  done.load = history?.kind === 'output' && kindOf(flow, history.nodeId) === 'session.load';
  done['take-tool'] = tool.every(route => taken(route, 'again'));
  done['take-answer'] = answer.every(route => taken(route, 'finish'));
  done.next = answer.some(route => route.end === 'finish') && answer.every(route => route.end === 'again' ? nextAt(route) < 0 : route.end === 'finish' && nextAt(route) > read(route));
  return done;
}

const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
/** 学习者能从组件箱拿的几种。 */
const CARDS: readonly string[] = ['session.save', 'session.load', 'session.readSupplements', 'session.nextTask', 'round.append'];
/** 一张刚拿出来的卡，还没接线。“更新本轮上下文”加进哪一份状态，照画布上那张“本轮新增上下文”写，学习者不用填。 */
export function newSessionCard(flow: Pick<FlowSpec, 'nodes'>, kind: string, id: string): NodeSpec {
  if (!CARDS.includes(kind)) throw new Error(`会话关的组件箱里没有 ${kind}。`);
  if (kind !== 'round.append') return { id, kind, version: '1.0.0', config: {}, inputs: {} };
  const key = flow.nodes.find(node => node.kind === 'round.context')?.config.key;
  if (typeof key !== 'string') throw new Error('方案里没有“本轮新增上下文”，“更新本轮上下文”不知道往哪加。');
  return { id, kind, version: '2.0.0', config: { key, operation: 'append' }, inputs: {} };
}
/**
 * 替做一步：从组件箱拿出来，接到该在的地方。已经做到的不动。参考方案和演示里的“帮我做这一步”都用它。
 * 学习者拿出来、自己还没接全的同一种卡先用，用之前把它身上的线去掉重接。接全了的不碰。
 */
export function applySessionStep(solution: SolutionSpec, step: SessionStep): SolutionSpec {
  const next = structuredClone(solution), flow = next.agents[0]!.flow, loop = findSessionLoop(flow);
  if (!loop) throw new Error('方案里认不出第四关搭的循环。');
  if (sessionSteps(flow)[step]) return next;
  const link = (from: string, exit: string, to: string) => { flow.edges = flow.edges.filter(edge => edge.from !== from || edge.exit !== exit); flow.edges.push({ from, exit, to }); };
  /** 这张卡自己该接的都接上了。第四关带来的那两张“更新”也不能拿来用。 */
  const settled = (node: NodeSpec): boolean => {
    if (node.kind === 'round.append' && [loop.call, loop.execute].some(id => comesFrom(node.inputs.content, id))) return true;
    const needs = { 'session.save': 'response', 'session.nextTask': 'response', 'round.append': 'content' }[node.kind];
    return flow.edges.some(edge => edge.to === node.id) && (FORKS[node.kind] ?? ['next']).every(way => target(flow, node.id, way)) && (!needs || node.inputs[needs] !== undefined);
  };
  /** 拿一张：先用手上没接全的，没有就新放一张。 */
  const take = (kind: string, id: string, inputs: NodeSpec['inputs']): string => {
    let card = flow.nodes.find(node => node.kind === kind && !settled(node));
    if (card) {
      const spare = card.id;
      flow.edges = flow.edges.filter(edge => edge.from !== spare && edge.to !== spare);
      for (const node of flow.nodes) node.inputs = Object.fromEntries(Object.entries(node.inputs).filter(([, ref]) => !comesFrom(ref, spare)));
    } else {
      const free = [id, ...flow.nodes.map((_node, index) => `${id}-${index + 2}`)].find(name => !flow.nodes.some(node => node.id === name))!;
      card = newSessionCard(flow, kind, free);
      flow.nodes.push(card);
    }
    card.inputs = inputs;
    return card.id;
  };
  /** 没转到“再次执行”就回到她那儿，是接错了：新添的几条没人收走。 */
  const astray = (id: string) => [loop.start, loop.reader, loop.call].includes(id);
  /** 插在这条路最后一根线上：顺着直路走，走到头、走到岔路，或者线断了、接错了为止。断了和接错了的照说好的地方接。 */
  const insert = (from: string, exit: string, otherwise: string, id: string, exits: readonly string[] = ['next']) => {
    let at = { from, exit };
    for (const seen = new Set<string>(); ;) {
      const to = target(flow, at.from, at.exit);
      if (!to || seen.has(to) || to === loop.again || to === loop.finish || astray(to) || FORKS[kindOf(flow, to) ?? '']) break;
      seen.add(to); at = { from: to, exit: 'next' };
    }
    const to = target(flow, at.from, at.exit);
    link(at.from, at.exit, id);
    for (const way of exits) link(id, way, to && !astray(to) ? to : otherwise);
  };
  const response = out(loop.call, 'response');
  if (step === 'save-tool') insert(loop.execute, 'next', loop.again, take('session.save', 'session-save-tool', { response, results: out(loop.execute, 'results') }));
  if (step === 'save-answer') insert(loop.branch, 'false', loop.finish, take('session.save', 'session-save-answer', { response }));
  if (step === 'load') {
    const id = flow.nodes.find(node => node.kind === 'session.load')?.id ?? take('session.load', 'session-load', {});
    flow.nodes.find(node => node.id === loop.messages)!.inputs.history = out(id, 'history');
  }
  if (step === 'take-tool' || step === 'take-answer') {
    const tool = step === 'take-tool', name = tool ? 'tool' : 'answer', [from, exit, otherwise] = tool ? [loop.execute, 'next', loop.again] as const : [loop.branch, 'false', loop.finish] as const;
    const read = take('session.readSupplements', `session-read-${name}`, {});
    insert(from, exit, otherwise, read, ['empty']);
    const put = take('round.append', `round-append-${name}`, { content: out(read, 'supplements') });
    link(read, 'take', put); link(put, 'next', loop.again);
  }
  if (step === 'next') {
    // 看过补充的，插在“无补充”后面；还没有读取补充的，插在寄出去以前。
    const read = routesFrom(flow, loop, loop.branch, 'false').flatMap(route => route.steps).find(item => kindOf(flow, item.id) === 'session.readSupplements')?.id;
    insert(read ?? loop.branch, read ? 'empty' : 'false', loop.finish, take('session.nextTask', 'session-next', { response }), ['task', 'empty']);
  }
  return next;
}
