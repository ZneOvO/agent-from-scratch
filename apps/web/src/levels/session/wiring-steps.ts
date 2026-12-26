// 接线页是画布的几关共用的引导步骤：接一步、断了接回去、前几关带来的断了接回去。只有规则和文字，不画界面。
// 接线的步骤只说要做到什么，不说谁接到谁；接出效果就打勾，用的是哪一张卡不管（wiring-help.ts）。
import type { SessionGuidedLevel, SessionGuideNow, SessionGuideStep } from './guide';
import { carriedBroken, moduleSight, wiredWell } from './guide';
import { brokenWire, connected } from './wiring-help';
import type { SessionConnect } from './wiring-help';
import { entersCall } from '../../../../../packages/levels/src/session-roles';

type Repair = SessionGuidedLevel['repairs'][number];
/** 接线的一步。 */
export const wire = (connect: SessionConnect, id: string, text: string, hint: string, trouble: string): SessionGuideStep => ({ id, text, hint, go: 'kernel', connect, trouble });
/** 只断了一根的，提示就说是哪一根；断了好几根的，还说这一步要做到什么。 */
const broken = (connect: SessionConnect) => (now: SessionGuideNow) => brokenWire(now.solution, connect, moduleSight(now).groups);
/** 这一关前面接好的又断了，插在当前任务前面的一步。 */
export const mend = (connect: SessionConnect, id: string, from: number, text: string, hint: string): Repair => ({ id, from, text, hint, hintNow: broken(connect), go: 'kernel', connect, needed: now => !wiredWell(now, connect) });
/** 第六关任务 4 要在循环历史和她中间插“检查用量”：轮到这一步，把那根拆下来，正是在做，不催他接回去。 */
function rerouting(now: SessionGuideNow): boolean {
  if (!now.solution || !now.definition.rounds.some(({ round, opens }) => round === now.round && opens.includes('context.check')) || connected(now.solution, 'check')) return false;
  const next = structuredClone(now.solution); entersCall(next.agents[0]!.flow); return connected(next, 'loop');
}
/** 前几关接好、带进来的又断了。带进来时就认不出的接法不催：那是上一关真的跑通过的。 */
export const mendCarried = (connect: SessionConnect, id: string, text: string, hint: string): Repair => ({ id, from: 1, text, hint, hintNow: broken(connect), go: 'kernel', connect, needed: now => carriedBroken(now, connect) && !(connect === 'loop' && rerouting(now)) });

const LOOP: readonly Repair[] = [
  mendCarried('loop', 'mend-loop', '把第四关的那一圈接回去', '她说的话、取回来的资料，都要加进本轮新增上下文，再转回循环历史。取资料那条路在“工具执行”里。'),
  mendCarried(['save-tool', 'save-answer'], 'mend-save', '把“保存会话”接回去', '两条路上都要记一笔：资料取回来以后，在“工具执行”里；回信寄出去之前，在“答复处理”里。'),
  mendCarried('load', 'mend-load', '把“载入会话”接回去', '进到“上下文组装”里接。登记簿里的对话，要递到“历史消息”。'),
  mendCarried(['take-tool', 'take-answer'], 'mend-take', '把“读取补充”接回去', '资料记好以后、回信记好以后，都看一眼客人有没有补一句。前一处在“工具执行”里，后一处在“答复处理”里。'),
  mendCarried('next', 'mend-next', '把“检查下一任务”接回去', '进到“答复处理”里接。没有补充了，寄出去之前看一眼。'),
];
const CONTEXT: readonly Repair[] = [
  mendCarried('summary', 'mend-summary', '把写摘要的那一串接回去', '进到“上下文压缩”里接。划分历史、LLM Call、应用摘要，要连成一串。'),
  mendCarried(['check', 'compact'], 'mend-check', '把“检查用量”接回去', '每次叫她之前先看用量，超过了先压缩。这张在“上下文压缩”里，里面、外面都看看。'),
];
const LIST: readonly Repair[] = [mendCarried('list', 'mend-list', '把“Skill 清单”接回去', '进到“上下文组装”里接。目录要和系统提示放在一起，每次一起递给她。')];
const NOTES: readonly Repair[] = [mendCarried('notes', 'mend-notes', '把“长期记忆”接回去', '进到“上下文组装”里接。记下的要和系统提示、目录放在一起，每次一起递给她。')];
const GUARD: readonly Repair[] = [mendCarried('guard', 'mend-guard', '把“权限策略”接回去', '进到“工具执行”里接。她的每个请求，动手前都要先查一遍权限。')];
/** 进第几关时，前面带来的线断了怎么说：先接回去，不然跑不起来，或者跑了不算数。 */
export const carriedRepairs = (level: 6 | 7 | 8 | 9 | 10): readonly Repair[] => [...LOOP, ...level > 6 ? CONTEXT : [], ...level > 7 ? LIST : [], ...level > 8 ? NOTES : [], ...level > 9 ? GUARD : []];
