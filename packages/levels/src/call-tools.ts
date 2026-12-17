import { NEW_MODEL_OUTPUT_TOKENS } from '@agent-learning/contracts';
import { INITIAL_LEVEL_LIMITS, LevelManifestSchema, ToolDeclarationSchema } from '@agent-learning/contracts';
import type { FixedInput, JsonSchema, SolutionSpec, TeachingContent, ToolDeclaration } from '@agent-learning/contracts';
import { EMPTY_ENDPOINT, EMPTY_MODEL, ref } from './connect-model';
import { STATION_CABINET } from './station-cabinet';

/** 第三关练习读的资料：驿站资料柜里的《寄信须知》。 */
export const TOOL_TASK_URL = STATION_CABINET.mailing.url;
export const TOOL_TASK_PROMPT = `请使用 read_webpage 读取《${STATION_CABINET.mailing.name}》：${TOOL_TASK_URL}。只提出一次工具调用，url 取自任务中的网页地址。`;
export const TOOL_SYSTEM = '你是网页阅读助手。需要读取网页时，使用提供的工具。';
export const TOOL_PARAMETERS: JsonSchema = { type: 'object', properties: { url: { type: 'string', description: '' } }, required: ['url'], additionalProperties: false };
export function webpageDeclaration(description = '', urlDescription = ''): ToolDeclaration {
  return { type: 'function', function: { name: 'read_webpage', description, parameters: { ...structuredClone(TOOL_PARAMETERS), properties: { url: { type: 'string', description: urlDescription } } } } };
}
export function toolDeclaration(solution: Pick<SolutionSpec, 'agents'>): ToolDeclaration {
  const call = solution.agents[0]!.flow.nodes.find(node => node.id === 'call');
  return ToolDeclarationSchema.parse((call?.config.tools as unknown[])?.[0]);
}
/** An attempt uses this level's text only. Prior conversations are never accepted. */
export function callToolsInput(prompt = TOOL_TASK_PROMPT, system = TOOL_SYSTEM): FixedInput {
  return { inputVersion: '1.0.0', task: { prompt }, messages: [...(system ? [{ role: 'system' as const, content: system }] : []), { role: 'user', content: prompt }], conversationRevisionId: null, conversationGeneration: null };
}
export function callToolsInputProblem(input: FixedInput): { field: string; message: string } | undefined {
  const prompt = input.task.prompt;
  if (typeof prompt !== 'string' || Object.keys(input.task).some(key => key !== 'prompt')) return { field: '任务', message: '本关任务必须保存本次输入；目标 URL 来自课程规则。' };
  const messages = input.messages;
  if (!(messages.length === 1 || messages.length === 2) || messages.at(-1)?.role !== 'user' || messages.at(-1)?.content !== prompt || (messages.length === 2 && messages[0]?.role !== 'system')) return { field: '消息预览', message: '每次独立发送本关 system 与当前 user，不携带第二关历史或旧工具对话。' };
  if ([...prompt].length > 2000 || messages.some(message => message.role === 'system' && [...message.content].length > 2000) || messages.reduce((sum, message) => sum + [...(message.content ?? '')].length, 0) > 24000) return { field: '消息预览', message: 'system 与当前 user 各最多 2,000 个 Unicode 字符，全部消息 24,000。超限零调用，不截断。' };
  return undefined;
}
/** Preserve the task meaning of paths/queries while ignoring presentation-only parts. */
export function normalizeTaskUrl(value: string): string | undefined {
  try { const url = new URL(value); if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return undefined; url.hash = ''; return url.href; } catch { return undefined; }
}
const declaration = webpageDeclaration();
export const callToolsLevel = LevelManifestSchema.parse({
  id: 'call-tools', version: '1.0.0', contractVersion: '1.0.0', title: '调用工具', prerequisites: ['compose-messages'],
  teaching: { objective: '让模型提出参数，由程序真正读取网页', instructions: ref('call-tools-guide'), hints: [ref('call-tools-hint-1'), ref('call-tools-hint-2'), ref('call-tools-hint-3')], firstVisitPrompt: '你知道工具声明、模型请求和真正执行分别发生在哪里吗？' },
  starter: { imports: [{ fromLevelId: 'compose-messages', select: 'modelBindings', capabilityRefs: [] }, { fromLevelId: 'compose-messages', select: 'messageStructure', capabilityRefs: [] }], template: {
    schemaVersion: '1.0.0', entryAgentId: 'main', bindings: [{ bindingId: 'model', kind: 'model', endpoint: EMPTY_ENDPOINT, model: EMPTY_MODEL, options: {} }, { bindingId: 'webpage', kind: 'tool', tool: 'read_webpage', version: '1.0.0', schema: TOOL_PARAMETERS }], agents: [{ id: 'main', role: 'main', flow: { entryNodeId: 'messages', nodes: [
      { id: 'messages', kind: 'messages.build', version: '1.0.0', config: { mode: 'provided', autoHistory: true }, inputs: { messages: { kind: 'input', path: ['messages'] } } },
      { id: 'call', kind: 'llm.call', version: '1.0.0', config: { bindingId: 'model', maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS, tools: [declaration], requiredCapabilities: ['streaming', 'toolCalls'] }, inputs: { messages: { kind: 'output', nodeId: 'messages', port: 'messages' } } },
      { id: 'requests', kind: 'tools.requests', version: '1.0.0', config: {}, inputs: { response: { kind: 'output', nodeId: 'call', port: 'response' } } },
      { id: 'execute', kind: 'tools.execute', version: '1.0.0', config: { bindings: [{ name: 'read_webpage', bindingId: 'webpage', parameters: TOOL_PARAMETERS }], maxRequests: 1 }, inputs: { requests: { kind: 'output', nodeId: 'requests', port: 'requests' } } },
      { id: 'finish', kind: 'finish', version: '1.0.0', config: {}, inputs: { value: { kind: 'output', nodeId: 'execute', port: 'results' } } }
    ], edges: [{ from: 'messages', exit: 'next', to: 'call' }, { from: 'call', exit: 'next', to: 'requests' }, { from: 'requests', exit: 'next', to: 'execute' }, { from: 'execute', exit: 'next', to: 'finish' }] } }]
  } },
  authoring: { view: { kind: 'call-tools', version: '1.0.0' }, rules: {
    availableCapabilities: ['messages.build', 'llm.call', 'tools.requests', 'tools.execute', 'finish'].map(ref), editableSlots: [
      { slotId: 'endpoint', path: ['bindings', '0', 'endpoint'], label: '服务地址', control: 'text' }, { slotId: 'model-name', path: ['bindings', '0', 'model'], label: '模型名称', control: 'text' },
      { slotId: 'message-mode', nodeId: 'messages', path: ['config', 'mode'], label: '消息组装结构', control: 'text' },
      { slotId: 'tool-purpose', nodeId: 'call', path: ['config', 'tools', '0', 'function', 'description'], label: '工具用途', control: 'textarea' },
      { slotId: 'tool-url-description', nodeId: 'call', path: ['config', 'tools', '0', 'function', 'parameters', 'properties', 'url', 'description'], label: 'url 参数说明', control: 'textarea' },
      { slotId: 'executor-url-description', nodeId: 'execute', path: ['config', 'bindings', '0', 'parameters', 'properties', 'url', 'description'], label: '执行参数说明', control: 'textarea' },
      { slotId: 'binding-url-description', path: ['bindings', '1', 'schema', 'properties', 'url', 'description'], label: '绑定参数说明', control: 'textarea' }
    ], limits: { ...INITIAL_LEVEL_LIMITS['call-tools'] }, allowedBindingKinds: ['model', 'tool'], allowedTools: [ref('read_webpage')], maxAgents: 1
  } },
    challenge: { goal: '通过模型的一次工具请求，真正读取指定网页并取得非空标题与正文', restrictions: ['固定 read_webpage；亲手填写用途、选择 url 字符串类型并确认必填、填写参数说明', 'URL 实际值由模型从任务理解后提出，不写在参数 schema 中', '完整响应才校验：无调用、未知、参数错误或多个调用都失败；多调用全部零执行', '每次最多模型一次 / 5 分钟没有新内容算超时 / 32768 tokens，网页一次 / 30 秒；整体 60 分钟', '因输出上限结束（length）本次失败，即使参数恰好完整', 'HTML 网络实体和解压内容各 2 MiB，最多 5 次受控重定向；不截断通过', '只显示读取结果，不自动回传模型、不总结；再次点击是独立尝试'], limits: { ...INITIAL_LEVEL_LIMITS['call-tools'] } },
  scenario: ref('model-input'), evaluator: ref('call-tools-source'), evaluation: { trials: 1, requiredSuccesses: 1 }, rewards: [ref('tools.requests'), ref('tools.execute')], allowedPurposes: ['evaluation']
});
export const callToolsTeaching: TeachingContent = { ...ref('call-tools-guide'), title: '从声明到真正读取', images: [], markdown: `# 工具让程序执行模型提出的请求
模型只生成文字和结构化工具请求。真正联网的是程序中的 HTTP + Readability 执行器；无需创建网页服务账号或 MCP 连接。
先点击图中的 read_webpage 工具，在“工具声明”Tab 编辑。LLM Call 的“配置”随时可返回；所有教学入口在当前功能底部。
## 1 · 描述工具用途
名称固定为 read_webpage。亲手写清它适合做什么，例如“读取公开静态网页的标题、正文与来源信息”。这段 description 给模型决定何时使用；它不是网页内容，也不会执行代码。
## 2 · 声明参数
参数名 url 固定。选择 string，确认它是必填，再写说明，例如“从用户任务中取出的完整公开网页 URL”。声明 JSON 的 properties 描述类型和意义，required 表示缺少时不可调用。实际地址不要填在 schema 里；它会出现在模型返回的 arguments 中。
填完后点击“确认工具声明”，确认只关联当前声明，不调用模型。修改声明后需重新确认。
## 3 · 阅读任务与预览
确认后打开“消息组装”的“组织消息”Tab，编辑唯一的 system/user 输入；LLM 页只有上游只读预览。
目标是 ${TOOL_TASK_URL}。本关继承第二关通过的模型配置与消息组装结构，但每次只发送本关 system 和 user。第二关的寄信登记单、上次工具请求、工具结果都不会进入这次消息。自动历史能力已经解锁，但独立工具任务不自动带历史。
## 4 · 运行一次，按 Tab 核对证据
工具模块的“工具声明”显示你填写的 JSON；同次完整结果解锁“实际请求”Tab，显示名称、ID 与 arguments；“执行结果”Tab 在实际结果或终止诊断到达后开放，显示 requestedUrl、重定向链、finalUrl、时间、标题和正文。模型普通文字单独显示，自称已读过网页不能作为证据。
先等模型完整结束，再检查工具名与参数。缺少 url、url 类型错误、无调用、未知工具或多个调用都不能通过。多个调用全部不执行，不挑第一个、不修补半条参数。可改用途或任务说明，再手动发起独立尝试；旧记录仍在。
## 5 · 判定真实来源
实际请求必须是任务指定 URL。scheme/host 大小写、默认端口和片段不影响匹配，path 和 query 保留意义。允许工具在受控公开地址间重定向，但另一个网页不算完成。判定使用后端可信记录关联这次模型请求与网页调用，并要求非空标题和正文；标题可能随网站更新，不按固定字符串评分。
工具仅解析静态 HTML，不运行页面脚本。正文按段落、列表和代码块展示。HTTP 错误、非 HTML、没有正文、超限均给失败原因；主动停止或明确外部中断是未完成，迟到结果不能改写终态。
## 限制与观察
一次模型请求，5 分钟没有新内容算超时，输出 32768 tokens；一次网页读取，30 秒。HTML 网络实体与解压内容各最多 2 MiB，最多 5 次重定向，整体 60 分钟。system 与新 user 各 2,000 Unicode 字符，全部消息上限 24,000；超限不裁剪。模型因输出上限结束（length）时，本次失败，即使参数恰好完整；部分工具参数也不能通过。实际 token 用量以服务返回为准。
## 这里结束，不自动总结
当前骨架是消息 → 单次模型 → 提取请求 → 单次工具执行 → 显示结果。没有把结果追加后再调用模型的边，所以不会自动总结，也不会额外收费。通关保存你实际通过的工具定义、绑定与消息结构，解锁工具请求与单次工具执行，供后续版本导入。
通关后可以进入第四关“构建循环”，显式把工具结果回传给模型，再搭建自动循环。前三关运行方式保持不变。` };
export const callToolsHints: TeachingContent[] = [
  { ...ref('call-tools-hint-1'), title: '提示 1 · 先看模型知道什么', images: [], markdown: '# 对照定义与任务\n工具用途有没有说明读取网页？url 的说明有没有让模型从当前任务取完整地址？地址在 user 输入中；schema 只有类型和含义。模型只回复普通文字时，先检查这里。' },
  { ...ref('call-tools-hint-2'), title: '提示 2 · 检查实际请求', images: [], markdown: '# 一条完整请求\n工具名应为 read_webpage，arguments 应是完整 JSON 对象，含必填字符串 url。不要手改模型证据；修改定义或输入后亲手重试。多个请求会全部拒绝。' },
  { ...ref('call-tools-hint-3'), title: '提示 3 · 填写参考', images: [], markdown: `# 参考操作\n用途：“读取公开静态网页的标题、正文与来源信息”。url 类型选择 string，勾选必填，参数说明：“从用户任务中取出的完整公开网页 URL”。点击“确认工具声明”后到消息组装填写当前输入：“${TOOL_TASK_PROMPT}”。\n运行后核对模型实际 arguments 与 requestedUrl。代码块应保留缩进。读取结果只显示；没有第二次模型调用。` }
];
