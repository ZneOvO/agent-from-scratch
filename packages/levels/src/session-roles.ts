// 会话关里按“接在哪、起什么作用”认组件，不看编号。细案见 docs/plans/learner-experience/session-canvas-spec.md 第六节、附录三。
// 三件事都从这里来：每一步做到没有（sessionSteps）、第四关带来的那一圈还在不在（carriedLoop）、替做一步（applySessionStep）。
// 只认新的做法：“本轮新增上下文”（round.context）、“更新本轮上下文”（round.append）、“读取补充”（session.readSupplements）。
// 第五到十一关的参考方案都从这里搭（session-control.ts 的 sessionRoundReference）。
import { CONTEXT_BOUNDS, DEFAULT_PERMISSION_SETTINGS, PERMISSION_COMPONENT } from '@agent-learning/contracts';
import type { FlowSpec, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { COMPACTION_INSTRUCTIONS } from './compaction-instructions';
import { comesFrom, FORKS, freeId, inputOf, kindOf, out, target } from './flow-parts';

/** 任务 2 到 5 要接的几步。 */
export type SessionStep = 'save-tool' | 'save-answer' | 'load' | 'take-tool' | 'take-answer' | 'next';
export const SESSION_STEPS: readonly SessionStep[] = ['save-tool', 'save-answer', 'load', 'take-tool', 'take-answer', 'next'];
/** 第四关带来的那一圈。again 是“再次执行”；start 是叫她之前的入口，走到那里就从头来了。 */
export interface SessionLoop { reader: string; call: string; execute: string; branch: string; finish: string; messages: string; round: string; again: string; start: string }
/** 一条路上走过的组件，和各自从哪个出口出去。end 是走到了哪；没走到头（线没接完、绕圈、从头来）是 null。 */
interface Route { steps: readonly { id: string; exit: string }[]; end: 'again' | 'finish' | null }

/** 这张卡一定要接的那样数据。 */
const NEEDS: Readonly<Record<string, string>> = { 'session.save': 'response', 'session.nextTask': 'response', 'round.append': 'content' };

/** 认出第四关带来的那一圈：从循环历史找起，谁读它、谁提请求、哪个判断通到 Tool Use。认不出来是 null。 */
export function findSessionLoop(flow: FlowSpec): SessionLoop | null {
  const only = (kind: string) => { const found = flow.nodes.filter(node => node.kind === kind); return found.length === 1 ? found[0]!.id : undefined; };
  const reader = only('history.read'), execute = only('tools.execute'), finish = only('finish'), round = only('round.context');
  if (!reader || !execute || !finish || !round) return null;
  const again = `${reader}/update`, start = `${reader}/init`, first = inputOf(flow, start, 'value');
  // 写摘要那张接错了，也可能读循环历史：认工具请求给了 Tool Use 的那一张。
  const call = flow.nodes.find(node => node.kind === 'llm.call' && comesFrom(node.inputs.messages, reader) && comesFrom(inputOf(flow, execute, 'toolRequests'), node.id))?.id;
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
  return { all, find, supplied, tool: routesFrom(flow, loop, loop.execute, 'next'), answer: routesFrom(flow, loop, loop.branch, 'false') };
}

/**
 * 那一圈在自己的线上断了：循环历史走不到她那儿；她说完没看要不要用工具，就转回去、寄出去了；没有请求也去了 Tool Use；或者一条路停在叫她、记她的话、Tool Use 这几张上，没再往后走，或者没转回去就回到了她那儿。
 * 后面几关要在工具结果那张“更新”后面、“无请求”后面插新的卡，那两处拆开不算断，由插进去的那一步自己管。
 * 循环历史到她中间，第六关要插“检查用量”：画布上有了这张，这一段也归它那一步管。
 */
function brokenLoop(flow: FlowSpec, loop: SessionLoop): boolean {
  const reached = (id: string | undefined, seen: readonly string[] = []): boolean => id === loop.call || !!id && id !== loop.again && id !== loop.finish && !seen.includes(id) && (FORKS[kindOf(flow, id) ?? ''] ?? ['next']).some(exit => reached(target(flow, id, exit), [...seen, id]));
  if (!flow.nodes.some(node => node.kind === 'context.check') && !reached(target(flow, loop.reader, 'next'))) return true;
  const own = (id: string) => id === loop.call || id === loop.execute || kindOf(flow, id) === 'round.append' && comesFrom(inputOf(flow, id, 'content'), loop.call, 'response');
  const routes = routesFrom(flow, loop, loop.call, 'next');
  const idle = routes.some(({ steps }) => { const no = steps.findIndex(step => step.id === loop.branch && step.exit === 'false'); return no >= 0 && steps.slice(no).some(step => step.id === loop.execute); });
  return idle || !routes.some(route => route.steps.some(step => step.id === loop.execute)) || routes.some(route => route.end === null ? own(route.steps.at(-1)?.id ?? loop.call) : !route.steps.some(step => kindOf(flow, step.id) === 'branch.tools'));
}
/** 循环历史直接去叫她：第四关带来的那一根。直接改传进来的那份。认不出那一圈就不动。 */
export function entersCall(flow: FlowSpec): void {
  const loop = findSessionLoop(flow); if (loop && !target(flow, loop.reader, 'next')) flow.edges.push({ from: loop.reader, exit: 'next', to: loop.call });
}
/**
 * 第四关搭好的那一圈还在：一根都没断；两张“更新本轮上下文”也在，她的话先加，工具结果后加。不然就要插一步“接回去”。
 * 两张“更新”只看走到头的路；取过资料就寄出去的也看。学习者正插着新的卡、接到一半的，不算断。
 */
export function carriedLoop(flow: FlowSpec): boolean {
  const loop = findSessionLoop(flow);
  if (!loop || brokenLoop(flow, loop)) return false;
  const { all, find } = survey(flow, loop);
  return all.filter(route => route.end === 'again' || route.end === 'finish' && route.steps.some(step => step.id === loop.execute)).every(route => {
    const said = find(route, 'round.append', id => comesFrom(inputOf(flow, id, 'content'), loop.call, 'response'));
    const got = find(route, 'round.append', id => comesFrom(inputOf(flow, id, 'content'), loop.execute, 'results'));
    return said >= 0 && (!route.steps.some(step => step.id === loop.execute) || got > said);
  });
}

/** 工具结果、客人的补充加进了“本轮新增上下文”，后来没转回循环历史，新添的几条就没人收走：每条这样的路，从哪张卡的哪个出口走岔了。加完补充就该转回去，不往后看；别的看这条路停在哪。编译不一定查得出。 */
export function unturned(flow: FlowSpec): { id: string; exit: string }[] {
  const loop = findSessionLoop(flow); if (!loop) return [];
  const added = (id: string) => kindOf(flow, id) === 'round.append' && !comesFrom(inputOf(flow, id, 'content'), loop.call, 'response');
  const heard = (id: string) => { const from = inputOf(flow, id, 'content'); return added(id) && from?.kind === 'output' && kindOf(flow, from.nodeId) === 'session.readSupplements'; };
  const last = routesFrom(flow, loop, loop.call, 'next').filter(route => route.end !== 'again' && route.steps.some(step => added(step.id))).map(({ steps }) => { const back = steps.findIndex(step => step.id === loop.call), way = back < 0 ? steps : steps.slice(0, back); return way.find(step => heard(step.id)) ?? way.at(-1)!; });
  return last.filter((step, index) => target(flow, step.id, step.exit) !== undefined && last.findIndex(other => other.id === step.id && other.exit === step.exit) === index);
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
    // 走回已经走过的那张，是绕圈，不是还没接完。
    if (step.exit === 'empty') return ![loop.execute, ...route.steps.slice(0, at).map(item => item.id)].includes(target(flow, step.id, 'empty') ?? '') && (goesOn(route, at, otherwise) || otherwise === 'finish' && nextAt(route) > at);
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

/** 学习者能从组件箱拿的几种。拿出来一根线都没接的，编译时当没放。 */
export const SESSION_CARDS: readonly string[] = ['session.save', 'session.load', 'session.readSupplements', 'session.nextTask', 'round.append'];
/** 第六关起多出来的几种。写摘要用的那张 LLM Call 也是自己拿的，和主流程那张不是一张。 */
export const CONTEXT_CARDS: readonly string[] = ['context.check', 'context.split', 'context.update', 'llm.call'];
/** 第七、八关各多一种，插在系统提示和消息组装中间，照这个先后接。见 system-chain.ts。 */
export const SYSTEM_CARDS: readonly string[] = ['skills.list', 'memory.notes'];
/** 第九关多一种，只给数据，接到 Tool Use。见 permission-settings.ts。 */
export const GUARD_CARDS: readonly string[] = [PERMISSION_COMPONENT.kind];
/** 主流程那张 LLM Call：工具请求给了 Tool Use 的那一张。Tool Use 还没接的，看谁接着工具定义、读着循环历史。 */
const mainCall = (flow: Pick<FlowSpec, 'nodes'>, node: NodeSpec): boolean => {
  const requests = flow.nodes.find(item => item.kind === 'tools.execute')?.inputs.toolRequests;
  return requests?.kind === 'output' ? requests.nodeId === node.id : !!node.inputs.tools || flow.nodes.some(item => item.kind === 'history.read' && comesFrom(node.inputs.messages, item.id));
};
/** 学习者自己拿的卡。LLM Call 有两张：主流程那张不算；写摘要那张接错了，读的是循环历史，也还是自己拿的。 */
export const isOwnCard = (flow: Pick<FlowSpec, 'nodes'>, node: NodeSpec): boolean => SESSION_CARDS.includes(node.kind) || SYSTEM_CARDS.includes(node.kind) || GUARD_CARDS.includes(node.kind) || CONTEXT_CARDS.includes(node.kind) && (node.kind !== 'llm.call' || !mainCall(flow, node));
/**
 * 排成固定的先后：线照从哪来排，能拿的几种卡放最后、照编号排。拆了再接回去、撤销回来，还是同一份方案，做好的作品不会因此算成“旧方案做的”。
 * 直接改传进来的那份。
 */
export function orderCards(flow: FlowSpec): void {
  const order = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
  flow.edges.sort((left, right) => order(left.from, right.from) || order(left.exit, right.exit));
  const own = flow.nodes.filter(node => isOwnCard(flow, node));
  flow.nodes = [...flow.nodes.filter(node => !own.includes(node)), ...own.sort((left, right) => order(left.id, right.id))];
}
/**
 * 一张刚拿出来的卡，还没接线。“更新本轮上下文”加进哪一份状态，照画布上那张“本轮新增上下文”写；“应用摘要”改哪一份，照循环历史写。学习者都不用填。
 * 新的 LLM Call 用主流程那张的模型和回复上限，不给工具。
 */
/** 删了又撤销回来的卡，设置还是原来的。只有这几种能改设置；从组件箱新拿的没带设置，用默认的。 */
const WITH_SETTINGS: readonly string[] = ['context.split', 'context.check', 'llm.call', ...GUARD_CARDS];
export function restoredCard(flow: Pick<FlowSpec, 'nodes'>, kind: string, id: string, config: NodeSpec['config']): NodeSpec {
  const card = newSessionCard(flow, kind, id);
  return WITH_SETTINGS.includes(kind) && Object.keys(card.config).every(key => key in config) ? { ...card, config: structuredClone(config) } : card;
}
export function newSessionCard(flow: Pick<FlowSpec, 'nodes'>, kind: string, id: string): NodeSpec {
  if (![...SESSION_CARDS, ...CONTEXT_CARDS, ...SYSTEM_CARDS, ...GUARD_CARDS].includes(kind)) throw new Error(`会话关的组件箱里没有 ${kind}。`);
  const card = (config: NodeSpec['config'], version = '1.0.0'): NodeSpec => ({ id, kind, version, config, inputs: {} });
  // 刚拿出来是“完全放行”。
  if (GUARD_CARDS.includes(kind)) return card(structuredClone(DEFAULT_PERMISSION_SETTINGS) as unknown as NodeSpec['config'], PERMISSION_COMPONENT.version);
  if (kind === 'context.check') return card({ thresholdPercent: CONTEXT_BOUNDS.defaultThresholdPercent });
  if (kind === 'context.split') return card({ keepRecentTokens: CONTEXT_BOUNDS.defaultKeepRecentTokens, keepUserMessages: false, instructions: COMPACTION_INSTRUCTIONS });
  if (kind === 'context.update') {
    const history = flow.nodes.find(node => node.kind === 'history.read')?.config.key;
    if (typeof history !== 'string') throw new Error('方案里没有循环历史，“应用摘要”不知道改哪里。');
    return card({ key: history, operation: 'set' });
  }
  if (kind === 'llm.call') {
    const main = flow.nodes.find(node => node.kind === 'llm.call' && !isOwnCard(flow, node)) ?? flow.nodes.find(node => node.kind === 'llm.call');
    if (!main) throw new Error('方案里没有 LLM Call，不知道用哪个模型。');
    return card({ bindingId: main.config.bindingId!, maxOutputTokens: main.config.maxOutputTokens!, tools: [], requiredCapabilities: Array.isArray(main.config.requiredCapabilities) ? main.config.requiredCapabilities.filter(item => item === 'streaming') : [] }, main.version);
  }
  if (kind !== 'round.append') return { id, kind, version: '1.0.0', config: {}, inputs: {} };
  const key = flow.nodes.find(node => node.kind === 'round.context')?.config.key;
  if (typeof key !== 'string') throw new Error('方案里没有“本轮新增上下文”，“更新本轮上下文”不知道往哪加。');
  return { id, kind, version: '2.0.0', config: { key, operation: 'append' }, inputs: {} };
}
/**
 * 替做一步：从组件箱拿出来，接到该在的地方。已经做到的不动。参考方案和演示里的“帮我做这一步”都用它。
 * 学习者拿出来、自己还没接全的同一种卡先用，用之前把它身上的线去掉重接。接全了的不碰。
 */
export const applySessionStep = (solution: SolutionSpec, step: SessionStep): SolutionSpec => doStep(solution, step, new Map());
/** sides：自己拿的几张原来各在哪条路上。同一种有两张的，重接的时候不能拿混：拿混了，就成了叫人把两张对调。 */
function doStep(solution: SolutionSpec, step: SessionStep, sides: Sides): SolutionSpec {
  const next = structuredClone(solution), flow = next.agents[0]!.flow, loop = findSessionLoop(flow);
  if (!loop) throw new Error('方案里认不出第四关搭的循环。');
  if (sessionSteps(flow)[step]) return next;
  const link = (from: string, exit: string, to: string) => { flow.edges = flow.edges.filter(edge => edge.from !== from || edge.exit !== exit); flow.edges.push({ from, exit, to }); };
  /** 这张卡自己该接的都接上了。第四关带来的那两张“更新”也不能拿来用。 */
  const settled = (node: NodeSpec): boolean => {
    if (node.kind === 'round.append' && [loop.call, loop.execute].some(id => comesFrom(node.inputs.content, id))) return true;
    const needs = NEEDS[node.kind];
    return flow.edges.some(edge => edge.to === node.id) && (FORKS[node.kind] ?? ['next']).every(way => target(flow, node.id, way)) && (!needs || node.inputs[needs] !== undefined);
  };
  const reached = (from: string, exit: string) => new Set(routesFrom(flow, loop, from, exit).flatMap(route => route.steps.map(item => item.id)));
  const onTool = reached(loop.execute, 'next'), onAnswer = reached(loop.branch, 'false'), here = step.endsWith('tool') ? onTool : onAnswer, elsewhere = step.endsWith('tool') ? onAnswer : onTool;
  /** 学习者像是拿这张来做这一步的：已经在这条路上，或者数据线接对了。在另一条路上的、收着别的东西的，是给别处拿的，不动它。 */
  const meant = (node: NodeSpec, inputs: NodeSpec['inputs'], sided = true): number => {
    const side = sided ? sides.get(node.id) : undefined;
    if (side && step !== 'next' && side !== (step.endsWith('tool') ? 'tool' : 'answer') || elsewhere.has(node.id) && !here.has(node.id) || Object.entries(node.inputs).some(([port, ref]) => JSON.stringify(inputs[port]) !== JSON.stringify(ref))) return -1;
    return (side ? 8 : 0) + (here.has(node.id) ? 4 : 0) + Object.keys(node.inputs).length + (flow.edges.some(edge => edge.from === node.id || edge.to === node.id) || flow.nodes.some(item => Object.values(item.inputs).some(ref => comesFrom(ref, node.id))) ? 1 : 0);
  };
  /** 拿一张：先用手上没接全的，最像是给这一步拿的那张；这一步还没做到，已经在这条路上的那张就是接错了，也用它。没有就新放一张。 */
  const take = (kind: string, id: string, inputs: NodeSpec['inputs']): string => {
    // 先在这条路上原来的几张里挑；没有，另一条路上拆下来、闲着的也行。
    const best = (sided: boolean) => flow.nodes.filter(node => node.kind === kind && meant(node, inputs, sided) >= 0 && (!settled(node) || here.has(node.id))).sort((a, b) => meant(b, inputs, sided) - meant(a, inputs, sided))[0];
    let card = best(true) ?? best(false);
    if (card) {
      const spare = card.id;
      flow.edges = flow.edges.filter(edge => edge.from !== spare && edge.to !== spare);
      for (const node of flow.nodes) node.inputs = Object.fromEntries(Object.entries(node.inputs).filter(([, ref]) => !comesFrom(ref, spare)));
    } else {
      card = newSessionCard(flow, kind, freeId(flow, id));
      flow.nodes.push(card);
    }
    card.inputs = inputs;
    return card.id;
  };
  /** 没转到“再次执行”就回到她那儿，是接错了：新添的几条没人收走。 */
  const astray = (id: string) => [loop.start, loop.reader, loop.call].includes(id);
  // 卡都对，只是最后一根断了、接错了地方：先把那一根接回去，也许就够了，不用再拿一张。
  if (step !== 'load') {
    const tool = step.endsWith('tool');
    for (const route of routesFrom(flow, loop, tool ? loop.execute : loop.branch, tool ? 'next' : 'false')) {
      const at = route.steps.findIndex(item => { const to = target(flow, item.id, item.exit); return !to || astray(to); }), last = route.steps[at];
      if (route.end === null && last?.exit === 'next') link(last.id, 'next', tool || route.steps.slice(0, at).some(item => item.exit === 'take') ? loop.again : loop.finish);
    }
    if (sessionSteps(flow)[step]) return next;
  }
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

/** 学习者自己拿出来的几张：会话的几种，加上不是第四关带来的“更新”。“载入会话”接在别处，不算在路上。 */
const ownCards = (flow: FlowSpec, loop: SessionLoop): NodeSpec[] => flow.nodes.filter(node => ['session.save', 'session.readSupplements', 'session.nextTask'].includes(node.kind) || node.kind === 'round.append' && ![loop.call, loop.execute].some(id => comesFrom(node.inputs.content, id)));
type Sides = ReadonlyMap<string, 'tool' | 'answer'>;
/** 自己拿的几张各在哪条路上：走得到的看路；断在半路、走不到的，顺着还连着的线找，连到取资料那边还是回信那边。两边都连着、都没连着的不写。 */
function sidesOf(flow: FlowSpec, loop: SessionLoop): Sides {
  const sides = new Map(Object.entries(sessionCardRoutes(flow))), own = ownCards(flow, loop).map(node => node.id), got = flow.nodes.filter(node => node.kind === 'round.append' && comesFrom(node.inputs.content, loop.execute)).map(node => node.id);
  const links = [...flow.edges.map(({ from, to }) => [from, to] as const), ...flow.nodes.flatMap(node => Object.values(node.inputs).flatMap(ref => ref.kind === 'output' ? [[ref.nodeId, node.id] as const] : []))];
  const near = (id: string) => links.flatMap(([from, to]) => from === id ? [to] : to === id ? [from] : []);
  for (const id of own) if (!sides.has(id)) {
    const seen = new Set<string>(), queue = [id], met = new Set<'tool' | 'answer'>();
    for (let next = queue.pop(); next; next = queue.pop()) {
      const side = sides.get(next) ?? (got.includes(next) || next === loop.execute ? 'tool' : next === loop.branch || next === loop.finish ? 'answer' : undefined);
      if (side) met.add(side); else if (!seen.has(next) && own.includes(next)) { seen.add(next); queue.push(...near(next)); }
    }
    if (met.size === 1) sides.set(id, [...met][0]!);
  }
  return sides;
}
/** 自己拿的几张都把线拿下来，两条路照第四关的样子接回去。卡留着。 */
function clearCards(flow: FlowSpec, loop: SessionLoop) {
  const own = new Set(ownCards(flow, loop).map(node => node.id));
  for (const node of flow.nodes) node.inputs = own.has(node.id) ? {} : Object.fromEntries(Object.entries(node.inputs).filter(([, ref]) => ref.kind !== 'output' || !own.has(ref.nodeId)));
  flow.edges = flow.edges.filter(edge => !own.has(edge.from) && !own.has(edge.to));
  for (const [from, exit, end] of [[loop.execute, 'next', loop.again], [loop.branch, 'false', loop.finish]] as const) {
    const seen = new Set<string>(); let last = { from, exit: exit as string };
    for (let to = target(flow, last.from, last.exit); to && to !== end && !seen.has(to); to = target(flow, last.from, last.exit)) { seen.add(to); last = { from: to, exit: 'next' }; }
    if (!target(flow, last.from, last.exit)) flow.edges.push({ ...last, to: end });
  }
}
/**
 * 把这一步接好，接错了的也算上。先照 applySessionStep 插进去；路上还拦着接错的、没接全的卡，就把自己拿的几张都拆下来，
 * 做好过的几步连同这一步重新接一遍。参考方案和“帮我做这一步”用它，“卡住了”照它找该接哪两个口。
 */
export function finishSessionStep(solution: SolutionSpec, step: SessionStep): SolutionSpec {
  const kept = SESSION_STEPS.filter(item => sessionSteps(solution.agents[0]!.flow)[item]), before = findSessionLoop(solution.agents[0]!.flow), sides: Sides = before ? sidesOf(solution.agents[0]!.flow, before) : new Map(), next = doStep(solution, step, sides), flow = next.agents[0]!.flow, loop = findSessionLoop(flow)!;
  const done = sessionSteps(flow), { tool, answer, supplied } = survey(flow, loop), own = new Set(ownCards(flow, loop).map(node => node.id));
  const route = step === 'load' ? [] : step.endsWith('tool') ? tool : answer, whole = (id: string) => { const node = flow.nodes.find(item => item.id === id)!, needs = NEEDS[node.kind]; return supplied(id) && (!needs || node.inputs[needs] !== undefined) && (FORKS[node.kind] ?? ['next']).every(way => target(flow, id, way)); };
  if (done[step] && kept.every(item => done[item]) && route.every(way => way.end !== null && way.steps.every(item => !own.has(item.id) || whole(item.id)))) return next;
  const again = structuredClone(solution); clearCards(again.agents[0]!.flow, findSessionLoop(again.agents[0]!.flow)!);
  return SESSION_STEPS.filter(item => kept.includes(item) || item === step).reduce((all, item) => doStep(all, item, sides), again);
}
/** 自己拿的几张各在哪条路上：取完资料那条，还是回信那条。两条都在、都不在的不写。模型连接、作品卡上照它起名字。 */
export function sessionCardRoutes(flow: FlowSpec): Record<string, 'tool' | 'answer'> {
  const loop = findSessionLoop(flow); if (!loop) return {};
  const { tool, answer } = survey(flow, loop), on = (routes: readonly Route[], id: string) => routes.some(route => route.steps.some(step => step.id === id));
  return Object.fromEntries(ownCards(flow, loop).flatMap(({ id }) => { const first = on(tool, id), second = on(answer, id); return first === second ? [] : [[id, first ? 'tool' as const : 'answer' as const]]; }));
}
