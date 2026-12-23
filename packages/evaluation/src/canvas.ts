import { ModelRequestSchema, ModelResponseSchema, WebpageResultSchema, projectToolResult, sha256Hex, toolFailureDisposition, utf8ByteLength } from '@agent-learning/contracts';
import type { CallRecord, CanvasSourceMap, Diagnostic, ExecutionEvidence, FixedInput, JsonObject, JsonValue, MethodRevision, ModelResponse, PreparedRun, RunReport } from '@agent-learning/contracts';
import { LOOP_CHAIN_TWO, type CanvasTask } from '../../levels/src/canvas-tasks';
import { STATION_CABINET } from '../../levels/src/station-cabinet';

const same = (a: unknown, b: unknown): boolean => stable(a) === stable(b);
function stable(value: unknown): string { if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`; if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(Reflect.get(value, key))}`).join(',')}}`; return JSON.stringify(value); }
type Activation = ExecutionEvidence['activations'][number];
export interface CanvasGrade { outcome: 'success' | 'failure' | 'inconclusive'; summary: string; diagnostics: Diagnostic[] }
export interface CanvasGradePayload {
  snapshot: { levelId: string; origin: 'real' | 'test'; method: MethodRevision; input: FixedInput; sourceMap: CanvasSourceMap; prepared: PreparedRun; target: { kind: 'case' } | { kind: 'teaching'; round: number } };
  report: RunReport; evidence: ExecutionEvidence; calls: { record: CallRecord; request: JsonValue; response: JsonValue }[];
}
const problem = (code: string, message: string, nodeId?: string, path: (string | number)[] = []): Diagnostic => ({ code, message, severity: 'error', source: 'solution', path, retryable: false, ...(nodeId ? { nodeId } : {}) });

/** Deterministic checks over server-authenticated data. This function has no adapter/runner. */
export function gradeCanvasRun(payload: CanvasGradePayload, task: CanvasTask | null): CanvasGrade {
  const { snapshot: s, report, evidence: e } = payload, diagnostics: Diagnostic[] = [];
  const add = (code: string, message: string, activation?: Activation, path: (string | number)[] = []) => diagnostics.push(problem(code, message, activation && visible(activation), path));
  const visible = (a: Activation) => s.sourceMap.nodes.find(n => n.runtimeNodeId === a.nodeId)?.userNodeId;
  const kind = (a: Activation) => s.method.canonicalSolution.nodes.find(n => n.id === visible(a))?.kind;
  const activation = (id: string | null | undefined) => e.activations.find(a => a.activationId === id);
  const source = (a: Activation | undefined, port: string): Activation | undefined => a && activation(a.sources[port]?.producerActivationId);
  const isLinked = (a: Activation, port: string, b: Activation, producerPort: string): boolean => {
    const src = a.sources[port];
    if (!src || src.producerActivationId !== b.activationId || src.ref.kind !== 'output' || src.ref.nodeId !== b.nodeId || src.ref.port !== producerPort) return false;
    return s.sourceMap.dataEdges.some(edge => edge.producerNodeId === b.nodeId && edge.producerPort === producerPort && edge.consumerNodeId === a.nodeId && edge.consumerPort === port && s.method.canonicalSolution.edges.some(wire => wire.id === edge.userEdgeId && wire.kind === 'data'));
  };
  const ancestors = (a: Activation): Activation[] => {
    const found = new Map<string, Activation>();
    const visit = (current: Activation) => { if (found.has(current.activationId)) return; found.set(current.activationId, current); for (const src of Object.values(current.sources)) { const parent = activation(src.producerActivationId); if (parent) visit(parent); } };
    visit(a); return [...found.values()];
  };
  const fullCalls = payload.calls;
  // 第四关：读失败的那次只要是能交回模型的那种失败（比如网址不在网页库里），就不挡核对；回执有没有交回给她，下面照查。
  const returnedFailure = (callId: string) => s.levelId === 'build-loop' && e.toolCalls.some(call => call.result.callId === callId && call.result.status === 'error' && toolFailureDisposition(call.result.error) === 'recoverable');
  if (report.status !== 'completed') add('RUN_NOT_COMPLETED', '这次运行没有正常结束，结果不完整，请重新运行。');
  if (report.runId !== e.runId || fullCalls.length !== report.calls.length || new Set(fullCalls.map(c => c.record.callId)).size !== fullCalls.length) add('CALL_EVIDENCE_MISSING', '没找到这次运行完整的调用记录，请重新运行。');
  for (const call of fullCalls) {
    const c = call.record;
    if (!same(c, report.calls.find(item => item.callId === c.callId)) || c.runId !== report.runId || c.origin !== s.origin || !c.completedAt || !c.resultRef || (c.kind === 'tool' && returnedFailure(c.callId) ? !c.error : c.status !== 'completed' || c.error || c.finishReason === 'length')) add('CALL_NOT_COMPLETE', c.kind === 'tool' && c.error ? '有一次工具调用没有成功，所以这次运行不能评测。请重新运行；如果是读网页失败，请确认要读的是课程里给出的网址。' : '这次调用没有完整结束，回复可能被截断了。请重新运行；还是不行，就把 LLM Call 的单次回复上限调大，或者把思考强度调低。');
    for (const [value, ref] of [[call.request, c.requestRef], [call.response, c.resultRef]] as const) if (!ref || sha256Hex(JSON.stringify(value)) !== ref.digest || utf8ByteLength(JSON.stringify(value)) !== ref.byteLength) add('CALL_CONTENT_INVALID', '这次调用的记录对不上，请重新运行。');
  }
  for (const call of e.modelCalls) {
    const row = fullCalls.find(c => c.record.callId === call.response.callId), a = activation(call.activationId);
    const request = row?.request && typeof row.request === 'object' && !Array.isArray(row.request) ? row.request.request : undefined;
    const binding = row?.request && typeof row.request === 'object' && !Array.isArray(row.request) ? row.request.binding : undefined;
    if (!row || row.record.kind !== 'model' || row.record.activationId !== call.activationId || !a || kind(a) !== 'llm.call' || !ModelRequestSchema.safeParse(request).success || !same(request, call.request) || !same(binding, s.prepared.bindings.find(b => b.bindingId === call.request.bindingId)) || !same(row.response, call.response) || call.response.completion !== 'complete' || !['stop', 'tool_calls'].includes(call.response.finishReason ?? '')) add('MODEL_EVIDENCE_INVALID', '模型的请求和回复记录对不上，请重新运行。', a);
  }
  if (fullCalls.filter(c => c.record.kind === 'model').length !== e.modelCalls.length || fullCalls.filter(c => c.record.kind === 'tool').length !== e.toolCalls.length) add('CALL_COUNT_MISMATCH', '记录的调用次数对不上，请重新运行。');
  if (diagnostics.length) return { outcome: 'inconclusive', summary: diagnostics[0]!.message, diagnostics };

  const models = e.modelCalls, first = models[0], last = models.at(-1), firstA = activation(first?.activationId), lastA = activation(last?.activationId);
  if (!first || !firstA || !last || !lastA) return { outcome: 'failure', summary: '这次运行没有调用模型：检查 LLM Call 有没有连好。', diagnostics: [problem('MODEL_REQUIRED', '要真的调用一次模型。')] };
  const actualCurrent = ancestors(firstA).find(a => kind(a) === 'input.current' && a.sources.text?.ref.kind === 'input' && same(a.sources.text.ref.path, ['task', 'currentInput']) && a.inputs.text === s.input.task.currentInput && a.outputs?.text === s.input.task.currentInput);
  if (!actualCurrent || !first.request.messages.some(m => m.role === 'user' && m.content === s.input.task.currentInput)) add('CURRENT_INPUT_PATH', '这道题的问题没有经过连线送到 LLM Call：检查从本轮用户消息出发的线。', firstA, ['messages']);
  const level = s.levelId, teaching = s.target.kind === 'teaching', round = s.target.kind === 'teaching' ? s.target.round : null;
  // 第三关练习第 1 轮只看她提出的工具请求：还没有工具去取，实际输出空着也算。
  const requestOnly = level === 'call-tools' && teaching && round === 1;
  const output = [...e.activations].reverse().find(a => kind(a) === 'output' && a.outputs !== null);
  if (!requestOnly && (!output || !same(output.outputs?.result, report.outputs.result))) add('ACTUAL_OUTPUT_PATH', '实际输出没有收到这次的结果：检查连到实际输出的线。', output);
  const wantsPlan = level === 'compose-messages' && (!teaching || round === 3);
  if (level !== 'build-loop' && (models.length !== 1 || fullCalls.filter(c => c.record.kind === 'model').length !== 1)) add('SINGLE_MODEL_REQUIRED', '这一关每道题只能调用模型一次，现在调用了不止一次。练习时可以多试，正式题要改成只调用一次。', firstA);
  if (['connect-model', 'compose-messages'].includes(level) && e.toolCalls.length) add('NO_TOOLS_REQUIRED', '这一关不用工具，画布上不要接工具。');
  if (level === 'compose-messages') {
    const compose = ancestors(firstA).find(a => kind(a) === 'messages.build');
    const current = source(compose, 'currentInput'), past = source(compose, 'history');
    const expectedHistory = s.input.task.history;
    const historyRequired = !teaching || (Array.isArray(expectedHistory) && expectedHistory.length > 0);
    if (!compose || !current || kind(current) !== 'input.current' || !isLinked(compose, 'currentInput', current, 'text') || (historyRequired && (!past || kind(past) !== 'input.history' || !isLinked(compose, 'history', past, 'messages') || !same(past.outputs?.messages, expectedHistory) || past.sources.messages?.ref.kind !== 'input' || !same(past.sources.messages.ref.path, ['task', 'history'])))) add('HISTORY_ASSEMBLY_PATH', '之前的对话和这次的问题，都要经过消息组装接到 LLM Call；放了历史消息却没连线不算。', compose ?? firstA, ['history']);
    if (compose) {
      const messages = [...(typeof compose.inputs.system === 'string' ? [{ role: 'system', content: compose.inputs.system }] : []), ...(Array.isArray(expectedHistory) ? expectedHistory : []), { role: 'user', content: s.input.task.currentInput }];
      if (!same(first.request.messages, messages) || !same(compose.outputs?.messages, first.request.messages)) add('MESSAGE_ROLE_ORDER', '发给模型的对话和题目不一致：之前的对话、这次的问题，或者它们的角色、先后顺序不对。双击 LLM Call，在“本轮详情”里核对。', compose, ['messages']);
    }
  }
  const pages: { page: ReturnType<typeof WebpageResultSchema.parse>; activation: Activation; response: ModelResponse }[] = [];
  for (const call of e.toolCalls) {
    const a = activation(call.activationId), row = fullCalls.find(c => c.record.callId === call.result.callId);
    const response = models.find(m => m.response.message.tool_calls?.some(t => same(t, call.invocation.request)));
    const original = a && source(a, 'toolRequests');
    const page = call.result.status === 'success' ? WebpageResultSchema.safeParse(call.result.value) : null;
    const transport = row?.request && typeof row.request === 'object' && !Array.isArray(row.request) ? row.request : null;
    let url: unknown;
    try { url = JSON.parse(call.invocation.request.function.arguments).url; } catch { /* Report below. */ }
    if (!a || kind(a) !== 'tools.execute' || !response || !original || original.activationId !== response.activationId || !isLinked(a, 'toolRequests', original, 'toolRequests') || !same(a.inputs.toolRequests, response.response) || call.invocation.request.function.name !== 'read_webpage' || call.result.tool_call_id !== call.invocation.request.id || !row || row.record.kind !== 'tool' || row.record.activationId !== call.activationId || !same(transport?.request, call.invocation) || !same(transport?.binding, s.prepared.bindings.find(b => b.bindingId === call.invocation.bindingId)) || !same(row.response, call.result)) add('TOOL_SOURCE_INVALID', 'Tool Use 要执行模型这次提出的请求，并成功读到网页：检查 LLM Call 的“工具请求”有没有连到 Tool Use。', a);
    // 读失败、回执能交回模型的那次：不算读到了网页，也不挡核对。
    else if (call.result.callId && returnedFailure(call.result.callId)) continue;
    else if (!page?.success || !page.data.title.trim() || !page.data.textContent.trim() || page.data.callId !== call.result.callId || normalize(url) !== normalize(page.data.requestedUrl) || page.data.contentDigest !== sha256Hex(JSON.stringify({ title: page.data.title, textContent: page.data.textContent, blocks: page.data.blocks }))) add('TOOL_SOURCE_INVALID', 'Tool Use 要执行模型这次提出的请求，并成功读到网页：检查 LLM Call 的“工具请求”有没有连到 Tool Use。', a);
    else pages.push({ page: page.data, activation: a, response: response.response });
  }
  // 第四关第 1 轮练习说得出差在哪一步的，就只说那一句；下面那几条通用的说法帮不上忙。
  const replyProblem = level === 'build-loop' && teaching && round === 1 ? loopReplyProblem(models, e.toolCalls.length, pages.map(p => p.page)) : null;
  if (requestOnly) {
    // 第 1 轮练习的信给的是《寄信须知》的网址。
    const requests = first.response.message.tool_calls ?? [];
    let url: unknown;
    try { url = JSON.parse(requests[0]?.function.arguments ?? '').url; } catch { /* Report below. */ }
    if (requests.length !== 1 || requests[0]!.function.name !== 'read_webpage') add('TOOL_REQUEST_REQUIRED', '这一次要她说要用工具：模型的回复里正好一条 read_webpage 请求。检查工具定义有没有接到 LLM Call，LLM Call 有没有勾上“能提出工具请求”。', firstA);
    else if (typeof url !== 'string' || normalize(url) !== normalize(STATION_CABINET.mailing.url)) add('TOOL_TARGET_URL', `她请求的网址是 ${String(url)}，信里给的是 ${STATION_CABINET.mailing.url}。检查网址参数的说明，让模型从信里取网址。`, firstA, ['url']);
  } else if (level === 'call-tools') {
    const targetUrl = task ? task.expected.url : teaching ? STATION_CABINET.mailing.url : undefined;
    if (e.toolCalls.length !== 1 || pages.length !== 1 || (first.response.message.tool_calls?.length ?? 0) !== 1) add('SINGLE_TOOL_REQUIRED', '这一关要求：模型调用一次，提出一条读网页的请求，程序读取一次网页。');
    if (targetUrl && pages[0] && normalize(pages[0].page.requestedUrl) !== normalize(targetUrl)) add('TOOL_TARGET_URL', `这次读的是 ${pages[0].page.requestedUrl}，这道题要读的是 ${String(targetUrl)}。检查工具用途和网址参数说明，让模型从问题里取对网址。`, pages[0].activation, ['url']);
    if (output && (!pages[0] || !isLinked(output, 'value', pages[0].activation, 'results') || !same(report.outputs.result, pages[0].activation.outputs?.results))) add('TOOL_OUTPUT_PATH', '实际输出要接收 Tool Use 的“工具结果”。', output);
  } else if (replyProblem) add(replyProblem.code, replyProblem.message, replyProblem.at === 'first' ? firstA : lastA);
  else {
    if (output && (!isLinked(output, 'value', lastA, 'text') || typeof report.outputs.result !== 'string' || !report.outputs.result.trim() || report.outputs.result !== last.response.message.content)) add('MODEL_OUTPUT_PATH', '模型的回答要经过连线到达实际输出。', output);
  }
  if (wantsPlan) {
    const expected = task?.expected ?? { destination: '码头镇', timesPerWeek: 3, lettersPerTime: 2 };
    const parsed = parseObject(report.outputs.result);
    if (!parsed) add('PLAN_JSON', '回答必须整段是一个 JSON 对象，前后不能有别的文字，也不能有 ``` 代码块。在系统提示里写清楚这个要求。', output, ['JSON']);
    else {
      const place = String(expected.destination), destination = parsed.destination;
      if (typeof destination !== 'string' || !destination.includes(place)) add('PLAN_GOAL', `destination 要包含这道题里寄信的目的地“${place}”。`, output, ['destination']);
      for (const key of ['timesPerWeek', 'lettersPerTime'] as const) if (parsed[key] !== expected[key]) add('PLAN_VALUE', `${key} 现在是 ${JSON.stringify(parsed[key])}，应该是数字 ${String(expected[key])}（不加引号）。`, output, [key]);
      if (!Array.isArray(parsed.reminders) || parsed.reminders.length !== 3 || parsed.reminders.some(a => typeof a !== 'string' || !a.trim())) add('PLAN_ACTIVITIES', 'reminders 要正好三条，每条都不能为空。', output, ['reminders']);
    }
  }
  if (level === 'build-loop' && !replyProblem) {
    const updates = e.activations.filter(a => kind(a) === 'round.append' && a.outputs !== null), role = (a: Activation, name: string) => s.sourceMap.nodes.some(node => node.runtimeNodeId === a.nodeId && node.role === name);
    /** 循环历史这一次收走的，是不是本轮新增上下文，里面有没有这条。 */
    const collected = (a: Activation, message: unknown) => e.activations.some(round => kind(round) === 'round.context' && isLinked(a, 'value', round, 'messages') && Array.isArray(round.outputs?.messages) && round.outputs.messages.some(item => same(item, message)));
    const graph = s.method.canonicalSolution;
    // 排数据组件插在做事的组件前面的那一串（现做的组件，不对应学习者的线）只是转一手：顺着它走到原来要去的地方。
    const passThrough = (from: string) => { let at = from; for (let step = 0; step < s.sourceMap.edges.length; step++) { const next = s.sourceMap.edges.find(m => m.runtimeFrom === at && m.userEdgeId === null && m.role === 'data-order'); if (!next) break; at = next.runtimeTo; } return at; };
    const userRepeat = e.controlEdges.some(edge => s.sourceMap.edges.some(m => m.runtimeFrom === edge.from && m.runtimeExit === edge.exit && m.runtimeTo === edge.to && m.userEdgeId !== null && graph.edges.some(wire => wire.id === m.userEdgeId && wire.kind === 'control' && wire.to.port === 'repeat')) && e.controlEdges.some(back => back.from === passThrough(edge.to) && back.backEdge && s.sourceMap.nodes.some(m => m.runtimeNodeId === back.from && m.role === 'history-update')));
    if (!userRepeat || !e.controlEdges.some(edge => edge.backEdge)) add('LOOP_BACKEDGE_REQUIRED', '这次运行没有真正绕回去：要有一条执行线连回循环历史的“再次执行”，而且运行时真的走过它。把几个 LLM Call 排成一串不算循环。');
    const branchFromModel = (a: Activation) => models.some(m => { const producer = activation(m.activationId); return producer && isLinked(a, 'toolRequests', producer, 'toolRequests') && same(a.inputs.toolRequests, m.response); });
    const trueBranch = e.activations.some(a => kind(a) === 'branch.tools' && branchFromModel(a) && a.exit === 'true' && e.controlEdges.some(edge => edge.fromActivationId === a.activationId && edge.exit === 'true') && ModelResponseSchema.safeParse(a.inputs.toolRequests).success && ModelResponseSchema.parse(a.inputs.toolRequests).message.tool_calls?.length);
    const falseBranch = e.activations.find(a => kind(a) === 'branch.tools' && branchFromModel(a) && a.exit === 'false' && same(a.inputs.toolRequests, last.response) && e.controlEdges.some(edge => edge.fromActivationId === a.activationId && edge.exit === 'false'));
    if (!trueBranch || !falseBranch || (last.response.message.tool_calls?.length ?? 0) !== 0) add('LOOP_BRANCH_REQUIRED', '要用“是否有工具请求”做判断，并且最后从“无请求”出口结束。');
    for (const call of e.toolCalls) {
      const parent = models.find(m => m.response.message.tool_calls?.some(t => t.id === call.invocation.request.id));
      // 两张“更新”：她的工具请求加进去了，取回来的这一份也加进去了。
      const appended = updates.some(a => same(a.inputs.content, parent?.response)) ? updates.find(a => Array.isArray(a.inputs.content) && a.inputs.content.some(result => same(result, call.result))) : undefined;
      const expectedTool = { role: 'tool', tool_call_id: call.result.tool_call_id, content: projectToolResult(call.result) }, assistant = parent?.response.message;
      const returned = appended && models.some(m => {
        const a = activation(m.activationId); if (!a) return false;
        const ancestry = ancestors(a);
        const update = ancestry.find(candidate => role(candidate, 'history-update') && collected(candidate, expectedTool));
        if (!update || !e.controlEdges.some(back => back.fromActivationId === update.activationId && back.backEdge && ancestry.some(current => role(current, 'history-current') && current.sources.messages?.producerActivationId === update.activationId)) || !e.controlEdges.some(edge => passThrough(edge.to) === update.nodeId && s.sourceMap.edges.some(mapped => mapped.runtimeFrom === edge.from && mapped.runtimeExit === edge.exit && mapped.runtimeTo === edge.to && mapped.userEdgeId !== null && graph.edges.some(wire => wire.id === mapped.userEdgeId && wire.to.port === 'repeat')))) return false;
        const index = m.request.messages.findIndex(message => same(message, assistant));
        return index >= 0 && m.request.messages.slice(index + 1).some(message => same(message, expectedTool));
      });
      if (!returned) add('LOOP_RETURN_HISTORY', '工具结果要更新进本轮新增上下文，循环历史再接到后面，让下一次模型调用看得到。', appended);
    }
    if (pages.length === 0 || models.length < 2 || models.length > s.method.limits.maxModelCalls || e.toolCalls.length > s.method.limits.maxToolCalls) add('LOOP_CALL_LIMITS', `循环里要真的执行工具、再调用模型，并且不超过上限：一次运行工具最多 ${s.method.limits.maxToolCalls} 次，模型次数不超过运行设置里的值。`);
    const cardTask = task ?? (teaching && round === 2 ? LOOP_CHAIN_TWO : null);
    if (cardTask) {
      const chain = chainPages(cardTask.expected);
      // 顺着引用去查：除了第一份，后面每一份的网址都要是她从取回的资料里读到的。
      for (const [at, item] of chain.entries()) {
        const read = pages.find(p => normalize(p.page.requestedUrl) === normalize(item.url)), before = chain[at - 1];
        if (!read) { add('CHAIN_PAGE_MISSING', before ? `《${item.name}》这次没有读到。它的网址写在《${before.name}》里。` : `《${item.name}》这次没有读到。它的网址就在信里。`, undefined, ['pages', at]); continue; }
        if (!before) continue;
        const asked = models.find(m => m.response.message.tool_calls?.some(t => { try { return normalize(JSON.parse(t.function.arguments).url) === normalize(item.url); } catch { return false; } }));
        if (!asked || !asked.request.messages.some(message => message.role === 'tool' && typeof message.content === 'string' && message.content.includes(item.url))) add('CHAIN_FOLLOW_REQUIRED', `《${item.name}》的网址信里没有，要先读到《${before.name}》才知道。这一次她在读到之前就去取了。把系统提示里写的网址去掉，让她自己顺着查。`, asked && activation(asked.activationId), ['pages', at]);
      }
      gradeCards(chain, report.outputs.result, pages.map(p => p.page), diagnostics, output && visible(output));
    }
  }
  return diagnostics.length ? { outcome: 'failure', summary: diagnostics[0]!.message, diagnostics } : { outcome: 'success', summary: teaching ? '这一轮练习通过了。' : '这道题通过了。', diagnostics: [] };
}
/**
 * 第四关第 1 轮：寄厚信的信。她没去取、取了没绕回去、绕回去了没看到资料，各说各的。
 * 回信里的数字对不对不看：对照栏和资料原句让学习者自己看。
 */
function loopReplyProblem(models: ExecutionEvidence['modelCalls'], toolCalls: number, pages: { requestedUrl: string }[]): { code: string; message: string; at: 'first' | 'last' } | null {
  const { name, url } = STATION_CABINET.mailing;
  if (!toolCalls) return { code: 'REPLY_WITHOUT_READING', message: `这一次她没去取《${name}》就回了信。再点“运行”试一次；还是这样，看看“工具定义”接到 LLM Call 没有。`, at: 'first' };
  if (models.length === 1) return { code: 'REPLY_NOT_CALLED_AGAIN', message: '资料取回来了，可没人再叫她一次。看看收工具结果的那张“更新本轮上下文”，“继续”接到循环历史的“再次执行”没有。', at: 'last' };
  if (!models.slice(1).some(call => call.request.messages.some(message => message.role === 'tool'))) return { code: 'REPLY_NOT_SHOWN', message: '她又被叫了一次，可消息里没有取回的资料。看看“新增上下文”那根线接上没有。', at: 'last' };
  if (!pages.some(page => normalize(page.requestedUrl) === normalize(url))) return { code: 'CHAIN_PAGE_MISSING', message: `《${name}》这次没有读到。它的网址就在信里。`, at: 'first' };
  return null;
}
function normalize(value: unknown): string | null { try { if (typeof value !== 'string') return null; const url = new URL(value); if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null; url.hash = ''; return url.href; } catch { return null; } }
function parseObject(value: unknown): JsonObject | null { try { if (typeof value !== 'string') return null; const parsed: unknown = JSON.parse(value); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as JsonObject : null; } catch { return null; } }
interface ChainPage { name: string; url: string; answers: JsonObject }
/** 题目里要读的几份资料，照引用的顺序。 */
function chainPages(expected: JsonObject): ChainPage[] {
  const pages = Array.isArray(expected.pages) ? expected.pages : [];
  return pages.flatMap(item => item && typeof item === 'object' && !Array.isArray(item) && typeof item.name === 'string' && typeof item.url === 'string' && item.answers && typeof item.answers === 'object' && !Array.isArray(item.answers) ? [{ name: item.name, url: item.url, answers: item.answers }] : []);
}
/** 资料卡按 sourceUrl 认是哪份资料的：一份一张，这份资料的答案要在这张卡里，卡里多写的项不看。 */
function gradeCards(chain: ChainPage[], text: JsonValue | undefined, pages: ReturnType<typeof WebpageResultSchema.parse>[], diagnostics: Diagnostic[], nodeId?: string) {
  const object = parseObject(text), cards = object?.cards;
  if (!Array.isArray(cards) || cards.length !== chain.length) { diagnostics.push(problem('CARDS_JSON', `回答要是一个 JSON 对象，cards 里正好 ${chain.length} 张卡片（读了几份就是几张），前后不能有别的文字。`, nodeId, ['cards'])); return; }
  for (const item of chain) {
    const page = pages.find(page => normalize(page.requestedUrl) === normalize(item.url));
    const accepted = new Set([normalize(item.url), ...(page ? [normalize(page.requestedUrl), normalize(page.finalUrl)] : [])]);
    const found = cards.flatMap((raw, index) => raw && typeof raw === 'object' && !Array.isArray(raw) && accepted.has(normalize(raw.sourceUrl)) ? [{ card: raw, index }] : []);
    if (found.length !== 1) { diagnostics.push(problem('CARD_SOURCE', `《${item.name}》要正好一张卡，现在有 ${found.length} 张：这张卡的 sourceUrl 填这份资料的网址 ${item.url}。`, nodeId, ['cards'])); continue; }
    const { card, index } = found[0]!;
    for (const field of ['title', 'notes']) if (typeof card[field] !== 'string' || !String(card[field]).trim()) diagnostics.push(problem('CARD_TEXT', `《${item.name}》这张卡的 ${field} 不能为空。`, nodeId, ['cards', index, field]));
    const answers = card.answers && typeof card.answers === 'object' && !Array.isArray(card.answers) ? card.answers : null;
    for (const [key, value] of Object.entries(item.answers)) if (answers?.[key] !== value) diagnostics.push(problem('CARD_ANSWER', `《${item.name}》这张卡的 answers.${key} 现在是 ${JSON.stringify(answers?.[key])}，应该是 ${JSON.stringify(value)}（数字和 true/false 不要加引号）。这个问题的答案写在《${item.name}》里，要写进它的卡。`, nodeId, ['cards', index, 'answers', key]));
  }
}
