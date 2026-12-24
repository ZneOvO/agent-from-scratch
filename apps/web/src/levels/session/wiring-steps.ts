// 接线页是画布的几关共用的引导步骤：接一步、断了接回去、前几关带来的断了接回去。只有规则和文字，不画界面。
// 接线的步骤只说要做到什么，不说谁接到谁；接出效果就打勾，用的是哪一张卡不管（wiring-help.ts）。
import type { SessionGuidedLevel, SessionGuideStep } from './guide';
import { carriedBroken, wiredWell } from './guide';
import type { SessionConnect } from './wiring-help';

type Repair = SessionGuidedLevel['repairs'][number];
/** 接线的一步。 */
export const wire = (connect: SessionConnect, id: string, text: string, hint: string, trouble: string): SessionGuideStep => ({ id, text, hint, go: 'kernel', connect, trouble });
/** 这一关前面接好的又断了，插在当前任务前面的一步。 */
export const mend = (connect: SessionConnect, id: string, from: number, text: string, hint: string): Repair => ({ id, from, text, hint, go: 'kernel', connect, needed: now => !wiredWell(now, connect) });
/** 前几关接好、带进来的又断了。带进来时就认不出的接法不催：那是上一关真的跑通过的。 */
export const mendCarried = (connect: SessionConnect, id: string, text: string, hint: string): Repair => ({ id, from: 1, text, hint, go: 'kernel', connect, needed: now => carriedBroken(now, connect) });

const LOOP: readonly Repair[] = [
  mendCarried('loop', 'mend-loop', '把第四关的那一圈接回去', '她说的话、取回来的资料，都要加进本轮新增上下文，再转回循环历史。'),
  mendCarried(['save-tool', 'save-answer'], 'mend-save', '把“保存会话”接回去', '两条路上都要记一笔：资料取回来以后，回信寄出去之前。'),
  mendCarried('load', 'mend-load', '把“载入会话”接回去', '登记簿里的对话，要递到“历史消息”。'),
  mendCarried(['take-tool', 'take-answer'], 'mend-take', '把“读取补充”接回去', '资料记好以后、回信记好以后，都看一眼客人有没有补一句。'),
  mendCarried('next', 'mend-next', '把“检查下一任务”接回去', '没有补充了，寄出去之前看一眼。'),
];
const CONTEXT: readonly Repair[] = [
  mendCarried('summary', 'mend-summary', '把写摘要的那一串接回去', '划分历史、LLM Call、应用摘要，断了一处。'),
  mendCarried(['check', 'compact'], 'mend-check', '把“检查用量”接回去', '每次叫她之前先看用量，超过了先压缩。'),
];
const LIST: readonly Repair[] = [mendCarried('list', 'mend-list', '把“Skill 清单”接回去', '目录要和系统提示放在一起，每次一起递给她。')];
const NOTES: readonly Repair[] = [mendCarried('notes', 'mend-notes', '把“长期记忆”接回去', '记下的要和系统提示、目录放在一起，每次一起递给她。')];
const GUARD: readonly Repair[] = [mendCarried('guard', 'mend-guard', '把“权限策略”接回去', '她的每个请求，动手前都要先查一遍权限。')];
/** 进第几关时，前面带来的线断了怎么说：先接回去，不然跑不起来，或者跑了不算数。 */
export const carriedRepairs = (level: 6 | 7 | 8 | 9 | 10): readonly Repair[] => [...LOOP, ...level > 6 ? CONTEXT : [], ...level > 7 ? LIST : [], ...level > 8 ? NOTES : [], ...level > 9 ? GUARD : []];
