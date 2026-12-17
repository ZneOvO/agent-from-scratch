// 会话关卡（第 5–8 关）的任务和步骤：一轮一个任务，有几关多拆出一个由页面判断的任务。这里只有规则，不画界面，不发请求。
// 怎么设计的见 docs/plans/browser-only/levels-05-08-redesign-spec.md 第二、三节。界面用第一关的引导栏，共用的部分挪好以后接上。
// 规矩照第一关：步骤看现在的状态，不记做过没有。对比那一步是例外，要记它是哪次运行，“对照”按钮靠它找“之前”那次。
import type { JsonObject, JsonValue, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import type { SessionLevelDefinition } from '../../../../../packages/levels/src/session-level';
import { roundPractised } from '../../../../../packages/levels/src/session-level';

/** 会话关的几页。去掉了“课程”页，它的内容进了引导和随手查。 */
export type SessionPage = 'kernel' | 'skills' | 'memory' | 'sessions' | 'delivery';
/** 打开过就算看过的地方：几页，加上会话页里能展开的几块。 */
export type SessionSight = SessionPage | 'context' | 'requests' | 'inputs' | 'history';
export interface SessionPortRef { readonly nodeId: string; readonly kind: 'entry' | 'exit' | 'input' | 'output'; readonly port: string }
/** 接线的一步要接哪里：写组件的标识；接在学习者自己组件上的端口，写组件种类和端口名（这些组件的标识是从第四关带来的）。 */
export type SessionWireTarget = string | { readonly kind: string; readonly port: string };
/** 这个任务里那次对比：跑的是哪个会话的哪次运行。跳过了就是 skipped，对照里写“没试”。 */
export type SessionContrast = { readonly agentSessionId: string; readonly runId: string } | 'skipped';

/** 页面现在的样子。步骤和任务都只看这些。 */
export interface SessionGuideNow {
  readonly definition: SessionLevelDefinition;
  /** 方案做到第几轮，就是后端的轮次。 */
  readonly round: number;
  /** 选中的会话，和这一关的全部会话。 */
  readonly archive: SessionArchive | null; readonly archives: readonly SessionArchive[];
  /** 接线页上现在的方案，还没运行过也算。 */
  readonly solution: SolutionSpec | null;
  /** 这一轮还没接上的端口，就是接线页标着要接的那些。 */
  readonly pending: readonly SessionPortRef[];
  /** 接线页右边“需要修改”里点到名字的组件。 */
  readonly problems: readonly string[];
  /** 这个任务里打开过的地方。 */
  readonly looked: readonly SessionSight[];
  /** 这个任务里那次对比。还没跑也没跳过是 null。 */
  readonly contrast: SessionContrast | null;
  /** 作品评测通过过，这一次或者以前。 */
  readonly passed: boolean;
  /** 最后一个任务：收好信了。 */
  readonly finished: boolean;
}

export interface SessionGuideStep {
  readonly id: string;
  /** 一步只写一个动作。 */
  readonly text: string; readonly hint: string;
  /** 想多了解一点：折起来的一段。 */
  readonly more?: readonly [summary: string, text: string];
  /** 步骤上的“去……”按钮：打开哪一页。 */
  readonly go?: SessionPage;
  /** 接线的一步：要接的组件和端口。它们都接上、“需要修改”里也没有它们，这一步就打勾；做这一步时这些端口发亮。 */
  readonly wire?: readonly SessionWireTarget[];
  /** 对比那一步：先照现在的样子跑一次。不核对，可以跳过，跑过或跳过就打勾。 */
  readonly contrast?: true;
  /** 看的一步：打开过这里就打勾，不挡路。 */
  readonly look?: SessionSight;
  /** 卡住了：这一步最常见的毛病。 */
  readonly trouble?: string;
  /** 怎样算做到。不写的步骤只写字，靠任务完成一起打勾。 */
  done?(now: SessionGuideNow): boolean;
}
export interface SessionGuideTask {
  readonly title: string;
  /** 收尾盖的章。 */
  readonly stamp: string;
  /** 任务开头的话；有对比的任务，跑完对比再换成 after。 */
  readonly teach: string; readonly after?: string;
  /** 对比跑完，引导先说一句一定成立的事：这次递给她的消息里有什么、没有什么。 */
  readonly seen?: string;
  /** 收尾写的“学到了”。最后一个任务收尾是来信和大章，不写。 */
  readonly learned?: string;
  /** 组件箱里多出来的。 */
  readonly opens: readonly string[];
  /** 页面默认停在哪一页。 */
  readonly page: SessionPage;
  /** 怎样算完成：后端第几轮的判定（practised 不改）；或者页面自己判断，这时 round 是它所在的那一轮。 */
  readonly round: number;
  complete?(now: SessionGuideNow): boolean;
  readonly steps: readonly SessionGuideStep[];
}
export interface SessionGuidedLevel {
  readonly levelId: string;
  /** 导入：开场以后、任务 1 之前的一小段，不算任务数（第七关）。 */
  readonly intro?: SessionGuideTask;
  readonly tasks: readonly SessionGuideTask[];
  /** 前面任务做好的东西后来缺了，就在当前任务前面插这些步。 */
  readonly repairs: readonly (SessionGuideStep & { readonly from: number; needed(now: SessionGuideNow): boolean })[];
}

/** 这个会话把这一轮做过没有。 */
export const practisedIn = (now: SessionGuideNow, round: number, archive: SessionArchive | null): boolean => !!archive && roundPractised(now.definition, round, archive, now.archives);
/** 每个主题都有一个会话把这一轮做过（第五关要 A、B 都做过）。 */
export function practisedByAll(now: SessionGuideNow, round: number): boolean {
  return now.definition.topics.every(topic => now.archives.some(archive => archive.session.topic === topic.id && practisedIn(now, round, archive)));
}
/** 这个主题的会话。同一个主题有好几个，挑做得最远的那个。 */
export function sessionOfTopic(now: SessionGuideNow, topic: string): SessionArchive | null {
  return now.archives.filter(archive => archive.session.topic === topic).sort((a, b) => b.reports.length - a.reports.length)[0] ?? null;
}
/** 这个端口是不是这一步要接的。 */
export function wireTargets(now: Pick<SessionGuideNow, 'solution'>, wire: readonly SessionWireTarget[], port: SessionPortRef): boolean {
  const kind = now.solution?.agents[0]?.flow.nodes.find(node => node.id === port.nodeId)?.kind;
  return wire.some(target => typeof target === 'string' ? target === port.nodeId : target.kind === kind && target.port === port.port);
}
/** 接线的一步做完没有：要接的端口都接上了，写了标识的组件也不在“需要修改”里。 */
export const wiredUp = (now: SessionGuideNow, wire: readonly SessionWireTarget[]): boolean => !now.pending.some(port => wireTargets(now, wire, port)) && !now.problems.some(node => wire.includes(node));

/** 这个任务做完没有。页面判断的任务看自己的条件；其余看后端这一轮的判定，主题都要做过。 */
export function taskComplete(task: SessionGuideTask, now: SessionGuideNow): boolean {
  return task.complete ? task.complete(now) : now.round > task.round || practisedByAll(now, task.round);
}
/** 这一轮对应的第一个任务。旧进度照认：方案做到第几轮，就从那一轮的任务开始。 */
export function firstTaskOfRound(level: SessionGuidedLevel, round: number): number {
  const index = level.tasks.findIndex(task => task.round >= round);
  return index < 0 ? level.tasks.length : index + 1;
}

export interface SessionGuideProgress {
  /** 第几个任务，从 1 起。导入是 0。 */
  readonly task: number;
  readonly looked: readonly SessionSight[];
  readonly contrast: SessionContrast | null;
  readonly finished: boolean;
}
const SIGHTS: readonly string[] = ['kernel', 'skills', 'memory', 'sessions', 'delivery', 'context', 'requests', 'inputs', 'history'];
/** 读草稿里的进度。没有、坏了或者落在方案轮次前面，都从这一轮的任务开始。 */
export function sessionGuideProgress(state: JsonObject, level: SessionGuidedLevel, round: number): SessionGuideProgress {
  const value = state.sessionGuide as JsonValue | undefined, floor = round > 1 || !level.intro ? firstTaskOfRound(level, round) : 0;
  const fresh: SessionGuideProgress = { task: floor, looked: [], contrast: null, finished: false };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const task = Number.isInteger(value.task) ? Math.min(Math.max(Number(value.task), floor), level.tasks.length) : floor;
  if (task !== value.task) return { ...fresh, task };
  const looked = Array.isArray(value.looked) ? value.looked.filter((item): item is SessionSight => typeof item === 'string' && SIGHTS.includes(item)) : [];
  const raw = value.contrast, contrast: SessionContrast | null = raw === 'skipped' ? 'skipped' : raw && typeof raw === 'object' && !Array.isArray(raw) && typeof raw.agentSessionId === 'string' && typeof raw.runId === 'string' ? { agentSessionId: raw.agentSessionId, runId: raw.runId } : null;
  return { task, looked, contrast, finished: value.finished === true };
}
export const withSessionGuide = (state: JsonObject, guide: SessionGuideProgress): JsonObject => ({ ...state, sessionGuide: { task: guide.task, looked: [...guide.looked], contrast: guide.contrast === null || guide.contrast === 'skipped' ? guide.contrast : { ...guide.contrast }, finished: guide.finished } });
/** 换到下一个任务：看过的和对比都清掉。 */
export const nextSessionTask = (guide: SessionGuideProgress): SessionGuideProgress => ({ task: guide.task + 1, looked: [], contrast: null, finished: false });

export interface SessionGuideView {
  readonly task: SessionGuideTask;
  /** 第几个任务，导入是 0；一共几个。 */
  readonly number: number; readonly total: number;
  readonly steps: readonly { readonly step: SessionGuideStep; readonly done: boolean }[];
  /** 现在该做哪一步。都做完是 -1。 */
  readonly at: number;
  /** 这个任务做完了：收尾、盖章、“下一个任务”。 */
  readonly complete: boolean;
}
/** 算出引导现在的样子。 */
export function sessionGuideView(level: SessionGuidedLevel, progress: SessionGuideProgress, now: SessionGuideNow): SessionGuideView {
  const task = progress.task === 0 && level.intro ? level.intro : level.tasks[Math.max(progress.task, 1) - 1]!;
  const complete = taskComplete(task, now);
  // 做完的任务不退回。还没做完时，前面任务做好的东西缺了，就先补上。
  const repair = complete ? undefined : level.repairs.find(step => progress.task >= step.from && step.needed(now));
  const tick = (step: SessionGuideStep) => complete || (step.contrast ? now.contrast !== null : step.look ? now.looked.includes(step.look) : step.wire ? wiredUp(now, step.wire) : step.done?.(now) ?? false);
  const steps = [...(repair ? [{ step: repair as SessionGuideStep, done: false }] : []), ...task.steps.map(step => ({ step, done: tick(step) }))];
  return { task, number: progress.task, total: level.tasks.length, steps, at: steps.findIndex(item => !item.done), complete };
}
