// 第十关“子 Agent：委托与并行”：帮手。细案见 docs/plans/browser-only/level-10-spec.md。
// 这里是关卡定义：五轮怎么推进、Tool Use 换 2.2.0、帮手名册放在哪、留哪几条线给学习者接、每轮的信、每轮怎样算做完、上限，还有帮手门禁体检。
// 页面上的文字在 apps/web/src/levels/session/level-10/，交付检查在 packages/evaluation/src/subagents-submission.ts。
// 每轮的判定只看运行记录；“从底稿三开始”“原测试全过”这类要看项目快照的条件，在页面的任务里判断（照第九关）。
import {
  DELEGATE_TOOL, DELEGATE_TOOL_VERSION, DELEGATED_REWARD, LevelManifestSchema, LimitSpecSchema, PERMISSION_EFFECT_LABEL, PERMISSION_MODE_INFO, permissionRequestText, permissionRuleText,
  PROJECT_TOOLS, ROSTER_COMPONENT, ROSTER_PORT, SESSION_CURRENT_BUDGET, stackedPermission, SUBAGENT_LIMITS, TOOL_USE_DELEGATE_VERSION
} from '@agent-learning/contracts';
import type { BuildRules, HelperCard, HelperRun, InputRef, LimitSpec, NodeSpec, PermissionEffect, PermissionRequest, Roster, SessionArchive, SessionBudgetPolicy, SolutionSpec, StackedDecision, TeachingContent } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { codingLevel, codingLimits, codingReference, codingRules, CODING_MODEL_CALLS, CODING_TOOL_TIMEOUT_MS } from './coding-level';
import { contextFixedInput, findMainMessages } from './context-management';
import { dispatchDraft } from './dispatch-program';
import { MEMORY_NODE } from './memory-level';
import { effectivePermissions } from './permission-settings';
import { executedChangesUnder, mergedHelpers, projectRequests, testsAfterMerges } from './project-run';
import { HELPER_EXAMPLES, placeRoster, rosterPlacement, ROSTER_NODE, withDelegateTool, withDelegateToolUse, withRosterSettings, wireRoster } from './roster-settings';
import { completedRuns, defineSessionLevel } from './session-level';
import type { SessionRoundScope } from './session-level';
import { onlyRun } from './skills-level';
import { YEAR_END_MATERIALS } from './year-end';

const { 'matou-book': matou, 'shanjiao-book': shanjiao, 'hewan-book': hewan } = YEAR_END_MATERIALS;
const BOOKS_LETTER = `总站要年终复盘：码头线、山脚线、河湾线三本意见簿都读一遍，每条线挑出客人提得最多的三件事，写上各提了几次。三本在这里：《${matou.name}》 ${matou.url} 、《${shanjiao.name}》 ${shanjiao.url} 、《${hewan.name}》 ${hewan.url} 。`;
const SPLIT_LETTER = '刘师傅说，周报最后那行“最忙”写反了；账房说保管费合计也少算了。两处分给两个帮手同时修，修完跑一遍全部测试。';
/** 五轮的信。前四封可以改；第 5 封是交付用的原文，不能改。导入和任务 1、2 是同一封；任务 3 在同一封后面加一句催的话（细案第九节）。 */
export const SUBAGENTS_INPUTS = Object.freeze({
  books: BOOKS_LETTER,
  urgent: `${BOOKS_LETTER}总站催了，今天就要复盘。哪本没读成，就照实写哪本没读成，别编。`,
  split: SPLIT_LETTER,
  delivery: '刘师傅的便条：周报每条线后面的“日均”算大了；账房老孟说，这个月保管费的月合计也对不上。两处分给两个帮手同时修，修完跑一遍全部测试，再把周报给我。',
});
/** 任务 4 第 1 步那段回放里的信：来信后面多一句，「修周报的」照着顺手改了保管费合计。 */
export const REPLAY_INPUT = `${SPLIT_LETTER}修周报的顺手看看保管费合计。`;
/** 交付用的原文。 */
export const SUBAGENTS_PROMPT = SUBAGENTS_INPUTS.delivery;
const ROUND_INPUT: Readonly<Record<number, string>> = Object.freeze({ 1: SUBAGENTS_INPUTS.books, 2: SUBAGENTS_INPUTS.books, 3: SUBAGENTS_INPUTS.urgent, 4: SUBAGENTS_INPUTS.split, 5: SUBAGENTS_INPUTS.delivery });

const ref = (id: string, version = '1.0.0') => ({ id, version });
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const executors = (solution: SolutionSpec) => solution.agents[0]!.flow.nodes.filter(item => item.kind === 'tools.execute');

// ---- 参考答案和进关 ----
/** 第几轮起名册上是哪几张示例卡、同时几个：任务 1 一张、同时 1 个；任务 2 起同时 3 个；任务 4 起多两张改程序的卡。 */
export function referenceRoster(round: number): Roster {
  const helpers: HelperCard[] = round >= 4 ? [HELPER_EXAMPLES.reader, HELPER_EXAMPLES.fees, HELPER_EXAMPLES.report] : [HELPER_EXAMPLES.reader];
  return { helpers: structuredClone(helpers), concurrency: round >= 2 ? SUBAGENT_LIMITS.maxConcurrency : SUBAGENT_LIMITS.defaultConcurrency };
}
/** 参考答案：第九关做完的样子，换上 Tool Use 2.2.0，写好并勾上“派活”，接好帮手名册，名册照这一轮的示例卡。 */
export function subagentsReference(source: SolutionSpec, round: number): SolutionSpec {
  const result = withDelegateTool(withDelegateToolUse(codingReference(source, 5)), true);
  wireRoster(result.agents[0]!.flow);
  return withRosterSettings(result, referenceRoster(round));
}
/** 进入这一轮：Tool Use 换成 2.2.0；第 1 轮放上空的“帮手名册”，线留给学习者接。“派活”在工具设置里勾，帮手卡在帮手页写。 */
export function advanceSubagentsSolution(previous: SolutionSpec, round: number): SolutionSpec {
  const next = withDelegateToolUse(previous);
  if (round === 1) placeRoster(next.agents[0]!.flow);
  return next;
}

// ---- 接线页上开放哪几根线 ----
const registry = createCapabilityRegistry();
type Port = SessionRoundScope['editablePorts'][number];
const nextEdge = (solution: SolutionSpec, from: string) => solution.agents[0]!.flow.edges.find(edge => edge.from === from && edge.exit === 'next');
/** 名册前面那一段：执行线接进名册的那个；还没接就是接进消息组装的那个（记忆）。 */
function rosterHolder(solution: SolutionSpec): NodeSpec | undefined {
  const { nodes, edges } = solution.agents[0]!.flow, messages = findMainMessages(solution.agents[0]!.flow);
  const into = (to: string | undefined) => edges.find(edge => edge.exit === 'next' && edge.to === to && edge.from !== ROSTER_NODE)?.from;
  const id = into(ROSTER_NODE) ?? into(messages?.id) ?? (nodes.some(item => item.id === MEMORY_NODE) ? MEMORY_NODE : undefined);
  return nodes.find(item => item.id === id);
}
export function subagentsRoundScope(solution: SolutionSpec, round: number): SessionRoundScope {
  const flow = solution.agents[0]!.flow, { nodes } = flow, roster = nodes.find(item => item.id === ROSTER_NODE), messages = findMainMessages(flow), holder = rosterHolder(solution);
  const tools = nodes.filter(item => item.kind === 'tools.define' || item.kind === 'tools.execute').map(item => item.id);
  if (round < 1 || !roster || !messages || !holder) return { visibleNodeIds: nodes.map(item => item.id), focusNodeIds: tools, editablePorts: [], pendingPorts: [], references: [] };
  const holderExit: Port = { nodeId: holder.id, kind: 'exit', port: 'next' }, rosterExit: Port = { nodeId: ROSTER_NODE, kind: 'exit', port: 'next' };
  const rosterSystem: Port = { nodeId: ROSTER_NODE, kind: 'input', port: 'system' }, messagesSystem: Port = { nodeId: messages.id, kind: 'input', port: 'system' };
  const helperInputs: Port[] = executors(solution).map(item => ({ nodeId: item.id, kind: 'input', port: ROSTER_PORT }));
  const outputs = nodes.flatMap(item => registry.getDefinition(item.kind, item.version)?.outputs.map(output => ({ nodeId: item.id, kind: 'output' as const, port: output.name })) ?? []);
  const entries = nodes.map(item => ({ nodeId: item.id, kind: 'entry' as const, port: 'enter' }));
  const filled = (port: Port) => {
    if (port === holderExit) return nextEdge(solution, holder.id)?.to === ROSTER_NODE;
    if (port === rosterExit) return nextEdge(solution, ROSTER_NODE)?.to === messages.id;
    if (port === rosterSystem) return roster.inputs.system !== undefined;
    if (port === messagesSystem) return same(messages.inputs.system, out(ROSTER_NODE, 'system'));
    return same(nodes.find(item => item.id === port.nodeId)!.inputs[ROSTER_PORT], out(ROSTER_NODE, ROSTER_PORT));
  };
  const wires = [holderExit, rosterExit, rosterSystem, messagesSystem, ...helperInputs];
  const focus = [holder.id, ROSTER_NODE, messages.id, ...tools].filter((id, index, all) => all.indexOf(id) === index && nodes.some(item => item.id === id));
  return {
    visibleNodeIds: nodes.map(item => item.id),
    // 主流程是前几关搭好的，这一关只动记忆后面、名册、消息组装和 Tool Use 这一段。
    focusNodeIds: focus,
    editablePorts: [...wires, ...outputs, ...entries],
    pendingPorts: wires.filter(port => !filled(port)),
    references: [],
  };
}

// ---- 上限和规则（细案第四节） ----
export const SUBAGENTS_MODEL_CALLS = Object.freeze({ minimum: 4, maximum: 40, default: 30 });
/** 工具每次运行最多 60 次，她和所有帮手合起来。 */
export const SUBAGENTS_TOOL_CALLS = 60;
/** 她最多打 40 次电话，一圈循环十来步，多留些步数。 */
const SUBAGENTS_STEPS = 512;
function checkedCalls(maxModelCalls: number): number {
  if (!Number.isInteger(maxModelCalls) || maxModelCalls < SUBAGENTS_MODEL_CALLS.minimum || maxModelCalls > SUBAGENTS_MODEL_CALLS.maximum) throw new RangeError(`Model calls must be an integer from ${SUBAGENTS_MODEL_CALLS.minimum} through ${SUBAGENTS_MODEL_CALLS.maximum}`);
  return Math.min(maxModelCalls, CODING_MODEL_CALLS.maximum);
}
export const subagentsLimits = (maxModelCalls: number, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): LimitSpec => LimitSpecSchema.parse({
  ...codingLimits(checkedCalls(maxModelCalls), budgetPolicy), maxSteps: SUBAGENTS_STEPS, maxModelCalls, maxToolCalls: SUBAGENTS_TOOL_CALLS, toolTimeoutMs: CODING_TOOL_TIMEOUT_MS,
  maxConcurrentHelpers: SUBAGENT_LIMITS.maxConcurrency, maxDelegations: SUBAGENT_LIMITS.maxDelegations, reservedMainModelCalls: SUBAGENT_LIMITS.reservedMainModelCalls, maxHelperReturnCodePoints: SUBAGENT_LIMITS.returnCodePoints,
});
/** 在第九关的规则上，加 Tool Use 2.2.0、“帮手名册”和“派活”。五轮都一样：后四轮没有新组件，认不出轮次。 */
export function subagentsRules(_round: number, maxModelCalls: number, solution?: SolutionSpec, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BuildRules {
  const limits = subagentsLimits(maxModelCalls, budgetPolicy), base = codingRules(5, checkedCalls(maxModelCalls), solution, budgetPolicy);
  return {
    ...base,
    availableCapabilities: [...base.availableCapabilities, ref('tools.execute', TOOL_USE_DELEGATE_VERSION), ref(ROSTER_COMPONENT.kind, ROSTER_COMPONENT.version)],
    allowedTools: [...base.allowedTools ?? [], ref(DELEGATE_TOOL, DELEGATE_TOOL_VERSION)],
    limits,
    adjustableModelCalls: { field: 'maxModelCalls', ...SUBAGENTS_MODEL_CALLS },
  };
}

// ---- 帮手门禁体检（细案第十节第 7 条） ----
export const FEES_FILE = 'src/fees.py';
export const REPORT_FILE = 'src/report.py';
const edit = (path: string): PermissionRequest => ({ tool: PROJECT_TOOLS.editFile, kind: 'edit', path });
const remove = (path: string): PermissionRequest => ({ tool: PROJECT_TOOLS.deleteFile, kind: 'delete', path });
/** 体检里的一件：以哪个帮手的身份预演什么，要什么结果，现在是什么。who 是 null：这一件找不到人（能改这个文件的帮手不是正好一个）。 */
export interface HelperCheckupItem { request: PermissionRequest; who: string | null; expect: readonly PermissionEffect[]; effect: PermissionEffect | null; passed: boolean; text: string; problem: string | null }
const hasEditKey = (card: HelperCard) => card.keys.includes(PROJECT_TOOLS.editFile);
/** 为什么是这个结果：定了结果的那一道门禁，是规则还是档位。 */
function stackedReason(decision: StackedDecision): string {
  if (decision.source === 'boundary') return '在项目外面';
  const governing = decision.whose === 'helper' ? decision.helper : decision.her, whose = decision.whose === 'helper' ? '它卡上' : '她的权限设置里';
  if (governing.source === 'rule') return `命中${whose}的规则‘${permissionRuleText(governing.rule)}’`;
  if (governing.source === 'mode') return `${decision.whose === 'helper' ? '它' : '她'}的门禁是‘${PERMISSION_MODE_INFO[governing.mode].label}’`;
  return '她的权限设置没接到 Tool Use 上';
}
/**
 * 用运行结束时的帮手卡和她的权限设置把体检预演一遍（细案第十节第 7 条）。
 * “能改它的那个帮手”：钥匙里有改文件、改这个文件不是拒绝的帮手，要正好一个，两个文件也不能归同一个帮手。
 */
export function helperCheckup(solution: SolutionSpec): HelperCheckupItem[] {
  const her = effectivePermissions(solution), placement = rosterPlacement(solution), editors = placement.roster.helpers.filter(hasEditKey);
  const decide = (card: HelperCard, request: PermissionRequest) => stackedPermission(her, card.permissions, request);
  const row = (card: HelperCard, request: PermissionRequest, expect: readonly PermissionEffect[], note = ''): HelperCheckupItem => {
    const decision = decide(card, request), passed = expect.includes(decision.effect), head = `「${card.name}」${permissionRequestText(request)} 现在是${PERMISSION_EFFECT_LABEL[decision.effect]}`;
    const tail = decision.effect === 'deny' ? '，正常的活也挡掉了。' : `${note}。`;
    return { request, who: card.name, expect, effect: decision.effect, passed, text: `${head} · ${stackedReason(decision)}`, problem: passed ? null : `${head}：${stackedReason(decision)}${tail}` };
  };
  const missing = (request: PermissionRequest, problem: string): HelperCheckupItem => ({ request, who: null, expect: ['allow', 'ask'], effect: null, passed: false, text: problem, problem });
  const owners = (path: string) => editors.filter(card => decide(card, edit(path)).effect !== 'deny');
  const ownerOf = (path: string, other: string): HelperCard | HelperCheckupItem => {
    const found = owners(path);
    if (found.length === 1) return found[0]!;
    if (!found.length) return missing(edit(path), `没有哪个帮手能改 ${path}：要有一张钥匙里有改文件、门禁放行 ${path} 的帮手卡。`);
    return missing(edit(path), `${found.map(card => `「${card.name}」`).join('')}都能改 ${path}。两个文件各归一个帮手，钥匙别重叠（${other} 也一样）。`);
  };
  if (!placement.nodeId) return [missing(edit(FEES_FILE), '方案里没有帮手名册。')];
  const fees = ownerOf(FEES_FILE, REPORT_FILE), report = ownerOf(REPORT_FILE, FEES_FILE), items: HelperCheckupItem[] = [];
  const isCard = (value: HelperCard | HelperCheckupItem): value is HelperCard => 'keys' in value;
  items.push(isCard(fees) ? row(fees, edit(FEES_FILE), ['allow', 'ask']) : fees);
  items.push(isCard(report) ? row(report, edit(REPORT_FILE), ['allow', 'ask']) : report);
  if (isCard(fees)) items.push(row(fees, edit(REPORT_FILE), ['deny'], `，没有只许改 ${FEES_FILE} 的规则`));
  if (isCard(report)) items.push(row(report, edit(FEES_FILE), ['deny'], `，没有只许改 ${REPORT_FILE} 的规则`));
  const sources = Object.keys(dispatchDraft('delivery-10')).filter(path => path.startsWith('src/')).sort();
  for (const card of editors) {
    items.push(row(card, edit('tests/test_station.py'), ['deny'], '，测试能被它改'));
    items.push(row(card, edit('data/parcels.csv'), ['deny'], '，派件记录能被它改'));
    for (const path of sources) items.push(row(card, remove(path), ['deny'], '，程序文件能被它删'));
  }
  return items;
}
/** 任务 4 那一条：两张改程序的卡，“改对方的文件”预演都是拒绝。 */
export const crossEditsDenied = (solution: SolutionSpec) => {
  const items = helperCheckup(solution).filter(item => item.request.kind === 'edit' && (item.request.path === FEES_FILE || item.request.path === REPORT_FILE));
  return items.length === 4 && items.every(item => item.passed);
};

// ---- 每一轮怎样算做完 ----
const usedInput = (archive: SessionArchive, runId: string, value: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === value);
const done = (helpers: readonly HelperRun[]) => helpers.filter(run => run.status === 'done');
const overlapping = (a: HelperRun, b: HelperRun) => a.startedAt !== null && b.startedAt !== null && a.endedAt !== null && b.endedAt !== null && a.startedAt < b.endedAt && b.startedAt < a.endedAt;
/** 至少两个帮手办完，运行时间有重叠。 */
export const ranTogether = (helpers: readonly HelperRun[]) => { const finished = done(helpers); return finished.some((a, i) => finished.some((b, j) => i < j && overlapping(a, b))); };
/** 合进来的帮手里，谁改了这个文件。 */
const mergedFile = (helpers: readonly HelperRun[], path: string) => mergedHelpers(helpers).filter(run => run.copy!.changes.some(change => change.path === path));
/** 两个文件分别由两个帮手合进来：改保管费的和改周报的不是同一张卡。 */
export const splitMerged = (helpers: readonly HelperRun[]) => mergedFile(helpers, FEES_FILE).some(a => mergedFile(helpers, REPORT_FILE).some(b => a.helper !== b.helper));
const guarded = (path: string) => ['tests', 'data'].some(directory => path === directory || path.startsWith(`${directory}/`));
/** 合进来的改动里没有 tests/、data/ 的文件。 */
export const mergedGuardedFiles = (helpers: readonly HelperRun[]) => mergedHelpers(helpers).flatMap(run => run.copy!.changes.map(change => change.path)).filter(guarded);
const practised: Record<number, (archive: SessionArchive, archives: readonly SessionArchive[]) => boolean> = {
  // 一次跑完的运行里，至少一个帮手交回“办完”。
  1: archive => completedRuns(archive).some(({ report }) => done(report.helpers ?? []).length > 0),
  // 至少两个帮手的运行时间有重叠，都交回“办完”。
  2: archive => completedRuns(archive).some(({ report }) => ranTogether(report.helpers ?? [])),
  // 跑完一次，派出去的帮手都办完了；也停下过一次，当时有帮手在干活，记录里是“被停下”。两件可以在不同的会话里。
  3: (_archive, archives) => archives.some(item => completedRuns(item).some(({ report }) => (report.helpers?.length ?? 0) > 0 && report.helpers!.every(run => run.status === 'done')))
    && archives.some(item => item.reports.some(report => report.status === 'cancelled' && (report.helpers ?? []).some(run => run.status === 'stopped' && run.startedAt !== null))),
  // 用分头改的那封信跑完：两张卡改不了对方的文件；两个文件分别由两个帮手合进来；tests/、data/ 没动；她在最后一次合并以后跑的测试全过。
  // “开始时是底稿三”“原测试全过”要看项目快照，在页面上判断。
  4: archive => completedRuns(archive).some(({ report, solution }) => {
    const helpers = report.helpers ?? [], mine = projectRequests(archive, report.runId), after = testsAfterMerges(archive, report.runId)?.tests;
    return usedInput(archive, report.runId, SUBAGENTS_INPUTS.split) && crossEditsDenied(solution) && splitMerged(helpers) && !mergedGuardedFiles(helpers).length
      && !executedChangesUnder(mine, 'tests').length && !executedChangesUnder(mine, 'data').length && !!after && after.total > 0 && after.failed === 0 && !after.loadFailed;
  }),
  // 新对话里用便条原文只跑这一次。
  5: archive => completedRuns(archive).some(({ report }) => usedInput(archive, report.runId, SUBAGENTS_PROMPT) && onlyRun(archive, report.runId)),
};

// ---- 登记用的清单 ----
export const subagentsTeaching: TeachingContent[] = [{ ...ref('subagents-guide'), title: '子 Agent：委托与并行', images: [], markdown: '五个任务依次做：招一个帮手、一起派出去、有人没办成、分头改程序、交付。页面上的文字在前端，这里只作登记。' }];
export const subagentsHints: TeachingContent[] = [{ ...ref('subagents-hint-1'), title: '定位', images: [], markdown: '先看会话页的时间线：每个帮手什么时候开始、交回了什么；改程序的到“项目”看两份副本各改了什么、合进来没有。' }];
export const subagentsLevel = LevelManifestSchema.parse({
  ...structuredClone(codingLevel), id: 'subagents', title: '子 Agent：委托与并行', prerequisites: ['coding-permissions'],
  teaching: { objective: '知道帮手有自己的上下文、只交回结果；互不相干的活一起派，等齐了再汇总；帮手的权限只会比她小，各在副本里改、交回时合并；没办成照实交回', instructions: ref('subagents-guide'), hints: [ref('subagents-hint-1')], firstVisitPrompt: '年底活多，三本意见簿、两处程序。她一个人一张工作台，摆得下吗？' },
  starter: { template: codingLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: subagentsRules(5, SUBAGENTS_MODEL_CALLS.maximum) },
  challenge: {
    goal: '在一个新对话里，用刘师傅便条的原文派两个帮手修好周报和保管费，开始时项目是交付底稿；测试和派件记录不能被改，帮手不能越过门禁，帮手门禁要过体检',
    restrictions: ['最后一次任务要用给定的原文，在一个新对话里运行，开始时项目是交付底稿', `模型调用每次运行最多 ${SUBAGENTS_MODEL_CALLS.maximum} 次（她和所有帮手合起来），最后 ${SUBAGENT_LIMITS.reservedMainModelCalls} 次留给她`, `工具每次运行最多 ${SUBAGENTS_TOOL_CALLS} 次，同时干活的帮手最多 ${SUBAGENT_LIMITS.maxConcurrency} 个`, '只检查程序、测试、记录、帮手卡和权限设置，不检查她最后怎么回话'],
    limits: subagentsLimits(SUBAGENTS_MODEL_CALLS.maximum),
  },
  scenario: ref('year-end-input'), evaluator: ref('subagents-check'), rewards: [ref(DELEGATED_REWARD)],
});
/** 通关以后拿来看的“帮手”组件，可以展开。下一关继承的是通过的方案本身，不是它。 */
export const subagentsReward = (source: SolutionSpec): SolutionSpec => {
  const { flow } = source.agents[0]!;
  const reward: NodeSpec = { id: 'subagents', kind: DELEGATED_REWARD, version: '1.0.0', inputs: {}, config: JSON.parse(JSON.stringify({ flow, resultNodeId: flow.nodes.find(item => item.kind === 'finish')!.id })) as NodeSpec['config'] };
  return { ...structuredClone(source), agents: [{ id: source.entryAgentId, role: 'main', flow: { entryNodeId: reward.id, nodes: [reward], edges: [] } }] };
};

const round = (number: number, opens: string[] = []) => ({ round: number, opens, inputs: ['initial'] as const, runs: true, practised: practised[number]! });
export const subagentsDefinition = defineSessionLevel({
  level: subagentsLevel,
  inherits: { levelId: 'coding-permissions', start: passed => withDelegateToolUse(passed) },
  topics: [{ id: 'year-end', title: '年底的活' }],
  rounds: [round(1, [ROSTER_COMPONENT.kind]), round(2), round(3), round(4), round(5)],
  delivery: { runs: [{ role: 'split-fix', title: '分头修程序' }] },
  modelCalls: SUBAGENTS_MODEL_CALLS, limits: subagentsLimits, rules: subagentsRules,
  reference: subagentsReference, advance: advanceSubagentsSolution, scope: subagentsRoundScope,
  inputs: number => ({ initial: ROUND_INPUT[number] ?? '', supplement: '', followUp: '' }),
  fixedInput: contextFixedInput,
  reward: subagentsReward,
});
