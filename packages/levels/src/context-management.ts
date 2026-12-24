// 第六关“暴雨夜”：上下文管理与压缩。细案见 docs/plans/browser-only/level-06-redesign-spec.md（读到摆满为止）。
// 这里是关卡定义：五轮怎么推进、留哪些线给学习者接、每一步的示例文字、每轮怎样算做完、上限。
// 页面上的文字在 apps/web/src/levels/session/level-06/，交付检查在 packages/evaluation/src/context-submission.ts。
import { CONTEXT_BOUNDS, CONTEXT_ERROR, LevelManifestSchema, LimitSpecSchema, SESSION_CONTROL_BOUNDS, SESSION_CURRENT_BUDGET, sessionContextView, sessionControlLimits, SolutionSpecSchema } from '@agent-learning/contracts';
import type { BuildRules, CompactionRecord, FixedInput, FlowSpec, LimitSpec, Message, NodeSpec, SessionArchive, SessionBudgetPolicy, SessionCallBounds, SolutionSpec, TeachingContent } from '@agent-learning/contracts';
import { compactionOptionsOf, withoutSpares } from '../../authoring/src';
import type { CompactionOptions } from '../../authoring/src';
import { createCapabilityRegistry, isDataOnlyKind } from '../../capabilities/src';
import { RAIN_NIGHT_PIECES } from './rain-night';
import type { RainNightPiece } from './rain-night';
import { RAIN_NOTICE_PROMPT } from './rain-notice';
import { lifted, liftedSolution, sessionControlLevel, sessionControlRules } from './session-control';
import { COMPACTION_INSTRUCTIONS } from './compaction-instructions';
import { applyContextStep } from './context-roles';
import { comesFrom, inputOf } from './flow-parts';
import { CONTEXT_CARDS, findSessionLoop, newSessionCard, SESSION_CARDS } from './session-roles';
import { completedRuns, defineSessionLevel } from './session-level';
import type { SessionRoundScope } from './session-level';

/**
 * 第六关的教学窗口，单位 token。和模型自己的窗口是两回事。第七、八关用自己的常数（14,000），不跟这个数。
 * 窗口和服务商报的真实输入比，所以读到第几份摆满，每个模型不一样：这一关就是让她一份一份读到摆满为止。
 * 12,000 是照新细案第九节粗算定的，还没用真模型量过（细案第十三节是本地要量的）。
 */
export const TEACHING_WINDOW_TOKENS = 12_000;
/** 第 3 轮拿来比较的两种设置。学习者可以改了再试。 */
export const COMPACTION_TRIALS: readonly { readonly title: string; readonly options: CompactionOptions }[] = Object.freeze([
  { title: '甲：尽量短', options: { instructions: '用一句话概括上面的对话。', keepRecentTokens: 0, keepUserMessages: false } },
  { title: '乙：尽量稳', options: { instructions: COMPACTION_INSTRUCTIONS, keepRecentTokens: CONTEXT_BOUNDS.defaultKeepRecentTokens, keepUserMessages: true } },
]);
/** 整理以后，站长的要求还在不在。只查关键词，不调用模型；查之前去掉空格。 */
const CHECKLIST: readonly { readonly label: string; readonly words: RegExp }[] = [
  { label: '写给普通客人看', words: /普通客人/ }, { label: '时间线 6 条', words: /6条|六条/ }, { label: '补偿改成 5 天', words: /5天|五天/ },
  { label: '阿桂要匿名', words: /阿桂|匿名/ }, { label: '署名写站长', words: /站长/ }, { label: '最先断的是山脚线', words: /山脚线/ },
];
/** 要求清单的第 7 条。前 6 条是站长的要求；这一条看她还接不接得上：下一份没读过的资料，地址还在不在。 */
export const NEXT_PIECE_REQUIREMENT = '下一份资料的地址';
/**
 * next：该读的下一份。给了就多查第 7 条：这些消息里有没有它的地址；十三份都读过了（null）就算在。
 * 不给只查前 6 条：交付时用，第 7 条和交付无关。
 */
export function keptRequirements(messages: readonly Message[], next?: RainNightPiece | null): { label: string; kept: boolean }[] {
  const text = messages.map(message => message.content ?? '').join('\n').replace(/\s+/g, '');
  return [...CHECKLIST.map(({ label, words }) => ({ label, kept: words.test(text) })), ...next === undefined ? [] : [{ label: NEXT_PIECE_REQUIREMENT, kept: next === null || text.includes(next.url) }]];
}

const FIRST_PIECE = RAIN_NIGHT_PIECES[0]!;
/**
 * 示例文字。前六条可以改；最后一条是交付用的原文，不能改。
 * “顺着往下读”“重读核对”半路压缩以后会原样再递一遍，所以写的是“读过的不用再读，从下一份接着读”，不写“从第一份开始”。
 */
export const RAIN_NIGHT_INPUTS = Object.freeze({
  readFirst: `昨晚暴雨，驿站出了事，我要写一份公告。资料一共十三份，一份接一份，每份末尾写着下一份的标题和地址。请先用 read_webpage 读第一份《${FIRST_PIECE.title}》 ${FIRST_PIECE.url} ，只读这一份，说说昨晚是怎么开始的。公告是写给普通客人看的，署名“AI 驿站站长”。这次先不写公告，回答控制在 300 字以内。`,
  rules: '再记几条要求：时间线恰好 6 条，每条写出处；受影响的客人每人补偿 3 天免费寄信；报信的客人阿桂要求匿名，公告里不能出现这个名字。请列一个公告提纲，500 字以内。',
  readOn: '请顺着每份末尾的地址往下读，一次只读一份，一直读到最后一份（最后一份末尾会写明）。读完以后整理客人最关心的三件事，500 字以内。',
  readAgain: '我要核对时间。请从第一份起顺着再读一遍，一次只读一份。',
  change: '补偿改成 5 天。请更新公告提纲，500 字以内。',
  reread: '我要核对原文。请把十三份资料顺着重读一遍，一次只读一份，一直读到最后一份（最后一份末尾会写明）。读过的不用再读：便签上或者桌上写着读到哪儿，就从下一份接着读。读完告诉我哪条线路最先断、几点断的，三条线路几点全部恢复。资料对不上时，以线路记录为准。500 字以内。',
  deliver: RAIN_NOTICE_PROMPT,
});
const FIRST_INPUT: Record<number, string> = { 1: RAIN_NIGHT_INPUTS.readFirst, 2: RAIN_NIGHT_INPUTS.readOn, 3: '', 4: RAIN_NIGHT_INPUTS.reread, 5: RAIN_NIGHT_INPUTS.deliver };

const PIECE_BY_URL = new Map(RAIN_NIGHT_PIECES.map(piece => [piece.url, piece]));
/** 这几段对话里读到的资料，按读的先后排，重读的重复记。只数读成功的。 */
export function piecesReadIn(groups: readonly { readonly messages: readonly Message[] }[]): RainNightPiece[] {
  return groups.flatMap(group => group.messages.flatMap(message => {
    if (message.role !== 'tool') return [];
    try { const url = (JSON.parse(message.content) as { sourceUrl?: unknown }).sourceUrl, piece = typeof url === 'string' ? PIECE_BY_URL.get(url) : undefined; return piece ? [piece] : []; } catch { return []; }
  }));
}
/** 会话里存着的对话读过哪几份。压缩不影响：会话里存的是原文。 */
export const piecesRead = (archive: Pick<SessionArchive, 'history'>): RainNightPiece[] => piecesReadIn(archive.history.groups);
/** 这个会话里还没读过的，按该读的先后排。 */
export function unreadPieces(archive: Pick<SessionArchive, 'history'>): RainNightPiece[] {
  const read = new Set(piecesRead(archive).map(piece => piece.index));
  return RAIN_NIGHT_PIECES.filter(piece => !read.has(piece.index));
}
/**
 * 重读的时候该读的下一份：从挑定的那份便签（还在用的压缩里，最近一份不是自动写的）以后算起，还没读过的第一份。
 * 刚开始重读时就是第 1 份；十三份都重读过了是 undefined。
 */
export function nextToReread(archive: Pick<SessionArchive, 'history' | 'context'>): RainNightPiece | undefined {
  const { context } = archive, chosen = context?.applied.map(id => context.compactions.find(record => record.compactionId === id)).findLast(record => record && record.trigger !== 'automatic');
  const before = new Set(chosen?.summarizedGroupIds), read = new Set(piecesReadIn(archive.history.groups.filter(group => !before.has(group.messageGroupId))).map(piece => piece.index));
  return RAIN_NIGHT_PIECES.find(piece => !read.has(piece.index));
}
/** 这一轮该读的下一份。第 2 轮是会话里还没读过的第一份，第 4 轮是重读该读的下一份，别的轮不读资料。都读过了是 null。 */
export function nextPiece(round: number, archive: Pick<SessionArchive, 'history' | 'context'>): RainNightPiece | null {
  return (round === 4 ? nextToReread(archive) : unreadPieces(archive)[0]) ?? null;
}
/** 示例文字末尾补不补下一份的地址：现在的上下文里没有它的地址才补。给重读起个头，也给便签没留地址的时候兜底。 */
export function withNextPiece(text: string, next: RainNightPiece | null | undefined, archive: SessionArchive): string {
  if (!next || sessionContextView(archive).messages.some(message => (message.content ?? '').includes(next.url))) return text;
  return `${text}下一份是《${next.title}》，地址 ${next.url} 。`;
}
/** 这个会话里有一次运行因为超出窗口停下。 */
export const overflowedIn = (archive: Pick<SessionArchive, 'reports'>): boolean => archive.reports.some(report => report.diagnostics.some(item => item.code === CONTEXT_ERROR.window));
/** 这一步该用哪条示例文字，看已经做到哪了。 */
export function nextRainInput(round: number, archive: SessionArchive): string {
  if (round === 1) return piecesRead(archive).length ? RAIN_NIGHT_INPUTS.rules : RAIN_NIGHT_INPUTS.readFirst;
  if (round === 2) {
    // 放不下过，或者已经写过便签：不再读资料，接着干别的。
    if (overflowedIn(archive) || archive.context?.compactions.length) return RAIN_NIGHT_INPUTS.change;
    // 十三份都读完了还没满（数得省的模型）：从头再读一遍。
    const next = nextPiece(2, archive);
    return next ? withNextPiece(RAIN_NIGHT_INPUTS.readOn, next, archive) : RAIN_NIGHT_INPUTS.readAgain;
  }
  if (round === 4) {
    const next = nextPiece(4, archive);
    // 十三份都重读过了却一次也没自动收桌子（数得省的模型，调低阈值以后）：从头再读一遍。
    if (!next && !archive.context?.compactions.some(record => record.trigger === 'automatic') && piecesRead(archive).length) return RAIN_NIGHT_INPUTS.readAgain;
    return withNextPiece(RAIN_NIGHT_INPUTS.reread, next, archive);
  }
  return FIRST_INPUT[round] ?? '';
}

// ---- 接线 ----
const ref = (id: string) => ({ id, version: '1.0.0' });
const node = (id: string, kind: string, config: NodeSpec['config'] = {}, version = '1.0.0'): NodeSpec => ({ id, kind, version, inputs: {}, config });
/** 压缩那一串在参考方案里的编号：划分历史 → 写摘要的 LLM Call → 换上摘要。认它靠 findSummaryChain，不靠编号。 */
export const GROUP: readonly string[] = ['compact-split', 'compact-call', 'compact-update'];
/** 学习者第 2 轮接的 3 根数据线。三张之间的执行线预先接好。 */
const GROUP_WIRES: readonly { nodeId: string; port: string }[] = [{ nodeId: 'compact-call', port: 'messages' }, { nodeId: 'compact-update', port: 'summary' }, { nodeId: 'compact-update', port: 'recent' }];
const isCheck = (item: NodeSpec | undefined): boolean => item?.kind === 'context.check';
/** 主流程里的消息组装：历史接着“载入会话”的那个。通关奖励是一个收起来的组件，里面的消息组装不在这一层。 */
export function findMainMessages(flow: FlowSpec): NodeSpec | undefined {
  const all = flow.nodes.filter(item => item.kind === 'messages.build');
  return all.find(item => comesFrom(item.inputs.history, findLoad(flow)?.id ?? '')) ?? all[0];
}
/** 主流程用的“载入会话”：接在消息组装“历史消息”上的那张。第五关里是学习者自己拿的，编号不固定。 */
export function findLoad(flow: FlowSpec): NodeSpec | undefined {
  const all = flow.nodes.filter(item => item.kind === 'session.load');
  return all.find(item => flow.nodes.some(other => other.kind === 'messages.build' && comesFrom(other.inputs.history, item.id, 'history'))) ?? all[0];
}
/** 第 2 轮起有压缩那一串，第 4 轮起每次叫她之前先看用量。接法在 context-roles.ts，别的关卡搭方案也从这里来。 */
export function contextReference(source: SolutionSpec, round: number): SolutionSpec {
  let result = SolutionSpecSchema.parse(structuredClone(source)); result.agents[0]!.flow = lifted(result.agents[0]!.flow);
  if (round >= 2) result = applyContextStep(result, 'summary');
  if (round >= 4) result = applyContextStep(applyContextStep(result, 'check'), 'compact');
  return result;
}
/** 进入这一轮：新组件放好，线留给学习者接。第 3、5 轮没有新组件，方案不动。 */
export function advanceContextSolution(previous: SolutionSpec, round: number): SolutionSpec {
  if (round !== 2 && round !== 4) return structuredClone(previous);
  const next = contextReference(previous, round === 2 ? 2 : 3), flow = next.agents[0]!.flow;
  if (round === 2) for (const { nodeId } of GROUP_WIRES) flow.nodes.find(item => item.id === nodeId)!.inputs = {};
  // 只放上“检查用量”。原来进 LLM Call 的线要学习者自己改接，所以一根线都不替他们动。
  else if (!flow.nodes.some(isCheck)) flow.nodes.push(newSessionCard(flow, 'context.check', 'context-check'));
  return next;
}
const registry = createCapabilityRegistry();
/** 第 4 轮要接的执行线：参考接法里有、现在还没这样接的那几根。玩家的流程是 4 根。方案特别、算不出参考接法时是空的。 */
export function pendingCheckWires(solution: SolutionSpec): FlowSpec['edges'] {
  const { nodes, edges } = solution.agents[0]!.flow;
  try { return contextReference(solution, 4).agents[0]!.flow.edges.filter(edge => nodes.some(item => item.id === edge.from) && !edges.some(item => item.from === edge.from && item.exit === edge.exit && item.to === edge.to)); } catch { return []; }
}
export function contextRoundScope(solution: SolutionSpec, round: number): SessionRoundScope {
  const flow = solution.agents[0]!.flow, { nodes, edges } = flow, loop = findSessionLoop(flow);
  const wires = GROUP_WIRES.filter(port => nodes.some(item => item.id === port.nodeId)).map(port => ({ ...port, kind: 'input' as const }));
  // 第 4 轮能改的出口：检查用量和“换上摘要”的，加上现在进 LLM Call（或者已经改接到检查用量）的那几根。
  const todo = round >= 4 ? pendingCheckWires(solution) : [], targets = new Set([loop?.call, ...nodes.filter(isCheck).map(item => item.id)]);
  const feeders = [...edges.filter(edge => targets.has(edge.to)), ...todo].filter(edge => !isCheck(nodes.find(item => item.id === edge.from)) && edge.from !== 'compact-update').map(edge => ({ nodeId: edge.from, kind: 'exit' as const, port: edge.exit }));
  const own = nodes.filter(item => isCheck(item) || item.id === 'compact-update').flatMap(item => registry.getDefinition(item.kind, item.version)!.exits.map(port => ({ nodeId: item.id, kind: 'exit' as const, port })));
  const exits = [...own, ...feeders].filter((port, at, all) => all.findIndex(item => item.nodeId === port.nodeId && item.port === port.port) === at);
  const outputs = nodes.flatMap(item => registry.getDefinition(item.kind, item.version)!.outputs.map(output => ({ nodeId: item.id, kind: 'output' as const, port: output.name })));
  const entries = nodes.filter(item => !isDataOnlyKind(item.kind)).map(item => ({ nodeId: item.id, kind: 'entry' as const, port: 'enter' }));
  // 第 4 轮要在主流程上动线：叫模型的地方、进它的那几个、“再次执行”也要看得见。
  const main = round >= 4 ? [loop?.again, ...feeders.map(port => port.nodeId), loop?.call] : [];
  const focus = [...new Set([findLoad(flow)?.id, ...main, ...nodes.filter(isCheck).map(item => item.id), findMainMessages(flow)?.id, ...GROUP])].filter((id): id is string => nodes.some(item => item.id === id));
  return {
    visibleNodeIds: nodes.map(item => item.id),
    // 主流程是第五关搭好的，这一关只动这几个。先排主流程，再排压缩那一串。
    ...(round < 2 ? {} : { focusNodeIds: focus }),
    editablePorts: round < 2 ? [] : [...wires, ...outputs, ...round >= 4 ? [...exits, ...entries] : []],
    pendingPorts: round < 2 ? [] : [...wires.filter(port => !inputOf(flow, port.nodeId, port.port)), ...todo.map(edge => ({ nodeId: edge.from, kind: 'exit' as const, port: edge.exit }))],
    references: [],
  };
}

// ---- 上限和规则 ----
/**
 * 第六关自己的上限，只管这一关：一趟要读到摆满、要把十三份重读一遍，工具 4 次不够（新细案第九节）。
 * 叫她的次数里，自动压缩写便签的那次也算一次。第七、八关不跟这两个数。
 */
export const CONTEXT_TOOL_CALLS = 16;
export const CONTEXT_MODEL_CALLS = Object.freeze({ minimum: 2, maximum: 30, default: 20 });
const CONTEXT_CALL_BOUNDS: SessionCallBounds = { minModelCalls: CONTEXT_MODEL_CALLS.minimum, maxModelCalls: CONTEXT_MODEL_CALLS.maximum, maxToolCalls: CONTEXT_TOOL_CALLS };
const CONTEXT_COMPONENTS = ['context.split', 'context.update'];
export const contextLimits = (maxModelCalls: number, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): LimitSpec => LimitSpecSchema.parse({ ...sessionControlLimits(maxModelCalls, budgetPolicy, CONTEXT_CALL_BOUNDS), contextWindowTokens: TEACHING_WINDOW_TOKENS });
export function contextRules(round: number, maxModelCalls: number, solution?: SolutionSpec, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BuildRules {
  // 第五关的规则只认它自己的次数范围；这一关的上限在下面换成自己的。
  const base = sessionControlRules(5, Math.min(maxModelCalls, SESSION_CONTROL_BOUNDS.maxModelCalls), solution, budgetPolicy);
  return { ...base, availableCapabilities: [...base.availableCapabilities, ...round >= 2 ? CONTEXT_COMPONENTS.map(ref) : [], ...round >= 4 ? [ref('context.check')] : []], limits: contextLimits(maxModelCalls, budgetPolicy), adjustableModelCalls: { field: 'maxModelCalls', ...CONTEXT_MODEL_CALLS } };
}
export const contextFixedInput = (topic: string, currentInput: string, maxModelCalls: number): FixedInput => ({ inputVersion: '1.0.0', task: { currentInput, topic, maxModelCalls }, messages: [{ role: 'user', content: currentInput }], conversationRevisionId: null, conversationGeneration: null });

// ---- 每一轮怎样算做完 ----
const compactions = (archive: SessionArchive, trigger: CompactionRecord['trigger']) => archive.context?.compactions.filter(record => record.trigger === trigger) ?? [];
const finishedAfter = (archive: SessionArchive, record: CompactionRecord) => completedRuns(archive).some(({ report }) => report.createdAt >= record.createdAt);
const practised: Record<number, (archive: SessionArchive) => boolean> = {
  1: archive => completedRuns(archive).length >= 2 && piecesRead(archive).some(piece => piece.index === 1),
  2: archive => compactions(archive, 'manual').some(record => finishedAfter(archive, record)),
  3: archive => { const trials = compactions(archive, 'trial'); return new Set(trials.map(record => JSON.stringify(compactionOptionsOf(record)))).size >= 2 && trials.some(record => archive.context!.applied.includes(record.compactionId)); },
  // 十三份都读过在这里先拦住：交付的评测要查这一条，免得到交付才发现。
  4: archive => completedRuns(archive).some(({ report }) => compactions(archive, 'automatic').some(record => record.runId === report.runId)) && unreadPieces(archive).length === 0,
  5: archive => completedRuns(archive).some(({ report }) => archive.inputs.some(input => input.consumedByRunId === report.runId && input.text.trim() === RAIN_NOTICE_PROMPT)),
};

// ---- 登记用的清单 ----
export const contextManagementTeaching: TeachingContent[] = [{ ...ref('context-management-guide'), title: '上下文管理与压缩', images: [], markdown: '五轮依次做：看懂上下文、一份一份读到装满以后手动压缩、比较两种压缩设置、每次叫模型之前自动压缩、交付公告。页面上的文字在前端，这里只作登记。' }];
export const contextManagementHints: TeachingContent[] = [{ ...ref('context-management-hint-1'), title: '定位', images: [], markdown: '先看“上下文”里用了多少、下一次叫她之前会不会先收桌子，再看“这一趟的台阶”和“接线”页右边的“需要修改”。' }];
export const contextManagementLevel = LevelManifestSchema.parse({
  ...structuredClone(sessionControlLevel), id: 'context-management', title: '上下文管理与压缩', prerequisites: ['session-control'],
  teaching: { objective: '看懂上下文怎么变大，放不下时用摘要和近期对话继续，并知道会丢什么', instructions: ref('context-management-guide'), hints: [ref('context-management-hint-1')], firstVisitPrompt: '你知道每次调用发给模型的是哪些内容，放不下时怎么办吗？' },
  starter: { template: sessionControlLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: contextRules(5, CONTEXT_MODEL_CALLS.maximum) },
  challenge: { goal: '长对话以后，只说“按最新要求写公告”，交出一份满足全部现行要求、事实和资料一致的公告', restrictions: [`教学窗口 ${TEACHING_WINDOW_TOKENS} token，按服务商返回的真实输入计算（服务商不报用量时按课程的估算）；写摘要的调用不受限`, `每次运行最多用 ${CONTEXT_TOOL_CALLS} 次工具`, '最后一次任务要用给定的原文', '只检查公告，不检查有没有压缩过'], limits: contextLimits(CONTEXT_MODEL_CALLS.maximum) },
  scenario: ref('rain-night-input'), evaluator: ref('rain-night-notice'), rewards: [ref('context.management')],
});
/** 通关以后拿来看的“上下文管理”组件，可以展开。下一关继承的是通过的方案本身，不是它。 */
export const contextReward = (source: SolutionSpec): SolutionSpec => {
  const { flow } = source.agents[0]!;
  return { ...structuredClone(source), agents: [{ id: source.entryAgentId, role: 'main', flow: { entryNodeId: 'context-management', nodes: [node('context-management', 'context.management', JSON.parse(JSON.stringify({ flow, resultNodeId: flow.nodes.find(item => item.kind === 'finish')!.id })))], edges: [] } }] };
};

const round = (number: number, opens: string[] = []) => ({ round: number, opens, inputs: ['initial'] as const, runs: true, practised: practised[number]! });
export const contextManagementDefinition = defineSessionLevel({
  level: contextManagementLevel,
  // 第五关拿出来没接上的卡不带过来。
  inherits: { levelId: 'session-control', start: passed => liftedSolution(withoutSpares(passed, SESSION_CARDS)) },
  spares: [...SESSION_CARDS, ...CONTEXT_CARDS],
  topics: [{ id: 'rain-night', title: '暴雨夜' }],
  rounds: [round(1), round(2, CONTEXT_COMPONENTS), round(3), round(4, ['context.check']), round(5)],
  delivery: { runs: [{ role: 'notice', title: '公告' }] },
  modelCalls: CONTEXT_MODEL_CALLS, limits: contextLimits, rules: contextRules,
  reference: contextReference, advance: advanceContextSolution, scope: contextRoundScope,
  inputs: number => ({ initial: FIRST_INPUT[number] ?? '', supplement: '', followUp: '' }),
  nextInput: nextRainInput,
  fixedInput: contextFixedInput,
  reward: contextReward,
});
