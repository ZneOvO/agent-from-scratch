// 演示里会话关（第 5–10 关）的“帮我做这一步”：这一步替学习者做什么，和接线一步怎样照参考方案接上。只有规则，不画界面，不发请求。
// 规矩照第一关（细案第十节）：一次一步，走学习者自己动手的同一条路。接线一步接一组，填工具定义直接填示例，要输入的直接用示例文字。
// 页面怎么做见 ./SessionWorkspace.tsx 里的 stepHelp。
import { DELEGATE_DESCRIPTION, SUBAGENT_LIMITS } from '@agent-learning/contracts';
import type { CompactionRecord, EdgeSpec, HelperCard, Message, SolutionSpec } from '@agent-learning/contracts';
import type { CompactionOptions } from '../../../../../packages/authoring/src';
import { readSkillDeclaration, READ_SKILL_EXAMPLE, withReadSkillDeclaration, withReadSkillEnabled } from '../../../../../packages/levels/src/skills-level';
import { MEMORY_TOOL_EXAMPLES, memoryToolDeclaration, withMemoryToolDeclaration, withMemoryToolEnabled } from '../../../../../packages/levels/src/memory-level';
import { PROJECT_TOOL_EXAMPLES, PROJECT_TOOL_GROUPS, projectToolDeclaration, withProjectToolDeclaration, withProjectToolEnabled } from '../../../../../packages/levels/src/coding-level';
import { HELPER_EXAMPLES, rosterPlacement, withRosterSettings } from '../../../../../packages/levels/src/roster-settings';
import type { ProjectToolGroup, SessionGuideStep, SessionHelp, SessionHelpTool, SessionWireTarget } from './guide';
import { readerIndex, withExamples, withRestoredExamples } from './level-10/helpers-view';
import { delegateDeclaration, withDelegateDeclaration, withDelegateOn } from './level-10/SubagentsLesson';

/**
 * 这一步的“帮我做这一步”做什么。步骤写了 help 就照它，用哪封信没写就用步骤上写的那封；
 * 没写的照步骤推断：接线的一步接这一组，先跑的一次用指定的信跑，看的一步打开那里，交付和收信照按钮做。推断不出来是 null，这一步没有这个按钮。
 */
export function sessionHelp(step: SessionGuideStep): SessionHelp | null {
  const letter = step.trial?.letter ?? step.letter;
  if (step.help) return (step.help.does === 'run' || step.help.does === 'stop') && !step.help.letter && letter ? { ...step.help, letter } : step.help;
  if (step.wire) return { does: 'wire', wire: step.wire };
  if (step.connect) return { does: 'connect', connect: step.connect };
  if (step.trial) return { does: 'run', ...step.trial.topic ? { topic: step.trial.topic } : {}, ...letter ? { letter } : {} };
  if (step.look) return { does: 'look', sight: step.look };
  if (step.id === 'deliver') return { does: 'deliver' };
  if (step.id === 'finish') return { does: 'finish' };
  return null;
}

const sameExit = (a: EdgeSpec, b: EdgeSpec) => a.from === b.from && a.exit === b.exit;
/** 一个出口只接一条线：参考方案里这个出口接哪，就改接到哪。 */
function putEdge(edges: EdgeSpec[], edge: EdgeSpec) {
  const at = edges.findIndex(item => sameExit(item, edge));
  if (at < 0) edges.push(structuredClone(edge)); else edges[at] = structuredClone(edge);
}
/**
 * 照这一轮的参考方案，把这一步要接的一组接上，别的不动。
 * 写标识的：这个组件的输入照参考方案填，碰到它的执行线（从它出去的、接进它的）照参考方案接；参考方案从它开始，起点也改成它。
 * 写端口的：认出来的每个组件，这个输入照参考方案填；这个出口照参考方案接。参考方案里这里空着，就不动。
 * 别的组件上引用它输出的输入不跟着接：那是后面某一步的事，替做一步不能把后面几步一起做了。
 */
export function wireFromReference(current: SolutionSpec, reference: SolutionSpec, wire: readonly SessionWireTarget[]): SolutionSpec {
  const next = structuredClone(current), flow = next.agents[0]!.flow, model = reference.agents[0]!.flow;
  for (const target of wire) {
    if (typeof target === 'string') {
      const wanted = model.nodes.find(node => node.id === target);
      if (!wanted) continue;
      const node = flow.nodes.find(item => item.id === target);
      if (node) node.inputs = structuredClone(wanted.inputs); else flow.nodes.push(structuredClone(wanted));
      for (const edge of model.edges) if (edge.from === target || edge.to === target) putEdge(flow.edges, edge);
      if (model.entryNodeId === target) flow.entryNodeId = target;
      continue;
    }
    for (const node of flow.nodes.filter(item => target.node ? item.id === target.node : item.kind === target.kind && !target.except?.includes(item.id))) {
      const input = model.nodes.find(item => item.id === node.id)?.inputs[target.port];
      if (input) node.inputs[target.port] = structuredClone(input);
      for (const edge of model.edges) if (edge.from === node.id && edge.exit === target.port) putEdge(flow.edges, edge);
    }
  }
  return next;
}

/** 填工具定义：直接填示例，和点“填入示例”再点“保存工具定义”一样。 */
export const declareTool = (solution: SolutionSpec, tool: SessionHelpTool): SolutionSpec => tool === 'read_skill' ? withReadSkillDeclaration(solution, structuredClone(READ_SKILL_EXAMPLE)) : withMemoryToolDeclaration(solution, tool, structuredClone(MEMORY_TOOL_EXAMPLES[tool]));
/** 在执行工具里勾上。还没定义的先填示例定义：自己动手时，没定义的勾选框勾不上。 */
export const enableTool = (solution: SolutionSpec, tool: SessionHelpTool): SolutionSpec => tool === 'read_skill'
  ? withReadSkillEnabled(readSkillDeclaration(solution) ? solution : declareTool(solution, tool), true)
  : withMemoryToolEnabled(memoryToolDeclaration(solution, tool) ? solution : declareTool(solution, tool), tool, true);

const groupTools = (group: ProjectToolGroup) => PROJECT_TOOL_GROUPS.find(item => item.id === group)!.tools;
/** 第九关：一组项目工具都填示例定义，和点“填入示例”再点“保存工具定义”一样。已经写好的不动。 */
export const declareProjectTools = (solution: SolutionSpec, group: ProjectToolGroup): SolutionSpec =>
  groupTools(group).reduce((current, tool) => projectToolDeclaration(current, tool) ? current : withProjectToolDeclaration(current, tool, structuredClone(PROJECT_TOOL_EXAMPLES[tool])), solution);
/** 第九关：一组项目工具都在执行工具里勾上。还没定义的先填示例定义。 */
export const enableProjectTools = (solution: SolutionSpec, group: ProjectToolGroup): SolutionSpec =>
  groupTools(group).reduce((current, tool) => withProjectToolEnabled(current, tool, true), declareProjectTools(solution, group));

// ---- 第十关：帮手页和“派活” ----

/** 帮手页“填入示例”再保存。fix：插步“先填回示例”，名字一样的卡换回示例，抢同一个文件的卡删掉。方案里没有名册就原样返回。 */
export const fillHelpers = (solution: SolutionSpec, examples: readonly HelperCard[], fix = false): SolutionSpec =>
  withRosterSettings(solution, (fix ? withRestoredExamples : withExamples)(rosterPlacement(solution).roster, examples));
/** “工具定义：派活”点“填入示例”、“保存工具定义”，再勾上。已经写好的定义不动，只勾上。 */
export const enableDelegate = (solution: SolutionSpec): SolutionSpec => withDelegateOn(delegateDeclaration(solution) ? solution : withDelegateDeclaration(solution, DELEGATE_DESCRIPTION), true);
/** 名册上“同时几个”改成最多的 3 个。 */
export const fullConcurrency = (solution: SolutionSpec): SolutionSpec => withRosterSettings(solution, { ...rosterPlacement(solution).roster, concurrency: SUBAGENT_LIMITS.maxConcurrency });
/** 「读书的」的电话次数。没有这张卡是 null。 */
export const readerCalls = (solution: SolutionSpec): number | null => { const { roster } = rosterPlacement(solution); return roster.helpers[readerIndex(roster, HELPER_EXAMPLES.reader)]?.maxModelCalls ?? null; };
/** 把「读书的」的电话次数改成几次，保存。没有这张卡就原样返回。 */
export function withReaderCalls(solution: SolutionSpec, calls: number): SolutionSpec {
  const roster = structuredClone(rosterPlacement(solution).roster), card = roster.helpers[readerIndex(roster, HELPER_EXAMPLES.reader)];
  if (!card) return solution;
  card.maxModelCalls = calls;
  return withRosterSettings(solution, roster);
}

/** 两份压缩设置是不是同一种。“试两种设置”拿它认哪次试的是哪一种。 */
export const sameCompactionOptions = (a: CompactionOptions, b: CompactionOptions): boolean => a.instructions === b.instructions && a.keepRecentTokens === b.keepRecentTokens && a.keepUserMessages === b.keepUserMessages;
/**
 * 第六关“挑一份，点用这份”替做时挑哪份：按“试两种设置”的顺序，挑第一份要求清单一条没丢的；都丢了东西，挑最后试的那份。还没试过是 null。
 * options 读一次试的是哪种设置；messages 是换成这一份以后的上下文。
 */
export function pickTrial(
  trials: readonly { readonly options: CompactionOptions }[], records: readonly CompactionRecord[],
  options: (record: CompactionRecord) => CompactionOptions, messages: (record: CompactionRecord) => readonly Message[],
  checklist: (messages: readonly Message[]) => readonly { readonly kept: boolean }[],
): CompactionRecord | null {
  const tried = trials.flatMap(trial => { const record = records.findLast(item => sameCompactionOptions(options(item), trial.options)); return record ? [record] : []; });
  return tried.find(record => checklist(messages(record)).every(item => item.kept)) ?? tried.at(-1) ?? null;
}
