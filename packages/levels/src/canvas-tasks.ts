import type { FixedInput, JsonObject, Message } from '@agent-learning/contracts';
import { STATION_CABINET, type StationCabinetMaterial } from './station-cabinet';
import { BUILD_LOOP_PROMPTS } from './build-loop';

// 8.0.0：只给数据的组件不接执行线，系统按数据线排先后，起点自动定（见 docs/plans/learner-experience/wiring-and-groups-spec.md）。第四关任务 1 只接数据线，任务 2 只给做事的组件接 5 根执行线。
// 7.0.0：第四关改成四个剧情任务，三轮练习加一道题；“两件事的资料卡”不再是正式题，只留作第 3 轮的核对标准。
// 6.0.0：第三关改成四个剧情任务，两轮练习加一道题，第 1 轮只看她填的单子。
// 5.0.0：第二关改成四个剧情任务，三轮练习加一道题，JSON 核对挪到第 3 轮。
// 4.0.0：第一关改成三个剧情任务，最后一个当通关检验。3.0.0 是换成“AI 驿站”主线，2.0.0 是换主线以前的 Python 学习题。
export const CANVAS_TASKSET_VERSION = '8.0.0' as const;
export const CANVAS_EVALUATOR_VERSION = '8.0.0' as const;
export const CANVAS_LEVEL_IDS = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'] as const;
export type CanvasLevelId = typeof CANVAS_LEVEL_IDS[number];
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
const loop = ['每个网页都要真的读到：用“是否有工具请求”、Tool Use 和历史回传，再连一条回到循环历史“再次执行”的线，让之后的模型调用看得到之前的工具结果。', '从“无请求”出口输出一个 JSON 对象：{cards:[{topic,title,sourceUrl,notes,answers:{...}}]}。每个主题一张卡，不多不少；title 和 notes 不能为空；sourceUrl 要来自这次读到的网页；answers 里的数字和真假值（true/false）不要加引号。', '每次模型回复最多 2 条工具请求，工具一共最多调用 4 次，模型调用次数不超过运行设置里的上限（2–6 次）。'];
const { mailing, timetable, prices, lostAndFound, parcels } = STATION_CABINET;
const readTask = (material: StationCabinetMaterial) => input(`请调用 read_webpage 读取《${material.name}》：${material.url}，并把实际读取结果接到输出。`);
const page = (material: StationCabinetMaterial) => ({ topic: material.topic, url: material.url, answers: Object.fromEntries(material.facts.map(fact => [fact.field, fact.answer])) });
const cardsHead = '请实际读取以下全部资料，再只输出纯 JSON {"cards":[{"topic":"...","title":"...","sourceUrl":"...","notes":"...","answers":{}}]}。title、notes 非空，sourceUrl 对应本次工具来源；topic 恰好齐全且不重复。';
/**
 * 客人的来信。它是题面，原样交给模型，也原样显示给学习者看。
 * format 是信开头那段格式要求：显示时挪到信下面，单独标一行“附：资料卡格式”，交给模型的还是 text 原文。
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
/** 第三关的信：寄厚信的客人那封给了网址，练习两轮都用它；时刻表那封就是那道题。 */
export const TOOL_LETTERS = {
  mailing: { from: '一位寄厚信的客人', text: `请问一封信最重能寄多少？《${mailing.name}》在这里：${mailing.url}` },
  timetable: { from: '赶船的客人', text: String(readTask(timetable).task.currentInput) },
} satisfies Record<string, GuestLetter>;
/** 第四关的通关题：三件事的资料卡。导入也用这封信。 */
const LOOP_THREE_PAGES: CanvasTask = { caseId: 'loop-three-pages', title: '三件事的资料卡', input: input(`${cardsHead}《${prices.name}》${prices.url} → topic prices：answers.urgentLetterPrice 是一封加急信几元，数字；answers.receiptFree 表示回执是不是不收钱，布尔值。《${lostAndFound.name}》${lostAndFound.url} → topic lostAndFound：answers.keepDays 是失物保管多少天，数字；answers.feeCharged 表示领取失物收不收钱，布尔值。《${parcels.name}》${parcels.url} → topic parcels：answers.freeStorageDays 是包裹免费保管几天，数字；answers.proxyPickupAllowed 表示能不能托人代领，布尔值。`), requirements: loop, expected: { pages: [page(prices), page(lostAndFound), page(parcels)] } };
/** 两件事的资料卡：不是正式题，第四关练习第 3 轮拿它当核对标准。 */
export const LOOP_TWO_PAGES: CanvasTask = { caseId: 'loop-two-pages', title: '两件事的资料卡', input: input(`${cardsHead}《${mailing.name}》${mailing.url} → topic mailing：answers.maxLetterGrams 是一封平信最重多少克，数字；answers.liquidAllowed 表示信封里能不能装液体，布尔值。《${timetable.name}》${timetable.url} → topic timetable：answers.harborRunsPerDay 是码头线每天发几班，数字；answers.foothillRunsOnSunday 表示山脚线周日发不发车，布尔值。`), requirements: loop, expected: { pages: [page(mailing), page(timetable)] } };
/** 第四关的信：导入和通关是同一封三件事的信；练习三轮用原来的三个问题。 */
export const LOOP_LETTERS = {
  three: { from: '爱问问题的客人', text: String(LOOP_THREE_PAGES.input.task.currentInput), format: cardsHead },
  return: { from: '一位寄厚信的客人', text: BUILD_LOOP_PROMPTS[1] },
  reply: { from: '一位寄厚信的客人', text: BUILD_LOOP_PROMPTS[2] },
  two: { from: '要两份资料的客人', text: BUILD_LOOP_PROMPTS[3] },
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
  // 第三关有四个任务：借阅单（不运行）、她填单子（练习第 1 轮）、替她去取（练习第 2 轮）、换一份资料（通关检验，只有这一道）。
  { levelId: 'call-tools', taskSetId: 'canvas-call-tools', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 2, teachingFirst: false, cases: [
    { caseId: 'tool-timetable', title: '换一份资料', input: input(TOOL_LETTERS.timetable.text), requirements: tool, expected: { url: timetable.url } },
  ] },
  // 第四关有四个任务：递回她手上、看完再回、查完再查（练习第 1–3 轮），三件事的资料卡（通关检验，只有这一道）。
  { levelId: 'build-loop', taskSetId: 'canvas-build-loop', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 3, teachingFirst: false, cases: [LOOP_THREE_PAGES] },
];
export function getCanvasTaskSet(levelId: string): CanvasTaskSet | undefined { const set = sets.find(item => item.levelId === levelId); return set && structuredClone(set); }
export function getCanvasTask(levelId: string, caseId: string): CanvasTask | undefined { return getCanvasTaskSet(levelId)?.cases.find(item => item.caseId === caseId); }
export function canvasLevelNumber(levelId: string): 1 | 2 | 3 | 4 | undefined { const i = CANVAS_LEVEL_IDS.findIndex(id => id === levelId); return i < 0 ? undefined : (i + 1) as 1 | 2 | 3 | 4; }
