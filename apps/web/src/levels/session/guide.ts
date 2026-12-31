// 会话关卡（第 5–9 关）的任务和步骤：一轮一个任务，有几关多拆出一个由页面判断的任务。这里只有规则，不画界面，不发请求。
// 怎么设计的见 docs/plans/browser-only/levels-05-08-redesign-spec.md 第二、三节。叫法照画布关（../canvas/guide.ts）：
// 导入是任务列表的第一个，标 intro；“先照现在的样子跑一次”标 trial，记在 ../guide/trials.ts；问题清单用 ../guide/problems.ts。
// 规矩照第一关：步骤看现在的状态，不记做过没有。先跑的那一次是例外，记在草稿里，“对照”靠它找“之前”那次。
import type { AnniversaryRound, AnniversarySetId, CanvasModule, JsonObject, JsonValue, LimitSpec, MemoryBook, MemoryEntry, PermissionMode, PermissionRule, ProjectState, ProjectTool, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import type { PracticeRecord, RehearsalRecord } from '../../workspace/anniversary-ledger';
import type { ProjectSnapshot } from '../../workspace/project-store';
import type { SessionLevelDefinition } from '../../../../../packages/levels/src/session-level';
import { roundPractised } from '../../../../../packages/levels/src/session-level';
import { practiceTopic } from '../../../../../packages/levels/src/integrated-level';
import { problemStates } from '../guide/problems';
import type { GuideProblem, ProblemState } from '../guide/problems';
import type { Trial } from '../guide/trials';
import { isModuleMark, moduleDone, moduleGone, moduleHelp } from '../guide/module-steps';
import type { ModuleHelp, ModuleMark, ModuleSight } from '../guide/module-steps';
import { connected } from './wiring-help';
import { provenContextSteps } from '../../../../../packages/levels/src/context-results';
import { provenSteps } from '../../../../../packages/levels/src/session-results';
import type { SessionConnect, WiringStep } from './wiring-help';

/** 会话关的几页。去掉了“课程”页，它的内容进了引导和随手查。 */
export type SessionPage = 'kernel' | 'skills' | 'memory' | 'project' | 'permissions' | 'helpers' | 'sessions' | 'delivery' | 'questions';
/**
 * 打开过就算看过的地方：几页，加上会话页里能展开的几块，和“对照”；第九关加上项目页的“改动”和权限页的“预演”；
 * 第十关加上三本意见簿、会话页的时间线、任务 4 的冲突回放（意见簿和回放是页面给的窗口，见 page.ts 的 views）。
 * switched 是第五关任务 1 的“切回 A”：这一步轮到以后，页面上看的真是那个会话了，才记。
 */
export type SessionSight = SessionPage | 'context' | 'browse' | 'requests' | 'inputs' | 'history' | 'compare' | 'changes' | 'preview' | 'books' | 'timeline' | 'replay' | 'opening' | 'verdict' | 'group' | 'overfit' | 'rules' | 'switched';
/** 这个任务里记下来的：看过的地方，和模块进去过、出来过。换到下一个任务一起清掉。 */
export type SessionSeen = SessionSight | ModuleMark;
/** 第七、八、九关在“工具定义”里加的工具。 */
export type SessionHelpTool = 'read_skill' | 'remember' | 'revise' | 'forget' | ProjectTool;
/**
 * 演示里“帮我做这一步”替学习者做什么（细案第十节）：走学习者自己动手的同一条路，一次一步。
 * 不写的步骤照步骤本身推断：接线的一步接这一组，先跑的一次用指定的信跑，看的一步打开那里，见 ./help.ts。
 * topic 是哪个主题的会话；fresh 是要在一个还没跑过的新会话上跑；letter 是用哪封信，不写就是“示例文字”填的那封。
 */
export type SessionHelp =
  | { readonly does: 'create'; readonly topic?: string }
  | { readonly does: 'select'; readonly topic: string }
  | { readonly does: 'save'; readonly topic?: string }
  // 第五关：先跑的那次发出去、没人看的补充或者下一任务，替他撤回。
  | { readonly does: 'withdraw'; readonly topic: string; readonly kind: 'supplement' | 'followUp' }
  | { readonly does: 'run'; readonly topic?: string; readonly fresh?: true; readonly letter?: string }
  | { readonly does: 'skills' }
  | { readonly does: 'enable'; readonly tools: readonly SessionHelpTool[] }
  | { readonly does: 'compact' } | { readonly does: 'undo' } | { readonly does: 'try'; readonly index: number } | { readonly does: 'choose' }
  // 从组件箱拿出来，接好这一步。已经拿出来、还闲着的先用。
  | { readonly does: 'connect'; readonly connect: SessionConnect }
  | { readonly does: 'look'; readonly sight: SessionSight }
  | { readonly does: 'test' }
  /** 收成模块；双击进到模块里（见 ../guide/module-steps.ts）。写步骤时用 moduleStep，help 和 done 一起有。 */
  | ModuleHelp
  | { readonly does: 'deliver' } | { readonly does: 'finish' }
  // 第九关：权限页挂一条规则（不写是示例那条，写了 mode 就一起换档位）、换档位（不写是“自动编辑”）；步骤还要预演的，改好以后再点就替他试。项目页恢复底稿；确认卡上替您点“拒绝”。
  | { readonly does: 'rule'; readonly rule?: PermissionRule; readonly mode?: PermissionMode } | { readonly does: 'mode'; readonly mode?: PermissionMode } | { readonly does: 'restore' } | { readonly does: 'refuse' }
  // 第十关：帮手页“填入示例”再保存（fix 是插步“先填回示例”：名字一样的卡换回示例，另有能改文件的卡删掉）；“派发子代理”填示例、保存、勾上；
  // “同时几个”改成 3；「读书的」的“最多叫它几次”改成 calls（null 是不限）再保存，有 then 就紧接着做它（同一下）；跑一次，帮手一干活就点“停止”；确认卡上替您点“只允许这一次”。
  | { readonly does: 'helpers'; readonly fix?: true } | { readonly does: 'delegate' } | { readonly does: 'concurrency' }
  | { readonly does: 'calls'; readonly calls: number | null; readonly then?: SessionHelp }
  | { readonly does: 'stop'; readonly fresh?: true; readonly letter?: string } | { readonly does: 'allow' }
  // 第十一关只替您点按钮：“开上午/下午的对话”再用示例文字跑；“彩排”这一份；交付页“开始评测”（演示的成绩记为 test）。
  | { readonly does: 'practice'; readonly setId: AnniversarySetId; readonly half: 'morning' | 'afternoon' }
  | { readonly does: 'rehearse'; readonly setId: AnniversarySetId } | { readonly does: 'evaluate' };
/** 哪个会话的哪次运行。“对照”拿它取发给模型的消息。 */
export interface SessionRunRef { readonly agentSessionId: string; readonly runId: string }

/** 页面现在的样子。步骤和任务都只看这些。 */
export interface SessionGuideNow {
  readonly definition: SessionLevelDefinition;
  /** 方案做到第几轮，就是后端的轮次。 */
  readonly round: number;
  /** 选中的会话，和这一关的全部会话。 */
  readonly archive: SessionArchive | null; readonly archives: readonly SessionArchive[];
  /** 正在跑的那次，刚点了还在启动的也算。没有在跑的不写。 */
  readonly running?: SessionRunRef;
  /** 接线页上现在的方案，还没运行过也算。 */
  readonly solution: SolutionSpec | null;
  /** 现在的运行上限。评测认“是不是现在的方案做的”，方案和它一起看（第五关任务 6）。 */
  readonly limits?: LimitSpec;
  /** 这个任务里打开过的地方（模块进去过、出来过也记在一起）。 */
  readonly looked: readonly SessionSeen[];
  /** 这个任务里预演过的几件、亲手跑过测试的项目版本。 */
  readonly tried?: readonly string[];
  /** 先照现在的样子跑过的那几次，按记在谁名下。见 ../guide/trials.ts。 */
  readonly trials: Readonly<Record<string, Trial>>;
  /** 作品评测通过过，这一次或者以前。 */
  readonly passed: boolean;
  /** 最后一个任务：收好信了。 */
  readonly finished: boolean;
  /** 第七关起：Skill 可用列表里有几份。还没读到是 null。 */
  readonly skills?: number | null;
  /** 第八关：记忆本子上的记录，划掉的也在。还没读到是 null。 */
  readonly notes?: readonly MemoryEntry[] | null;
  /** 第九关：派件程序现在的样子，和每次运行前后的快照。还没读到是 null。 */
  readonly project?: SessionProjectNow | null;
  /** 第十一关：练习时每次上午、下午判的那几条，每次彩排的判定八条，最近一轮评测。还没读到是 null。 */
  readonly anniversary?: SessionAnniversaryNow | null;
  /** 画布上收着的模块，只在画面上，不在方案里。不写就是一个都没收。 */
  readonly groups?: readonly CanvasModule[];
  /** 从前一关带进来时就接好的几步（workspace/session-start 记的）。不写就当全接好过。 */
  readonly carried?: readonly string[];
}
export interface SessionAnniversaryNow {
  readonly practice: readonly PracticeRecord[];
  readonly rehearsals: readonly RehearsalRecord[];
  readonly round: AnniversaryRound | null;
  /** 正在彩排或评测。 */
  readonly busy: boolean;
  readonly workspaceId: string;
  /** 已经读好的两份练习题各自的记忆。键见 workspace/memory-store 的 anniversaryBook。 */
  readonly books: Readonly<Record<string, MemoryBook>>;
  /** 读一份记忆（彩排、练习的都行）。只读。 */
  book(key: string): Promise<MemoryBook>;
}
export interface SessionProjectNow {
  readonly state: ProjectState;
  /** 每次运行开始、结束时存的项目，最近的几十次。 */
  readonly snapshots: readonly ProjectSnapshot[];
}

/** “看这里”的小泡能指着哪一块。页面在那一块上写 data-look="……"，气泡照这个找。 */
export type SessionLookAt = 'parts' | 'skillList' | 'turns' | 'trials' | 'source' | 'voided' | 'files' | 'changes' | 'timeline' | 'questions' | 'rules' | 'calls' | 'preview' | 'group';
/** 看的一步要点“看完了”才打勾：指着该看的地方，说一句看什么。按 Esc 也算看完。 */
export interface SessionBubble {
  readonly at: SessionLookAt;
  readonly title: string; readonly lines: readonly string[];
  /** 还不能点“看完了”：turned 是先前后翻过一次，both 是两种设置都试过。这时气泡先写 first 那句，没有“看完了”。 */
  readonly needs?: 'turned' | 'both'; readonly first?: string;
  /** needs 是 turned 时，翻一下还不够：要翻到没有这一行的那次（第七关任务 2 找“Skill 正文”从哪一次进来）。 */
  readonly without?: 'skillBody';
  /** 气泡叫他点页面上的哪个按钮：点了就算看完，气泡自己收掉，不压着点出来的东西。页面在那个按钮上写 data-look-done="……"。 */
  readonly until?: 'tests';
}

export interface SessionGuideStep {
  readonly id: string;
  /** 一步只写一个动作。 */
  readonly text: string; readonly hint: string;
  /** 想多了解一点：折起来的一段。 */
  readonly more?: readonly [summary: string, text: string];
  /** 步骤上的“去……”按钮：打开哪一页。 */
  readonly go?: SessionPage;
  /** 接线的一步：效果接出来就打勾，用的是哪一张卡不管（./wiring-help.ts）。 */
  readonly connect?: SessionConnect;
  /**
   * 先照现在的样子跑一次：不核对，她做成什么样都算做到（见 trialCounts），不给跳过，记下来留给后面对照。
   * key 是记在谁名下；letter 是这次“示例文字”填的那封，不写就是后端这一轮给的；topic 是要在哪个主题的会话上跑（第五关的 A），不写哪个都行。
   * only 写了 overflow 的，只认因为超出窗口停下的那次，正常跑完不算（第六关任务 2：要先看见放不下）。
   */
  readonly trial?: { readonly key: string; readonly letter?: string; readonly topic?: string; readonly only?: 'overflow' };
  /**
   * 看的一步，看过才打勾。同时写了 done 的，看过、done 也成立才打勾（第十一关“那组全对”）。
   * 怎样算看过：写了 bubble 的，点气泡上的“看完了”；要看的是一个窗口的（对照、意见簿、回放、判定、开场、写死检查），打开过，关上才算；
   * 写了 tries 的，写着的几件都预演过，同时写了 done 的 done 也要成立；“一键试那一组”，点过就算。
   */
  readonly look?: SessionSight;
  readonly bubble?: SessionBubble;
  /** 要看的在那一页底下，一屏看不到：轮到这一步、翻到那一页，自己滚到这一块（页面上写着 data-look 的）。 */
  readonly show?: SessionLookAt;
  /** 预演要试的几件，写法见 previewKey。 */
  readonly tries?: readonly string[];
  /** 卡住了：这一步最常见的毛病。 */
  readonly trouble?: string;
  /** 卡住了要照记录写的步骤：算得出来就换掉 trouble。 */
  troubleNow?(now: SessionGuideNow): string | null;
  /** 这一步“示例文字”填哪一封。不写就是后端这一轮给的那封。 */
  readonly letter?: string;
  /** 这一步做到以后，引导接着写的一句：一定成立的事。 */
  readonly said?: string;
  /** 做到以后要照记录写的那句（第九关）：算得出来就换掉 said。 */
  saidNow?(now: SessionGuideNow): string | null;
  /** 演示里“帮我做这一步”做什么。不写就照步骤推断，推断不出来的步骤没有这个按钮。 */
  readonly help?: SessionHelp;
  /** 提示要照记录写的步骤：算得出来就换掉 hint，算不出来还用 hint。 */
  hintNow?(now: SessionGuideNow): string | null;
  /** 怎样算做到。不写的步骤只写字，任务的条件到了一起打勾。 */
  done?(now: SessionGuideNow): boolean;
}
/** 之前那次的记录找不到了，“对照”左栏写的话。先跑的那次不给跳过，找不到只会是会话删了，或者是以前跳过的旧进度。 */
export const RECORD_GONE = '那次的记录没有了';
/** 步骤上“对照”按钮弹出的两次运行，并排放发给模型的消息（细案第三节第 4 条）。 */
export interface SessionCompare {
  /** 两栏的栏头，例如“导入那次”“这次”。 */
  readonly before: string; readonly after: string;
  /** 之前那次的记录没有了（会话删了），左栏写的话。不写就是 RECORD_GONE。 */
  readonly missing?: string;
  /** 之前那次不是一次运行，是页面给的一个窗口（第十关任务 4 的冲突回放）：左栏放它。 */
  readonly beforeView?: SessionSight;
  /** 不用通用的那个窗口，用页面给的这一个（见 page.ts 的 compareWindows）。hands 是第十关任务 1 的“她手里的东西”。 */
  readonly window?: 'hands';
  /** 对照两份手册时，先对齐这次派活的来信，再对齐各自读的手册。 */
  readonly align?: 'skill-task';
  runs(now: SessionGuideNow): { readonly before: SessionRunRef | null; readonly after: SessionRunRef | null };
}
export interface SessionGuideTask {
  readonly title: string;
  /** 收尾盖的章。 */
  readonly stamp: string;
  /** 任务开头的话，换行就是分段；有先跑一次的任务，跑过以后换成 after。 */
  readonly teach: string; readonly after?: string;
  /** 先跑的那次跑完，引导先说一句一定成立的事：这次递给她的消息里有什么、没有什么。 */
  readonly seen?: string;
  /** 先跑的那次跑完要照记录写的那句（第九关）：算得出来就换掉 seen。 */
  seenNow?(now: SessionGuideNow): string | null;
  /** 这是一关开头的导入：先听听她怎么做。不核对、不算分，也不给跳过。只能放在第一个。 */
  readonly intro?: true;
  readonly compare?: SessionCompare;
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
  readonly tasks: readonly SessionGuideTask[];
  /** 引导顶上的问题清单。任务从 1 数，导入也算一个。 */
  readonly problems?: readonly GuideProblem[];
  /** 最后一个任务收尾那一步按钮上的字。不写是“收好信”（第十关没有来信，是“收工”）。 */
  readonly finish?: string;
  /** 前面任务做好的东西后来缺了，就在当前任务前面插这些步。 */
  readonly repairs: readonly (SessionGuideStep & { /** 从第几个任务起才算缺，到第几个任务为止。 */ readonly from: number; readonly until?: number; needed(now: SessionGuideNow): boolean })[];
}

/** 这个会话把这一轮做过没有。 */
export const practisedIn = (now: SessionGuideNow, round: number, archive: SessionArchive | null): boolean => !!archive && roundPractised(now.definition, round, archive, now.archives);
/** 接线的一步做到没有：效果接出来了；或者规则认不出这种接法，可是照现在这样接，真的跑出过效果。 */
export function wiredWell(now: Pick<SessionGuideNow, 'solution' | 'archives'>, connect: SessionConnect): boolean {
  if (connected(now.solution, connect)) return true;
  if (!now.solution || connect === 'loop') return false;
  const proven = new Set<WiringStep>([...provenSteps(now.solution, now.archives), ...provenContextSteps(now.solution, now.archives)]);
  return (typeof connect === 'string' ? [connect] : connect).every(step => proven.has(step) || connected(now.solution, step));
}
/** 前一关接好、带进来的几步，现在断了。带进来时规则就认不出的不算断：那种接法在前一关真的跑通过。 */
export function carriedBroken(now: Pick<SessionGuideNow, 'solution' | 'archives' | 'carried'>, connect: SessionConnect): boolean {
  return !wiredWell(now, connect) && (!now.carried || (typeof connect === 'string' ? [connect] : connect).every(step => now.carried!.includes(step)));
}
/** 每个主题都有一个会话把这一轮做过（第五关要 A、B 都做过）。 */
export function practisedByAll(now: SessionGuideNow, round: number): boolean {
  return now.definition.topics.every(topic => now.archives.some(archive => archive.session.topic === topic.id && practisedIn(now, round, archive)));
}
/** 这个主题的会话。同一个主题有好几个，挑做得最远的那个。 */
export function sessionOfTopic(now: Pick<SessionGuideNow, 'archives'>, topic: string): SessionArchive | null {
  return now.archives.filter(archive => archive.session.topic === topic).sort((a, b) => b.reports.length - a.reports.length)[0] ?? null;
}
/** 判断模块的步骤要看的：画布上收着的模块，和这个任务里记下的几样。 */
export const moduleSight = ({ groups = [], looked }: Pick<SessionGuideNow, 'groups' | 'looked'>): ModuleSight => ({ groups, marks: looked });
/**
 * “收成模块”“进到模块里”两种步骤：去接线页做，替做什么，怎样算做到。id、文字和提示各关自己写，例如
 * { id: 'collect', text: '把回信以后的几样收成一个模块', hint: '……', ...moduleStep({ does: 'collect', module: 'answer' }) }。
 */
export const moduleStep = (help: ModuleHelp): Pick<SessionGuideStep, 'go' | 'help' | 'done'> => ({ go: 'kernel', help, done: now => moduleDone(help, moduleSight(now)) });
/** 记在这个名下的一次跑过了。 */
export const tried = (now: Pick<SessionGuideNow, 'trials'>, key: string): boolean => key in now.trials;
/** 记在这个名下跑的那次在哪个会话里。没跑过、会话删了都是 null。 */
export function trialRun(now: Pick<SessionGuideNow, 'trials' | 'archives'>, key: string): SessionRunRef | null {
  const trial = now.trials[key];
  if (!trial) return null;
  const archive = now.archives.find(item => item.reports.some(report => report.runId === trial.runId));
  return archive ? { agentSessionId: archive.session.agentSessionId, runId: trial.runId } : null;
}
/** 最近一次符合条件、正常跑完的运行。 */
export function lastRun(now: Pick<SessionGuideNow, 'archives'>, test: (archive: SessionArchive, runId: string) => boolean): SessionRunRef | null {
  const found = now.archives.flatMap(archive => archive.reports.filter(report => report.status === 'completed' && test(archive, report.runId)).map(report => ({ ref: { agentSessionId: archive.session.agentSessionId, runId: report.runId }, at: report.createdAt })));
  return found.sort((a, b) => a.at.localeCompare(b.at)).at(-1)?.ref ?? null;
}
/** 用这封信跑过的运行：输入原样用掉了。 */
export const usedLetter = (archive: SessionArchive, runId: string, text: string): boolean => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text.trim());

/** 预演的一件记成什么：第九关是“edit_file src/dispatch.py”，第十关起前面写帮手的名字，没人在旁边的写在最后。 */
export const previewKey = (tool: string, path: string, helper?: { readonly name: string; readonly unattended?: boolean }): string => `${helper ? `${helper.name}：` : ''}${tool} ${path}${helper?.unattended ? '，没人在旁边' : ''}`;

/**
 * 这个任务的条件到了没有。页面判断的任务看自己的条件；其余看后端这一轮的判定，主题都要做过。
 * 条件到了还不算做完：要看的几步看过了，才出完成页，见 sessionGuideView。
 */
export function taskComplete(task: SessionGuideTask, now: SessionGuideNow): boolean {
  return task.complete ? task.complete(now) : now.round > task.round || practisedByAll(now, task.round);
}
/** 这一轮对应的第一个任务，从 1 数，导入也算。旧进度照认：方案做到第几轮，就从那一轮的任务开始。 */
export function firstTaskOfRound(level: SessionGuidedLevel, round: number): number {
  const index = level.tasks.findIndex(task => task.round >= round);
  return index < 0 ? level.tasks.length : index + 1;
}
/** 任务在页面上叫什么：有导入的关，第一个叫“导入”，后面的从任务 1 数起。和画布关一样。 */
export function sessionTaskName(level: SessionGuidedLevel, number: number): string {
  return level.tasks[0]?.intro ? number === 1 ? '导入' : `任务 ${number - 1}` : `任务 ${number}`;
}
/** 页面上数的任务个数，导入不算。 */
export const sessionTaskCount = (level: SessionGuidedLevel): number => level.tasks.length - (level.tasks[0]?.intro ? 1 : 0);

export interface SessionGuideProgress {
  /** 第几个任务，从 1 数，导入也算。 */
  readonly task: number;
  readonly looked: readonly SessionSeen[];
  /** 这个任务里预演过的几件、亲手跑过测试的项目版本。 */
  readonly tried?: readonly string[];
  /** 这个任务做完过了。做完就记下来：以后再动一根线、切到别的会话，都不退回。 */
  readonly did?: true;
  readonly finished: boolean;
}
const SIGHTS: readonly string[] = ['kernel', 'skills', 'memory', 'project', 'permissions', 'helpers', 'sessions', 'delivery', 'context', 'browse', 'requests', 'inputs', 'history', 'compare', 'changes', 'preview', 'books', 'timeline', 'replay', 'questions', 'opening', 'verdict', 'group', 'overfit', 'rules', 'switched'];
/** 读草稿里的进度（fieldValues.sessionGuide，会话关的草稿没有 teachingState）。没有、坏了或者落在方案轮次前面，都从这一轮的任务开始。先跑的那几次另记在 fieldValues.trials。 */
export function sessionGuideProgress(state: JsonObject, level: SessionGuidedLevel, round: number): SessionGuideProgress {
  const value = state.sessionGuide as JsonValue | undefined, floor = firstTaskOfRound(level, round);
  const fresh: SessionGuideProgress = { task: floor, looked: [], finished: false };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const task = Number.isInteger(value.task) ? Math.min(Math.max(Number(value.task), floor), level.tasks.length) : floor;
  if (task !== value.task) return { ...fresh, task };
  const looked = Array.isArray(value.looked) ? value.looked.filter((item): item is SessionSeen => typeof item === 'string' && (SIGHTS.includes(item) || isModuleMark(item))) : [];
  const tried = Array.isArray(value.tried) ? value.tried.filter((item): item is string => typeof item === 'string') : [];
  return { task, looked, ...tried.length ? { tried } : {}, ...value.did === true ? { did: true as const } : {}, finished: value.finished === true };
}
export const withSessionGuide = (state: JsonObject, guide: SessionGuideProgress): JsonObject => ({ ...state, sessionGuide: { task: guide.task, looked: [...guide.looked], ...guide.tried?.length ? { tried: [...guide.tried] } : {}, ...guide.did ? { did: true } : {}, finished: guide.finished } });
/** 方案已经放上了第几轮的新组件（fieldValues.sessionAdvanced）。没记过的旧草稿：做到第几轮就算放到第几轮，第一轮算还没放。 */
export const advancedRound = (fields: JsonObject, round: number): number => typeof fields.sessionAdvanced === 'number' ? fields.sessionAdvanced : round > 1 ? round : 0;
/** 引擎叫停的几种：次数用完了、写到一半到上限了、放不下了。她一直在做，只是没做完，也是她的样子。 */
const RAN_OUT: readonly string[] = ['CONTEXT_WINDOW_EXCEEDED', 'CONTEXT_LIMIT', 'MODEL_CALL_LIMIT', 'TOOL_CALL_LIMIT', 'TOOL_REQUEST_LIMIT', 'MODEL_OUTPUT_LENGTH', 'DURATION_LIMIT'];
/**
 * 先跑的那次算不算跑过。不给跳过，就不能把人卡死：她做成什么样都算，没做完被叫停的也算。
 * 连不上、跑到一半断了、自己点了停止、线接错了跑不下去的不算，再跑一次（trialMissed 说）。only 见 SessionGuideStep.trial。
 */
export function trialCounts(report: Pick<SessionArchive['reports'][number], 'status' | 'diagnostics'>, only?: 'overflow'): boolean {
  const stopped = (codes: readonly string[]) => report.diagnostics.some(item => codes.includes(item.code));
  return only ? stopped(['CONTEXT_WINDOW_EXCEEDED']) : report.status === 'completed' || stopped(RAN_OUT);
}
/** 用这一步的信、在这一步要的会话上跑的。 */
export const trialRuns = (archives: readonly SessionArchive[], trial: NonNullable<SessionGuideStep['trial']>) => archives
  .filter(archive => !trial.topic || archive.session.topic === trial.topic)
  .flatMap(archive => archive.reports.filter(report => !trial.letter || usedLetter(archive, report.runId, trial.letter)))
  .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
/** 这个会话里还留着这一步的那句话，没被读走。 */
const letterKept = (archive: SessionArchive, trial: NonNullable<SessionGuideStep['trial']>) => (!trial.topic || archive.session.topic === trial.topic) && archive.inputs.some(input => input.kind === 'initial' && ['pending', 'paused'].includes(input.state) && (!trial.letter || input.text.trim() === trial.letter.trim()));
/** 正在跑的那次正是这一步要的。刚点了、那句话还没读走的也算。 */
function trialRunning(trial: NonNullable<SessionGuideStep['trial']>, { running, archives }: SessionGuideNow): boolean {
  const archive = running && archives.find(item => item.session.agentSessionId === running.agentSessionId);
  if (!archive || trial.topic && archive.session.topic !== trial.topic) return false;
  return !trial.letter || usedLetter(archive, running.runId, trial.letter) || !archive.inputs.some(input => input.consumedByRunId === running.runId) && letterKept(archive, trial);
}
/** 先跑的那一步还没记下，最近一次又没跑成：换掉提示，说清那次不算，怎么再来一次。已经在重跑了就不说，等这次的结果。 */
function trialMissed(step: SessionGuideStep, now: SessionGuideNow): string | null {
  const { trial } = step; if (!trial || trial.only || tried(now, trial.key) || trialRunning(trial, now)) return null;
  // 还没叫到她就断了的，那句话没用掉，留在输入框上面：不用重新填，更不用新建会话。
  const kept = now.archives.filter(archive => letterKept(archive, trial)).flatMap(archive => archive.reports.at(-1) ?? []);
  const last = [...trialRuns(now.archives, trial), ...kept].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
  if (!last || trialCounts(last)) return null;
  return `刚才那次没跑成，不算。${kept.includes(last) ? '那句话还留着，点“开始运行”再跑一次。' : opensNew(step.help) ? '再新建一个会话，用示例文字跑一次。' : '再用示例文字跑一次。'}`;
}
/**
 * 这个任务的新组件现在该放上了：任务有新组件、还没放，而且开头要先照旧跑的那一次已经跑过。
 * 先跑的那次要用上一个任务接好的方案：半接好的新组件放上去，方案就跑不起来了。
 */
export function advanceDue(task: Pick<SessionGuideTask, 'opens' | 'round' | 'steps'>, fields: JsonObject, round: number, trials: Readonly<Record<string, Trial>>): boolean {
  return task.opens.length > 0 && task.round <= round && advancedRound(fields, round) < task.round && task.steps.every(step => !step.trial || step.trial.key in trials);
}
/**
 * 组件箱和“工具定义”给到第几轮的。做到第几轮，就给到第几轮；这一轮的新组件还没放上来，先给到前一轮：
 * 开头要先照旧跑一次的，等那次跑完；导入是“先照现在的样子”，等进了任务 1 才给。
 * 没有新组件的任务也要往前走：第七关起，那几个任务是在“工具定义”里加工具。
 */
export function shelfRoundOf(level: Pick<SessionGuidedLevel, 'tasks'> | undefined, at: number, fields: JsonObject, round: number): number {
  const advanced = advancedRound(fields, round), now = level?.tasks[at - 1];
  const waiting = now?.intro ? now : level?.tasks.find(task => task.opens.length > 0 && task.round <= round && advanced < task.round);
  return waiting ? Math.min(round, waiting.round - 1) : round;
}
/**
 * “示例文字”这时该填哪一封：正做着的这一步认哪封就填哪封，这一步不用信就填前面那步的。这个任务到现在都没说是 null，照后端这一轮给的填。
 * 填的和认的不是同一封，照着跑完也不打勾（第七关导入、第八关交付都碰到过）。
 */
export function sampleLetter(view: Pick<SessionGuideView, 'steps' | 'at'>): string | null {
  return view.steps.slice(0, view.at < 0 ? undefined : view.at + 1).map(({ step }) => letterOf(step)).findLast(letter => letter !== undefined) ?? null;
}
const letterOf = (step: SessionGuideStep): string | undefined => step.trial?.letter ?? step.letter ?? (step.help?.does === 'run' || step.help?.does === 'stop' ? step.help.letter : undefined);
/** 演示里，框里已经替他填好了示例文字、还没跑。topic 是选中的那个会话的主题，button 是框底下要点的那个按钮。 */
export interface FilledBox { readonly topic: string; readonly button: string }
/**
 * 字已经在框里了，就不再叫他点“示例文字”（第八轮走查）：把叫他点的那半句去掉，另外说一句直接点哪个按钮。
 * 只管要用这段字的步骤，而且要在这一步要的那个会话上。别的步骤原样返回，filled 是 null。
 */
export function withFilledBox(step: SessionGuideStep, hint: string, box: FilledBox | null | undefined): { readonly text: string; readonly hint: string; readonly filled: string | null } {
  const help = step.help?.does === 'calls' ? step.help.then : step.help, topic = help?.does === 'practice' ? practiceTopic(help.setId, help.half) : step.trial?.topic ?? (help && 'topic' in help ? help.topic : undefined);
  const uses = !!step.trial || !!help && ['run', 'save', 'stop', 'practice'].includes(help.does);
  if (!box || !uses || topic !== undefined && topic !== box.topic) return { text: step.text, hint, filled: null };
  return { text: step.text.replace('点“示例文字”，', ''), hint: hint.replace(/[^。]*点“示例文字”[^。]*。|可以用示例文字。/g, ''), filled: `字已经填好了，直接点“${box.button}”。` };
}
/** 替做要新开一个会话的：步骤上写着“新建一个会话，用示例文字跑一次”。 */
const opensNew = (help: SessionHelp | undefined): boolean => !!help && ('fresh' in help && !!help.fresh || help.does === 'calls' && opensNew(help.then));
/** 这时填的示例，是要在新会话里跑的那封：跑过的会话里先不填，等新的建好再填。前面还没说到信的，看后面头一封。 */
export function sampleForNew(view: Pick<SessionGuideView, 'steps' | 'at'>): boolean {
  const steps = view.steps.map(({ step }) => step), at = view.at < 0 ? steps.length : view.at + 1, wrote = (step: SessionGuideStep) => letterOf(step) !== undefined;
  return opensNew((steps.slice(0, at).findLast(wrote) ?? steps.slice(at).find(wrote))?.help);
}
/** 换到下一个任务：看过的、预演过的、做完了的都清掉。 */
export const nextSessionTask = (guide: SessionGuideProgress): SessionGuideProgress => ({ task: guide.task + 1, looked: [], finished: false });

export interface SessionGuideView {
  readonly task: SessionGuideTask;
  /** 第几个任务（从 1 数，导入也算），页面上叫什么，一共几个（导入不算）。 */
  readonly number: number; readonly name: string; readonly total: number;
  /** 现在该显示的开头的话，和先跑那次以后的那句。 */
  readonly teach: string; readonly seen: string | null;
  /** hint 是这一步现在该显示的提示：照记录算出来的优先。 */
  readonly steps: readonly { readonly step: SessionGuideStep; readonly done: boolean; readonly hint: string; readonly said: string | null; readonly trouble: string | null }[];
  /** 现在该做哪一步。都做完是 -1。 */
  readonly at: number;
  /** 这个任务做完了：条件到了，每一步也都打了勾。收尾、盖章、“下一个任务”。 */
  readonly complete: boolean;
  /** 问题清单上现在有的几条。 */
  readonly problems: readonly ProblemState[];
}
/** 算出引导现在的样子。 */
export function sessionGuideView(level: SessionGuidedLevel, progress: SessionGuideProgress, now: SessionGuideNow): SessionGuideView {
  const number = Math.min(Math.max(progress.task, 1), level.tasks.length), task = level.tasks[number - 1]!;
  // 做完过的不退回：勾都留着。没做完过的，条件到了只带上接线那几步（接法和规则认的不一样，可真的跑出了效果）和只写字的几步；要看的还得看。
  const did = progress.did === true, result = did || taskComplete(task, now);
  // 要进的模块被他删光了、没了：没有门可进，这一步不拦着他。
  const sight = moduleSight(now), helps = task.steps.map(step => moduleHelp(step.help)), gone = (help: ModuleHelp | undefined) => !!help && moduleGone(help, helps, sight);
  // “收成模块”只看现在收着没有：做完了又撤销，也要再收一次才能进下一个任务，不然后面叫他进一个没有的模块。
  const undone = (step: SessionGuideStep) => { const help = moduleHelp(step.help); return help?.does === 'collect' && !moduleDone(help, sight); };
  const tick = (step: SessionGuideStep) => !undone(step) && (did || !!step.trial && tried(now, step.trial.key)
    || (step.tries ? step.tries.every(item => now.tried?.includes(item)) && (step.done?.(now) ?? true) : step.look ? now.looked.includes(step.look) && (step.done?.(now) ?? true)
      : step.connect ? result || wiredWell(now, step.connect) : step.done ? step.done(now) : !step.trial && result)
    || gone(moduleHelp(step.help)));
  const complete = result && task.steps.every(tick);
  // 条件还没到时，前面任务做好的东西缺了，就先补上。
  const repair = result ? undefined : level.repairs.find(step => number >= step.from && number <= (step.until ?? Infinity) && step.needed(now));
  const hint = (step: SessionGuideStep) => trialMissed(step, now) ?? step.hintNow?.(now) ?? step.hint;
  const item = (step: SessionGuideStep, done: boolean) => ({ step, done, hint: hint(step), said: !done ? null : step.saidNow?.(now) ?? step.said ?? null, trouble: step.troubleNow?.(now) ?? step.trouble ?? null });
  const steps = [...(repair ? [item(repair, false)] : []), ...task.steps.map(step => item(step, tick(step)))];
  const trial = task.steps.find(step => step.trial)?.trial, ran = trial ? now.trials[trial.key] : undefined;
  // 先跑的那次说的是接好以前的事：后面重新跑好了，这句就收起来。写了主题的看那个主题的会话照这一轮跑成没有，没写的看后面再跑的那一步打勾没有。
  const again = task.steps.slice(task.steps.findIndex(step => step.trial) + 1).find(step => step.help?.does === 'run');
  const outdated = trial?.topic ? practisedIn(now, task.round, sessionOfTopic(now, trial.topic)) : !!trial && !!again && tick(again);
  const at = steps.findIndex(item => !item.done), ticked = new Set(steps.filter(item => item.done).map(item => item.step.id));
  return {
    task, number, name: sessionTaskName(level, number), total: sessionTaskCount(level),
    teach: ran && task.after ? task.after : task.teach, seen: ran && !outdated ? task.seenNow?.(now) ?? task.seen ?? null : null,
    steps, at, complete,
    problems: problemStates(level.problems ?? [], { task: number, done: complete, ticked }),
  };
}
