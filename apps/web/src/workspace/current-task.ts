import type { SessionArchive } from '@agent-learning/contracts';
import type { CanvasCatalog } from './canvas-api';
import type { CanvasRunView } from './canvas-api';
import type { RuntimeProjection } from './runtime-projection';
import type { CanvasLearningDraft } from './canvas-store';

const teachingRequirements: Record<string, readonly string[]> = {
  'connect-model': ['本轮用户消息经过连线进入 LLM Call，模型只调用一次，不用工具。', '模型的回答经过连线到达实际输出。运行结束后点“评测”。'],
  'compose-messages': ['系统提示、之前的对话和这次的问题都接进消息组装，再交给 LLM Call。', '模型只调用一次，不用工具；回答接到实际输出。', '评测通过后，把这次问答加入历史，进入下一轮。自己编的示例对话不算数。'],
  'call-tools': ['写好 read_webpage 工具的用途；网址参数的类型选“字符串”，勾上“网址必须填写”，写好网址参数说明，再点“确认工具定义”。LLM Call 里勾上“能提出工具请求”。', '模型调用一次，提出一条读网页的请求；程序真正读取一次网页。', '把工具结果接到实际输出，不用再让模型总结。'],
  'build-loop': ['你来设置从哪里开始运行，并连好执行线；问题经过连线进入模型，结果经过连线到达实际输出。', '工具结果要原样交回给模型：历史回传会保留模型的请求和对应的工具结果。'],
};
/** Public content is read directly from the catalog; no sample can replace draft input. */
export function canvasTaskPresentation(level: string, draft: CanvasLearningDraft, catalog?: CanvasCatalog) {
  const task = catalog?.taskSet.cases.find(item => item.caseId === draft.caseId);
  if (task) return { identity: task.title, input: String(task.input.task.currentInput), history: task.input.task.history, requirements: task.requirements, expected: task.expected, source: '这道题的问题（固定）' };
  const requirements = [...(teachingRequirements[level] ?? [])];
  if (level === 'compose-messages' && draft.round === 3) requirements.push('整段回答是一个 JSON 对象：destination 包含码头镇；timesPerWeek 是数字 3；lettersPerTime 是数字 2；reminders 是三条不为空的文字。不要加 ``` 代码块。');
  if (level === 'build-loop') requirements.push(draft.round === 1 ? '第 1 轮：模型调用一次、读一次网页，把历史回传送出的消息接到实际输出。' : draft.round === 2 ? '第 2 轮：接着上一轮的对话再问一次模型，不再读网页，输出模型的文字回答。' : '第 3 轮：信里只给一份资料的网址，顺着资料里写的网址再读一份；没有工具请求时，从“无请求”出口输出 JSON 资料卡。读了几份就做几张卡，sourceUrl 是这次读到的网址；《转寄单填写说明》的答案是 formDaysAhead=2、proxySubmitAllowed=false，《转寄续办办法》的答案是 renewalFee=2、renewAfterExpiryAllowed=false；title 和 notes 不能为空。一次运行总共最多 4 次工具调用。');
  return { identity: `第 ${draft.round} 轮练习`, input: draft.currentInput, history: level === 'build-loop' && draft.round === 2 ? undefined : draft.history, requirements, expected: undefined, source: level === 'build-loop' && draft.round === 2 ? '问题；之前的对话来自上一轮的运行' : '练习用的问题' };
}
/** Suppress only a stale launch acknowledgement, preserving errors and edit warnings. */
export function visibleRunNotice(notice: string, status?: string) {
  return status && ['completed', 'failed', 'cancelled', 'interrupted'].includes(status) && /^(本次)?运行已启动[；。]/.test(notice) ? '' : notice;
}
/** SSE may confirm termination before the durable reader catches up. This changes
 * presentation only; the original evaluation/persistence barriers still decide actions. */
export function canvasRunFeedback(run: Pick<CanvasRunView, 'runId' | 'status' | 'persistence'> | null, runtime: Pick<RuntimeProjection, 'runId' | 'status'> | null, readFailed: boolean, evaluable: boolean) {
  const terminal = (value?: string) => value && ['completed', 'failed', 'cancelled', 'interrupted'].includes(value);
  const status = runtime?.runId === run?.runId && terminal(runtime?.status) ? runtime!.status : run?.status;
  const saved = run?.status === status && run?.persistence === 'durable';
  const label = status === 'completed' ? !saved ? '运行完成 · 正在保存结果' : evaluable ? '运行完成 · 可以评测了' : '运行完成' : status === 'failed' ? '运行失败' : status === 'cancelled' ? '已停止' : status === 'interrupted' ? '运行被中断' : status === 'running' ? '运行中' : status === 'queued' ? '等待执行' : '还没运行';
  return { status, label: readFailed ? `${terminal(status) ? label + ' · ' : ''}读取结果失败` : label };
}
/** Identity is mandatory: selected B must never borrow active A's consumed input. */
export function sessionTaskInputs(archive: SessionArchive | null, selectedSession: string, runId?: string) {
  if (!archive || archive.session.agentSessionId !== selectedSession) return [];
  return archive.inputs.filter(input => input.agentSessionId === selectedSession && (!runId || input.consumedByRunId === runId));
}
export function latestSessionReport(archive: Pick<SessionArchive, 'reports'> | null) {
  const reports = [...archive?.reports ?? []].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  // Equal creation times do not establish which Run is newest.
  return reports.length > 1 && Date.parse(reports[0]!.createdAt) === Date.parse(reports[1]!.createdAt) ? undefined : reports[0];
}
