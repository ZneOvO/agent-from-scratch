// 画布关卡的任务和步骤：一关分几个任务，每个任务加一样新东西。这里只有规则，不画界面，不发请求。
// 第一、二关已经用上，第三、四关照着做。怎么设计的见 docs/plans/browser-only/level-01-redesign-spec.md 和 levels-02-04-redesign-spec.md。
import type { CanvasGraph, CanvasModule, ExecutionEvidence, JsonObject, JsonValue } from '@agent-learning/contracts';
import { canvasStarts, isDataOnlyKind } from '../../../../../packages/capabilities/src';
import type { GuestLetter } from '../../../../../packages/levels/src/canvas-tasks';
import type { Greeting } from '../../credentials/greeting';
import type { ReactionKey } from '../../story';
import type { FailureCard, TroubleKind } from './trouble';
import { CONTROLS_TAUGHT } from '../../editor/sharedcanvas/visual-model';
import { problemStates } from '../guide/problems';
import type { GuideProblem, ProblemState } from '../guide/problems';
import { moduleDone, moduleGone, moduleHelp } from '../guide/module-steps';
import type { ModuleHelp, ModuleSight } from '../guide/module-steps';

/** 页面现在的样子。步骤做没做到全看它，不记“做过没有”。 */
export interface GuideSituation {
  readonly graph: CanvasGraph;
  /** 画布上的 LLM Call 都连上模型了。要先打招呼的那个任务里，还得收到了回复才算（见 GuidedLevel.greet）。 */
  readonly connected: boolean;
  /** 打招呼收到的回复。只有第一关任务 1 有。 */
  readonly greeting?: Greeting | null;
  /** 选好员工了。 */
  readonly hired: boolean;
  /** 现在开着哪种组件的详情。没开是 null。 */
  readonly inspected: string | null;
  /** 这个任务的运行核对通过了。不用运行的任务一直是 false。 */
  readonly passed: boolean;
  /** 收好信了。 */
  readonly finished: boolean;
  /** 第一个系统提示里写的字。没有系统提示是空的。 */
  readonly system: string;
  /** 员工现在叫什么。 */
  readonly staff: string;
  /** 聊天记录里有几条消息。 */
  readonly history: number;
  /** 先照现在的样子跑过的那几封信。见 ../guide/trials.ts。 */
  readonly tried: readonly string[];
  /** 工具定义填好、确认过了。第三关起才有。 */
  readonly tool: boolean;
  /** 画布上收着的模块。 */
  readonly groups: readonly CanvasModule[];
  /** 这个任务里看完的几处，见 GuideStep.look。没有就是一处都没看过。 */
  readonly seen?: readonly string[];
  /** 这个任务最近那次运行的记录：模型每次收到什么、回了什么，工具取回了什么。还没运行、或者记录没读到，是 null。 */
  readonly record?: ExecutionEvidence | null;
  /** 运行设置里现在的模型调用次数。 */
  readonly maxModelCalls?: number | undefined;
  /** “本轮用户消息”里现在装着的那封信。换没换信看它。 */
  readonly letter?: string;
}
/**
 * 步骤上的按钮。做什么由页面决定。remember 把前面任务的问答放回聊天记录；
 * letter 换成这一步要跑的那封信。
 * 没有“替他填”：要写进组件的字，都由学习者自己打开设置写（见 GuideStep.tip）。
 */
export type GuideAction = 'ring' | 'finish' | 'remember' | 'letter';
/** 演示里“帮我做这一步”做什么。走的是学习者自己动手时的同一条路，一次只做一步。 */
export type GuideHelp =
  /** 放上画布上还没有的那几种组件。同一种写两遍，就要有两张。 */
  | { readonly does: 'add'; readonly kinds: readonly string[] }
  /** 接上这一根线。输入端口上原来接着别的，就换掉。 */
  | { readonly does: 'wire'; readonly wire: GuideWire }
  /** 打开这种组件的详情。 */
  | { readonly does: 'open'; readonly kind: string; readonly tab: 'configuration' | 'latest'; /** 本轮详情里切到第几次。 */ readonly turn?: number }
  /** 删掉接在这个输入端口上的线。 */
  | { readonly does: 'unwire'; readonly port: GuidePort }
  /** 把这段字接在这种组件原来的字后面，已经有了就不再写。`{员工}` 换成员工的名字。
   * strip 是写之前先从原来的字里去掉不要的那几句，别的一个字不动。不写就什么也不去掉。 */
  | { readonly does: 'write'; readonly kind: string; readonly text: string; strip?(old: string): string }
  /** 填好工具定义的参考写法，再点“确认工具定义”。 */
  | { readonly does: 'tool' }
  /** 在 LLM Call 的“需要模型支持”里勾上这一项。 */
  | { readonly does: 'capability'; readonly capability: string }
  /** 收成模块；双击进到模块里（见 ../guide/module-steps.ts）。写步骤时用 moduleStep，help 和 done 一起有。 */
  | ModuleHelp
  /** 执行线：按顺序接上这一串里第一根还没接的线。一次只接一根。 */
  | { readonly does: 'chain'; readonly wires: readonly GuideWire[] }
  /** 按“保存并连接”；选第一位员工；按“运行”；收好信；放回聊天记录；打开运行结果。 */
  | { readonly does: 'connect' | 'hire' | 'run' | 'finish' | 'remember' | 'results' };
export interface GuideStep {
  readonly id: string;
  /** 当前一段要解决的问题。写在该段第一步上，随步骤切换说明、图和组件箱，任务进度仍沿用原来的编号。 */
  readonly section?: Pick<GuideTask, 'title' | 'teach' | 'opens' | 'fresh' | 'figure'>;
  /** 一步只写一个动作。 */
  readonly text: string; readonly hint: string;
  /** 演示已预填连接，步骤标题也应对应学员实际要做的动作。 */
  readonly demoText?: string;
  /** 演示里换成这句提示。正式模式里说花钱的话，演示里不成立。 */
  readonly demoHint?: string;
  /** 引导缩成顶条时放得下的短句。提示超过 STRIP_HINT 个字才要写。 */
  readonly brief?: string;
  /** 正式模式里要自己填写的各栏，一栏一条。不单独打勾。 */
  readonly parts?: readonly string[];
  /** 折叠着的补充：标题和内容。 */
  readonly more?: readonly [summary: string, text: string];
  /** 走到这一步时，步骤上面先讲的一段。讲这一步为什么要做，比提示长。 */
  readonly lead?: string;
  readonly action?: { readonly label: string; readonly does: GuideAction };
  /** 做这一步之前先讲的一个新概念，屏幕中间一张卡片。第一次走到这里自动出，之后从这一步旁边能再打开。 */
  readonly card?: GuideCard;
  /** 这一步头一回用到的组件：轮到这一步，先介绍它。写做事的那一种（见 ../guide/component-intros.ts 的 introPage）。 */
  readonly meet?: readonly string[];
  /** 要学习者看一眼的地方：走到这一步、那块东西露出来了，就贴着它出气泡，点“看完了”才记下 id。done 用 saw(id) 判断。 */
  readonly look?: GuideLook;
  /** 设置里要填的那一栏，打开了就贴着它提醒一句。填好了自己收起来，不算步骤做没做到。 */
  readonly tip?: GuideTip;
  /** 走到这一步，顺便提一句画布上的一个按钮。不算步骤，不点也能往下走；这个浏览器里只提一回，以前点过那个按钮的不提。 */
  readonly aside?: GuideAside;
  /** 一步里要接好几根线时，写接了几根。放在提示和 brief 的最前面，接一根变一次。 */
  tally?(now: GuideSituation): string;
  /** 只是看一眼的一步，不看也行（第一关最后一封信）。先照现在的样子跑一次的，不给跳过。 */
  readonly skip?: { readonly label: string; readonly does: GuideAction };
  /** 画布上哪两个端口该接起来，做这一步时会发亮。 */
  readonly wire?: GuideWire;
  /**
   * 先照现在的样子跑一次：这次运行不核对，跑出什么都算做到，记下来留给后面对照。
   * key 是记在哪封信名下；letter 是要跑的那封信，不写就是任务自己的信。
   */
  readonly trial?: { readonly key: string; readonly letter?: GuestLetter };
  /** 这一步做到以后，写在它下面的一段：从这次运行的记录里摘的话。摘不到就返回 null，什么也不写。 */
  note?(now: GuideSituation): GuideNote | null;
  readonly help: GuideHelp;
  done(now: GuideSituation): boolean;
}
/** 讲概念的卡片有哪几张。 */
export type GuideCard = 'json' | 'wires';
export interface GuideLook {
  readonly id: string;
  /** 在工作台里指着谁：CSS 选择器。给一串就按顺序找，先找到谁就指着谁。 */
  readonly at: string | readonly string[];
  readonly title: string; readonly lines: readonly string[];
  /** 要先切到“本轮详情”的第几次。没切过去时，气泡先指着那个按钮。 */
  readonly turn?: number;
  /** 要看的在运行结果里，学习者却自己去开了这种组件的“本轮详情”：在那里看也算。 */
  readonly also?: string;
  /** 要先点开才看得到的那个按钮（选择器）。演示里“帮我做这一步”先替他点开，再按一下才算看完。 */
  readonly unfold?: string;
  /** 这次没有要看的东西时，气泡换成这一段，照样能往下走。有就返回 null。 */
  nothing?(record: ExecutionEvidence | null): { readonly title: string; readonly lines: readonly string[] } | null;
}
export interface GuideTip {
  readonly at: string;
  readonly title: string; readonly lines: readonly string[];
  /** 可以照抄的一句，旁边放“复制”。`{员工}` 换成员工的名字。 */
  readonly copy?: string;
  /** 这一栏已经填好了。 */
  filled(element: Element, staff: string): boolean;
}
export interface GuideAside {
  /** 点过那个按钮，就记在这个名下（../../ui/coach-tour.ts）。提过没有另记一笔。 */
  readonly id: string;
  /** 在工作台里指着哪个按钮：CSS 选择器。 */
  readonly at: string;
  readonly title: string; readonly lines: readonly string[];
}
/** “本轮详情”那一页里的东西。配置页也留在页面上，只是藏着，所以要写清是哪一页。 */
export const LATEST = '.detail-body:not([hidden]) ';
/** 发给模型的消息；模型的回复里提出工具请求的那一条，连上面的“模型”两个字一起，只圈请求那一行会压着它。 */
export const SENT = `${LATEST}.detail-messages`, ASKED = `${LATEST}.detail-messages:last-of-type > li:has(.detail-tool-request)`;
/** 顶条上的提示最多几个字，再长两行放不下。 */
export const STRIP_HINT = 42;
/** 引导卡里从运行记录摘出来的一段：原样引的一段话，或者并排的几行，下面接几句讲解。 */
export interface GuideNote {
  readonly quote?: string;
  readonly rows?: readonly { readonly label: string; readonly text: string }[];
  readonly lines: readonly string[];
}
/** makeRoom：左边放不下，就把那个组件和它右边的一起往右挪，腾出位置。 */
export type GuidePlacement = 'center' | { readonly beside: string; readonly side: 'left' | 'right' | 'above' | 'below'; readonly makeRoom?: boolean };
/** cut 是这一步要删的线，不是要接的。 */
export interface GuideWire { readonly from: GuidePort; readonly to: GuidePort; readonly cut?: boolean }
export interface GuidePort {
  readonly kind: string;
  readonly port: string;
  /** 同一种摆了好几张（两张“更新本轮上下文”）：说的是收着这个输出的那一张；还没有哪张收着，就是第一张空着的。不写就是哪张都行。 */
  readonly takes?: { readonly kind: string; readonly port: string };
  /** 画布上的哪一张。写步骤时不填，stepWire 照 takes 找出来填上，好只亮那一张。 */
  readonly nodeId?: string;
}
/** 说的是画布上哪一张。 */
export function pickNode(graph: CanvasGraph, { kind, takes }: GuidePort): string | undefined {
  const all = graph.nodes.filter(node => node.kind === kind);
  if (!takes) return all[0]?.id;
  const feed = (id: string) => graph.edges.find(edge => edge.kind === 'data' && edge.to.nodeId === id)?.from;
  const own = all.find(node => { const from = feed(node.id); return from?.port === takes.port && graph.nodes.find(item => item.id === from.nodeId)?.kind === takes.kind; });
  return (own ?? all.find(node => !feed(node.id)))?.id;
}
/** 引导里的小图：几个格子，中间是箭头。做到哪亮到哪。 */
export type FigurePart = { readonly box: string; readonly on: boolean } | { readonly arrow: '→' | '←' | '↩' | '✕'; readonly on: boolean };
export interface GuideTask {
  readonly title: string;
  /** 做完盖的章，一行最多三四个字。 */
  readonly stamp: readonly string[];
  /** 客人的来信。它是题面，会交给模型。 */
  readonly letter?: GuestLetter;
  /** 先讲的一段。按意思分成几小段，中间用 \n 隔开，页面上段和段之间空开。 */
  readonly teach: string;
  /** 接在 teach 最后的一小段，跟着运行设置里现在的模型调用次数变。 */
  callsNote?(maxModelCalls: number): string;
  readonly learned: string;
  /** 这个任务里组件箱有哪些组件，其中哪些是新来的。 */
  readonly opens: readonly string[]; readonly fresh: readonly string[];
  /** 进这个任务时要介绍的组件，一个一页（访谈记录意见 5）。不写就是 fresh；第一关第一个任务的 LLM Call 不算新来的，也要介绍。
   * 一下来好几样的，这里写空的，拆到用到它的那几步上（GuideStep.meet）。 */
  readonly meet?: readonly string[];
  /** 这个任务怎么算跑通：第几轮练习，或者最后的通关检验。不用运行的任务不写。 */
  readonly run?: number | 'final';
  /** 进下一个任务之前，先把这次的信和回信放进聊天记录。这里是按钮上的字，要写明会进下一个任务。 */
  readonly keep?: string;
  /** 核对没通过时，加在改法最前面的一句。 */
  readonly stuck?: string;
  /** 这是一关开头的导入：先听听她怎么答。不核对、不算分，也不给跳过。只能放在第一个。 */
  readonly intro?: true;
  /** 运行结果里的前后对照：这封信先前跑过的那次放左边，这次放右边。 */
  readonly compare?: TaskCompare;
  figure(now: GuideSituation): readonly FigurePart[];
  readonly steps: readonly GuideStep[];
}
/** 前后对照怎么写。letter 是先前那次记在哪封信名下（见 GuideStep.trial）。 */
export interface TaskCompare {
  readonly letter: string;
  /** 两栏的栏头，例如“加工牌之前”“加工牌之后”。 */
  readonly before: string; readonly after: string;
  /** 先前那次是在哪一关跑的，写那一关的编号。不写就是这一关：第四关任务 1 拿第三关没查资料那次来比。 */
  readonly from?: string;
  /** 先前那次没有记录（从演示带过来的、以前跳过的），左栏写的话。不写就是“导入时没试”。 */
  readonly missing?: string;
  /** 两栏下面照抄资料里的一句，自己对得出哪边说得准。title 是资料名。 */
  readonly source?: { readonly title: string; readonly quote: string };
  /** 这次的回答是空的时候，右栏写的话。 */
  readonly empty?: string;
}
export interface GuidedLevel {
  readonly levelId: string;
  readonly tasks: readonly GuideTask[];
  /** 前面任务做好的东西后来缺了，就在最前面插这些步。 */
  readonly repairs: readonly (GuideStep & { /** 从第几个任务起才算缺，到第几个任务为止。 */ readonly from: number; readonly until?: number; needed(now: GuideSituation): boolean; /** 提示要看画布现在的样子才说得准时，用它换掉 hint；说不出来是 null，照 hint 说。见 seam-hint.ts。 */ said?(now: GuideSituation): string | null })[];
  /** 组件箱底下的一句话。 */
  shelfNote(task: number): string;
  /** 点组件箱加进来的组件放哪：画布中间，或者挨着某种组件。给一串就按顺序试。顺着消息走的方向摆，线不绕弯。 */
  readonly placements: Readonly<Record<string, GuidePlacement | readonly GuidePlacement[]>>;
  /** 员工现在该说哪句。 */
  reaction(now: GuideMood): ReactionKey | null;
  /** 引导顶上的问题清单。任务从 1 数，导入也算一个。 */
  readonly problems?: readonly GuideProblem[];
  /** 这一关自己说的运行失败：按错误代码给卡片，例如“模型调用次数用完了”。maxModelCalls 是运行设置里现在的值。没写的照通用的说。 */
  failures?(task: number, maxModelCalls: number): Readonly<Record<string, FailureCard>>;
  /** 这一关新露出来的数据端口，不在一进关就出现。一条一条按顺序露：从第 from 个任务起，看完 after 这个组件的介绍就露出来。
   * 一直没看，下一个任务也露出来。第一条露出来以前照上一关的样子。 */
  readonly newPorts?: readonly { readonly from: number; readonly after: string }[];
  /** 执行端口在这一关的第几个任务里讲（只有第三关有）：从这个任务起，看过“数据线和执行线”那张卡就露出来。第四关起一进关就在。 */
  readonly controlsFrom?: number;
  /** 做到第几个任务时，“保存并连接”要接着真的打一次招呼，收到回复才算接通（只有第一关有）。别的任务、别的关只保存。 */
  readonly greet?: number;
}
/** 员工说哪句话要看的状态，都来自真实的运行。 */
export interface GuideMood {
  readonly task: number; readonly running: boolean;
  readonly trouble: TroubleKind | null;
  /** 同样的毛病又来了一次。 */
  readonly again: boolean;
  /** 打不通以后重新连过模型，还没再试。 */
  readonly fixed: boolean;
  /** 这个任务的运行通过了。 */
  readonly passed: boolean;
  readonly finished: boolean;
  /** 这个任务的步骤都做到了。不核对的导入看它。 */
  readonly done: boolean;
}

/** 学习者走到哪了。存在这一关的草稿里。 */
export interface GuideProgress { readonly task: number; readonly finished: boolean; /** 这个任务里看完的几处（见 GuideStep.look）。换任务就清掉。 */ readonly seen?: readonly string[]; /** 打招呼收到的回复（见 GuidedLevel.greet）。换任务就清掉。 */ readonly greeting?: Greeting }
export const GUIDE_START: GuideProgress = { task: 1, finished: false };
/** 读草稿里的进度。没有、坏了或者超出范围，都从能接上的地方开始。 */
export function guideProgress(state: JsonObject, tasks: number): GuideProgress {
  const value = state.guide as JsonValue | undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return GUIDE_START;
  const task = Number.isInteger(value.task) ? Math.min(Math.max(Number(value.task), 1), tasks) : 1;
  const seen = Array.isArray(value.seen) ? value.seen.filter((item): item is string => typeof item === 'string') : [];
  const said = value.greeting && typeof value.greeting === 'object' && !Array.isArray(value.greeting) ? value.greeting : {}, { reply, model } = said;
  return { task, finished: value.finished === true, ...(seen.length ? { seen } : {}), ...(typeof reply === 'string' && reply && typeof model === 'string' ? { greeting: { reply, model } } : {}) };
}
export const withGuide = (state: JsonObject, guide: GuideProgress): JsonObject => { const { seen, greeting, ...rest } = guide; return { ...state, guide: { ...rest, ...(seen?.length ? { seen: [...seen] } : {}), ...(greeting ? { greeting: { ...greeting } } : {}) } }; };

export interface GuideView {
  readonly task: GuideTask; readonly number: number;
  /** 只展示眼前这一段，保留全任务下标供接线、核验和补步使用。end 不含在内。 */
  readonly section?: { title: string; number: number; count: number; start: number; end: number };
  /** 先讲的一段，连上跟着运行设置变的那一小段。 */
  readonly teach: string;
  readonly steps: readonly { readonly step: GuideStep; readonly done: boolean; /** 做到以后写在这一步下面的那段。 */ readonly note?: GuideNote | null; /** 这一步的信已经换上了，还没跑：按钮收起来，写“已换好”。 */ readonly swapped?: boolean }[];
  /** 现在摆着的那封来信：换过信就是换上来的那封，没换过是任务自己的信。 */
  readonly letter?: GuestLetter;
  /** 当前这一步是第几个，从 0 数。都做完了是 -1。 */
  readonly at: number;
  readonly figure: readonly FigurePart[];
  /** 问题清单上现在有的几条。 */
  readonly problems: readonly ProblemState[];
}
/** 任务在页面上叫什么：有导入的关，第一个叫“导入”，后面的从任务 1 数起。 */
export function taskName(level: Pick<GuidedLevel, 'tasks'>, number: number): string {
  return level.tasks[0]?.intro ? number === 1 ? '导入' : `任务 ${number - 1}` : `任务 ${number}`;
}
/** 页面上数的任务个数，导入不算。 */
export const taskCount = (level: Pick<GuidedLevel, 'tasks'>): number => level.tasks.length - (level.tasks[0]?.intro ? 1 : 0);
/** 现在做到第几个：“导入”，或者“1/4”。顶上、收起的小标签和完成时都这样数。 */
export function taskPosition(level: Pick<GuidedLevel, 'tasks'>, number: number): string {
  const intro = level.tasks[0]?.intro;
  return intro && number === 1 ? '导入' : `${number - (intro ? 1 : 0)}/${taskCount(level)}`;
}
/** 做完这个任务以后那个按钮上的字。nextLevel 是最后一个任务用的，例如“进入第二关”。 */
export function onwardLabel(level: Pick<GuidedLevel, 'tasks'>, number: number, nextLevel: string): string {
  const next = level.tasks[number];
  return level.tasks[number - 1]?.keep ?? (next ? `下一个任务：${next.title}` : nextLevel);
}
/** 执行线讲到哪了：“数据线和执行线”那张卡看过没有；画布上已经接着执行线（接了就一直看得见，回头看也不收回去）。 */
export interface ControlsSeen { readonly card: boolean; readonly wired: boolean }
/** 画布上的端口照第几关的样子露出来。这一关新教的数据端口还没轮到时，照上一关的；分几次露的，露了一部分就在两关中间，
 * 例如第三关的“工具定义”是 2.5。met 是看过介绍的组件。执行端口在第三关结尾才讲，露出来以后至少是 CONTROLS_TAUGHT。 */
export function portLevel(level: Pick<GuidedLevel, 'newPorts' | 'controlsFrom'>, number: number, task: number, met: (kind: string) => boolean, controls: ControlsSeen = { card: false, wired: false }): number {
  const later = level.newPorts ?? [], waiting = later.findIndex(({ from, after }) => task < from || task === from && !met(after));
  const data = waiting < 0 ? number : number - 1 + waiting / later.length;
  const taught = controls.wired || number >= 4 || level.controlsFrom !== undefined && task >= level.controlsFrom && controls.card;
  return taught ? Math.max(data, CONTROLS_TAUGHT) : data;
}
/** 要换信的步骤，信已经换上了：改说去点“运行”，按钮收掉，写上新来的是哪封。跑过以后又变回原来的那句，打上勾。 */
function swappedStep({ action: _done, brief: _brief, ...step }: GuideStep, { text }: GuestLetter): GuideStep {
  return { ...step, text: '点“运行”，看她怎么答这一封', hint: `新来的信：“${text}”` };
}
/** 还没做完的这一步，提示前面写上接了几根。 */
function tallied(step: GuideStep, now: GuideSituation): GuideStep {
  const count = step.tally?.(now); if (!count) return step;
  return { ...step, hint: `${count}${step.hint}`, ...(step.brief ? { brief: `${count}${step.brief}` } : {}) };
}
/** 先跑的那次没跑成（连不上、断了、自己停了）：不给跳过，就在这一步上说清那次不算，再点一次。 */
export const TRY_AGAIN = '刚才那次没跑成，不算。再点一次“运行”。';
/** 给现在这一步换上“没跑成，再点一次”。letter 是没跑成的那次用的信：不是这一步要跑的那封就不说。 */
export function withMissedTrial(view: GuideView, letter: string): GuideView {
  const trial = view.steps[view.at]?.step.trial; if (!trial || (trial.letter ?? view.task.letter)?.text !== letter) return view;
  return { ...view, steps: view.steps.map((item, index) => { if (index !== view.at) return item; const { demoHint: _demo, brief: _brief, ...step } = item.step; return { ...item, step: { ...step, hint: TRY_AGAIN } }; }) };
}
export function guideView(level: GuidedLevel, progress: GuideProgress, now: GuideSituation): GuideView {
  const task = level.tasks[progress.task - 1]!;
  // 这个任务已经跑通了，就算做完。后来线断了、组件删了，等到下一个任务再补。
  const ran = now.passed ? task.steps.findIndex(step => step.id === 'run') : -1;
  const lost = ran >= 0 || progress.task === level.tasks.length && progress.finished ? undefined : level.repairs.find(step => progress.task >= step.from && progress.task <= (step.until ?? Infinity) && step.needed(now)), said = lost?.said?.(now), repair: GuideStep | undefined = lost && said ? { ...lost, hint: said } : lost;
  const helps = task.steps.map(step => moduleHelp(step.help));
  const steps = [...(repair ? [{ step: repair, done: false }] : []), ...task.steps.map((step, index) => {
    const module = helps[index], done = index <= ran || step.done(now) || !!module && moduleGone(module, helps, moduleSight(now)), letter = !done && step.action?.does === 'letter' && step.trial?.letter?.text === now.letter ? step.trial?.letter : undefined;
    return { step: letter ? swappedStep(step, letter) : done ? step : tallied(step, now), done, note: done ? step.note?.(now) ?? null : null, ...(letter ? { swapped: true } : {}) };
  })];
  const letter = task.steps.find(step => step.action?.does === 'letter' && step.trial?.letter?.text === now.letter)?.trial?.letter ?? task.letter;
  const at = steps.findIndex(item => !item.done), ticked = new Set(steps.filter(item => item.done).map(item => item.step.id));
  const teach = task.callsNote && now.maxModelCalls ? `${task.teach}\n${task.callsNote(now.maxModelCalls)}` : task.teach;
  const view: GuideView = { task, number: progress.task, teach, steps, at, ...(letter ? { letter } : {}), figure: task.figure(now), problems: problemStates(level.problems ?? [], { task: progress.task, done: at < 0, ticked }) };
  const starts = steps.flatMap(({ step }, index) => step.section ? [{ index, section: step.section }] : []);
  if (!starts.length || at < 0) return view;
  const part = starts.findLastIndex(item => item.index <= at);
  if (part < 0) {
    // 插步只展示修补提示。仍保留后面的运行步骤，修复之前不能绕过引导提前运行。
    const next = starts[0]!.section;
    return { ...view, task: { ...task, opens: next.opens, fresh: [] }, figure: [], teach: '',
      section: { title: '先补上这一步', number: 1, count: starts.length, start: 0, end: starts[0]!.index } };
  }
  const { index: start, section } = starts[part]!;
  return { ...view, task: { ...task, opens: section.opens, fresh: section.fresh }, teach: section.teach, figure: section.figure(now),
    section: { title: section.title, number: part + 1, count: starts.length, start, end: starts[part + 1]?.index ?? steps.length } };
}

/** 现在该介绍哪几种组件：进这个任务要介绍的，加上轮到了的那一步用到的。先动手接了后面的，接上就补上。看过的由介绍那边跳过；任务做完就不再介绍。 */
export const introsDue = ({ task, steps, at }: Pick<GuideView, 'task' | 'steps' | 'at'>): readonly string[] => at < 0 ? [] : [...task.meet ?? task.fresh, ...steps.flatMap(({ step, done }, index) => done || index === at ? step.meet ?? [] : [])];

/** 判断模块的步骤要看的：画布上收着的模块，和这个任务里记下的几样（和看完的几处记在一起）。 */
export const moduleSight = ({ groups, seen }: Pick<GuideSituation, 'groups' | 'seen'>): ModuleSight => ({ groups, marks: seen ?? [] });
/** “收成模块”“进到模块里”两种步骤：替做什么、怎样算做到。id、文字和提示各关自己写，例如
 * { id: 'collect', text: '把备消息的四样收成一个模块', hint: '……', ...moduleStep({ does: 'collect', module: 'context' }) }。 */
export const moduleStep = (help: ModuleHelp): Pick<GuideStep, 'help' | 'done'> => ({ help, done: now => moduleDone(help, moduleSight(now)) });
/** 这个任务里看完这一处了（见 GuideStep.look）。 */
export const saw = (id: string) => ({ seen }: GuideSituation): boolean => seen?.includes(id) ?? false;
/** 这封信先照现在的样子跑过了。 */
export const tried = (key: string) => ({ tried }: GuideSituation): boolean => tried.includes(key);
/** 要放的几种里，画布上还缺哪几张。一种写了两遍的要两张：手上每有一张，就抵掉一遍。 */
export function missingKinds(graph: CanvasGraph, kinds: readonly string[]): readonly string[] {
  const missing = [...kinds];
  for (const { kind } of graph.nodes) { const at = missing.indexOf(kind); if (at >= 0) missing.splice(at, 1); }
  return missing;
}
export const has = (graph: CanvasGraph, kind: string): boolean => graph.nodes.some(node => node.kind === kind);
/** 这种组件的这个输入端口上接着线。 */
export function fed(graph: CanvasGraph, { kind, port }: GuidePort): boolean {
  return graph.edges.some(edge => edge.kind === 'data' && edge.to.port === port && graph.nodes.find(node => node.id === edge.to.nodeId)?.kind === kind);
}
/** 演示里“帮我做这一步”写字：接在这种组件（第一个）原来的字后面，另起一行。strip 先去掉不要的那几句，别的一个字不动。
 * 已经写过、或者画布上没有这种组件，原样返回。 */
export function writeText(graph: CanvasGraph, kind: string, text: string, strip: (old: string) => string = old => old): CanvasGraph {
  const node = graph.nodes.find(item => item.kind === kind), old = typeof node?.config.text === 'string' ? node.config.text : '', kept = strip(old);
  const next = kept.includes(text) ? kept : kept.trim() ? `${kept.trimEnd()}\n${text}` : text;
  if (!node || next === old) return graph;
  return { ...graph, nodes: graph.nodes.map(item => item === node ? { ...item, config: { ...item.config, text: next } } : item) };
}
/** 画布上有一个 LLM Call 在“需要模型支持”里勾了这一项。 */
export const capable = (graph: CanvasGraph, capability: string): boolean => graph.nodes.some(node => node.kind === 'llm.call' && Array.isArray(node.config.requiredCapabilities) && node.config.requiredCapabilities.includes(capability));
/** 第一个 LLM Call 勾上这一项。已经勾了原样返回。 */
export function withCapability(graph: CanvasGraph, capability: string): CanvasGraph {
  const node = graph.nodes.find(item => item.kind === 'llm.call'), old = Array.isArray(node?.config.requiredCapabilities) ? node.config.requiredCapabilities : [];
  if (!node || old.includes(capability)) return graph;
  return { ...graph, nodes: graph.nodes.map(item => item === node ? { ...item, config: { ...item.config, requiredCapabilities: [...old, capability] } } : item) };
}
/** 画布上第一个系统提示写的字。 */
export const systemText = (graph: CanvasGraph): string => { const text = graph.nodes.find(node => node.kind === 'system.prompt')?.config.text; return typeof text === 'string' ? text : ''; };
/** 这根线在。数据线和执行线都算，端口的名字分得开。说得清是哪一张的，接在别的那张上不算。 */
export function wired(graph: CanvasGraph, { from, to }: GuideWire): boolean {
  const kind = (id: string) => graph.nodes.find(node => node.id === id)?.kind;
  const is = (id: string, end: GuidePort) => kind(id) === end.kind && (!end.takes || pickNode(graph, end) === id);
  return graph.edges.some(edge => edge.from.port === from.port && edge.to.port === to.port && is(edge.from.nodeId, from) && is(edge.to.nodeId, to));
}
/** 一串线里第一根还没接的。都接上了是 undefined。 */
export const nextWire = (graph: CanvasGraph, wires: readonly GuideWire[]): GuideWire | undefined => wires.find(wire => !wired(graph, wire));
/** 执行线只有一个起点（没人接进它的“进入”），从它沿执行线走得到每个做事的组件，也有实际输出。只给数据的组件不接执行线，不算。不管接的先后。 */
export function flows(graph: CanvasGraph): boolean {
  const starts = canvasStarts(graph);
  if (starts.length !== 1) return false;
  const seen = new Set(starts), queue = [...starts];
  while (queue.length) { const id = queue.shift()!; for (const edge of graph.edges) if (edge.kind === 'control' && edge.from.nodeId === id && !seen.has(edge.to.nodeId)) { seen.add(edge.to.nodeId); queue.push(edge.to.nodeId); } }
  return graph.nodes.every(node => isDataOnlyKind(node.kind) || seen.has(node.id)) && graph.nodes.some(node => node.kind === 'output');
}
/** 要删的那根线：现在接在说好的那个输入端口上的。没有是 undefined。 */
function oldWire(graph: CanvasGraph, to: GuidePort): GuideWire | undefined {
  const kind = (id: string) => graph.nodes.find(node => node.id === id)?.kind;
  const edge = graph.edges.find(item => item.kind === 'data' && item.to.port === to.port && kind(item.to.nodeId) === to.kind), from = edge && kind(edge.from.nodeId);
  return edge && from ? { from: { kind: from, port: edge.from.port }, to, cut: true } : undefined;
}
/** 这一步该发亮的那根线：写死的，一串里下一根还没接的，或者要删的那根。同一种有好几张时，说清是哪一张。 */
export function stepWire(step: GuideStep | undefined, graph: CanvasGraph): GuideWire | undefined {
  const wire = step?.wire ?? (step?.help.does === 'chain' ? nextWire(graph, step.help.wires) : step?.help.does === 'unwire' ? oldWire(graph, step.help.port) : undefined);
  const located = (end: GuidePort): GuidePort => { const nodeId = end.takes && pickNode(graph, end); return nodeId ? { ...end, nodeId } : end; };
  return wire && { ...wire, from: located(wire.from), to: located(wire.to) };
}
