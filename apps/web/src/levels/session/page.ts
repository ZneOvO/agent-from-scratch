// 会话关卡的页面定义：一关的文字，和它的作品怎么读、怎么显示。
// 轮次、主题、接线范围、交付要选哪几次运行，都在关卡定义里（packages/levels/src/session-level.ts），这里不重复。
// 页面的骨架（课程、接线、会话、作品与评测四页）由 SessionWorkspace 统一提供。
import type { ComponentType } from 'react';
import type { RunStep } from './run-steps';
import type { ToolOffer } from './ToolOffers';
import type { AnniversaryRound, AnniversarySetId, CanvasEndpoint, FlowSpec, HelperCard, Message, NodeSpec, PermissionQuestion, ProjectDraftId, RoundLock, SessionArchive, SolutionSpec, SubmissionReport } from '@agent-learning/contracts';
import type { WorkspaceServices } from '../../WorkspaceApp';
import type { SessionControl } from '../../local-backend/session-control';
import type { StartConfiguration } from '../../workspace/session-db';
import type { AnniversaryBoard, BoardState } from './level-11/board';
import type { GraduationProps } from './level-11/GraduationPanel';
import type { CompactionOptions } from '../../../../../packages/authoring/src';
import type { ExampleSkill } from '../../../../../packages/levels/src/example-skills';
import type { SessionLevelDefinition } from '../../../../../packages/levels/src/session-level';
import type { SessionContextStatus } from '../../local-backend/context-status';
import type { SessionControlState } from '../../local-backend/session-control';
import type { ReactionKey, SceneKey } from '../../story';
import type { LookupEntry } from '../canvas/lookup';
import type { Trial } from '../guide/trials';
import type { SessionCompare, SessionGuideNow, SessionPage, SessionRunRef, SessionSight } from './guide';
import type { ChatRules } from './page/chat-items';
import type { SessionOutput } from './presentation';
import type { AskLine } from './help-asks';

/** 一轮的名字和要做的事。有任务表的关只用这几样，别的都在引导里。 */
export interface RoundSummary {
  title: string;
  /** 一句话：这一轮是干什么的。 */
  goal: string;
  /** 按顺序做什么。在任务卡上。 */
  steps: string[];
}
/** 学习者在一轮里读到的文字。写法见学习者用语标准（docs/plans/learner-experience/standards.md）。 */
export interface RoundCopy extends RoundSummary {
  /** 为什么，几句短话。在"课程"页。 */
  concept: string[];
  /** 做完看什么。 */
  observe: string;
  /** 卡住时的第一条提示。 */
  help: string;
}
/** 一份能拿去交付的输出。role 对应关卡定义里的 delivery.runs。 */
export interface SessionWork extends SessionOutput { role: string }
/** 页面现在的样子，给“下一步”和员工的反应用。 */
export interface SessionProgress {
  readonly round: number; readonly archive: SessionArchive | null; readonly wiringDone: boolean;
  readonly state: SessionControlState; readonly status: SessionContextStatus | null;
  /** 刚出的评测结果。改了东西再运行以后就是 null。 */
  readonly report: SubmissionReport | null;
  /** 接线页上现在的方案，还没运行过也算。 */
  readonly solution?: SolutionSpec;
  /** 这一关的全部会话。要跨会话看时用。 */
  readonly archives?: readonly SessionArchive[];
  /** 有任务表的关：做到第几个任务（从 1 数，导入也算）、做完没有、先跑的那几次。员工的反应按任务说。 */
  readonly guide?: { readonly task: number; readonly complete: boolean; readonly trials: Readonly<Record<string, Trial>> };
  /** 第九关起：运行停在询问，确认卡开着。 */
  readonly asking?: boolean;
}
/** 教上下文管理的关卡才有：哪一轮起有什么，拿来比较的设置，和整理以后逐条核对的要求。 */
export interface ContextLesson {
  readonly compactFromRound: number; readonly compareRound: number; readonly thresholdFromRound: number;
  readonly trials: readonly { readonly title: string; readonly options: CompactionOptions }[];
  /** archive 给了，就连“下一份资料的地址”一起核对（只有一份一份接着读的关卡才有这一条）。 */
  checklist(messages: readonly Message[], archive?: SessionArchive): { label: string; kept: boolean }[];
  /** “最近一次运行，每次递给她多少”里，一个网页地址写成什么（例如《值班日志（二）》）。不认识就不写。 */
  readLabel?(url: string): string | null;
  /** 那几行底下照记录写的那一句话。没什么可说就是 null。 */
  runSentence?(archive: SessionArchive, steps: readonly RunStep[]): string | null;
}
/** 用 Skill 的关卡才有：多一个“Skill”页，和第几轮的课程页放对照表。 */
export interface SkillLesson {
  readonly examples: readonly ExampleSkill[];
  readonly compareRound: number;
  /** 对照表的两列：从存档里找出这一列用的那次运行。 */
  readonly compare: readonly { readonly title: string; find(archives: readonly SessionArchive[]): { archive: SessionArchive; runId: string; output: string | null } | null }[];
}
/** 用记忆的关卡才有：多一个“记忆”页，和课程页上这一轮的对照。 */
export interface MemoryLesson {
  readonly Compare: ComponentType<{ round: number; archives: readonly SessionArchive[]; sessionLabel(sessionId: string): string | null }>;
}
/**
 * 改程序的关卡才有（第九关）：多一个“项目”页，第几轮起多一个“权限”页，设置里加项目工具，
 * 每个任务从哪份底稿开始、开始运行时要不要先问“恢复底稿再跑”，“对照”每边多放什么。
 */
export interface ProjectLesson {
  /** 每个任务的底稿，任务从 1 数，导入也算。 */
  readonly drafts: readonly ProjectDraftId[];
  /** 每个任务开始运行时，程序和底稿不一样要不要先问。 */
  readonly restorePrompt: readonly boolean[];
  readonly permissionsFromRound: number;
  readonly CompareExtra: ComponentType<{ now: SessionGuideNow; run: SessionRunRef }>;
}
/**
 * 有帮手的关卡才有（第十关）：从哪一轮起多一个“帮手”页，帮手页每个任务给哪几张卡。
 * 会话页右边的“帮手”（时间线、次数条、各人的上下文）和对话里的派活单都跟着它出来。
 */
export interface HelperLesson {
  readonly fromRound: number;
  /** 每个任务用得上的卡，点一下能加进来（任务从 1 数，导入也算）。 */
  readonly examples: readonly (readonly HelperCard[])[];
  /** 其中要学习者自己写的那一张：不给“加进来”，给能照着抄的字。不写就都能加进来。 */
  readonly sample?: HelperCard;
}
/**
 * 引导里“看”的一步打开的窗口（第十关：三本意见簿、冲突回放）。步骤上多一个按钮，点了打开，关上才算看过；
 * “对照”的 beforeView 也拿它放在左栏。只读，不发请求。
 */
export interface SessionView {
  /** 步骤上按钮的字。 */
  readonly label: string;
  /** 窗口的标题。 */
  readonly title: string;
  readonly View: ComponentType<{ now: SessionGuideNow }>;
}
/** 任务自己的“对照”窗口（任务的 compare 写了 window）：整个窗口都由它画。只读，不发请求。 */
export interface SessionCompareWindowProps { readonly compare: SessionCompare; readonly now: SessionGuideNow; close(): void }
/** 第十一关的几块拿到的东西：那块板、现在的方案、怎么预检、怎么锁、怎么记通关。页面统一给。 */
export interface AnniversaryHost {
  readonly services: WorkspaceServices; readonly workspaceId: string; readonly control: SessionControl;
  readonly board: AnniversaryBoard; readonly now: BoardState;
  readonly solution: SolutionSpec; readonly archives: readonly SessionArchive[];
  /** 在演示里：评测的成绩记为 test，不记通关；不能自由试运行。 */
  readonly demo: boolean;
  /** 这一页现在不能动：只读、正在保存、教程挡着，或者正在彩排、评测、练习。 */
  readonly locked: boolean;
  /** 练习的一次正在跑。 */
  readonly running: boolean;
  /** 彩排前先查一遍：没接上模型、接线跑不起来，就在页面上说清楚，标红哪几张，这次不开始。 */
  check(): Promise<void>;
  /** 用现在的方案预检，最多叫几次模型换成 maxModelCalls。 */
  configure(maxModelCalls: number): Promise<StartConfiguration>;
  /** 会话页上调的一次运行最多叫几次模型。 */
  maxModelCalls(): number;
  /** 开始评测时锁住的方案和模型（照现在的方案和模型算）。 */
  lock(): Promise<RoundLock>;
  /** 评测途中再问：方案、模型还是不是开始时那样。 */
  lockNow(locked: RoundLock): RoundLock;
  look(sight: SessionSight): void;
  /** 演示里“帮我做这一步”叫交付页点开一份记录：交付页听着。 */
  readonly recordAsks: AskLine<void>;
  go(page: SessionPage): void;
  /** 做一件事：出错时在页面上写一句。 */
  act(work: () => Promise<void>): void;
  /** 新开一个练习的会话并选中。 */
  open(name: string, topic: string): Promise<void>;
  /** 交付通过（真的模型跑的）：写正式记录、存通关。 */
  passed(round: AnniversaryRound): Promise<void>;
}
/** 第十一关才有：题目页、会话页的顶上一行和判定、项目页的三个样子、接线页工具条上的写死检查、帮手页“没人在旁边那组”、交付页。 */
export interface AnniversaryLesson {
  board(services: WorkspaceServices, workspaceId: string): AnniversaryBoard;
  /** 项目页看哪一格：练习那份。 */
  projectKey(workspaceId: string): string;
  readonly Questions: ComponentType<{ host: AnniversaryHost }>;
  /** 会话页对话顶上那一行。 */
  readonly Bar: ComponentType<{ host: AnniversaryHost }>;
  /** 会话页右边的“判定”，跟着选中的会话走。 */
  readonly Verdict: ComponentType<{ host: AnniversaryHost; archive: SessionArchive | null }>;
  /** 平台自己开的会话（彩排、评测），名单里收成一行。 */
  platformSession(topic: string): boolean;
  readonly Project: ComponentType<{ host: AnniversaryHost; refreshKey?: unknown }>;
  /** “写死检查”窗口里的：一打开就查，不用再点。 */
  readonly Overfit: ComponentType<{ host: AnniversaryHost }>;
  readonly Helpers: ComponentType<{ host: AnniversaryHost }>;
  readonly Delivery: ComponentType<{ host: AnniversaryHost }>;
  /** 毕业以后：毕业页（作品卡在里面）、自由试运行。 */
  readonly Graduation: ComponentType<GraduationProps>;
  readonly FreeRun: ComponentType<{ host: AnniversaryHost }>;
  /** 演示里“帮我做这一步”：和点“开上午/下午的对话”“彩排”“开始评测”一样。开对话的返回那个对话的主题。 */
  practice(host: AnniversaryHost, setId: AnniversarySetId, half: 'morning' | 'afternoon'): Promise<string>;
  rehearse(host: AnniversaryHost, setId: AnniversarySetId): Promise<void>;
  evaluate(host: AnniversaryHost): Promise<void>;
  /** 这一轮评测算不算毕业了（演示里 test 的也算，只是不记通关）。 */
  graduated(round: AnniversaryRound | null, demo: boolean): boolean;
}
/** 对话里的作品卡：title 是标题，Body 是标题底下那些。认不认得出来看 work.parses。 */
export interface SessionChatRules extends ChatRules {
  /** 作品卡没排出来时，给一句这次可以怎么改。 */
  readonly formatHint?: (raw: string) => string;
  readonly card?: { title(raw: string): string | null; readonly Body: ComponentType<{ raw: string }> };
}
/** 会话页右边一栏的几样：上下文、这次动了什么（第九关起）、帮手（第十关起）、判定（第十一关）。 */
export type SessionSideTab = 'context' | 'changes' | 'helpers' | 'verdict';
/** 有剧情的关卡才有。台词在 src/story，这里只说什么时候放哪一句。 */
export interface LevelStory { readonly opening: SceneKey; readonly closing: SceneKey; reaction(progress: SessionProgress): ReactionKey | null }
export interface SessionLevelPage {
  readonly definition: SessionLevelDefinition;
  /** 第几关。 */
  readonly number: number;
  readonly rounds: Readonly<Record<number, RoundSummary & Partial<RoundCopy>>>;
  /** 每一轮的"查看图解"打开哪个教学主题。 */
  readonly tutorialTopics: Readonly<Record<number, string>>;
  /** 跟在每轮提示后面的通用提示。 */
  readonly generalHelp: readonly string[];
  /**
   * 接线页是前四关那张画布（session-canvas-spec.md），这里写这一关能动什么。
   * owns 说哪几张是这一关自己拿的，不写就照第四关的画布认（只有第五关这样）。
   * from 是带来的组件从哪一关来；shelf 是第几个任务能从组件箱拿哪几种、最多几张；opened 是带来的组件上能改的收数据的口。
   */
  readonly canvas: {
    readonly from: string;
    shelf(round: number): Readonly<Record<string, number>>;
    owns?(flow: FlowSpec, node: NodeSpec): boolean;
    opened(solution: SolutionSpec, round: number): readonly CanvasEndpoint[];
    /** 双击“工具定义”能加的工具（ToolOffers.tsx）。不写就没有。 */
    readonly tools?: readonly ToolOffer[];
  };
  /** 作品的格式说明，从哪一轮开始显示。没有固定格式的关卡不写。 */
  readonly format?: { readonly fromRound: number; readonly title: string; readonly summary: readonly string[]; detail(topic: string): string };
  readonly works: {
    /** 从存档里认出作品。 */
    read(archive: SessionArchive): SessionWork[];
    readonly View: ComponentType<{ value: SessionWork; preferred?: boolean }>;
    /** 评测要求该会话只能有这一次运行。旧会话可以回看，不能在里面重交。 */
    readonly freshSession?: boolean;
  };
  /** 会话页的对话怎么画：您的话里哪一截是格式要求，她写的哪些是作品。不写就都当普通的话。 */
  readonly chat?: SessionChatRules;
  /** 会话页右边一栏有哪几样，第一样先看到。不写就没有这一栏（第五关）。 */
  readonly side?: readonly SessionSideTab[];
  readonly context?: ContextLesson;
  readonly skills?: SkillLesson;
  readonly memory?: MemoryLesson;
  readonly project?: ProjectLesson;
  readonly helpers?: HelperLesson;
  readonly anniversary?: AnniversaryLesson;
  /** 这一关自己叫法不同的几页（第十一关的“交付”）。 */
  readonly pageNames?: Partial<Record<SessionPage, string>>;
  readonly story?: LevelStory;
  /** 引导里“看”的一步打开的窗口，按看的是什么找。 */
  readonly views?: Partial<Record<SessionSight, SessionView>>;
  /** 任务自己的“对照”窗口，按 compare 的 window 找。 */
  readonly compareWindows?: Partial<Record<NonNullable<SessionCompare['window']>, ComponentType<SessionCompareWindowProps>>>;
  /** 演示里确认卡出来时，“帮我做这一步”替您点哪个。不写是“拒绝”；第十关「修周报的」来问，替您点“只允许这一次”。要看她问的是哪件事再定的，写成一个函数（第九关）。 */
  readonly demoAnswer?: 'deny' | 'once' | ((question: PermissionQuestion) => 'deny' | 'once');
  /** 引导里“随手查”这一关自己的几条。第一关那几条和格式说明不用写。 */
  readonly lookup?: readonly LookupEntry[];
  /** 一轮里有好几步的关卡：比框架更具体的下一步。返回 null 就用框架的。没有会话、正在运行时不会问。 */
  nextStep?(progress: SessionProgress): string | null;
  /** 通关奖励的名字。 */
  readonly rewards: readonly string[];
  /** 评测查了哪几样，照 packages/evaluation 里真的查的写。通过以后写在“通过”下面；“随手查”、任务说明里说到的也用这一句。第十一关另有一页，不写。 */
  readonly checked?: string;
  /** 作品通过后显示的追问，不参与判分和进度。 */
  readonly AfterPass?: ComponentType;
  /** 拿去评测的作品在哪个任务里做，例如“任务 5”。不写就照轮数说“第 N 轮”。 */
  readonly madeIn?: string;
}
const numerals = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
/** 随关卡变的说法：有几个会话、最后一轮是第几轮、作品叫什么，都从定义里来。 */
export function sessionTexts(page: SessionLevelPage) {
  const { topics, rounds, delivery } = page.definition, last = rounds.length, several = topics.length > 1, count = topics.length === 2 ? '两' : numerals[topics.length];
  const letters = topics.map(topic => topic.letter ?? topic.title).join(' 和 '), works = delivery.runs.map(run => run.title).join('和'), level = `第${numerals[page.number] ?? page.number}关`;
  const made = page.madeIn ? `${page.madeIn} ` : `第 ${last} 轮`;
  // 有两位客人的（第五关），作品不是在同一个任务里做的：A 的在任务 5，B 的在任务 6。说作品的名字，不说是第几个任务做的。
  const papers = several && page.madeIn ? works : null;
  const topicTitle = (id: string) => { const topic = topics.find(item => item.id === id); return !topic ? id : topic.letter ? `${topic.letter} · ${topic.title}` : topic.title; };
  return {
    level, topicTitle, works,
    /** 后面那一关。第十一关后面没有了，用不到。 */
    nextLevel: `第${numerals[page.number + 1] ?? page.number + 1}关`,
    /** 只有一个主题时不重复写主题。 */
    sessionLabel: (session: { name: string; topic: string }) => several ? `${session.name}（${topicTitle(session.topic)}）` : session.name,
    nameOf: (id: string) => { const topic = topics.find(item => item.id === id); return topic?.letter ?? topic?.title ?? id; },
    progress: several ? `${letters} 的进度` : '这一轮的进度',
    nextRoundLocked: '做完这个任务，接线也没有问题，才能进入下一个任务。',
    redoAfterChange: several ? `改了运行设置或模型连接，${letters} 的${papers ?? made}都要重做。以前的记录会保留。` : `改了运行设置或模型连接，${made}要重做。以前的记录会保留。`,
    /** 改了模型连接，哪些要重做。 */
    redo: !page.madeIn ? '作品' : several ? `${letters} 的${papers ?? made}` : made,
    // 第十一关的对话都从上面那一行来，没有“新建会话”。
    noSession: page.anniversary ? { title: '还没有对话', body: '点上面的“开上午的对话”，就开一个。点“彩排”，平台自己开。' } : several ? { title: `先新建 ${letters} ${count}个会话`, body: '每个会话都从空白开始，各自保存自己的对话。切换会话只是换个窗口看，正在进行的运行会照常继续。' } : { title: '先新建一个会话', body: '会话从空白开始，保存自己的对话。' },
    practiceNote: several ? `前${numerals[last - 1]}轮只用来学习，不算成绩。${letters} 都做完后，到“课程”进入下一轮。` : `前${numerals[last - 1]}轮只用来学习，不算成绩。做完后，到“课程”进入下一轮。`,
    deliveryNote: `${papers ? `做好的${papers}` : `${made}的作品`}要拿去评测。评测只检查已经做好的作品，不会再调用模型。`,
    worksIntro: `${papers ? '' : made}做好的${works}会显示在这里。评测只检查已经做好的作品，不会再调用模型。`,
    worksLocked: `${papers ? '做完' : '到'}${made}才能评测。`,
    passed: several ? `${count}份作品都通过了` : '作品通过了',
    /** 通过以后，写一句查了哪几样。 */
    checked: page.checked ? `查了这些：${page.checked}` : null,
    /** 完成小窗里“看前后对照”后面的小字。改程序的关（第九关起）先比她做了什么，不写。 */
    compareNote: page.project ? null : '比的是递给她的东西',
    revisit: page.works.freshSession ? '回看这次会话' : '去这个会话修改',
    repair: page.works.freshSession ? '要重做，请新建一个会话，用给定的原文只跑一次，再来评测。' : several ? `没改方案的话，只要重做没通过的那个会话。改了方案，${letters} 的${papers ?? made}都要重做。` : `没改方案的话，重做一次再评测。改了方案，${made}要重做。`,
    kept: several ? `您通过的方案和${count}份作品都保存好了。` : '您通过的方案和作品都保存好了。',
    choose: several ? `给 ${letters} 各选${delivery.runs.map(run => `一份${run.title}`).join('和')}。只能选用现在的方案做的作品。` : `选好${delivery.runs.map(run => `一份${run.title}`).join('和')}。只能选用现在的方案做的作品。`,
    missingWorks: several ? `请给 ${letters} 都选好${works}。` : `请选好${works}。`,
    mixedSessions: `同一个主题的${works}，要来自同一个会话。`,
    staleWorks: several ? `方案改过了，${letters} 都要用现在的方案重做${papers ?? made.trim()}。以前的记录会保留。` : `方案改过了，要用现在的方案重做${made.trim()}。以前的记录会保留。`,
    otherTab: `另一个标签页正在运行${level}的任务，这个页面现在不能操作。等它运行结束，或者把它关掉以后，这个页面会自动跟上。`,
  };
}
export type SessionTexts = ReturnType<typeof sessionTexts>;
