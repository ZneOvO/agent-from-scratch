// 四个模块：上下文组装、工具执行、答复处理、上下文压缩。各有哪几个口、圈到哪几张卡、选少了选多了怎么说，都在这里。
// 细案见 docs/plans/learner-experience/modules-tasks.md 第二、四节。模块只在画面上：这里只看画布，不改方案。
// 认模块看每张卡做什么、线怎么走，不看编号，也不和参考比。第一到第十关共用（第五关起画布由 foldSession 画出来，“循环历史”是一张卡）。
import { MODULE_KINDS, CANVAS_VERSION, PERMISSION_COMPONENT } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasGraph, CanvasPortType, EditorGroup, ModuleKind } from '@agent-learning/contracts';
import { teachingComponent } from '../../capabilities/src';

export interface ModulePort {
  /** 存在线上的名字，见 ModuleSegment。 */
  readonly id: string;
  /** 写在模块卡、输入块、输出块上的名字。 */
  readonly name: string;
  readonly direction: 'input' | 'output';
  readonly type: CanvasPortType;
  /** 从哪一关的第几个任务起才有。不写就是一直有。 */
  readonly since?: { readonly level: number; readonly round: number };
}
export interface ModuleDefinition {
  readonly kind: ModuleKind;
  readonly name: string;
  /** 模块卡标题下面那一句：它管什么。 */
  readonly line: string;
  readonly color: 'blue' | 'orange' | 'green' | 'purple';
  readonly ports: readonly ModulePort[];
}
const enter: ModulePort = { id: 'enter', name: '进入', direction: 'input', type: 'control' };
const again: ModulePort = { id: 'again', name: '再转一圈', direction: 'output', type: 'control' };
export const MODULES: Readonly<Record<ModuleKind, ModuleDefinition>> = {
  context: { kind: 'context', name: '上下文组装', line: '把发给模型的消息备齐', color: 'blue', ports: [{ id: 'messages', name: '消息列表', direction: 'output', type: 'messages' }] },
  tools: {
    kind: 'tools', name: '工具执行', line: '执行工具，把结果带回来', color: 'orange',
    ports: [enter, { id: 'toolRequests', name: '工具请求', direction: 'input', type: 'toolRequests' }, { id: 'response', name: '原始响应', direction: 'input', type: 'response', since: { level: 5, round: 2 } }, again],
  },
  answer: { kind: 'answer', name: '答复处理', line: '存下答复，看补充和排队的', color: 'green', ports: [enter, { id: 'response', name: '原始响应', direction: 'input', type: 'response' }, again, { id: 'done', name: '办完', direction: 'output', type: 'control' }] },
  compaction: { kind: 'compaction', name: '上下文压缩', line: '快放不下时，把旧的写成摘要', color: 'purple', ports: [enter, { id: 'under', name: '没超过', direction: 'output', type: 'control' }, { id: 'done', name: '压缩完', direction: 'output', type: 'control' }] },
};

/** 模块卡的编号，也是它那一组的编号。一张画布上一种模块只有一个。 */
export const moduleCardId = (kind: ModuleKind): string => `module-${kind}`;
export const moduleOfCard = (id: string): ModuleKind | undefined => MODULE_KINDS.find(kind => moduleCardId(kind) === id);
export const modulePort = (kind: ModuleKind, id: string): ModulePort | undefined => MODULES[kind].ports.find(port => port.id === id);
/** 走到第几关第几个任务，这个模块露哪几个口。还没到时候、但已经有线接着的（wired）也露出来。 */
export function modulePorts(kind: ModuleKind, at: { readonly level: number; readonly round: number }, wired: Iterable<string> = []): readonly ModulePort[] {
  const used = new Set(wired);
  return MODULES[kind].ports.filter(({ id, since }) => !since || used.has(id) || at.level > since.level || at.level === since.level && at.round >= since.round);
}

// ---- 每张卡在画布上做什么 ----
/** 只给“消息组装”备料的几种。 */
const PREPARES: readonly string[] = ['input.current', 'input.history', 'system.prompt', 'session.load', 'skills.list', 'memory.notes'];
/** 用工具、说完话以后那两条路上，算在模块里的几种。走到别的卡就停。 */
const AFTER_TOOLS: readonly string[] = ['round.append', 'session.save', 'session.readSupplements'], AFTER_ANSWER: readonly string[] = [...AFTER_TOOLS, 'session.nextTask'];
const PERMISSIONS = PERMISSION_COMPONENT.kind;

/** main：平时答话的 LLM Call。said：记模型说的话的“更新本轮上下文”。idle：还没接到该在的地方。 */
type Role = { readonly module: ModuleKind; readonly loose: boolean } | 'main' | 'said' | 'idle' | 'trunk';
type Roles = ReadonlyMap<string, Role>;

/** “更新本轮上下文”加的是哪一样：接在它“新增内容”上的那个口。 */
const contentOf = (graph: CanvasGraph, id: string) => graph.edges.find(edge => edge.kind === 'data' && edge.to.nodeId === id && edge.to.port === 'content')?.from.port;
const kinds = (graph: CanvasGraph) => new Map(graph.nodes.map(node => [node.id, node.kind]));
/** 从 starts 起，顺着执行线走到的几种卡。 */
function along(graph: CanvasGraph, kind: ReadonlyMap<string, string>, starts: readonly string[], allowed: readonly string[]): string[] {
  const seen = new Set<string>(), queue = [...starts];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id) || !allowed.includes(kind.get(id) ?? '')) continue;
    seen.add(id);
    queue.push(...graph.edges.filter(edge => edge.kind === 'control' && edge.from.nodeId === id).map(edge => edge.to.nodeId));
  }
  return [...seen];
}
/** 写摘要的 LLM Call 和平时答话的，分得出就分开。只有一张、和压缩那几张又没有线的，是平时答话的。 */
function callsOf(graph: CanvasGraph, kind: ReadonlyMap<string, string>): { main: string[]; summary: string[] } {
  const calls = graph.nodes.filter(node => node.kind === 'llm.call').map(node => node.id), near = (id: string, kinds: readonly string[], fits: (edge: CanvasEdge) => boolean = () => true) => graph.edges.some(edge => fits(edge) && (edge.from.nodeId === id && kinds.includes(kind.get(edge.to.nodeId) ?? '') || edge.to.nodeId === id && kinds.includes(kind.get(edge.from.nodeId) ?? '')));
  const main = calls.filter(id => near(id, ['tools.execute', 'branch.tools', 'history.loop']));
  const summary = calls.filter(id => !main.includes(id) && near(id, ['context.split', 'context.update'], edge => edge.kind === 'data' || edge.from.nodeId === id || kind.get(edge.from.nodeId) === 'context.split'));
  const rest = calls.filter(id => !main.includes(id) && !summary.includes(id));
  if (!main.length && rest.length) main.push(rest.shift()!);
  if (!summary.length && rest.length === 1 && graph.nodes.some(node => ['context.split', 'context.update'].includes(node.kind))) summary.push(rest.shift()!);
  return { main: [...main, ...rest], summary };
}
/** 每张卡算哪个模块的，或者为什么不算。loose：算是能算，可还没有线，不选也行。 */
function rolesOf(graph: CanvasGraph): Roles {
  const kind = kinds(graph), of = new Map<string, Role>(), byKind = (...names: string[]) => graph.nodes.filter(node => names.includes(node.kind)).map(node => node.id);
  const put = (ids: readonly string[], module: ModuleKind, loose = false) => { for (const id of ids) if (!of.has(id)) of.set(id, { module, loose }); };
  const targets = (id: string) => graph.edges.filter(edge => edge.from.nodeId === id).map(edge => edge.to.nodeId);
  const calls = callsOf(graph, kind);

  // 上下文组装：消息组装，加上只给它备料的几样，一层一层往前找。还没接线的备料也算它的。
  const compose = byKind('messages.build').filter(id => !targets(id).some(target => calls.summary.includes(target)));
  put(compose, 'context');
  const upstream = (loose: boolean) => {
    for (let found = true; found;) {
      const next = byKind(...PREPARES).filter(id => !of.has(id) && targets(id).length > 0 && targets(id).every(target => of.has(target)));
      put(next, 'context', loose); found = next.length > 0;
    }
  };
  upstream(false);
  if (compose.length) { put(byKind(...PREPARES).filter(id => !targets(id).length), 'context', true); upstream(true); }

  // 工具执行：从 Tool Use 起，顺着执行线走，走到循环历史（或者别的卡）为止；加上只给它用的权限。
  const tools = byKind('tools.execute');
  put(tools, 'tools');
  put(along(graph, kind, tools.flatMap(id => graph.edges.filter(edge => edge.kind === 'control' && edge.from.nodeId === id).map(edge => edge.to.nodeId)), AFTER_TOOLS), 'tools');
  if (tools.length) for (const id of byKind(PERMISSIONS)) if (targets(id).every(target => tools.includes(target))) put([id], 'tools', !targets(id).length);

  // 答复处理：从“无请求”出来，走到实际输出、循环历史（或者别的卡）为止。
  put(along(graph, kind, graph.edges.filter(edge => edge.kind === 'control' && kind.get(edge.from.nodeId) === 'branch.tools' && edge.from.port === 'false').map(edge => edge.to.nodeId), AFTER_ANSWER), 'answer');

  // 上下文压缩：划分历史、写摘要的 LLM Call、应用摘要，和接在它们前面的检查用量。
  const split = byKind('context.split');
  put([...split, ...calls.summary, ...byKind('context.update')], 'compaction');
  if (split.length || byKind('context.update').length) for (const id of byKind('context.check')) {
    const over = graph.edges.filter(edge => edge.from.nodeId === id && edge.from.port === 'over').map(edge => edge.to.nodeId);
    if (!over.length || over.some(target => split.includes(target))) put([id], 'compaction', !over.length);
  }

  for (const id of calls.main) of.set(id, 'main');
  for (const node of graph.nodes) if (!of.has(node.id)) {
    of.set(node.id, node.kind === 'round.append' && contentOf(graph, node.id) === 'response' ? 'said' : AFTER_ANSWER.includes(node.kind) ? 'idle' : 'trunk');
  }
  return of;
}

// ---- 圈到哪 ----
export interface ModuleParts {
  /** 少一样都不算收齐。 */
  readonly needed: readonly string[];
  /** 现在还没接线，收不收都行。 */
  readonly loose: readonly string[];
}
/** 压缩要三样都在：划分、写摘要、换上去。缺的这几种可能还没从组件箱拿。 */
const COMPACTS: readonly string[] = ['context.split', 'llm.call', 'context.update'];
const partsIn = (roles: Roles, module: ModuleKind): ModuleParts => {
  const own = [...roles].flatMap(([id, role]) => typeof role === 'object' && role.module === module ? [[id, role.loose] as const] : []);
  return { needed: own.filter(([, loose]) => !loose).map(([id]) => id), loose: own.filter(([, loose]) => loose).map(([id]) => id) };
};
/** 这个模块在这张画布上是哪几张。一张都没有就是空的。 */
export const moduleParts = (graph: CanvasGraph, module: ModuleKind): ModuleParts => partsIn(rolesOf(graph), module);
const lackingKinds = (graph: CanvasGraph, module: ModuleKind, parts: ModuleParts): readonly string[] => module === 'compaction' ? COMPACTS.filter(kind => !parts.needed.some(id => graph.nodes.some(node => node.id === id && node.kind === kind))) : [];
/** 画布上现在凑得齐的模块，和各自是哪几张（没接线的备料也算进去）。进下一关时替学习者收好，照它收。 */
export function findModules(graph: CanvasGraph): { readonly module: ModuleKind; readonly nodeIds: readonly string[] }[] {
  const roles = rolesOf(graph);
  return MODULE_KINDS.flatMap(module => {
    const parts = partsIn(roles, module), nodeIds = graph.nodes.map(node => node.id).filter(id => parts.needed.includes(id) || parts.loose.includes(id));
    return parts.needed.length && nodeIds.length >= 2 && !lackingKinds(graph, module, parts).length ? [{ module, nodeIds }] : [];
  });
}

// ---- 选中几样，点“收成模块” ----
export type Recognised =
  | { readonly ok: true; readonly module: ModuleKind; readonly nodeIds: readonly string[] }
  /** module：看着像哪一个；一点都不像就没有。text 直接给学习者看。missing、extra 是少选的、多选的卡，画面上可以圈出来。 */
  | { readonly ok: false; readonly module?: ModuleKind; readonly text: string; readonly missing: readonly string[]; readonly extra: readonly string[] };

/** 每个模块管的那件事，用在“不管……”里。 */
const JOBS: Record<ModuleKind, string> = { context: '备消息', tools: '执行工具', answer: '处理答复', compaction: '压缩对话' };
/** 少了好几样时一起说。 */
const TOGETHER: Record<ModuleKind, string> = { context: '都是给模型备消息用的，是同一件事', tools: '都在用工具那条路上，是同一件事', answer: '都在答复以后那条路上，是同一件事', compaction: '合起来才能把旧的写成摘要，是同一件事' };
const PATHS: Partial<Record<ModuleKind, string>> = { tools: '在用工具那条路上', answer: '在答复以后那条路上' };
/** 不在这个模块里的卡，它是做什么的。 */
const DOES: Record<string, string> = {
  'input.current': '是客人这次说的话', 'input.history': '是以前的对话', 'system.prompt': '是给模型的通用规则', 'messages.build': '把几样拼成一份消息',
  'session.load': '取出以前存下的对话', 'skills.list': '告诉模型有哪些 Skill', 'memory.notes': '告诉模型记下了哪些事',
  'tools.define': '告诉模型有哪些工具', 'tools.execute': '执行工具', [PERMISSIONS]: '管哪些工具能用',
  'history.loop': '管循环怎么转', 'round.context': '放这一圈新添的消息', 'branch.tools': '看模型要不要用工具', output: '把结果交出去',
  'context.check': '看用量到没到线', 'context.split': '把对话分成旧的和近的', 'context.update': '把旧对话换成摘要',
};
const quote = (name: string) => `“${name}”`;
/** 名字一样的只写一次，后面注明几张。 */
function listed(names: readonly string[]): string {
  return [...new Set(names)].map(name => { const count = names.filter(item => item === name).length; return count > 1 ? `${quote(name)}（${count} 张）` : quote(name); }).join('');
}
/** 少了一样：它做的事为什么也算。 */
function whyInside(graph: CanvasGraph, module: ModuleKind, kind: string, id?: string): string {
  if (kind === 'messages.build') return '它把这几样拼成一份消息，是这件事的最后一步。';
  if (module === 'context') return `它${DOES[kind] ?? '给消息备料'}，也要备进去。`;
  if (kind === 'tools.execute') return '它执行工具，这件事从它开始。';
  const does = kind === 'round.append' ? ({ response: '把模型说的话带回去', supplements: '把客人补的话带回去' }[(id && contentOf(graph, id)) ?? ''] ?? '把工具结果带回去')
    : kind === 'session.save' ? module === 'tools' ? '把工具结果存下来' : '把答复存下来'
    : kind === 'session.readSupplements' ? '看客人有没有补一句' : kind === 'session.nextTask' ? '看后面还有没有排队的'
    : kind === 'llm.call' ? '把旧的写成摘要' : DOES[kind] ?? '在这条路上';
  return `它${does}，也是这件事。`;
}

export interface RecogniseOptions {
  /** 学习者改过的名字。没改过的用组件名。 */
  readonly names?: Readonly<Record<string, string>>;
  /** 已经收着的组。选中的里面有这个模块原来的几张，就是往里添；断了线的也还算它的。 */
  readonly groups?: readonly EditorGroup[];
}
/** 选中的这几张是哪个模块。认不出、少了、多了，都有一句话说清楚。 */
export function recognise(graph: CanvasGraph, selected: readonly string[], { names = {}, groups = [] }: RecogniseOptions = {}): Recognised {
  const ids = [...new Set(selected)].filter(id => graph.nodes.some(node => node.id === id)), kind = kinds(graph), roles = rolesOf(graph);
  const component = (name: string) => teachingComponent(name, CANVAS_VERSION)?.title ?? name, title = (id: string) => names[id] || component(kind.get(id) ?? id);
  const refuse = (text: string, module?: ModuleKind, missing: readonly string[] = [], extra: readonly string[] = []): Recognised => ({ ok: false, ...(module ? { module } : {}), text, missing, extra });
  const kept = (module: ModuleKind) => groups.find(group => group.module === module)?.nodeIds ?? [], holder = (id: string) => MODULE_KINDS.find(module => kept(module).includes(id));
  const shape = (module: ModuleKind) => { const parts = partsIn(roles, module), free = (id: string) => (holder(id) ?? module) === module; return { needed: parts.needed.filter(free), all: new Set([...parts.needed, ...parts.loose].filter(free).concat(kept(module))) }; };
  // 选中的在哪个模块里最多，就当他想收哪一个。
  const guess = MODULE_KINDS.map(module => ({ module, ...shape(module) })).map(item => ({ ...item, hits: ids.filter(id => item.all.has(id)).length })).sort((a, b) => b.hits - a.hits)[0]!;
  // 模块已经收着，再添一张也行；别的都要两张起。
  if (ids.length < 2 && !(guess.hits && kept(guess.module).length)) return refuse('按住 Shift 选中做同一件事的几样，再点“收成模块”。');
  const what = (id: string): string => {
    const role = roles.get(id), name = kind.get(id) ?? '';
    if (role === 'main') return '把消息发给模型';
    if (role === 'said') return '记的是模型说的话';
    if (typeof role === 'object') { if (name === 'llm.call') return '把旧的写成摘要'; if (AFTER_ANSWER.includes(name)) return PATHS[role.module]!; }
    return DOES[name] ?? '管的是别的事';
  };
  if (!guess.hits) return refuse(`这几样不是做同一件事的，收不成模块。${ids.slice(0, 3).map(id => `${quote(title(id))}${roles.get(id) === 'idle' ? '还没接好' : what(id)}`).join('，')}。`, undefined, [], ids);

  const { module, needed, all } = guess, own = kept(module);
  if (ids.every(id => own.includes(id))) return refuse(`${ids.length > 1 ? '这几样' : quote(title(ids[0]!))}已经在${quote(MODULES[module].name)}里了。`, module);
  const missing = needed.filter(id => !ids.includes(id) && !own.includes(id)), extra = ids.filter(id => !all.has(id)), lacking = lackingKinds(graph, module, partsIn(roles, module));
  if (needed.length < 2 && !lacking.length && all.size < 2) {
    const waiting = extra.find(id => roles.get(id) === 'idle');
    return refuse(waiting ? `${quote(title(waiting))}还没接到${quote(title(needed[0]!))}后面，接好线再收。` : `管${JOBS[module]}的现在只有${quote(title(needed[0]!))}一张，不用收。`, module, [], extra);
  }
  const less = [...missing.map(id => ({ kind: kind.get(id)!, id, name: title(id) })), ...lacking.map(name => ({ kind: name, id: undefined, name: component(name) }))];
  const said = [
    ...(less.length === 1 ? [`还差${quote(less[0]!.name)}：${whyInside(graph, module, less[0]!.kind, less[0]!.id)}`] : less.length ? [`还差${listed(less.map(item => item.name))}：它们${TOGETHER[module]}。`] : []),
    ...(extra.length > 2 ? [`${listed(extra.map(title))}不管${JOBS[module]}，留在外面。`] : extra.map(id => {
      const other = holder(id);
      if (other) return `${quote(title(id))}已经在${quote(MODULES[other].name)}里了。`;
      if (roles.get(id) === 'idle') return `${quote(title(id))}还没接好，接好线再收。`;
      const role = roles.get(id), shared = module === 'context' && role === 'trunk' && PREPARES.includes(kind.get(id) ?? '');
      return shared ? `${quote(title(id))}还接给了别的卡，不只给它备料，留在外面。` : `${quote(title(id))}${what(id)}，不管${JOBS[module]}，留在外面。`;
    })),
  ];
  if (said.length) return refuse(said.join(''), module, missing, extra);
  return { ok: true, module, nodeIds: graph.nodes.map(node => node.id).filter(id => ids.includes(id) || own.includes(id)) };
}
