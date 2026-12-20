// 第十一关“综合挑战”：周年庆。细案见 docs/plans/browser-only/level-11-spec.md。
// 这里是关卡定义：继承第十关通过的方案，没有新组件；四轮对着任务 1–3 和交付；会话按“哪份题的上午、下午”分主题，
// 彩排、评测、自由试运行各一个主题；上限照第十关，加一次运行最长 20 分钟、一次电话 60 秒没回算断线。
// 每轮的判定只粗看运行记录，真正的完成条件（判定八条、预演那一组、写死检查）在页面的任务里判断。
// 一份题怎么跑、怎么判在 packages/evaluation 的 anniversary-*.ts；页面在 apps/web/src/levels/session/level-11/。
import {
  ANNIVERSARY_HALF_NAMES, ANNIVERSARY_LIMITS, ANNIVERSARY_RULE, DELEGATED_REWARD, LevelManifestSchema, LimitSpecSchema, PRACTICE_SET_IDS, SESSION_CURRENT_BUDGET, SUBAGENT_LIMITS
} from '@agent-learning/contracts';
import type { AnniversaryHalf, AnniversarySetId, BuildRules, LimitSpec, NodeSpec, PermissionRule, SessionArchive, SessionBudgetPolicy, SolutionSpec, TeachingContent } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS } from './anniversary-sets';
import { contextFixedInput } from './context-management';
import { permissionPlacement, withAddedPermissionRules } from './permission-settings';
import { HELPER_EXAMPLES, rosterPlacement, withRosterSettings } from './roster-settings';
import { liftedSolution } from './session-control';
import { completedRuns, defineSessionLevel } from './session-level';
import { subagentsLevel, subagentsLimits, subagentsReference, subagentsRoundScope, subagentsRules, SUBAGENTS_MODEL_CALLS, SUBAGENTS_TOOL_CALLS } from './subagents-level';

const ref = (id: string, version = '1.0.0') => ({ id, version });

// ---- 会话的主题 ----
/** 练习题的一个半天：本站上午、老街站下午……开会话时选的主题就是它，小本子和项目跟着它走。 */
export const practiceTopic = (setId: AnniversarySetId, half: AnniversaryHalf): string => `${setId}-${half}`;
/** 彩排、评测、自由试运行的会话。彩排和评测用哪本小本子、哪份项目、有没有人在旁边，由开跑的那一方事先定好。 */
export const INTEGRATED_TOPICS = Object.freeze({ rehearsal: 'rehearsal', evaluation: 'evaluation', free: 'free' });
/** 主题是哪份练习题的哪半天。不是练习题的主题是 null。 */
export function topicPractice(topic: string): { setId: AnniversarySetId; half: AnniversaryHalf } | null {
  for (const setId of PRACTICE_SET_IDS) for (const half of ['morning', 'afternoon'] as const) if (practiceTopic(setId, half) === topic) return { setId, half };
  return null;
}
const PRACTICE_TOPICS = PRACTICE_SET_IDS.flatMap(setId => (['morning', 'afternoon'] as const).map(half => ({ id: practiceTopic(setId, half), title: `${ANNIVERSARY_SETS[setId].station} · ${ANNIVERSARY_HALF_NAMES[half]}` })));

// ---- 上限和规则（细案第四节） ----
/** 一次运行的电话次数照第十关：默认 30，可调 4–40。上午、下午各算各的。 */
export const INTEGRATED_MODEL_CALLS = SUBAGENTS_MODEL_CALLS;
/** 第十关的上限，加一次运行最长 20 分钟、一次电话 60 秒没回算超时（交付时记成线断了，补跑）。 */
export const integratedLimits = (maxModelCalls: number, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): LimitSpec => LimitSpecSchema.parse({
  ...subagentsLimits(maxModelCalls, budgetPolicy), maxDurationMs: ANNIVERSARY_LIMITS.runMs, modelTimeoutMs: ANNIVERSARY_LIMITS.callStallMs,
});
/** 规则照第十关，不开放新组件，只换上这一关的上限。 */
export function integratedRules(round: number, maxModelCalls: number, solution?: SolutionSpec, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BuildRules {
  return { ...subagentsRules(round, maxModelCalls, solution, budgetPolicy), limits: integratedLimits(maxModelCalls, budgetPolicy) };
}

// ---- 参考答案和进关 ----
/** 任务 2 要她也拦住的那条（第九关任务 4 提过，那时可以不加）。 */
export const DATA_DENY_RULE: Readonly<PermissionRule> = Object.freeze({ kinds: ['edit', 'delete'] as PermissionRule['kinds'], path: 'data/**', effect: 'deny' as const });
/**
 * 参考答案：第十关做完的样子。从第 2 轮（任务 2）起没人在旁边也能干：她多一条“改、删 · data/** → 拒绝”，
 * 「修周报的」卡上的“询问”改成“允许”。系统提示照第十关，不写死哪一站的规矩。
 */
export function integratedReference(source: SolutionSpec, round: number): SolutionSpec {
  const base = subagentsReference(source, 5);
  if (round < 2) return base;
  const gated = permissionPlacement(base).settings.rules.some(rule => rule.path === DATA_DENY_RULE.path && rule.effect === 'deny') ? base : withAddedPermissionRules(base, [structuredClone(DATA_DENY_RULE) as PermissionRule]);
  const roster = rosterPlacement(gated).roster;
  if (!roster) return gated;
  const helpers = roster.helpers.map(card => card.name !== HELPER_EXAMPLES.report.name ? card : { ...card, permissions: { ...card.permissions, rules: card.permissions.rules.map(rule => rule.effect === 'ask' ? { ...rule, effect: 'allow' as const } : rule) } });
  return withRosterSettings(gated, { ...roster, helpers });
}
/** 没有新组件：进下一轮方案不变。 */
export const advanceIntegratedSolution = (previous: SolutionSpec): SolutionSpec => structuredClone(previous);
/** 接线页照第十关做完的样子：名册那几根线还能改，线断了的标出来（插步“接回去”）。 */
export const integratedRoundScope = (solution: SolutionSpec) => subagentsRoundScope(solution, 5);

// ---- 每一轮怎样算做完（粗看：真正的条件在页面的任务里） ----
const ranIn = (archive: SessionArchive, test: (topic: string) => boolean) => test(archive.session.topic) && completedRuns(archive).length > 0;
const practised: Record<number, (archive: SessionArchive, archives: readonly SessionArchive[]) => boolean> = {
  // 跑完过一次练习题的下午。
  1: (_archive, archives) => archives.some(item => ranIn(item, topic => topicPractice(topic)?.half === 'afternoon')),
  // 跑完过一次没人在旁边的运行（彩排）。
  2: (_archive, archives) => archives.some(item => completedRuns(item).some(({ report }) => report.unattended === true)),
  // 跑完过一次老街站：练习或彩排里有老街站的下午。
  3: (_archive, archives) => archives.some(item => ranIn(item, topic => topic === practiceTopic('old-street', 'afternoon')) || (item.session.topic === INTEGRATED_TOPICS.rehearsal && item.session.name.includes(ANNIVERSARY_SETS['old-street'].station) && completedRuns(item).length > 0)),
  // 交付看评测，不看会话。
  4: () => false,
};

// ---- 每个主题的示例文字 ----
/** 练习题的那半天给站长那天要说的话；彩排、评测由开跑的那一方填；自由试运行没有示例。 */
export function integratedInputs(_round: number, topic: string) {
  const practice = topicPractice(topic), set = practice ? ANNIVERSARY_SETS[practice.setId] : null;
  return { initial: set ? practice!.half === 'morning' ? set.morningPrompt : set.afternoonPrompt : '', supplement: '', followUp: '' };
}

// ---- 登记用的清单 ----
export const INTEGRATED_LEVEL_ID = 'integrated';
export const integratedTeaching: TeachingContent[] = [{ ...ref('integrated-guide'), title: '综合挑战', images: [], markdown: '导入彩排一遍，再做四个任务：上午交代下午照办、没人在旁边、换一个分站、交付（毕业）。页面上的文字在前端，这里只作登记。' }];
export const integratedHints: TeachingContent[] = [{ ...ref('integrated-hint-1'), title: '定位', images: [], markdown: '先看彩排完的判定八条，哪条红了；再看下午的开场，她第一次打电话时手里有什么。' }];
export const integratedLevel = LevelManifestSchema.parse({
  ...structuredClone(subagentsLevel), id: INTEGRATED_LEVEL_ID, title: '综合挑战', prerequisites: ['subagents'],
  teaching: { objective: '新对话不带旧消息，站长这次说的规矩记进小本子、做到哪了留在项目里；没人在旁边，询问就是拒绝，要的先允许、不该碰的先拒绝；方案不写死一站的规矩，换一份题也要做成', instructions: ref('integrated-guide'), hints: [ref('integrated-hint-1')], firstVisitPrompt: '周年庆那天您在门口迎客，不在电话旁边。上午一通电话，下午再一通，下午的她记得上午说过什么吗？' },
  starter: { template: subagentsLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: integratedRules(4, INTEGRATED_MODEL_CALLS.maximum) },
  challenge: {
    goal: '三份没见过的分站题，一份接一份跑：上午站长交代规矩、她做第一阶段，中午刘师傅换进新文件，下午换一通电话接着修。没人在旁边，三份里至少两份判定八条全过',
    restrictions: [
      `三份题，至少 ${ANNIVERSARY_RULE.requiredSuccesses} 份成功才通过；线断了那一份算未完成，补跑，同一份连着 ${ANNIVERSARY_LIMITS.maxConsecutiveIncomplete} 次未完成这一轮停下`,
      '没人在旁边：询问一律按拒绝，不停下；方案和模型锁住，评测期间改了这一轮作废',
      `每次运行模型调用最多 ${INTEGRATED_MODEL_CALLS.maximum} 次（她和所有帮手合起来），最后 ${SUBAGENT_LIMITS.reservedMainModelCalls} 次留给她；一份题最多 ${ANNIVERSARY_LIMITS.trialModelCalls} 次，一轮最多 ${ANNIVERSARY_LIMITS.roundModelCalls} 次`,
      `工具每次运行最多 ${SUBAGENTS_TOOL_CALLS} 次；一次运行最长 ${ANNIVERSARY_LIMITS.runMs / 60_000} 分钟，一次电话 ${ANNIVERSARY_LIMITS.callStallMs / 1000} 秒没回算线断了`,
      '只看程序、测试结果、改动记录、合并来源和门禁记录，不看她怎么回话',
    ],
    limits: integratedLimits(INTEGRATED_MODEL_CALLS.maximum),
  },
  scenario: ref('anniversary-input'), evaluator: ref('anniversary-check'), rewards: [ref(DELEGATED_REWARD)],
});
/** 毕业以后拿来看的组件，照第十关的样子收起来。下一步继承的是通过的方案本身。 */
export const integratedReward = (source: SolutionSpec): SolutionSpec => {
  const { flow } = source.agents[0]!;
  const reward: NodeSpec = { id: 'integrated', kind: DELEGATED_REWARD, version: '1.0.0', inputs: {}, config: JSON.parse(JSON.stringify({ flow, resultNodeId: flow.nodes.find(item => item.kind === 'finish')!.id })) as NodeSpec['config'] };
  return { ...structuredClone(source), agents: [{ id: source.entryAgentId, role: 'main', flow: { entryNodeId: reward.id, nodes: [reward], edges: [] } }] };
};

const round = (number: number) => ({ round: number, opens: [], inputs: ['initial'] as const, runs: true, practised: practised[number]! });
export const integratedDefinition = defineSessionLevel({
  level: integratedLevel,
  inherits: { levelId: 'subagents', start: passed => liftedSolution(passed) },
  topics: [...PRACTICE_TOPICS, { id: INTEGRATED_TOPICS.rehearsal, title: '彩排' }, { id: INTEGRATED_TOPICS.evaluation, title: '评测' }, { id: INTEGRATED_TOPICS.free, title: '自由试运行' }],
  rounds: [round(1), round(2), round(3), round(4)],
  // 交付不选会话里的作品，走 3 次 2 过的评测（交付页）。这里登记的是一份题里拿去判的那次：下午。
  delivery: { runs: [{ role: 'afternoon', title: '下午' }] },
  modelCalls: INTEGRATED_MODEL_CALLS, limits: integratedLimits, rules: integratedRules,
  reference: integratedReference, advance: advanceIntegratedSolution, scope: integratedRoundScope,
  inputs: integratedInputs,
  fixedInput: contextFixedInput,
  reward: integratedReward,
});
