// 系统提示到消息组装这一段：第七关的“Skill 清单”、第八关的“长期记忆”都插在这里。它们只给数据，不上执行线。
// 和 session-roles.ts 一样按“接在哪”认，不看编号：学习者自己从组件箱拿的卡，编号每次都不同。
// 细案见 docs/plans/learner-experience/later-levels-spec.md 第二、三节。
import type { FlowSpec, InputRef, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { findMainMessages } from './context-management';
import { comesFrom, freeId, kindOf, out } from './flow-parts';
import { newSessionCard, SYSTEM_CARDS } from './session-roles';

/** 第七关任务 1 接清单，第八关任务 3 接长期记忆。 */
export type SystemStep = 'list' | 'notes';
export const SYSTEM_STEPS: readonly SystemStep[] = ['list', 'notes'];
export const SYSTEM_STEP_KIND: Readonly<Record<SystemStep, string>> = { list: 'skills.list', notes: 'memory.notes' };
/** 替他放一张时用的编号。认卡不靠它。 */
const NAMES: Readonly<Record<string, string>> = { 'skills.list': 'skill-list', 'memory.notes': 'memory' };

const systemPrompt = (flow: Pick<FlowSpec, 'nodes'>) => flow.nodes.find(item => item.kind === 'system.prompt');
/** 从消息组装的“系统提示”往回找，依次经过哪几张。end 是最前头接着什么：接到系统提示就是它的编号，断了是 null。 */
export function systemChain(flow: FlowSpec): { readonly ids: readonly string[]; readonly end: string | null } {
  const ids: string[] = [];
  for (let from = findMainMessages(flow)?.inputs.system; from?.kind === 'output';) {
    const id = from.nodeId, node = flow.nodes.find(item => item.id === id);
    if (!node || ids.includes(id)) break;
    if (node.kind === 'system.prompt') return { ids, end: id };
    ids.push(id); from = node.inputs.system;
  }
  return { ids, end: null };
}
/** 接在这一段上的那张；都没接的，第一张也算。没有就是 undefined。 */
export function systemCard(flow: FlowSpec, kind: string): NodeSpec | undefined {
  const all = flow.nodes.filter(item => item.kind === kind);
  if (all.length < 2) return all[0];
  const { ids } = systemChain(flow);
  return all.find(item => ids.includes(item.id)) ?? all.find(item => wired(flow, item)) ?? all[0];
}
const used = (flow: FlowSpec, id: string) => flow.nodes.some(item => Object.values(item.inputs).some(ref => comesFrom(ref, id)));
const wired = (flow: FlowSpec, node: NodeSpec) => Object.keys(node.inputs).length > 0 || used(flow, node.id);

/** 每一步接出来没有：从系统提示一路通到消息组装，这张在中间。先后不管：清单在前、长期记忆在前都对。 */
export function systemSteps(flow: FlowSpec): Record<SystemStep, boolean> {
  const { ids, end } = systemChain(flow), on = (kind: string) => ids.some(id => kindOf(flow, id) === kind), done = { list: end !== null && on('skills.list'), notes: end !== null && on('memory.notes') };
  // 正在插“长期记忆”，线拆到一半：清单有一头还接着（前面是系统提示，或者后面通到消息组装），就不算它断了，不然会插一步“先接回去”打断他。
  // 两种插法都会碰到：先接“清单 → 长期记忆”，或者先接“长期记忆 → 清单”。
  const list = systemCard(flow, 'skills.list'), notes = systemCard(flow, 'memory.notes'), halfway = !!notes && (!notes.inputs.system || !used(flow, notes.id));
  if (!done.list && halfway && (on('skills.list') || comesFrom(list?.inputs.system, systemPrompt(flow)?.id ?? ''))) done.list = true;
  return done;
}
/** 前面几样已经接好的、这一步要的，照“系统提示 → Skill 清单 → 长期记忆 → 消息组装”接起来。做到了的不动。 */
export function applySystemStep(source: SolutionSpec, step: SystemStep): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow, messages = findMainMessages(flow), kind = SYSTEM_STEP_KIND[step];
  if (!messages) throw new Error('方案里没有消息组装。');
  if (systemSteps(flow)[step] && systemChain(flow).end !== null) return next;
  let card = systemCard(flow, kind);
  if (!card) { card = newSessionCard(flow, kind, freeId(flow, NAMES[kind]!)); flow.nodes.push(card); }
  const { ids } = systemChain(flow), mine = card.id;
  // 别的组件放进这一段的排在后面，不丢。
  const members = [...SYSTEM_CARDS.flatMap(item => { const found = systemCard(flow, item); return found && (found.id === mine || wired(flow, found)) ? [found.id] : []; }), ...ids.filter(id => !SYSTEM_CARDS.includes(kindOf(flow, id)!)).reverse()];
  const prompt = systemPrompt(flow), last = ids.length ? flow.nodes.find(item => item.id === ids.at(-1))!.inputs.system : messages.inputs.system;
  let from: InputRef | undefined = prompt ? out(prompt.id, 'text') : last && !(last.kind === 'output' && members.includes(last.nodeId)) ? last : undefined;
  for (const id of members) { const node = flow.nodes.find(item => item.id === id)!; if (from) node.inputs.system = structuredClone(from); from = out(id, 'system'); }
  messages.inputs.system = from!;
  return next;
}
