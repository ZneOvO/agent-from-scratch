// 会话关卡（第 5–8 关）的任务和步骤：一轮一个任务，有几关多拆出一个由页面判断的任务。这里只有规则，不画界面，不发请求。
// 怎么设计的见 docs/plans/browser-only/levels-05-08-redesign-spec.md 第二、三节。界面用第一关的引导栏，共用的部分挪好以后接上。
// 规矩照第一关：步骤看现在的状态，不记做过没有。对比那一步是例外，要记它是哪次运行，“对照”按钮靠它找“之前”那次。
import type { JsonObject, JsonValue, MemoryEntry, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import type { SessionLevelDefinition } from '../../../../../packages/levels/src/session-level';
import { roundPractised } from '../../../../../packages/levels/src/session-level';

/** 会话关的几页。去掉了“课程”页，它的内容进了引导和随手查。 */
export type SessionPage = 'kernel' | 'skills' | 'memory' | 'sessions' | 'delivery';
/** 打开过就算看过的地方：几页，加上会话页里能展开的几块，和“对照”。 */
export type SessionSight = SessionPage | 'context' | 'browse' | 'requests' | 'inputs' | 'history' | 'compare';
export interface SessionPortRef { readonly nodeId: string; readonly kind: 'entry' | 'exit' | 'input' | 'output'; readonly port: string }
/**
 * 接线的一步要接哪里。写一个标识，就是这个组件的全部端口；写对象，就是一个端口：
 * 写 node 指定组件；学习者从第四关带来的组件标识不固定，写 kind 认组件种类，except 排除同种类的别的组件。
 */
export type SessionWireTarget = string | { readonly node?: string; readonly kind?: string; readonly except?: readonly string[]; readonly port: string };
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
  /** 这个任务里打开过的地方，和跳过的步骤。 */
  readonly looked: readonly SessionSight[]; readonly skipped: readonly string[];
  /** 这个任务里那次对比。还没跑也没跳过是 null。 */
  readonly contrast: SessionContrast | null;
  /** 作品评测通过过，这一次或者以前。 */
  readonly passed: boolean;
  /** 最后一个任务：收好信了。 */
  readonly finished: boolean;
  /** 第七关起：Skill 可用列表里有几份。还没读到是 null。 */
  readonly skills?: number | null;
  /** 第八关：记忆本子上的记录，划掉的也在。还没读到是 null。 */
  readonly notes?: readonly MemoryEntry[] | null;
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
  /** 别的可以跳过的步骤。 */
  readonly skippable?: true;
  /** 看的一步：打开过这里就打勾，不挡路。 */
  readonly look?: SessionSight;
  /** 卡住了：这一步最常见的毛病。 */
  readonly trouble?: string;
  /** 这一步“使用示例文字”填哪一封。不写就是后端这一轮给的那封。 */
  readonly sample?: string;
  /** 这一步做到以后，引导接着写的一句：一定成立的事。 */
  readonly said?: string;
  /** 提示要照记录写的步骤：算得出来就换掉 hint，算不出来还用 hint。 */
  hintNow?(now: SessionGuideNow): string | null;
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
  readonly repairs: readonly (SessionGuideStep & { /** 从第几个任务起才算缺，到第几个任务为止。 */ readonly from: number; readonly until?: number; needed(now: SessionGuideNow): boolean })[];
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
  return wire.some(target => typeof target === 'string' ? target === port.nodeId : target.port === port.port && (target.node ? target.node === port.nodeId : target.kind === kind && !target.except?.includes(port.nodeId)));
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
  readonly looked: readonly SessionSight[]; readonly skipped: readonly string[];
  readonly contrast: SessionContrast | null;
  /** 前面任务的对比，按任务号记着：后面的“对照”要拿它当“之前”（第七关任务 2 对照导入那次）。 */
  readonly kept: Readonly<Record<string, SessionContrast>>;
  readonly finished: boolean;
}
const SIGHTS: readonly string[] = ['kernel', 'skills', 'memory', 'sessions', 'delivery', 'context', 'browse', 'requests', 'inputs', 'history', 'compare'];
const asContrast = (raw: JsonValue | undefined): SessionContrast | null => raw === 'skipped' ? 'skipped' : raw && typeof raw === 'object' && !Array.isArray(raw) && typeof raw.agentSessionId === 'string' && typeof raw.runId === 'string' ? { agentSessionId: raw.agentSessionId, runId: raw.runId } : null;
const copyContrast = (value: SessionContrast): JsonValue => value === 'skipped' ? value : { ...value };
/** 读草稿里的进度。没有、坏了或者落在方案轮次前面，都从这一轮的任务开始。 */
export function sessionGuideProgress(state: JsonObject, level: SessionGuidedLevel, round: number): SessionGuideProgress {
  const value = state.sessionGuide as JsonValue | undefined, floor = round > 1 || !level.intro ? firstTaskOfRound(level, round) : 0;
  const fresh: SessionGuideProgress = { task: floor, looked: [], skipped: [], contrast: null, kept: {}, finished: false };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const task = Number.isInteger(value.task) ? Math.min(Math.max(Number(value.task), floor), level.tasks.length) : floor;
  const keptRaw = value.kept, kept: Record<string, SessionContrast> = {};
  if (keptRaw && typeof keptRaw === 'object' && !Array.isArray(keptRaw)) for (const [key, item] of Object.entries(keptRaw)) { const found = asContrast(item); if (found && /^\d+$/.test(key) && Number(key) < task) kept[key] = found; }
  if (task !== value.task) return { ...fresh, task, kept };
  const looked = Array.isArray(value.looked) ? value.looked.filter((item): item is SessionSight => typeof item === 'string' && SIGHTS.includes(item)) : [];
  const contrast = asContrast(value.contrast);
  const skipped = Array.isArray(value.skipped) ? value.skipped.filter((item): item is string => typeof item === 'string') : [];
  return { task, looked, skipped, contrast, kept, finished: value.finished === true };
}
export const withSessionGuide = (state: JsonObject, guide: SessionGuideProgress): JsonObject => ({ ...state, sessionGuide: { task: guide.task, looked: [...guide.looked], skipped: [...guide.skipped], contrast: guide.contrast === null ? null : copyContrast(guide.contrast), kept: Object.fromEntries(Object.entries(guide.kept).map(([key, item]) => [key, copyContrast(item)])), finished: guide.finished } });
/** 换到下一个任务：看过的清掉；这个任务的对比收进 kept，后面的对照还要用。 */
export const nextSessionTask = (guide: SessionGuideProgress): SessionGuideProgress => ({ task: guide.task + 1, looked: [], skipped: [], contrast: null, kept: guide.contrast === null ? { ...guide.kept } : { ...guide.kept, [guide.task]: guide.contrast }, finished: false });

export interface SessionGuideView {
  readonly task: SessionGuideTask;
  /** 第几个任务，导入是 0；一共几个。 */
  readonly number: number; readonly total: number;
  /** hint 是这一步现在该显示的提示：照记录算出来的优先。 */
  readonly steps: readonly { readonly step: SessionGuideStep; readonly done: boolean; readonly hint: string }[];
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
  const repair = complete ? undefined : level.repairs.find(step => progress.task >= step.from && progress.task <= (step.until ?? Infinity) && step.needed(now));
  const tick = (step: SessionGuideStep) => complete || (step.contrast ? now.contrast !== null : step.skippable && now.skipped.includes(step.id)) || (step.look ? now.looked.includes(step.look) : step.wire ? wiredUp(now, step.wire) : step.done?.(now) ?? false);
  const hint = (step: SessionGuideStep) => step.hintNow?.(now) ?? step.hint;
  const steps = [...(repair ? [{ step: repair as SessionGuideStep, done: false, hint: hint(repair) }] : []), ...task.steps.map(step => ({ step, done: tick(step), hint: hint(step) }))];
  return { task, number: progress.task, total: level.tasks.length, steps, at: steps.findIndex(item => !item.done), complete };
}
