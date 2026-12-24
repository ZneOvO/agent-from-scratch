// 会话关卡的框架：第五关起的每一关，用一份定义说清自己有什么，其余的由框架来做。
// 框架负责：会话和运行的控制、存档、刷新恢复、两个标签页、预检、交付入口、页面的骨架。
// 一关只需要在这里声明：轮次、每轮开放的组件和待接线的位置、会话主题、示例输入、交付要选哪几次运行、
// 继承哪一关通过的方案、上限。页面上的文字和作品怎么显示在 apps/web/src/levels/session/，
// 交付的检查规则在 packages/evaluation。怎么加一关见本包的 README。
import type { BuildRules, FixedInput, InputRef, LevelManifest, LimitSpec, RunReport, SessionArchive, SessionBudgetPolicy, SessionInput, SolutionSpec } from '@agent-learning/contracts';
import { SolutionSpecSchema } from '@agent-learning/contracts';
import { evidenceConfiguration } from '../../authoring/src/session-archive';

export type SessionInputKind = SessionInput['kind'];
export interface SessionLevelTopic {
  /** 存进会话里的标识，定了就不能改。 */
  readonly id: string;
  /** 会话的代号，例如 A。只有一个会话的关卡不写。 */
  readonly letter?: string;
  readonly title: string;
}
export interface SessionLevelRound {
  readonly round: number;
  /** 这一轮新开放的组件。也用来认一份方案做到了第几轮：里面有第几轮的组件，就算第几轮。没有新组件就写空的，这时方案认到前面最近一个有新组件的轮次。 */
  readonly opens: readonly string[];
  /** 这一轮能用哪几种输入。 */
  readonly inputs: readonly SessionInputKind[];
  /** 这一轮要不要真的运行。不运行的轮次只准备输入。 */
  readonly runs: boolean;
  /** 除了跑完，这一轮还要用上哪种输入才算做过，例如"补充"。 */
  readonly needs?: SessionInputKind;
  /**
   * 这一轮怎样算做完，由关卡自己判断。不写就用框架的：用这一轮的方案跑完过一次。没有新组件的轮次必须写，框架分不出它和上一轮。
   * archives 是这个工作区里这一关的全部会话，要跨会话判断时用（第八关第 1 轮要两个对话）。
   */
  practised?(archive: SessionArchive, archives: readonly SessionArchive[]): boolean;
}
/** 作品里要选的一次运行。按做的先后排，最后一个是成品。 */
export interface SessionDeliveryRun { readonly role: string; readonly title: string }
/** 编辑器里这一轮能看见、能改、还没接的端口。 */
export interface SessionRoundScope {
  visibleNodeIds: string[];
  /** 和这一轮有关的组件。写了，接线页就默认只显示它们，照这里的顺序排，可以换成显示全部。 */
  focusNodeIds?: string[];
  editablePorts: { nodeId: string; kind: 'entry' | 'exit' | 'input' | 'output'; port: string }[];
  pendingPorts: { nodeId: string; kind: 'entry' | 'exit' | 'input' | 'output'; port: string }[];
  references: { id: string; label: string; dataType: 'messages' | 'modelResponse'; ref: Exclude<InputRef, { kind: 'output' }> }[];
}
export interface SessionLevelDefinition {
  readonly level: LevelManifest;
  /** 从哪一关通过的方案开始，和怎么把它变成这一关的起点。只带方案，不带那一关的对话和凭据。 */
  readonly inherits: { readonly levelId: string; start(passed: SolutionSpec): SolutionSpec };
  readonly topics: readonly SessionLevelTopic[];
  readonly rounds: readonly SessionLevelRound[];
  /** 最后一轮做出来的作品怎么交付：每个主题一份，每份选这几次运行。 */
  readonly delivery: { readonly runs: readonly SessionDeliveryRun[] };
  /** 学习者能把"每次运行最多调用模型"调到哪个范围。 */
  readonly modelCalls: { readonly minimum: number; readonly maximum: number; readonly default: number };
  limits(maxModelCalls: number, budgetPolicy?: SessionBudgetPolicy): LimitSpec;
  rules(round: number, maxModelCalls: number, solution?: SolutionSpec, budgetPolicy?: SessionBudgetPolicy): BuildRules;
  /** 学习者自己拿组件的关卡：这几种拿出来一根线都没接的，编译时当没放。不写就照旧，没接的报错。 */
  readonly spares?: readonly string[];
  /** 一份方案接到了第几轮，看效果接出来没有。不写就看里面有哪几种组件（roundOfComponents）。 */
  reached?(solution: SolutionSpec): number;
  /** 这一轮接好以后的参考方案。 */
  reference(solution: SolutionSpec, round: number): SolutionSpec;
  /** 进入这一轮：放好新组件，线留给学习者接。 */
  advance(solution: SolutionSpec, round: number): SolutionSpec;
  scope(solution: SolutionSpec, round: number): SessionRoundScope;
  /** 示例文字。 */
  inputs(round: number, topic: string): Record<SessionInputKind, string>;
  /** 一轮里有好几步的关卡：看这个会话做到哪了，给出这一步的示例文字。不写就一直用 inputs 里的当前任务。archives 是这一关的全部会话，要跨会话看时用。 */
  nextInput?(round: number, archive: SessionArchive, archives: readonly SessionArchive[]): string;
  /** 预检用的输入。 */
  fixedInput(topic: string, currentInput: string, maxModelCalls: number): FixedInput;
  /** 通关以后拿来展示、并交给下一关的方案。 */
  reward(solution: SolutionSpec): SolutionSpec;
}
/** 登记之前检查定义自己说得通。 */
export function defineSessionLevel(definition: SessionLevelDefinition): SessionLevelDefinition {
  const { level, topics, rounds, delivery, modelCalls } = definition, problems: string[] = [];
  const unique = (values: readonly string[]) => new Set(values).size === values.length;
  if (!level.allowedPurposes.includes('session') || level.authoring.view.kind !== 'session') problems.push('关卡清单要声明 session 用途和 session 视图');
  if (!level.prerequisites.includes(definition.inherits.levelId)) problems.push('继承的那一关要是先修关卡');
  if (!topics.length || !unique(topics.map(topic => topic.id))) problems.push('至少要有一个主题，标识不能重复');
  if (!rounds.length || rounds.some((round, index) => round.round !== index + 1 || !round.inputs.includes('initial') || (round.needs && !round.inputs.includes(round.needs)))) problems.push('轮次要从 1 连续编号，每轮都要能写当前任务');
  if (rounds.some(round => round.round > 1 && round.runs && !round.opens.length && !round.practised)) problems.push('没有新组件的轮次，要写明怎样算做完');
  if (!rounds.at(-1)?.runs) problems.push('最后一轮要能运行，不然没有作品可以交付');
  if (!delivery.runs.length || !unique(delivery.runs.map(run => run.role))) problems.push('交付至少要选一次运行，身份不能重复');
  if (modelCalls.minimum > modelCalls.default || modelCalls.default > modelCalls.maximum || level.challenge.limits.maxModelCalls !== modelCalls.maximum) problems.push('模型次数的范围和清单对不上');
  if (problems.length) throw new Error(`会话关卡 ${level.id}：${problems.join('；')}`);
  return Object.freeze(definition);
}
export const lastRound = (definition: SessionLevelDefinition): number => definition.rounds.length;
export function sessionRound(definition: SessionLevelDefinition, round: number): SessionLevelRound { const found = definition.rounds[round - 1]; if (!found) throw new RangeError(`第 ${round} 轮不存在`); return found; }
/** 一份方案里有到第几轮为止的组件：这几种都许用。拿出来还没接的也算。 */
export function roundOfComponents(definition: SessionLevelDefinition, solution: SolutionSpec): number {
  const kinds = new Set(solution.agents[0]!.flow.nodes.map(node => node.kind));
  return [...definition.rounds].reverse().find(round => round.opens.some(kind => kinds.has(kind)))?.round ?? 1;
}
/** 一份方案做到了第几轮。拿出来没接的不算做到，见 SessionLevelDefinition.reached。 */
export const roundOfSolution = (definition: SessionLevelDefinition, solution: SolutionSpec): number => definition.reached?.(solution) ?? roundOfComponents(definition, solution);
/** 这次运行用的方案。存档里没有它的记录就是 null。 */
export function runSolution(archive: SessionArchive, report: RunReport): SolutionSpec | null {
  const item = archive.evidence.find(({ envelope: { payload } }) => payload.kind === 'report' && payload.runId === report.runId), configuration = item && evidenceConfiguration(archive, item);
  const solution = SolutionSpecSchema.safeParse(configuration && typeof configuration === 'object' && !Array.isArray(configuration) ? Reflect.get(configuration, 'solution') : null);
  return solution.success ? solution.data : null;
}
/** 正常跑完的运行，和它用的方案，按做的先后排。压缩和试压缩是单独的运行，不在里面，要看 archive.context.compactions。 */
export function completedRuns(archive: SessionArchive): { report: RunReport; solution: SolutionSpec }[] {
  return archive.reports.filter(report => report.status === 'completed').sort((a, b) => a.createdAt.localeCompare(b.createdAt)).flatMap(report => { const solution = runSolution(archive, report); return solution ? [{ report, solution }] : []; });
}
/** 这个会话有没有把这一轮做过：关卡自己写了就听它的；没写就看有没有用这一轮的方案跑完过一次，该用的输入也真的生效了。不运行的轮次，存下一条输入就算。 */
export function roundPractised(definition: SessionLevelDefinition, round: number, archive: SessionArchive, archives: readonly SessionArchive[] = [archive]): boolean {
  const wanted = sessionRound(definition, round);
  if (wanted.practised) return wanted.practised(archive, archives);
  if (!wanted.runs) return archive.history.groups.length === 0 && archive.inputs.some(input => input.acceptedAt !== null);
  // 页面每次刷新都会问，找到一次就停。
  return archive.reports.some(report => {
    const solution = report.status === 'completed' ? runSolution(archive, report) : null;
    return solution !== null && roundOfSolution(definition, solution) === round && (!wanted.needs || archive.inputs.some(input => input.kind === wanted.needs && input.consumedByRunId === report.runId && input.effectiveCallId !== null));
  });
}
