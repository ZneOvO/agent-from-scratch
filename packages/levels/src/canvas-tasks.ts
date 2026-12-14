import type { FixedInput, JsonObject, Message } from '@agent-learning/contracts';

export const CANVAS_TASKSET_VERSION = '2.0.0' as const;
export const CANVAS_EVALUATOR_VERSION = '2.0.0' as const;
export const CANVAS_LEVEL_IDS = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'] as const;
export type CanvasLevelId = typeof CANVAS_LEVEL_IDS[number];
export interface CanvasTask {
  caseId: string; title: string; input: FixedInput; requirements: string[];
  expected: JsonObject;
}
export interface CanvasTaskSet {
  taskSetId: string; taskSetVersion: typeof CANVAS_TASKSET_VERSION; levelId: CanvasLevelId;
  teachingRounds: number; cases: CanvasTask[];
}
export function canvasFixedInput(currentInput: string, history: Message[] = []): FixedInput {
  return { inputVersion: '1.0.0', task: { currentInput, history: JSON.parse(JSON.stringify(history)) }, messages: [], conversationRevisionId: null, conversationGeneration: null };
}
const input = canvasFixedInput;
const history = (user: string, assistant: string): Message[] => [{ role: 'user', content: user }, { role: 'assistant', content: assistant }];
const tutorial = 'https://docs.python.org/3/tutorial/';
const common = ['本轮用户消息要经过连线进入 LLM Call。', '模型的回答要经过连线到达实际输出。'];
const plan = ['整段回答是一个 JSON 对象：goal 包含学习主题；sessionsPerWeek 和 minutesPerSession 是要求的数字；activities 是三条不为空的文字。', '题目给出的之前的对话和这次的问题，都经过消息组装交给模型，保留各自的角色和先后顺序；模型只调用一次。'];
const tool = ['模型调用一次，提出一条 read_webpage 请求，网址就是题目里的网址；程序成功读取这个网页一次。', '把读到的结果接到实际输出，不用再让模型总结。'];
const loop = ['每个网页都要真的读到：用“是否有工具请求”、Tool Use 和历史回传，再连一条回到循环历史“再次执行”的线，让之后的模型调用看得到之前的工具结果。', '从“无请求”出口输出一个 JSON 对象：{cards:[{topic,title,sourceUrl,notes,answers:{...}}]}。每个主题一张卡，不多不少；title 和 notes 不能为空；sourceUrl 要来自这次读到的网页；answers 里的数字和真假值（true/false）不要加引号。', '每次模型回复最多 2 条工具请求，工具一共最多调用 4 次，模型调用次数不超过运行设置里的上限（2–6 次）。'];
const sets: CanvasTaskSet[] = [
  { levelId: 'connect-model', taskSetId: 'canvas-connect-model', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 1, cases: [
    { caseId: 'connect-explain', title: '解释 Agent', input: input('用两句话向初学者解释什么是 Agent。'), requirements: [...common, '模型调用一次，拿到不为空的回答就算通过；不给文笔打分，也不数句子。'], expected: {} },
    { caseId: 'connect-steps', title: '学习的三个步骤', input: input('给初学者列出开始学习 Agent 的三个简短步骤。'), requirements: [...common, '模型调用一次，拿到不为空的回答就算通过。'], expected: {} },
  ] },
  { levelId: 'compose-messages', taskSetId: 'canvas-compose-messages', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 4, cases: [
    { caseId: 'compose-carry', title: '保留历史条件', input: input('每周安排 3 次，按要求的统一 JSON 结构给计划。', history('我想学习 Python，每次学习 30 分钟。', '已记下学习 Python、每次 30 分钟。')), requirements: [...common, ...plan], expected: { goal: 'Python', sessionsPerWeek: 3, minutesPerSession: 30 } },
    { caseId: 'compose-override', title: '覆盖频率与时长', input: input('把频率改为每周 4 次，每次 20 分钟，目标保持不变；按统一 JSON 结构给计划。', history('我想学习 Python，每周 3 次，每次 30 分钟。', '已记下 Python、每周 3 次、每次 30 分钟。')), requirements: [...common, ...plan], expected: { goal: 'Python', sessionsPerWeek: 4, minutesPerSession: 20 } },
    { caseId: 'compose-transfer', title: '迁移到 SQL', input: input('调整为每周 5 次，其他条件不变；按统一 JSON 结构给计划。', history('我想学习 SQL，每周 2 次，每次 25 分钟。', '已记下 SQL、每周 2 次、每次 25 分钟。')), requirements: [...common, ...plan], expected: { goal: 'SQL', sessionsPerWeek: 5, minutesPerSession: 25 } },
  ] },
  { levelId: 'call-tools', taskSetId: 'canvas-call-tools', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 1, cases: [
    { caseId: 'tool-introduction', title: '读取 Python 入门页', input: input(`请调用 read_webpage 读取 ${tutorial}introduction.html，并把实际读取结果接到输出。`), requirements: tool, expected: { url: `${tutorial}introduction.html` } },
    { caseId: 'tool-floatingpoint', title: '读取浮点教程', input: input(`请调用 read_webpage 读取 ${tutorial}floatingpoint.html，并把实际读取结果接到输出。`), requirements: tool, expected: { url: `${tutorial}floatingpoint.html` } },
  ] },
  { levelId: 'build-loop', taskSetId: 'canvas-build-loop', taskSetVersion: CANVAS_TASKSET_VERSION, teachingRounds: 3, cases: [
    { caseId: 'loop-two-pages', title: '两页知识卡片', input: input(`请实际读取以下全部页面，再只输出纯 JSON {"cards":[{"topic":"...","title":"...","sourceUrl":"...","notes":"...","answers":{}}]}。title、notes 非空，sourceUrl 对应本次工具来源；topic 恰好齐全且不重复。${tutorial}introduction.html → topic arithmetic：answers.floorDivision 是 17 // 3 的数字结果，answers.remainder 是 17 % 3 的数字结果；${tutorial}controlflow.html → topic conditionals：answers.multipleElif 表示是否可有多个 elif，answers.elseOptional 表示 else 是否可省略，均为布尔值。`), requirements: loop, expected: { pages: [{ topic: 'arithmetic', url: `${tutorial}introduction.html`, answers: { floorDivision: 5, remainder: 2 } }, { topic: 'conditionals', url: `${tutorial}controlflow.html`, answers: { multipleElif: true, elseOptional: true } }] } },
    { caseId: 'loop-three-pages', title: '三页知识卡片', input: input(`请实际读取以下全部页面，再只输出纯 JSON {"cards":[{"topic":"...","title":"...","sourceUrl":"...","notes":"...","answers":{}}]}。title、notes 非空，sourceUrl 对应本次工具来源；topic 恰好齐全且不重复。${tutorial}floatingpoint.html → topic floatingpoint：answers.exactThreeTenths 表示 0.1+0.1+0.1 == 0.3 是否成立，answers.iscloseThreeTenths 表示用 math.isclose 比较是否接近；https://docs.python.org/3/library/json.html → topic json：answers.nullBecomesNone 表示 JSON null 是否转成 Python None，answers.dumpsReturnsString 表示 dumps 是否返回 str；https://docs.python.org/3/library/venv.html → topic venv：answers.isolatedByDefault 表示环境默认是否隔离，answers.activationRequired 表示直接指定环境内解释器时激活是否必需。所有 answers 均为布尔值。`), requirements: loop, expected: { pages: [{ topic: 'floatingpoint', url: `${tutorial}floatingpoint.html`, answers: { exactThreeTenths: false, iscloseThreeTenths: true } }, { topic: 'json', url: 'https://docs.python.org/3/library/json.html', answers: { nullBecomesNone: true, dumpsReturnsString: true } }, { topic: 'venv', url: 'https://docs.python.org/3/library/venv.html', answers: { isolatedByDefault: true, activationRequired: false } }] } },
  ] },
];
export function getCanvasTaskSet(levelId: string): CanvasTaskSet | undefined { const set = sets.find(item => item.levelId === levelId); return set && structuredClone(set); }
export function getCanvasTask(levelId: string, caseId: string): CanvasTask | undefined { return getCanvasTaskSet(levelId)?.cases.find(item => item.caseId === caseId); }
export function canvasLevelNumber(levelId: string): 1 | 2 | 3 | 4 | undefined { const i = CANVAS_LEVEL_IDS.findIndex(id => id === levelId); return i < 0 ? undefined : (i + 1) as 1 | 2 | 3 | 4; }
