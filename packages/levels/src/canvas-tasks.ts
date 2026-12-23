import type { FixedInput, JsonObject, Message } from '@agent-learning/contracts';
import { STATION_CABINET } from './station-cabinet';
import { MOVING_LETTER, RENEWAL_LETTER, forwardingLetterText, type ForwardingLetter } from './forwarding-chain';

// 11.0.0：第四关的练习从三轮变两轮：任务 1 一次跑完“取资料、绕回去、写回信”，任务 2 是续办的信；“历史回传”改成“本轮新增上下文”，只交出这一圈新添的几条，由循环历史接在后面；三封信改成客人自己的话，项名和写法挪进资料卡格式（见 docs/plans/browser-only/level-04-redesign-spec.md）。
// 10.0.0：第六关换成“一份一份读到满”：暴雨夜的资料切成十三小份，一份引一份；每次叫模型之前都检查用量；第六关的教学窗口改成 12,000，一趟工具 16 次、叫模型 20 次（见 docs/plans/browser-only/level-06-redesign-spec.md）。第 1–4 关的题没变，版本号和后面的关共用，所以一起升。
// 9.0.0：第四关换成“资料互相引用”：三份搬家转寄的资料一份引一份，信里只给第一份的网址；资料卡按 sourceUrl 认，不要 topic；读失败的那次不挡核对；Tool Use 每次回复的请求上限去掉了（见 docs/plans/browser-only/level-04-redesign-spec.md）。
// 8.0.0：只给数据的组件不接执行线，系统按数据线排先后，起点自动定（见 docs/plans/learner-experience/wiring-and-groups-spec.md）。第四关任务 1 只接数据线，任务 2 只给做事的组件接 5 根执行线。
// 7.0.0：第四关改成四个剧情任务，三轮练习加一道题；“两件事的资料卡”不再是正式题，只留作第 3 轮的核对标准。
// 6.0.0：第三关改成四个剧情任务，两轮练习加一道题，第 1 轮只看她提出的工具请求。
// 5.0.0：第二关改成四个剧情任务，三轮练习加一道题，JSON 核对挪到第 3 轮。
// 4.0.0：第一关改成三个剧情任务，最后一个当通关检验。3.0.0 是换成“AI 驿站”主线，2.0.0 是换主线以前的 Python 学习题。
export const CANVAS_TASKSET_VERSION = '11.0.0' as const;
export const CANVAS_EVALUATOR_VERSION = '11.0.0' as const;
export const CANVAS_LEVEL_IDS = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'] as const;
export type CanvasLevelId = typeof CANVAS_LEVEL_IDS[number];
/**
 * 这一关的画布是第几版。重做到以前的方案接不上了，就加一：旧的草稿和练习进度留在浏览器里，不再读。
 * 成绩算不算数另看 CANVAS_TASKSET_VERSION。第四关第 2 版：“历史回传”换成“本轮新增上下文”，前两个任务合成一个。
 * 第 3 版：“本轮新增上下文”只放东西，往里加的换成“更新本轮上下文”（见 docs/plans/learner-experience/session-canvas-spec.md 第三节）。
 * 前三关没变，所以 CANVAS_TASKSET_VERSION 不升；第四关旧的方案编译不过，以前的成绩自己就不算数了。
 */
export const canvasLevelEdition = (levelId: string): number => levelId === 'build-loop' ? 3 : 1;
export interface CanvasTask {
  caseId: string; title: string; input: FixedInput; requirements: string[];
  expected: JsonObject;
}
export interface CanvasTaskSet {
  taskSetId: string; taskSetVersion: typeof CANVAS_TASKSET_VERSION; levelId: CanvasLevelId;
  teachingRounds: number; cases: CanvasTask[];
  /** 练习全部通过才能做正式题。从演示带着方案过来的人直接做最后一个任务，所以改成新形式的关卡不拦。 */
  teachingFirst: boolean;
}
export function canvasFixedInput(currentInput: string, history: Message[] = []): FixedInput {
  return { inputVersion: '1.0.0', task: { currentInput, history: JSON.parse(JSON.stringify(history)) }, messages: [], conversationRevisionId: null, conversationGeneration: null };
}
const input = canvasFixedInput;
const history = (user: string, assistant: string): Message[] => [{ role: 'user', content: user }, { role: 'assistant', content: assistant }];
const common = ['本轮用户消息要经过连线进入 LLM Call。', '模型的回答要经过连线到达实际输出。'];
const form = ['整段回答是一个 JSON 对象：destination 包含寄到哪里；timesPerWeek 和 lettersPerTime 是要求的数字；reminders 是三条不为空的文字。', '题目给出的之前的对话和这次的问题，都经过消息组装交给模型，保留各自的角色和先后顺序；模型只调用一次。'];
const tool = ['模型调用一次，提出一条 read_webpage 请求，网址就是题目里的网址；程序成功读取这个网页一次。', '把读到的结果接到实际输出，不用再让模型总结。'];
const loop = ['信里只给一份资料的网址，别的要顺着资料里写的网址去读，每一份都要真的读到：用“是否有工具请求”、Tool Use 和“更新本轮上下文”，再连一条回到循环历史“再次执行”的线，让之后的模型调用看得到之前的工具结果。', '后面每一份的网址，都要是她从取回的资料里读到的，不能提前写在系统提示里。', '从“无请求”出口输出一个 JSON 对象：{cards:[{title,sourceUrl,notes,answers:{...}}]}。读了几份就是几张卡，一份一张；title 和 notes 不能为空；sourceUrl 是这份资料的网址；每个问题的答案写在写着它的那份资料的卡里，数字和真假值（true/false）不要加引号。', '一次运行里工具一共最多调用 4 次，读失败的也算；模型调用次数不超过运行设置里的上限（2–6 次）。'];
const { mailing, timetable } = STATION_CABINET;
/** 一条线的题：pages 照引用的顺序排，第一份的网址在信里，后面每一份的网址写在前一份里。 */
const chainTask = (caseId: string, title: string, letter: ForwardingLetter): CanvasTask => ({ caseId, title, input: input(forwardingLetterText(letter)), requirements: loop, expected: { pages: letter.chain.map(material => ({ name: material.name, url: material.url, answers: Object.fromEntries(material.facts.map(fact => [fact.field, fact.answer])) })) } });
/**
 * 客人的来信。它是题面，原样交给模型，也原样显示给学习者看。
 * format 是信开头那段格式要求：显示时挪到信下面，单独标一行“附：给程序看的格式，不用读”，交给模型的还是 text 原文。
 */
export interface GuestLetter { from: string; text: string; format?: string }
/** 第一关的两封信。第二封故意接着第一封说：模型收不到上一封，这正是第二关要讲的。 */
export const CONNECT_LETTERS = {
  first: { from: '第一位客人', text: '你好，我第一次寄信。要准备哪些东西？请用两句话告诉我。' },
  second: { from: '第一位客人', text: '还是我，东西备齐了。到了驿站怎么寄？请列出三个简短的步骤。' },
} satisfies Record<string, GuestLetter>;
/** 第二关的信：前三封是小满的，练习一轮一封；最后一封是阿禾的，就是那道题。 */
export const COMPOSE_LETTERS = {
  badge: { from: '码头镇的小满', text: '我想给码头镇的奶奶寄信，帮我登记一下。请问怎么称呼你？' },
  count: { from: '码头镇的小满', text: '每次寄 2 封。' },
  form: { from: '码头镇的小满', text: '改成每周寄三次，寄到哪里和每次几封不变。请按规定格式写出最新的登记单。' },
  transfer: { from: '山脚村的阿禾', text: '调整为每周 5 次，其他不变；按统一的登记单格式写出来。' },
} satisfies Record<string, GuestLetter>;
/** 第三关的信：寄厚信的客人那封给了网址，练习两轮都用它；时刻表那封就是那道题。信里只说想知道什么，不提工具；核对看的是真的取了哪一页。 */
export const TOOL_LETTERS = {
  mailing: { from: '一位寄厚信的客人', text: `请问一封信最重能寄多少？《${mailing.name}》在这里：${mailing.url}` },
  timetable: { from: '赶船的客人', text: `我要赶船，怕误了点。码头线一天几班，都几点发车？《${timetable.name}》在这里：${timetable.url}` },
} satisfies Record<string, GuestLetter>;
/** 第四关的通关题：搬家的信，信里只给第一份，要顺着查三份。导入也用这封信。 */
const LOOP_CHAIN_THREE = chainTask('loop-chain-three', '顺着查到底', MOVING_LETTER);
/** 续办的信：从第二份查到第三份。不是正式题，第四关练习第 2 轮拿它当核对标准。 */
export const LOOP_CHAIN_TWO = chainTask('loop-chain-two', '查完再查', RENEWAL_LETTER);
/** 第四关的信：导入和通关是同一封搬家的信；练习第 1 轮就是第三关寄厚信的那封，前后能比；第 2 轮是续办的信。 */
export const LOOP_LETTERS = {
  moving: { from: MOVING_LETTER.from, text: forwardingLetterText(MOVING_LETTER), format: MOVING_LETTER.format },
  mailing: TOOL_LETTERS.mailing,
  renewal: { from: RENEWAL_LETTER.from, text: forwardingLetterText(RENEWAL_LETTER), format: RENEWAL_LETTER.format },
} satisfies Record<string, GuestLetter>;
const sets: CanvasTaskSet[] = [
  // 第一关有三个任务：接通电话线（不运行）、回第一封信（练习第 1 轮）、再来一封（通关检验，只有这一道）。
  { levelId: 'connect-model', taskSetId: 'canvas-connect-model', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 1, teachingFirst: false, cases: [
    { caseId: 'connect-second-letter', title: '再来一封', input: input(CONNECT_LETTERS.second.text), requirements: [...common, '模型调用一次，拿到不为空的回答就算通过；不给文笔打分，也不数步骤。'], expected: {} },
  ] },
  // 第二关有四个任务：工牌、递聊天记录、按格式写登记单（练习第 1–3 轮），换一位客人（通关检验，只有这一道）。
  { levelId: 'compose-messages', taskSetId: 'canvas-compose-messages', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 3, teachingFirst: false, cases: [
    { caseId: 'compose-transfer', title: '换一位客人', input: input(COMPOSE_LETTERS.transfer.text, history('我要往山脚村寄信，每周 2 次，每次 3 封。', '已记下：寄往山脚村，每周 2 次，每次 3 封。')), requirements: [...common, ...form], expected: { destination: '山脚村', timesPerWeek: 5, lettersPerTime: 3 } },
  ] },
  // 第三关有四个任务：给她工具目录（不运行）、她说要用工具（练习第 1 轮）、让工具去取（练习第 2 轮）、先后由您定（通关检验，只有这一道）。
  { levelId: 'call-tools', taskSetId: 'canvas-call-tools', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 2, teachingFirst: false, cases: [
    { caseId: 'tool-timetable', title: '换一份资料', input: input(TOOL_LETTERS.timetable.text), requirements: tool, expected: { url: timetable.url } },
  ] },
  // 第四关有三个任务：看完再回、查完再查（练习第 1–2 轮），顺着查到底（通关检验，只有这一道）。
  { levelId: 'build-loop', taskSetId: 'canvas-build-loop', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 2, teachingFirst: false, cases: [LOOP_CHAIN_THREE] },
];
export function getCanvasTaskSet(levelId: string): CanvasTaskSet | undefined { const set = sets.find(item => item.levelId === levelId); return set && structuredClone(set); }
export function getCanvasTask(levelId: string, caseId: string): CanvasTask | undefined { return getCanvasTaskSet(levelId)?.cases.find(item => item.caseId === caseId); }
export function canvasLevelNumber(levelId: string): 1 | 2 | 3 | 4 | undefined { const i = CANVAS_LEVEL_IDS.findIndex(id => id === levelId); return i < 0 ? undefined : (i + 1) as 1 | 2 | 3 | 4; }
