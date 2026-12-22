import { LevelManifestSchema, NonSensitiveObjectSchema, sessionControlLimits, SolutionSpecSchema, SESSION_CURRENT_BUDGET, type SessionBudgetPolicy } from '@agent-learning/contracts';
import type { BuildRules, CompletionSnapshot, FixedInput, FlowSpec, InputRef, NodeSpec, SolutionSpec, TeachingContent } from '@agent-learning/contracts';
import { expandFlow, liftDataComponents } from '../../authoring/src';
import { createCapabilityRegistry, isDataOnlyKind } from '../../capabilities/src';
import { buildLoopRules, buildLoopSkeleton, BUILD_LOOP_URLS } from './build-loop';
import { SESSION_PUBLIC_QUESTIONS, SESSION_TOPIC_TITLES } from './session-artifact';
import { STATION_CABINET } from './station-cabinet';
import { defineSessionLevel } from './session-level';
import type { SessionRoundScope } from './session-level';
import type { SessionTopic } from './session-artifact';
export type SessionRound = 1 | 2 | 3 | 4 | 5;
export const SESSION_CONTROL_ADJUSTABLE_MODEL_CALLS = Object.freeze({ field: 'maxModelCalls' as const, minimum: 2 as const, maximum: 8 as const, default: 6 as const });
const ref = (id: string, version = '1.0.0') => ({ id, version });
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const n = (id: string, kind: string, inputs: NodeSpec['inputs'] = {}, config: NodeSpec['config'] = {}): NodeSpec => ({ id, kind, version: '1.0.0', inputs, config });
const e = (from: string, to: string, exit = 'next') => ({ from, to, exit });
const add = (flow: FlowSpec, node: NodeSpec) => { const existing = flow.nodes.find(item => item.id === node.id); if (existing) { existing.inputs = { ...existing.inputs, ...node.inputs }; existing.config = { ...existing.config, ...node.config }; } else flow.nodes.push(node); };
const replace = (flow: FlowSpec, from: string, exit: string, to: string) => { flow.edges = flow.edges.filter(edge => edge.from !== from || edge.exit !== exit); flow.edges.push(e(from, to, exit)); };
/** Public fallback reference only. Learners enter through importBuildLoopToSession(actual completion). */
function loopReference(): SolutionSpec {
  const result = buildLoopSkeleton(), flow = result.agents[0]!.flow;
  flow.nodes.find(node => node.id === 'has-requests')!.config.predicate = { kind: 'hasToolRequests', input: 'value' };
  flow.nodes.find(node => node.id === 'has-requests')!.inputs.value = out('requests', 'requests');
  flow.nodes.find(node => node.id === 'save-history')!.inputs.value = out('append', 'messages');
  flow.nodes.find(node => node.id === 'continue')!.inputs.messages = { kind: 'state', key: 'loop.messages' };
  flow.edges.push(e('requests', 'has-requests'), e('has-requests', 'execute', 'true'), e('has-requests', 'finish', 'false'), e('append', 'save-history'), e('save-history', 'continue'));
  result.agents[0]!.flow = lifted(flow);
  return result;
}
/** 只给数据的组件不接执行线：第四关编译时插进来的那几份、旧接法里排在执行线上的，都拿下来。 */
export const lifted = (flow: FlowSpec): FlowSpec => liftDataComponents(flow, node => isDataOnlyKind(node.kind));
/** 下一关从这一关通过的版本开工：旧接法排在执行线上的只给数据的组件，先拿下来。 */
export function liftedSolution(source: SolutionSpec): SolutionSpec {
  const result = structuredClone(source);
  for (const agent of result.agents) agent.flow = lifted(agent.flow);
  return result;
}
function expanded(source: SolutionSpec): SolutionSpec {
  const result = structuredClone(source), agent = result.agents[0]!;
  const expansion = expandFlow(agent.flow, agent.id, createCapabilityRegistry());
  if (expansion.diagnostics.length) throw new Error('实际循环组件无法展开。'); agent.flow = lifted(expansion.flow); return result;
}
/** Follow the imported loop's data/control identity, never array order. Ambiguity is explicit. */
function canvasSessionLoop(flow: FlowSpec) {
  const one = (nodes: NodeSpec[], label: string) => { if (nodes.length !== 1) throw new Error(`无法唯一定位第四关${label}；请保留一个明确的可复用循环。`); return nodes[0]!; };
  const append = one(flow.nodes.filter(node => node.kind === 'messages.appendToolResults'), '本轮新增上下文');
  // 顺着数据线倒着找：本轮新增上下文 ← Tool Use ← LLM Call ← 循环历史。每一步只能有一个来处。
  const results = append.inputs.results, response = append.inputs.response;
  const execute = one(flow.nodes.filter(node => node.kind === 'tools.execute' && results?.kind === 'output' && results.nodeId === node.id), '工具执行');
  const toolRequests = execute.inputs.toolRequests;
  // 本轮新增上下文里的“原始响应”，也要是这一个 LLM Call 的。
  const call = one(flow.nodes.filter(node => node.kind === 'llm.call' && toolRequests?.kind === 'output' && toolRequests.nodeId === node.id && response?.kind === 'output' && response.nodeId === node.id), '模型调用');
  const history = call.inputs.messages;
  const reader = one(flow.nodes.filter(node => node.kind === 'history.read' && history?.kind === 'output' && history.nodeId === node.id), '循环历史');
  const messages = one(flow.nodes.filter(node => node.kind === 'messages.build' && flow.nodes.some(writer => writer.kind === 'state.write' && writer.config.key === reader.config.key && writer.inputs.value?.kind === 'output' && writer.inputs.value.nodeId === node.id)), '初始消息');
  const reachesTool = (start: string) => {
    const pending = [start], seen = new Set<string>();
    while (pending.length) {
      const id = pending.pop()!; if (id === execute.id) return true; if (seen.has(id)) continue; seen.add(id);
      const node = flow.nodes.find(n => n.id === id);
      if (!node || ['branch.tools', 'branch', 'llm.call', 'history.read', 'finish'].includes(node.kind)) continue;
      pending.push(...flow.edges.filter(edge => edge.from === id).map(edge => edge.to));
    }
    return false;
  };
  const branch = one(flow.nodes.filter(node => node.kind === 'branch.tools' && JSON.stringify(node.inputs.toolRequests) === JSON.stringify(execute.inputs.toolRequests) && flow.edges.some(edge => edge.from === node.id && edge.exit === 'true' && reachesTool(edge.to))), '工具判断');
  const finish = one(flow.nodes.filter(node => node.kind === 'finish' && node.inputs.value?.kind === 'output' && response?.kind === 'output' && node.inputs.value.nodeId === response.nodeId), '文本结束出口');
  return { append, execute, messages, branch, finish, history: out(reader.id, 'messages') };
}
/** Copies the actual executable L04 graph/configuration. No historic messages or credentials travel. */
export function importBuildLoopToSession(completion: CompletionSnapshot): SolutionSpec {
  if (completion.levelId !== 'build-loop' || completion.evaluationSnapshot.levelId !== 'build-loop') throw new Error('必须使用实际第四关通关快照。');
  return importBuildLoopExecution(completion.evaluationSnapshot.solution);
}
/** Caller must obtain this execution from the server's verified Canvas last-passed endpoint. */
export function importBuildLoopExecution(solution: SolutionSpec): SolutionSpec {
  const next = expanded(SolutionSpecSchema.parse(solution));
  if (!next.bindings.some(binding => binding.kind === 'model') || !next.bindings.some(binding => binding.kind === 'tool' && binding.tool === 'read_webpage') || !next.agents[0]!.flow.nodes.some(node => ['branch', 'branch.tools'].includes(node.kind))) throw new Error('第四关实际模型、工具与循环结构不完整。');
  // A course task's history is not a reusable session. Round three explicitly wires session.load.
  for (const node of next.agents[0]!.flow.nodes) if (node.kind === 'input.history') node.inputs.messages = { kind: 'constant', value: [] };
  if (next.agents[0]!.flow.nodes.some(node => node.kind === 'history.read')) canvasSessionLoop(next.agents[0]!.flow);
  return next;
}
/** Reference wiring preserves all inherited loop nodes; session capabilities are explicitly added. */
export function sessionRoundReference(source: SolutionSpec, round: SessionRound): SolutionSpec {
  const result = expanded(source), flow = result.agents[0]!.flow;
  const { messages, append, execute, branch, finish, history } = flow.nodes.some(node => node.kind === 'history.read') ? canvasSessionLoop(flow) : { messages: flow.nodes.find(node => node.kind === 'messages.build')!, append: flow.nodes.find(node => node.kind === 'messages.appendToolResults')!, execute: flow.nodes.find(node => node.kind === 'tools.execute')!, branch: flow.nodes.find(node => node.kind === 'branch' && node.config.predicate && typeof node.config.predicate === 'object' && !Array.isArray(node.config.predicate) && node.config.predicate.kind === 'hasToolRequests')!, finish: flow.nodes.find(node => node.kind === 'finish')!, history: flow.nodes.find(node => node.kind === 'messages.appendToolResults')?.inputs.messages };
  if (!messages || !append || !execute || !branch || !finish || !history) throw new Error('需先完成第四关真实工具循环。');
  const response = (execute.inputs.response ?? execute.inputs.toolRequests)!;
  const historyReader = history.kind === 'output' ? flow.nodes.find(node => node.id === history.nodeId && node.kind === 'history.read') : undefined;
  const stateKey = history.kind === 'state' ? history.key : historyReader?.config.key;
  const setter = flow.nodes.find(node => node.kind === 'state.write' && node.inputs.value?.kind === 'output' && [append.id, 'session-take-tool'].includes(node.inputs.value.nodeId))
    // Round four deliberately disconnects this actual writer's value; keep its earned state key.
    ?? flow.nodes.find(node => node.kind === 'state.write' && node.id !== 'session-write-supplements' && !node.inputs.value && node.config.key === stateKey);
  const continuation = historyReader ?? flow.nodes.find(node => node.kind === 'llm.call' && flow.edges.some(edge => edge.from === setter?.id && edge.to === node.id))
    ?? flow.nodes.find(node => node.kind === 'llm.call' && node.inputs.messages?.kind === 'state');
  if (!setter || !continuation) throw new Error('无法定位实际循环消息状态。');
  // Reconnect this round's half-built nodes on the cloned help graph. Earlier learned stages stay.
  if (round >= 2 && (round === 2 || !flow.nodes.some(node => node.id === 'session-save-tool'))) {
    add(flow, n('session-save-tool', 'session.save', { response, results: out(execute.id, 'results') })); add(flow, n('session-save-answer', 'session.save', { response }));
    replace(flow, execute.id, 'next', 'session-save-tool'); replace(flow, 'session-save-tool', 'next', setter.id); replace(flow, branch.id, 'false', 'session-save-answer'); replace(flow, 'session-save-answer', 'next', finish.id);
  }
  if (round >= 3 && (round === 3 || !flow.nodes.some(node => node.id === 'session-load'))) {
    // 载入会话只给数据：不接执行线，消息组装要用它，编译时它就排在开工前。
    add(flow, n('session-load', 'session.load'));
    messages.config = messages.version === '2.0.0' ? {} : { mode: 'compose', autoHistory: false }; messages.inputs = { ...messages.inputs, history: out('session-load', 'history'), currentInput: { kind: 'input', path: ['task', 'currentInput'] } };
  }
  if (round >= 4 && (round === 4 || !flow.nodes.some(node => node.id === 'session-take-tool'))) {
    add(flow, n('session-take-tool', 'session.takeSupplements', { response, messages: out(append.id, 'messages') })); add(flow, n('session-take-answer', 'session.takeSupplements', { response, messages: history }));
    add(flow, n('session-write-supplements', 'state.write', { value: out('session-take-answer', 'messages') }, { key: setter.config.key!, operation: 'set' }));
    replace(flow, 'session-save-tool', 'next', 'session-take-tool'); replace(flow, 'session-take-tool', 'empty', setter.id); replace(flow, 'session-take-tool', 'supplements', setter.id); setter.inputs.value = out('session-take-tool', 'messages');
    replace(flow, 'session-save-answer', 'next', 'session-take-answer'); replace(flow, 'session-take-answer', 'empty', finish.id); replace(flow, 'session-take-answer', 'supplements', 'session-write-supplements'); replace(flow, 'session-write-supplements', 'next', continuation.id);
  }
  if (round >= 5 && (round === 5 || !flow.nodes.some(node => node.id === 'session-next'))) {
    add(flow, n('session-next', 'session.nextTask', { response })); replace(flow, 'session-take-answer', 'empty', 'session-next'); replace(flow, 'session-next', 'empty', finish.id); replace(flow, 'session-next', 'task', finish.id);
  }
  return result;
}
/** Half-built stage: only this round's new inputs/control paths are disconnected. */
export function advanceSessionSolution(previous: SolutionSpec, round: SessionRound): SolutionSpec {
  const next = sessionRoundReference(previous, round), flow = next.agents[0]!.flow;
  const ids = round === 2 ? ['session-save-tool', 'session-save-answer'] : round === 3 ? ['session-load'] : round === 4 ? ['session-take-tool', 'session-take-answer', 'session-write-supplements'] : round === 5 ? ['session-next'] : [];
  for (const node of flow.nodes) if (ids.includes(node.id)) node.inputs = {};
  flow.edges = flow.edges.filter(edge => !ids.includes(edge.from) && !ids.includes(edge.to));
  if (round === 3) delete (flow.nodes.some(node => node.kind === 'history.read') ? canvasSessionLoop(flow).messages : flow.nodes.find(node => node.kind === 'messages.build')!).inputs.history;
  if (round === 4) { const setter = flow.nodes.find(node => node.inputs.value?.kind === 'output' && node.inputs.value.nodeId === 'session-take-tool'); if (setter) delete setter.inputs.value; }
  return next;
}
export function sessionRoundScope(solution: SolutionSpec, round: SessionRound): SessionRoundScope {
  const registry = createCapabilityRegistry();
  const ids = round === 2 ? ['session-save-tool', 'session-save-answer'] : round === 3 ? ['session-load'] : round === 4 ? ['session-take-tool', 'session-take-answer', 'session-write-supplements'] : round === 5 ? ['session-next'] : [];
  const ports = solution.agents[0]!.flow.nodes.flatMap(node => {
    const definition = registry.getDefinition(node.kind, node.version)!;
    // 只给数据的组件没有执行端口。
    const control = isDataOnlyKind(node.kind) ? [] : [{ nodeId: node.id, kind: 'entry' as const, port: 'enter' }, ...definition.exits.map(port => ({ nodeId: node.id, kind: 'exit' as const, port }))];
    return [...control, ...definition.inputs.map(input => ({ nodeId: node.id, kind: 'input' as const, port: input.name })), ...definition.outputs.map(output => ({ nodeId: node.id, kind: 'output' as const, port: output.name }))];
  });
  // Existing control exits and data sources must be selectable to connect newly introduced nodes.
  const editablePorts = round === 1 ? [] : ports.filter(port => port.kind !== 'input' || ids.includes(port.nodeId) || (round === 3 && solution.agents[0]!.flow.nodes.find(node => node.id === port.nodeId)?.kind === 'messages.build' && port.port === 'history') || (round === 4 && solution.agents[0]!.flow.nodes.find(node => node.id === port.nodeId)?.kind === 'state.write' && port.port === 'value'));
  const actualMessages = solution.agents[0]!.flow.nodes.find(node => node.kind === 'messages.appendToolResults')?.inputs.messages;
  const execute = solution.agents[0]!.flow.nodes.find(node => node.kind === 'tools.execute');
  const actualResponse = execute?.inputs.response ?? execute?.inputs.toolRequests;
  const references = [
    ...(actualMessages && actualMessages.kind !== 'output' ? [{ id: 'loop-messages', label: '实际循环消息状态', dataType: 'messages' as const, ref: structuredClone(actualMessages) }] : []),
    ...(actualResponse && actualResponse.kind !== 'output' ? [{ id: 'loop-response', label: '实际完整模型响应', dataType: 'modelResponse' as const, ref: structuredClone(actualResponse) }] : [])
  ];
  return { visibleNodeIds: solution.agents[0]!.flow.nodes.map(node => node.id), editablePorts, pendingPorts: editablePorts.filter(port => port.kind === 'input' && !solution.agents[0]!.flow.nodes.find(node => node.id === port.nodeId)!.inputs[port.port]), references };
}
export function sessionControlRules(round: SessionRound = 5, maxModelCalls = 6, solution?: SolutionSpec, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BuildRules {
  const availableCapabilities = [...buildLoopRules().availableCapabilities, ...(['session.save', 'session.load', 'session.takeSupplements', 'session.nextTask'] as const).slice(0, Math.max(0, round - 1)).map(id => ref(id))];
  availableCapabilities.push(...['input.current', 'input.history', 'system.prompt', 'messages.build', 'llm.call', 'tools.define', 'tools.execute', 'messages.appendToolResults', 'history.read', 'branch.tools'].map(id => ref(id, '2.0.0')));
  if (solution) SolutionSpecSchema.parse(solution);
  if (round === 5) availableCapabilities.push(ref('session.control'));
  return { availableCapabilities, editableSlots: [{ slotId: 'bindings', path: ['bindings'], label: '沿用模型/工具配置', control: 'json' }, { slotId: 'flow', path: ['agents', '0', 'flow'], label: '当前已开放的内核', control: 'flow' }], limits: sessionControlLimits(maxModelCalls, budgetPolicy), adjustableModelCalls: SESSION_CONTROL_ADJUSTABLE_MODEL_CALLS, allowedBindingKinds: ['model', 'tool'], allowedTools: [ref('read_webpage')], maxAgents: 1 };
}
export const SESSION_ROUNDS = Object.freeze([{ round: 1, title: '新建多个会话', capability: null, observation: 'A 寄信与 B 线路分别从空历史开始；只准备输入，不暗中保存。' }, { round: 2, title: '分别保存会话', capability: 'session.save', observation: '完整工具消息组及普通回复分别写入原会话；部分组不进入有效历史。' }, { round: 3, title: '载入并继续会话', capability: 'session.load', observation: '界面能看历史不等于模型收到历史；检查本次实际 messages。' }, { round: 4, title: '运行中补充', capability: 'session.takeSupplements', observation: '补充在完整响应/工具批次后生效，仍是原 Run、原预算。' }, { round: 5, title: '排队下一任务', capability: 'session.nextTask', observation: '正常结束后同会话开启新 Run；初始加最多3项接续，异常与刷新暂停待办。' }]);
const optionsArrayFormat = 'options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{"key":"A","text":"原A文字"},{"key":"B","text":"原B文字"},{"key":"C","text":"原C文字"},{"key":"D","text":"原D文字"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。';
export function sessionArtifactFormat(topic: SessionTopic) {
  const url = BUILD_LOOP_URLS[topic];
  const publicQuestions = SESSION_PUBLIC_QUESTIONS[topic].map(question => `${question.id}: ${question.prompt}`).join('\n');
  const format = `输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion="1.0.0"，topic="${topic}"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。${optionsArrayFormat}answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 ${url}（可带fragment）。kind="exercise" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind="self-test" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留，它的四个选项都写成一个数，可以带单位，例如“3 班”：\n${publicQuestions}`;
  return format;
}
/** 两位客人要什么。A 是码头镇小学的周老师，B 是奶茶店老板糖糖（第六关的来信里有她）。 */
export const SESSION_GUESTS = Object.freeze({ mailing: '码头镇小学的周老师要一份给学生用的寄信小测。', timetable: '奶茶店的糖糖要一份给新店员用的线路小测。' } as const);
/** Editable public input templates; reading a template does not submit it. */
export function sessionRoundInput(round: SessionRound, topic: SessionTopic) {
  const url = BUILD_LOOP_URLS[topic], name = SESSION_TOPIC_TITLES[topic], material = `《${STATION_CABINET[topic].name}》`, guest = SESSION_GUESTS[topic], format = sessionArtifactFormat(topic);
  const initial = round <= 2 ? `请使用 read_webpage 读取${material}：${url}，为我整理一份${name}笔记，说明资料来源。` : round === 3 ? '请把本会话刚才保存的笔记整理为便于查阅的速查版。使用本次消息中真实提供的笔记与资料；缺少资料时请明确说明。' : `${guest}请重新读取${material}：${url}，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。${round === 4 ? '我会在运行中另行补充面向谁、保留几题的要求；收到后再完成最终练习。' : '沿用已学要求：卷子是给第一次接触的人用的，将候选收敛为4道选择题，每题给出常见错误提醒。'}最终交付 kind="exercise"，knowledgePoints 恰6项。${format}`;
  return { initial, supplement: '卷子是给第一次接触的人用的，最终只保留4道选择题（含任务公开的两道必保留题），每题加一句常见错误提醒。', followUp: `请将本会话已完成的练习整理为可打印的最终自测卷。kind="self-test"；沿用前序练习的题号、题干与选项，题目与答案解析分别放在顶层 questions/answers，knowledgePoints 可省略。${format}` };
}
/** Teaching projection only: no graph mutation, synthetic history or hidden input. */
export function sessionRoundLesson(round: SessionRound) {
  const stages = [
    { goal: '区分独立会话与一次运行。', action: '新建 A 寄信与 B 线路两个会话；分别编辑并准备一条输入，再切换查看。暂不运行。', observe: '两边历史都为空，输入只出现在各自账本；切换会话不会搬运消息。', wiring: '本轮不新增接线，保留继承的第四关内核。' },
    { goal: '让完成的回答与完整工具消息组留在原会话。', action: '连接保存能力；在 A/B 分别读取资料、整理笔记。', observe: '工具调用与全部工具结果成组保存；普通答复也保存，页面显示已保存后再继续。', wiring: '工具回传 → 保存工具组 → 原循环写回；普通回答 → 保存回答 → 结束。save.response 使用真实完整响应，save.results 使用本次工具结果。' },
    { goal: '模型这次看到了哪些消息？保存记录必须由内核显式载入。', action: '连接加载历史；在 A/B 分别让助手把上一轮笔记改成速查版。', observe: '打开实际模型请求，依次核对系统消息、已保存的用户/助手/工具消息和本次任务。切换页面能看到历史，不代表它已发送。', wiring: '入口 → session.load → messages.build；把 load.history 接到 messages.history。本次任务仍接 currentInput，保留自己的系统提示。' },
    { goal: '补充在哪次调用生效？它属于正在运行的同一个 Run。', action: '连接读取补充；启动整理练习后，另行提交“给第一次接触的人用，只保留4题”的补充。也可明确勾选教学预设。', observe: '首次请求不含尚未投递的补充；完整响应或工具批次后，消费记录给出真实 callId。补充生效后 Run 与预算没有重置。', wiring: '完整工具回传 → save → takeSupplements → 写回消息 → 下一次模型调用；普通答复先保存，再检查补充，非空则写回并继续。' },
    { goal: '排队是否开启新 Run？后续任务使用同一会话、独立预算。', action: '连接下一任务；启动前序练习，在它运行时另行加入最终自测卷任务。完成 A 与 B 后再确认交付版本。', observe: '前序正常结束后，同会话出现新的 Run；新请求包含已保存练习和排队任务。停止、异常或刷新会暂停后续任务，需要手动继续。', wiring: '普通答复 → save → takeSupplements 的 empty 分支 → nextTask → finish；task 表示正常结束后准备新 Run，不是当前 Run 再调一次模型。' }
  ];
  return stages[round - 1]!;
}
export function sessionFixedInput(topic: string = 'mailing', currentInput = '准备资料任务', maxModelCalls = 6): FixedInput { sessionControlLimits(maxModelCalls); return { inputVersion: '1.0.0', task: { currentInput, topic, maxModelCalls }, messages: [{ role: 'user', content: currentInput }], conversationRevisionId: null, conversationGeneration: null }; }
/** 第五到十一关都从这份接着写，关卡版本也跟着它。2.0.0：第四关重做以后，它们的方案从头来，以前的草稿、会话和通关记录不算数。 */
export const sessionControlLevel = LevelManifestSchema.parse({ id: 'session-control', version: '2.0.0', contractVersion: '1.0.0', title: '会话与运行控制', prerequisites: ['build-loop'], teaching: { objective: '显式组织会话保存、载入、当前补充与正常结束后的接续', instructions: ref('session-control-guide'), hints: [1, 2, 3, 4].map(index => ref(`session-control-hint-${index}`)), firstVisitPrompt: '你熟悉多个会话、保存后继续、补充当前任务和排队下一任务的区别吗？可逐轮学习或回查全部教材。' }, starter: { template: loopReference(), imports: [{ fromLevelId: 'build-loop', select: 'modelBindings', capabilityRefs: [] }, { fromLevelId: 'build-loop', select: 'messageStructure', capabilityRefs: [] }, { fromLevelId: 'build-loop', select: 'capabilities', capabilityRefs: [{ id: 'tool.loop', version: '1.1.0' }] }] }, authoring: { view: { kind: 'session', version: '1.0.0' }, rules: sessionControlRules(5, 8) }, challenge: { goal: '真实 A/B 会话各交付一份四题自测卷，保留本会话实际前序练习与资料证据', restrictions: ['正式判定仅第五轮双作品组合1/1，不为交付再生成', '每份2道公开题核验实际选项值，另2道自由题只验证结构；解析不作完整语义验证', '同配置可只修失败会话；修改配置须第五轮A/B前序与最终双侧重验，旧历史/成绩保留', '模型2–8/default6；工具每响应2、每Run4；模型300s没有新内容算超时/工具30s/Run3600s；输出32768tokens；HTML2MiB', `完整wire messages ${sessionControlLimits().maxContextCodePoints} code points，思考不算，不裁剪；字符容量与模型窗口是不同限制，当前接入模型须支持完整历史，未知窗口尚未验证`], limits: sessionControlLimits(8) }, scenario: ref('session-controlled-input'), evaluator: ref('session-two-works'), evaluation: { trials: 1, requiredSuccesses: 1 }, rewards: [ref('session.control')], allowedPurposes: ['session'] });
const formatGuide = `完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers：formatVersion="1.0.0"；kind="exercise"/"self-test"；topic="mailing"/"timetable"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。${optionsArrayFormat}answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls，题号唯一、外键一一对应；questionId 引用该题 id，optionKey 选择可见 key，explanation/commonMistake 是非空字符串，最长400/200。sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，来源只能本主题的那份驿站资料，可带fragment。kind="exercise" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind="self-test" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点按Unicode code points，原始JSON≤24000。禁止额外字段、隐藏value、Markdown围栏及平台身份字段。公开题原样保留，仅规范换行；自由题/解析语义未完整验证。`;
export const sessionControlTeaching: TeachingContent[] = [{ ...ref('session-control-guide'), title: '从内核到真实 Session', images: [], markdown: `五轮依次学习独立会话、完整保存、加载历史、运行中补充与后继新 Run。复用实际第四关内核和自己的系统提示，不导入旧对话。先连接本轮能力，再回会话操作；模板只填入文本，不接线、不提交。\nA 是周老师要的寄信小测，B 是糖糖要的线路小测；两边资料和公开题不能混用。第四轮交付练习，第五轮从本会话实际练习生成最终自测卷。\n停止不会撤销已发生外部动作；刷新接回原 Run 但暂停后续任务。每会话补充3条/后续3项，每条2000字符；每次手动启动最多接续3项。默认6次模型，可选2–8；保存失败只重试写入。\n完整格式要求见运行前参考：\n${formatGuide}` }, ...SESSION_ROUNDS.map(stage => {
  const lesson = sessionRoundLesson(stage.round as SessionRound);
  return { ...ref(`session-control-round-${stage.round}`), title: stage.title, images: [], markdown: `## 这轮要学什么\n${lesson.goal}\n## 最小操作\n${lesson.action}\n## 应观察什么\n${lesson.observe}\n前四轮提供教学反馈，不生成通关成绩。第五轮运行结束后还需确认 A/B 实际交付。` };
})];
export const sessionControlHints: TeachingContent[] = [
  '先看未保存或输入待确认提示，再查看实际请求与消费记录。未保存检查保存能力，历史缺失检查加载历史，补充未生效查看消费 callId；后继未启动查看终态与暂停状态。',
  '会话保存消息；Run记录一次执行及其预算。保存不会自动载入；补充继续原Run，排队任务要等正常结束后开启新Run。',
  '对照本轮局部例子，先连接数据来源，再连接控制出口。使用实际继承内核中的响应与消息状态；节点名字可能不同，不要删除此前已接好的循环。',
  '下方展开当前继承方案的只读接线参考。逐项对照后在编辑器亲手连接，不会自动应用。高级实现使用 sessionRoundReference(实际继承方案, 当前轮) 生成参考；它保留既有配置与用户系统提示。'
].map((markdown, index) => ({ ...ref(`session-control-hint-${index + 1}`), title: ['定位', '概念', '局部示例', '完整参考'][index]!, images: [], markdown }));
export function sessionControlRewardTemplate(source: SolutionSpec): SolutionSpec { return { ...structuredClone(source), agents: [{ id: source.entryAgentId, role: 'main', flow: { entryNodeId: 'session-control', nodes: [n('session-control', 'session.control', {}, NonSensitiveObjectSchema.parse({ flow: source.agents[0]!.flow, resultNodeId: source.agents[0]!.flow.nodes.find(node => node.kind === 'finish')!.id }))], edges: [] } }] }; }
const roundOf = (round: number): SessionRound => { if (![1, 2, 3, 4, 5].includes(round)) throw new RangeError(`第五关没有第 ${round} 轮`); return round as SessionRound; };
// 换成驿站主线以前建的会话，主题还是旧名字。它们留在学习者的浏览器里，页面要照样打得开：示例文字按对应的新主题给。
const LEGACY_TOPICS: Readonly<Record<string, SessionTopic>> = Object.freeze({ arithmetic: 'mailing', conditionals: 'timetable' });
const topicOf = (stored: string): SessionTopic => { const topic = Object.hasOwn(LEGACY_TOPICS, stored) ? LEGACY_TOPICS[stored] : stored; if (topic !== 'mailing' && topic !== 'timetable') throw new RangeError(`第五关没有主题 ${stored}`); return topic; };
/** 第五关在会话关卡框架里的定义。 */
export const sessionControlDefinition = defineSessionLevel({
  level: sessionControlLevel,
  inherits: { levelId: 'build-loop', start: importBuildLoopExecution },
  topics: [{ id: 'mailing', letter: 'A', title: SESSION_TOPIC_TITLES.mailing }, { id: 'timetable', letter: 'B', title: SESSION_TOPIC_TITLES.timetable }],
  rounds: [
    { round: 1, opens: [], inputs: ['initial'], runs: false },
    { round: 2, opens: ['session.save'], inputs: ['initial'], runs: true },
    { round: 3, opens: ['session.load'], inputs: ['initial'], runs: true },
    { round: 4, opens: ['session.takeSupplements'], inputs: ['initial', 'supplement'], runs: true, needs: 'supplement' },
    { round: 5, opens: ['session.nextTask', 'session.control'], inputs: ['initial', 'supplement', 'followUp'], runs: true },
  ],
  delivery: { runs: [{ role: 'exercise', title: '练习卷' }, { role: 'self-test', title: '自测卷' }] },
  modelCalls: SESSION_CONTROL_ADJUSTABLE_MODEL_CALLS,
  limits: sessionControlLimits,
  rules: (round, maxModelCalls, solution, budgetPolicy) => sessionControlRules(roundOf(round), maxModelCalls, solution, budgetPolicy),
  reference: (solution, round) => sessionRoundReference(solution, roundOf(round)),
  advance: (solution, round) => advanceSessionSolution(solution, roundOf(round)),
  scope: (solution, round) => sessionRoundScope(solution, roundOf(round)),
  inputs: (round, topic) => sessionRoundInput(roundOf(round), topicOf(topic)),
  fixedInput: sessionFixedInput,
  reward: sessionControlRewardTemplate,
});
