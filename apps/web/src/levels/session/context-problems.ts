// 第六关写摘要的那一串、“检查用量”接错了，标哪张卡、怎么说。
// 十六种接法和每一种的说法见 docs/plans/learner-experience/level-06-canvas-spec.md 第五节。
import type { CanvasModule, FlowSpec, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { isContextCard } from '../../../../../packages/levels/src/context-management';
import { comesFrom, FORKS, target } from '../../../../../packages/levels/src/flow-parts';
import { findSessionLoop } from '../../../../../packages/levels/src/session-roles';
import type { SessionLoop } from '../../../../../packages/levels/src/session-roles';
import { collected, TOO_EARLY, whyBack } from './module-faults';
import type { WiringProblem } from './wiring-problems';

/** 从这张卡往后走得到的卡，转回去、叫她、说完就停。 */
export function onward(flow: FlowSpec, loop: SessionLoop, from: string): Set<string> {
  const seen = new Set<string>(), queue = [from];
  for (let id = queue.pop(); id; id = queue.pop()) {
    for (const exit of FORKS[flow.nodes.find(node => node.id === id)?.kind ?? ''] ?? ['next']) {
      const to = target(flow, id, exit);
      if (to && !seen.has(to) && ![loop.again, loop.call, loop.finish].includes(to)) { seen.add(to); queue.push(to); }
    }
  }
  return seen;
}
/** 写摘要的那一串，自己接错了的。 */
function chainProblems(flow: FlowSpec, loop: SessionLoop | null, split: NodeSpec, update: NodeSpec | undefined): WiringProblem[] {
  const next = target(flow, split.id, 'next'), own = flow.nodes.filter(node => node.kind === 'llm.call' && isContextCard(flow, node));
  if (loop && next === loop.call) return [{ nodeId: loop.call, message: '这张要用来回信。写摘要，再放一张。' }];
  if (!update) return [];
  if (next === update.id) return [{ nodeId: update.id, message: '还没写摘要就换了。中间要先经过 LLM Call。' }];
  const call = own.find(node => node.id === next) ?? own.find(node => target(flow, node.id, 'next') === update.id), problems: WiringProblem[] = [];
  if (call && !call.inputs.messages) problems.push({ nodeId: call.id, message: '“消息列表”还空着。' });
  else if (call && loop && comesFrom(call.inputs.messages, loop.reader)) problems.push({ nodeId: call.id, message: '它读的是循环历史，不是旧内容。“消息列表”接划分历史的“旧内容”。' });
  if (!update.inputs.summary) problems.push({ nodeId: update.id, message: '“摘要”还空着。' });
  else if (loop && comesFrom(update.inputs.summary, loop.call)) problems.push({ nodeId: update.id, message: '“摘要”要接写摘要那张 LLM Call 的“文本”。' });
  if (!update.inputs.recent) problems.push({ nodeId: update.id, message: '“近期内容”还空着。' });
  else if (loop && comesFrom(update.inputs.recent, loop.reader)) problems.push({ nodeId: update.id, message: '“近期内容”要接划分历史的“近期内容”，现在接的是循环历史。' });
  else if (comesFrom(update.inputs.recent, split.id, 'old')) problems.push({ nodeId: update.id, message: '“近期内容”要接划分历史的“近期内容”，现在接的是旧内容。' });
  // 近期内容接反了，“消息列表”多半接着近期内容：一处说清楚，改了那处再看这处。
  else if (call && comesFrom(call.inputs.messages, split.id, 'recent')) problems.push({ nodeId: call.id, message: '它读的是近期内容，不是旧内容。“消息列表”接划分历史的“旧内容”。' });
  return problems;
}
/** 她的话刚加进“本轮新增上下文”，还没走到“是否有工具请求”的那一段：这时候压缩，她要的资料还没取，转回去就断了。 */
function askedStretch(flow: FlowSpec, loop: SessionLoop): Set<string> {
  const seen = new Set<string>(), after = new Set<string>(); let added = false;
  for (let id = target(flow, loop.call, 'next'); id && id !== loop.branch && !seen.has(id);) {
    const kind = flow.nodes.find(node => node.id === id)?.kind; seen.add(id); if (added) after.add(id); if (kind === 'round.append') added = true;
    id = target(flow, id, kind === 'context.check' ? 'under' : 'next');
  }
  return after;
}
/** 在模块里面，“应用摘要”该往哪接。 */
export const TO_DONE = '“继续”接到“压缩完”。';
/** “检查用量”放错了地方，或者压缩完没转回去。inside：“应用摘要”收在模块里，那儿看不到循环历史，要去的是“压缩完”。 */
function turnProblems(flow: FlowSpec, loop: SessionLoop, checks: readonly NodeSpec[], update: NodeSpec | undefined, inside: boolean): WiringProblem[] {
  const kindOf = (id: string | undefined) => flow.nodes.find(node => node.id === id), problems: WiringProblem[] = [];
  // 她说完以后、还没存答复就看一眼的，跑得完，不标红；存过以后再看，和取完资料以后看是一样的错。
  const fetched = new Set(['true', 'false'].flatMap(exit => { const to = target(flow, loop.branch, exit); return to && to !== loop.again && to !== loop.finish ? [...exit === 'true' ? [to] : [], ...onward(flow, loop, to)] : []; }));
  for (const id of askedStretch(flow, loop)) fetched.add(id);
  for (const { id } of checks) {
    const over = kindOf(target(flow, id, 'over'));
    if (kindOf(target(flow, id, 'under'))?.kind === 'context.split') problems.push({ nodeId: id, message: '没超过的时候去压缩了。两个出口换一下。' });
    else if (fetched.has(id)) problems.push({ nodeId: id, message: `${TOO_EARLY}放到循环历史和 LLM Call 中间。`, path: 'early' });
    else if (over && (over.kind === 'context.update' || over.kind === 'llm.call' && over.id !== loop.call)) problems.push({ nodeId: id, message: '还没分出旧内容。“超过”接到划分历史。' });
  }
  const back = update && target(flow, update.id, 'next');
  const [kind, way] = back === undefined ? [] : back === loop.start || back === loop.reader ? ['history.loop', '要再转一圈，接“再次执行”。']
    : back === loop.call || checks.some(check => check.id === back) ? ['llm.call', '先回“再次执行”。']
      : back === loop.finish ? ['output', '换好了要再转一圈，接“再次执行”。'] : [];
  if (kind) problems.push({ nodeId: update!.id, message: `${whyBack(kind)}${inside ? TO_DONE : way}`, path: 'back' });
  return problems;
}
export const NO_INSTRUCTIONS = '压缩要求不能空着。';
/** 只看第六关的几张卡。不标红的两种（两个出口都叫她、放在她说完以后）不在这里：跑得完，跑完再说。 */
export function contextProblems(solution: SolutionSpec, compacting: boolean, groups: readonly CanvasModule[] = []): WiringProblem[] {
  const flow = solution.agents[0]!.flow, splits = flow.nodes.filter(node => node.kind === 'context.split'), updates = flow.nodes.filter(node => node.kind === 'context.update'), checks = flow.nodes.filter(node => node.kind === 'context.check');
  if (!splits.length && !updates.length && !checks.length) return [];
  const loop = findSessionLoop(flow), update = updates.find(node => flow.edges.some(edge => edge.to === node.id)) ?? updates[0];
  const entered = (node: NodeSpec) => flow.edges.some(edge => edge.to === node.id);
  // 单独放着的那一串，开始运行时不用它，接一半也不算错。
  const inUse = compacting || splits.some(entered) || checks.some(check => ['llm.call', 'context.update'].includes(flow.nodes.find(node => node.id === target(flow, check.id, 'over'))?.kind ?? ''));
  const turn = loop ? turnProblems(flow, loop, checks.filter(entered), inUse || update && target(flow, update.id, 'next') ? update : undefined, !!update && collected(groups, update.id)) : [];
  const split = splits.find(node => target(flow, node.id, 'next')) ?? splits[0];
  // 没写压缩要求，编译不过；这张卡在用的时候才说。
  if (inUse && split && !String(split.config.instructions ?? '').trim()) return [{ nodeId: split.id, message: NO_INSTRUCTIONS }];
  const chain = inUse && split ? chainProblems(flow, loop, split, update) : [];
  return chain.length ? chain : compacting ? [] : turn;
}
