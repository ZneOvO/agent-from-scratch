import { NEW_MODEL_OUTPUT_TOKENS } from '@agent-learning/contracts';
import { z } from 'zod';
import { INITIAL_LEVEL_LIMITS, LevelManifestSchema } from '@agent-learning/contracts';
import type { ConversationRevision, FixedInput, Message, TeachingContent } from '@agent-learning/contracts';
import { COMPOSE_LETTERS } from './canvas-tasks';
import { EMPTY_ENDPOINT, EMPTY_MODEL, ref } from './connect-model';

/** 第二关三轮练习的来信，和 canvas-tasks.ts 里的 COMPOSE_LETTERS 是同一份。 */
export const COMPOSE_INPUTS = [COMPOSE_LETTERS.badge.text, COMPOSE_LETTERS.count.text, COMPOSE_LETTERS.form.text] as const;
/** 第二关任务 3 填进工牌的格式要求。只写字段和类型，不写哪位客人、几次几封：换一位客人，同一张工牌还要能用。 */
export const COMPOSE_FORMAT = '只输出一个 JSON 对象，不要代码块，不要解释。字段：destination（寄到哪里，文字），timesPerWeek（每周寄几次，数字），lettersPerTime（每次寄几封，数字），reminders（三条寄信提醒，文字）。按聊天记录和最新的信，写最新的情况。';
export const DESTINATION_RULE = 'destination 为字符串，去除首尾空白后包含“码头镇”三个字';
export const DESTINATION_EXAMPLES = '例如 码头镇、寄往码头镇、码头镇的奶奶家 均可；空白、只写“码头”或写成山脚村不可。这里只检查有没有这三个字，不判断整句的意思。';
export function hasDestination(value: string): boolean { return value.trim().includes('码头镇'); }
export const JSON_INSTRUCTION = `只输出纯 JSON，不要代码围栏或解释。${DESTINATION_RULE}。timesPerWeek 为数字 3，lettersPerTime 为数字 2，reminders 恰好三个非空字符串。保留历史中的目的地、每次几封与每周次数。`;
// The disclosed result schema is shared by the card and the private judge. Extra
// fields are ignored, never repaired; only JSON.parse consumes the whole reply.
export const MailingFormSchema = z.object({ destination: z.string({ error: 'destination 必须是包含“码头镇”的字符串' }).refine(hasDestination, `${DESTINATION_RULE}。例如 寄往码头镇 可通过，山脚村 不通过。`), timesPerWeek: z.literal(3, { error: 'timesPerWeek 应为数字 3' }), lettersPerTime: z.literal(2, { error: 'lettersPerTime 应为数字 2' }), reminders: z.array(z.string().refine(value => value.trim().length > 0, '每条提醒必须是非空字符串')).length(3, 'reminders 应恰好包含三条提醒') });
export function parseMailingForm(text: string) {
  let value: unknown;
  try { value = JSON.parse(text.trim()); } catch { return { ok: false as const, problems: [{ field: 'JSON', message: '整段回复不是有效 JSON。检查 system 的纯 JSON 要求和消息预览；不会剥离围栏或自动修补。' }] }; }
  const parsed = MailingFormSchema.safeParse(value);
  return parsed.success ? { ok: true as const, form: parsed.data } : { ok: false as const, problems: parsed.error.issues.map(issue => ({ field: issue.path.join('.') || 'JSON', message: issue.message })) };
}
export type TextRole = 'system' | 'user' | 'assistant';
export function composeMessagesInput(conversation: ConversationRevision, roles: { system: TextRole; current: TextRole } = { system: 'system', current: 'user' }): FixedInput {
  const messages: Message[] = [...(conversation.system ? [{ role: roles.system, content: conversation.system }] : []), ...conversation.history, { role: roles.current, content: conversation.currentInput }];
  return { inputVersion: '1.0.0', task: { prompt: conversation.currentInput, round: conversation.teachingRound }, messages, conversationRevisionId: conversation.revisionId, conversationGeneration: conversation.generation };
}
export function composeInputProblem(input: FixedInput): { field: string; message: string } | undefined {
  const count = (value: string) => [...value].length;
  if (typeof input.task.prompt !== 'string' || !Number.isInteger(input.task.round) || Number(input.task.round) < 1 || Number(input.task.round) > 4 || Object.keys(input.task).some(key => !['prompt', 'round'].includes(key))) return { field: 'input', message: '消息教学输入缺少当前输入或 1–4 轮编号。' };
  if (input.messages.some(message => message.role === 'system' && count(message.content) > 2000)) return { field: '系统提示词', message: 'system 超过 2,000 个 Unicode 字符；请缩短，未截断历史，也未调用模型。' };
  if (count(input.task.prompt) > 2000 || input.messages.some(message => message.role === 'user' && count(message.content) > 2000)) return { field: '当前输入', message: '新增 user 输入超过 2,000 个 Unicode 字符；请缩短，未截断历史，也未调用模型。' };
  if (input.messages.reduce((total, message) => total + count(message.content ?? ''), 0) > 24000) return { field: '消息预览', message: '消息合计超过 24,000 个 Unicode 字符。请亲手整理历史；本次零调用，不自动裁剪。' };
  if (input.messages.some(message => message.role === 'tool' || (message.role === 'assistant' && message.tool_calls?.length))) return { field: '消息预览', message: '本关只组织文本消息；工具调用在第三关学习。' };
  return undefined;
}
export const composeMessagesLevel = LevelManifestSchema.parse({
  id: 'compose-messages', version: '1.0.0', contractVersion: '1.0.0', title: '组装消息', prerequisites: ['connect-model'],
  teaching: { objective: '亲手决定模型这次看到了什么', instructions: ref('compose-messages-guide'), hints: [ref('compose-messages-hint-1'), ref('compose-messages-hint-2'), ref('compose-messages-hint-3')], firstVisitPrompt: '你了解 system、user、assistant 的角色和会话历史吗？' },
  starter: { imports: [{ fromLevelId: 'connect-model', select: 'modelBindings', capabilityRefs: [] }], template: { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: [{ bindingId: 'model', kind: 'model', endpoint: EMPTY_ENDPOINT, model: EMPTY_MODEL, options: {} }], agents: [{ id: 'main', role: 'main', flow: { entryNodeId: 'messages', nodes: [
    { id: 'messages', kind: 'messages.build', version: '1.0.0', config: { mode: 'provided', autoHistory: false }, inputs: { messages: { kind: 'input', path: ['messages'] } } },
    { id: 'call', kind: 'llm.call', version: '1.0.0', config: { bindingId: 'model', maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS, tools: [], requiredCapabilities: ['streaming'] }, inputs: { messages: { kind: 'output', nodeId: 'messages', port: 'messages' } } },
    { id: 'finish', kind: 'finish', version: '1.0.0', config: {}, inputs: { value: { kind: 'output', nodeId: 'call', port: 'text' } } }
  ], edges: [{ from: 'messages', exit: 'next', to: 'call' }, { from: 'call', exit: 'next', to: 'finish' }] } }] } },
  authoring: { view: { kind: 'compose-messages', version: '1.0.0' }, rules: { availableCapabilities: ['messages.build', 'llm.call', 'finish'].map(ref), editableSlots: [
    { slotId: 'endpoint', path: ['bindings', '0', 'endpoint'], label: '服务地址', control: 'text' }, { slotId: 'model-name', path: ['bindings', '0', 'model'], label: '模型名称', control: 'text' },
    { slotId: 'auto-history', nodeId: 'messages', path: ['config', 'autoHistory'], label: '自动历史配置', control: 'toggle' }
  ], limits: { ...INITIAL_LEVEL_LIMITS['compose-messages'] }, allowedBindingKinds: ['model'], allowedTools: [], maxAgents: 1 } },
  challenge: { goal: '四轮逐步更新寄信登记单，第四轮同次回复满足纯 JSON 规则', restrictions: ['前三轮完整文本只推进教学，第 4 轮才正式评测', DESTINATION_RULE, DESTINATION_EXAMPLES, 'timesPerWeek = 数字 3；lettersPerTime = 数字 2', 'reminders 恰好三项非空字符串，提醒内容自由；额外字段不参与评分', '整段回复直接解析 JSON，不剥围栏、不自动修补、不额外评分调用', 'system 与新 user 各 2,000 字符，消息合计 24,000，输出 32768 tokens，5 分钟没有新内容算超时'], limits: { ...INITIAL_LEVEL_LIMITS['compose-messages'] } },
  scenario: ref('model-input'), evaluator: ref('compose-messages-plan'), evaluation: { trials: 1, requiredSuccesses: 1 }, rewards: [ref('messages.build')], allowedPurposes: ['teaching', 'evaluation']
});
export const composeMessagesTeaching: TeachingContent = { ...ref('compose-messages-guide'), title: '四轮把消息组织起来', images: [], markdown: `# 模型这次看到了什么
点击组件图的“消息组装”，在“组织消息”Tab 编辑角色与当前输入。第一关通过的模型配置已经继承，需要重绑时打开 LLM Call 的“配置”Tab；LLM 输入只读预览上游消息。模型服务不会替你记住过去的问题；本次请求中加入了什么，它才能看到什么。本关首轮没有预填助手回复。
## 1 · 建立真实首次问答
在系统提示词中亲手写简单职责，例如“你是驿站登记台的员工”。将它的角色选为 system；当前输入选择 user，说出要往哪里寄信。预览中应看到两条分别带角色的消息。点击“运行第 1 轮”只发出一次请求。
收到完整文本后，观察是否围绕寄往码头镇的信；前三轮不评分。打开新解锁的“会话历史”Tab，点击“将回复加入历史”：本次 user 输入和真实 assistant 回复各进入一次，保存成功后自动进入第 2 轮并选中“组织消息”Tab；进入第 4 轮时自动选中“输出格式”。推进不会发起模型请求。
## 2 · 保留目的地，补充封数
输入“每次寄 2 封”。历史中的第一条 user 保存目的地，assistant 保存实际旧回复。旧消息可以编辑角色、排序和展开查看。推荐顺序是 system → 历史 user/assistant → 当前 user。
想观察遗漏历史的影响，可在保留旧运行记录的情况下移除或调整消息再运行。我们不按结构硬性评分；请从回复和实际请求轨迹观察差别。
## 3 · 再修改安排
把第二轮真实回复加入历史，再提出每周寄三次。保持寄往码头镇和每次 2 封。如果漏掉当前输入，模型看不到这次更改；如果误设 assistant 角色，含义也不同。消息预览完整展示每条角色和内容，不把历史拼成一个文字前缀。
## 4 · 用 system 规定输出格式
此时才在 system 中追加纯 JSON 要求，保留以前问答，并请求写出最新的登记单。
字段与类型：${DESTINATION_RULE}。${DESTINATION_EXAMPLES} timesPerWeek 为数字 3，lettersPerTime 为数字 2，reminders 为三项非空字符串数组。数字不能写成字符串；不要 Markdown 代码围栏或前后解释。提醒写什么自由，额外字段不评分。
点击“运行第 4 轮并评测”直接判定这一次真实回复，不再生成一次，不调用评分模型。卡片与原始回复同时可看，错误定位到相应字段。失败后可改消息纠正；前三轮从来不算通关成绩。
## 回到任意轮
“会话历史”Tab 保留尝试与回退入口。每次请求都保留发送前的 system、历史、当前输入与角色配置。选择任意记录的“恢复发送前消息”可从那里继续，后续旧记录仍可回看。运行中恢复会先停止，再创建新消息 generation；迟到结果只能留在旧记录中。
## 通关之后
解锁消息组装和“自动拼装会话历史”，默认开启。它只影响之后启动的完整文本对，各加一次；完整但错误的 JSON 也可留作纠正。停止、超时或断连的部分回复不进入历史。开关不会补入旧记录，也不会自动发起下一次调用。可以关闭继续手动练习。
原被测方案和消息永久保持当时内容，开关写入之后的草稿。第三关只继承非敏感模型配置与消息结构，用自己的任务输入，寄信登记的练习历史留在第二关。
## 限制与代码
system 与每条新增 user 各最多 2,000 个 Unicode 字符，全部内容 24,000；输出 32768 tokens，5 分钟没有新内容算超时，一次点击一次请求。超限直接提示，不裁剪历史；实际 tokens 以服务返回为准。
消息预览旁的代码关联显示同一 input.messages 如何进入 messages.build、llm.call 和 finish。点击“检查方案与代码”可查看正式编译产物与 SourceMap；可排列消息会原样进入请求。` };
export const composeMessagesHints: TeachingContent[] = [
  { ...ref('compose-messages-hint-1'), title: '提示 1 · 找到缺少的消息', images: [], markdown: `# 先检查角色与顺序\nsystem 是持续要求，user 是你的输入，assistant 是模型真实回复。第一轮不需要历史；后续轮先显式加入真实回复，再加入新 user 输入。消息预览里还能找到码头镇、每次 2 封与每周三次吗？\n${DESTINATION_RULE}。${DESTINATION_EXAMPLES}` },
  { ...ref('compose-messages-hint-2'), title: '提示 2 · 第三轮的格式要求', images: [], markdown: `# 第三轮才补充格式\n在第三轮解锁的“输出格式”Tab 的 system 中添加：${JSON_INSTRUCTION}\n${DESTINATION_EXAMPLES}\n仅添加格式，不要把参考答案写成假 assistant 历史。JSON 不通过时查看具体字段，再检查是否遗漏了历史要求。` },
  { ...ref('compose-messages-hint-3'), title: '提示 3 · 完整操作参考', images: [], markdown: `# 逐轮操作\n1. system 写“你是驿站登记台的员工”，user 写“${COMPOSE_INPUTS[0]}”，运行并显式加入真实回复。\n2. 新 user 写“${COMPOSE_INPUTS[1]}”，运行并显式加入真实回复。\n3. system 增加“${JSON_INSTRUCTION}”，新 user 写“${COMPOSE_INPUTS[2]}”，运行并评测。\n允许的结果形状：{ "destination": "码头镇", "timesPerWeek": 3, "lettersPerTime": 2, "reminders": ["信封上写清收信人", "每封不超过 20 克", "傍晚五点前交到登记台"] }。${DESTINATION_EXAMPLES} 提醒可完全不同；不要把此示例冒充真实旧回复。` }
];
