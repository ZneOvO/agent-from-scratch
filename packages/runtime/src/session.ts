import { MemoryNotesSchema, SkillSnapshotSchema } from '@agent-learning/contracts';
import type { SkillSnapshot } from '@agent-learning/contracts';
import { applyCompaction, CONTEXT_BOUNDS, CONTEXT_ERROR, estimateMessageTokens, InputConsumptionSchema, NextTaskIntentSchema, SaveAcknowledgementSchema, SaveCheckpointSchema, SessionHistorySchema, SessionMessageGroupSchema, projectToolResult, recentStart, sha256Hex, thresholdTokens, usedTokens, withoutOldReasoning } from '@agent-learning/contracts';
import type { CompactionDraft, CompactionSettings, ControlledContextHandle, ControlledSessionHandle, InputConsumption, Message, ModelRequest, ModelResponse, SessionExecutionIdentity, SessionContextPort, SessionContextView, SessionInput, SessionPort, TokenUsage, ToolResult } from '@agent-learning/contracts';
import { stableJson } from '../../capabilities/src/schema';
import { fault } from './fault';

/** 一次划分：旧内容换成哪几段的摘要，近期留下什么，要留哪些用户原话。 */
interface ContextSplit { view: SessionContextView; old: Message[]; recent: Message[]; userMessages: string[]; summarizedGroupIds: string[]; settings: CompactionSettings }

export function sessionDigest(value: unknown): string { return sha256Hex(stableJson(value)); }
/** Runtime-owned group construction. A port cannot make an unprocessed response complete. */
export class RunSession {
  readonly identity: SessionExecutionIdentity;
  private revision = 0;
  private consumptions: InputConsumption[] = [];
  private savedInputs = new Set<string>();
  private loadedGroups: { id: string; messages: Message[]; trusted: boolean }[] = [];
  private savedCalls = new Map<string, ReturnType<typeof SaveAcknowledgementSchema.parse>>();
  private checkpoints = new Map<string, ReturnType<typeof SaveCheckpointSchema.parse>>();
  private requests = new Map<string, ModelRequest>();
  private requestInputs = new Map<string, string[]>();
  private boundaries = new Map<string, { messages: Message[]; inputs: SessionInput[]; consumption: InputConsumption }>();
  /** 她最近一次回话，和每次回话以后读到的补充。新的“读取补充”不收东西，靠它们知道读到哪了。 */
  private latest: ModelResponse | undefined;
  private reads = new Map<string, { supplements: Message[]; inputs: SessionInput[]; consumption: InputConsumption }>();
  private blocked = false;
  // 上下文管理：这次运行读到过的上下文、划分的结果和模型的回复。“更新上下文”要拿它们核对。
  private views: SessionContextView[] = [];
  private splits: ContextSplit[] = [];
  private responses: ModelResponse[] = [];
  // 这次运行的可用列表。第一次读到以后就不再问：运行中途改 Skill 不影响这次运行。
  private skills: Promise<SkillSnapshot> | undefined;

  /** taskless：只运行压缩组件群，不带任务。windowTokens：这一关的教学窗口，没开就不写。keepRecentTokens：方案里“划分历史”留多少近期内容，“检查用量”靠它知道有没有旧内容可以整理。 */
  constructor(private readonly port: SessionPort, runId: string, private readonly signal: AbortSignal, private readonly assertResponse: (response: ModelResponse, results?: ToolResult[], messages?: Message[]) => void, private readonly options: { taskless?: boolean; windowTokens?: number; keepRecentTokens?: number } = {}) { this.identity = { ...structuredClone(port.identity), runId }; }
  private scope(value: SessionExecutionIdentity) {
    if (Object.keys(this.identity).some(key => Reflect.get(value, key) !== Reflect.get(this.identity, key))) throw fault('SESSION_SCOPE', 'Port returned a different session/run execution identity.', 'protocol');
  }
  async prepare() {
    const consumption = InputConsumptionSchema.parse(await this.port.prepareRun(this.identity.runId, this.signal));
    if (this.options.taskless) { if (consumption.inputs.length) throw fault('SESSION_SCOPE', 'A compaction run must not consume any input.', 'protocol'); }
    else if (!consumption.inputs.length) throw fault('SESSION_INPUT_CONSUMED', 'A new Run requires a newly durably consumed initial/selected task.', 'configuration');
    this.acceptConsumption(consumption);
  }
  async guard(signal: AbortSignal) {
    if (this.blocked) throw fault('SESSION_SAVE_FAILED', 'Persistence failed; this Run cannot dispatch further calls.', 'platform');
    await this.port.beforeDispatch(this.identity, signal);
    signal.throwIfAborted();
  }
  private acceptConsumption(consumption: InputConsumption) {
    this.scope(consumption);
    const { digest, ...body } = consumption;
    if (digest !== sessionDigest(body) || consumption.inputs.some((input, index) => index > 0 && input.sequence <= consumption.inputs[index - 1]!.sequence)) throw fault('SESSION_GROUP_INVALID', 'Consumption digest/order is invalid.', 'protocol');
    const old = this.consumptions.find(item => item.consumptionId === consumption.consumptionId);
    if (old && stableJson(old) !== stableJson(consumption)) throw fault('SESSION_COMMAND_CONFLICT', 'Consumption identity changed content.', 'protocol');
    if (consumption.inputs.some(input => input.workspaceId !== this.identity.workspaceId || input.agentSessionId !== this.identity.agentSessionId || input.state !== 'consumed' || input.consumedByRunId !== this.identity.runId || (input.kind === 'supplement' && input.runId !== this.identity.runId))) throw fault('SESSION_SCOPE', 'Consumed inputs do not belong to this Run.', 'protocol');
    if (!old && consumption.inputs.some(input => this.consumptions.some(item => item.inputs.some(previous => previous.inputId === input.inputId)))) throw fault('SESSION_INPUT_CONSUMED', 'Input identity was consumed twice.', 'protocol');
    if (!old) this.consumptions.push(structuredClone(consumption));
    this.revision = Math.max(this.revision, consumption.savedRevision);
  }
  request(response: ModelResponse, request: ModelRequest) { this.latest = structuredClone(response); this.requests.set(response.callId, structuredClone(request)); if (this.port.context) this.responses.push(structuredClone(response)); }
  /** 一次普通调用返回了：先存下真实用量，再做别的。没开教学窗口的关卡不记。 */
  async usage(response: ModelResponse, usage: Pick<TokenUsage, 'inputTokens' | 'outputTokens'>, request: ModelRequest, signal: AbortSignal) {
    if (!this.port.context) return;
    // 两个估算数每次都记：服务商没报用量时，教学窗口和“检查用量”按它们算。
    try { await this.port.context.recordUsage(this.identity, { callId: response.callId, ...usage, estimatedInputTokens: estimateMessageTokens(request.messages), estimatedOutputTokens: estimateMessageTokens([response.message]) }, signal); }
    catch (error) { this.blocked = true; throw error; }
  }
  requestProof(request: ModelRequest): { inputIds: string[]; groupIds: string[] } {
    // Match logical messages without merging or rewriting them. Each input has a separate user.
    const inputs = this.consumptions.flatMap(item => item.inputs).filter(input => !this.savedInputs.has(input.inputId));
    const inputIds: string[] = [];
    const historicalPositions = new Set<number>();
    const groupIds: string[] = [];
    for (const group of this.loadedGroups) {
      let included = false;
      // 写摘要的那次调用，旧对话里去掉了一部分思考，也算带上了这一段。
      const forms = [stableJson(group.messages), stableJson(withoutOldReasoning(group.messages))];
      request.messages.forEach((_message, index) => {
        if (forms.includes(stableJson(request.messages.slice(index, index + group.messages.length)))) {
          included = true;
          group.messages.forEach((_item, offset) => historicalPositions.add(index + offset));
        }
      });
      if (included && group.trusted) groupIds.push(group.id);
    }
    // 留下的用户原话可能和这次的任务一字不差。上下文整段都是以前的内容，不能当成这次的输入。
    for (const block of [...this.views.map(view => view.messages), ...this.splits.map(split => split.old)]) if (block.length) {
      const start = request.messages.findIndex((_message, index) => stableJson(request.messages.slice(index, index + block.length)) === stableJson(block));
      if (start >= 0) block.forEach((_item, offset) => historicalPositions.add(start + offset));
    }
    let cursor = 0;
    for (const input of inputs) {
      const index = request.messages.findIndex((message, position) => position >= cursor && !historicalPositions.has(position) && message.role === 'user' && message.content === input.text);
      if (index >= 0) { inputIds.push(input.inputId); cursor = index + 1; }
    }
    return { inputIds, groupIds };
  }
  sent(call: Parameters<SessionPort['recordRequest']>[1], request: ModelRequest) {
    const proof = this.requestProof(request);
    this.requestInputs.set(call.callId, proof.inputIds);
    this.port.recordRequest(this.identity, call, structuredClone(request), proof.inputIds, proof.groupIds);
  }
  end(status: Parameters<SessionPort['end']>[1]) { this.port.end(this.identity, status); }
  /** 这几条是她哪次回话以后读到的补充；不是读出来的就没有。客人可能两次说一样的话，从最近一次往回找。 */
  supplementsRead(messages: unknown): { callId: string; supplements: Message[] } | undefined {
    const found = [...this.reads].findLast(([, read]) => read.supplements.length > 0 && stableJson(read.supplements) === stableJson(messages));
    return found && { callId: found[0], supplements: structuredClone(found[1].supplements) };
  }
  handle(signal: AbortSignal): ControlledSessionHandle {
    return {
      ...(this.port.context && this.options.windowTokens !== undefined ? { context: this.contextHandle(this.port.context, this.options.windowTokens, signal) } : {}),
      ...(this.port.skills ? { skills: { list: async () => structuredClone(await (this.skills ??= this.port.skills!.list(this.identity, signal).then(value => SkillSnapshotSchema.parse(value)))) } } : {}),
      // 记忆不存快照：组件每走一次就读一次。接在“消息组装”前面时，一次运行只走一次。
      ...(this.port.memory ? { memory: { notes: async () => MemoryNotesSchema.parse(await this.port.memory!.notes(this.identity, signal)) } } : {}),
      load: async () => {
        const history = SessionHistorySchema.parse(await this.port.load(this.identity, signal));
        if (history.workspaceId !== this.identity.workspaceId || history.agentSessionId !== this.identity.agentSessionId) throw fault('SESSION_SCOPE', 'Loaded history belongs to a different session.', 'protocol');
        this.revision = history.revision;
        this.loadedGroups = history.groups.map(group => ({ id: group.messageGroupId, messages: structuredClone(group.messages), trusted: !history.unverifiableGroupIds.includes(group.messageGroupId) }));
        return history;
      },
      save: async (response, results) => {
        const calls = response.message.tool_calls ?? [];
        if (calls.length && !results) throw fault('SESSION_GROUP_INVALID', 'Saving a tool response requires its complete results.', 'protocol');
        if (results) {
          if (results.length !== calls.length || new Set(results.map(result => result.tool_call_id)).size !== results.length) throw fault('SESSION_GROUP_INVALID', 'Exactly one result per tool request is required.', 'protocol');
          results = calls.map(call => results!.find(result => result.tool_call_id === call.id)!);
          if (results.some(result => result === undefined)) throw fault('SESSION_GROUP_INVALID', 'Tool result identity is missing.', 'protocol');
        }
        this.assertResponse(response, results);
        const request = this.requests.get(response.callId);
        if (!request) throw fault('SESSION_GROUP_INVALID', 'Save requires this Run\'s actual model request.', 'protocol');
        const old = this.savedCalls.get(response.callId);
        if (old) return structuredClone(old);
        let checkpoint = this.checkpoints.get(response.callId);
        if (!checkpoint) {
          const allInputs = this.consumptions.flatMap(item => item.inputs);
          const proof = this.requestInputs.get(response.callId) ?? this.requestProof(request).inputIds;
          const inputs = proof.filter(id => !this.savedInputs.has(id)).map(id => allInputs.find(input => input.inputId === id)!);
          const messages: Message[] = [...inputs.map(input => ({ role: 'user' as const, content: input.text })), structuredClone(response.message), ...(results ?? []).map(result => ({ role: 'tool' as const, tool_call_id: result.tool_call_id, content: projectToolResult(result) }))];
          const contentDigest = sessionDigest(messages);
          const groupKey = sessionDigest([this.identity.runId, response.callId]).slice(0, 32);
          const group = SessionMessageGroupSchema.parse({ ...this.identity, messageGroupId: `group-${groupKey}`, callId: response.callId, kind: results ? 'toolBatch' : 'answer', messages, inputIds: inputs.map(input => input.inputId), sourceCallIds: (results ?? []).flatMap(result => result.callId ? [result.callId] : []), parentGroupIds: this.requestProof(request).groupIds, contentDigest });
          const body = { ...this.identity, checkpointId: `checkpoint-${groupKey}`, expectedRevision: this.revision, nextRevision: this.revision + 1, group, consumptions: structuredClone(this.consumptions) };
          checkpoint = SaveCheckpointSchema.parse({ ...body, digest: sessionDigest(body) });
          this.checkpoints.set(response.callId, checkpoint);
        }
        try {
          const acknowledgement = SaveAcknowledgementSchema.parse(await this.port.save(structuredClone(checkpoint), signal));
          this.scope(acknowledgement);
          if (acknowledgement.checkpointId !== checkpoint.checkpointId || acknowledgement.digest !== checkpoint.digest || acknowledgement.revision !== checkpoint.nextRevision) throw fault('SESSION_SAVE_ACK', 'Save acknowledgement does not match the checkpoint.', 'protocol');
          this.revision = acknowledgement.revision;
          checkpoint.group.inputIds.forEach(id => this.savedInputs.add(id));
          this.loadedGroups.push({ id: checkpoint.group.messageGroupId, messages: structuredClone(checkpoint.group.messages), trusted: true });
          this.savedCalls.set(response.callId, acknowledgement);
          return structuredClone(acknowledgement);
        } catch (error) { this.blocked = true; throw error; }
      },
      takeSupplements: async (messages, response) => {
        this.assertResponse(response, response.message.tool_calls?.length ? undefined : [], response.message.tool_calls?.length ? messages : undefined);
        const request = this.requests.get(response.callId);
        if (!request) throw fault('SESSION_GROUP_INVALID', 'Consumption requires an actual completed model response.', 'protocol');
        const cached = this.boundaries.get(response.callId);
        if (cached) return structuredClone(cached);
        const expected = response.message.tool_calls?.length ? messages : [...request.messages, structuredClone(response.message)];
        if (!response.message.tool_calls?.length && stableJson(messages) !== stableJson(request.messages) && stableJson(messages) !== stableJson(expected)) throw fault('SESSION_GROUP_INVALID', 'Supplement boundary must preserve the original completed answer.', 'protocol');
        const consumption = InputConsumptionSchema.parse(await this.port.takeSupplements(this.identity, `boundary-${response.callId}`, signal));
        this.acceptConsumption(consumption);
        const output = { messages: [...structuredClone(expected), ...consumption.inputs.map(input => ({ role: 'user' as const, content: input.text }))], inputs: consumption.inputs, consumption };
        this.boundaries.set(response.callId, output);
        return structuredClone(output);
      },
      readSupplements: async () => {
        const response = this.latest;
        if (!response) throw fault('SESSION_GROUP_INVALID', 'Reading supplements requires a completed model response.', 'protocol');
        const cached = this.reads.get(response.callId);
        if (cached) return structuredClone(cached);
        this.assertResponse(response, response.message.tool_calls?.length ? undefined : []);
        const consumption = InputConsumptionSchema.parse(await this.port.takeSupplements(this.identity, `boundary-${response.callId}`, signal));
        this.acceptConsumption(consumption);
        const read = { supplements: consumption.inputs.map(input => ({ role: 'user' as const, content: input.text })), inputs: consumption.inputs, consumption };
        this.reads.set(response.callId, read);
        return structuredClone(read);
      },
      nextTask: async response => {
        this.assertResponse(response, []);
        if (response.message.tool_calls?.length) throw fault('SESSION_GROUP_INVALID', 'A tool response cannot finish a task.', 'protocol');
        if (!this.savedCalls.has(response.callId)) throw fault('SESSION_NOT_SAVED', 'Next task requires the completed answer\'s save acknowledgement.', 'configuration');
        if (this.consumptions.some(consumption => consumption.inputs.some(input => !this.savedInputs.has(input.inputId)))) throw fault('SESSION_PENDING_SUPPLEMENTS', 'Consumed input has not yet produced its complete saved successor group.', 'configuration');
        const raw = await this.port.nextTask(this.identity, response.callId, this.revision, signal);
        if (raw === null) return null;
        const intent = NextTaskIntentSchema.parse(raw); this.scope(intent);
        if (intent.savedRevision !== this.revision || intent.completedCallId !== response.callId || intent.input.kind !== 'followUp' || intent.input.agentSessionId !== this.identity.agentSessionId) throw fault('SESSION_SCOPE', 'Continuation intent does not match the saved task.', 'protocol');
        return intent;
      }
    };
  }
  private contextHandle(port: SessionContextPort, windowTokens: number, signal: AbortSignal): ControlledContextHandle {
    const same = (a: unknown, b: unknown) => stableJson(a) === stableJson(b);
    return {
      read: async () => {
        const view = await port.read(this.identity, signal);
        if (view.workspaceId !== this.identity.workspaceId || view.agentSessionId !== this.identity.agentSessionId) throw fault('SESSION_SCOPE', 'Loaded context belongs to a different session.', 'protocol');
        this.revision = Math.max(this.revision, view.revision); this.views.push(structuredClone(view));
        for (const group of view.groups) if (!this.loadedGroups.some(item => item.id === group.messageGroupId)) this.loadedGroups.push({ id: group.messageGroupId, messages: structuredClone(group.messages), trusted: !view.untrustedGroupIds.includes(group.messageGroupId) });
        return structuredClone(view.messages);
      },
      split: (messages, settings) => {
        const view = this.views.findLast(item => same(item.messages, messages));
        if (!view) throw fault(CONTEXT_ERROR.source, '“划分历史”的“上下文”要接“读取上下文”给出的内容。', 'configuration');
        const start = recentStart(view.groups, settings.keepRecentTokens);
        const replaced = view.groups.slice(0, start), recent = view.groups.slice(start).flatMap(group => structuredClone(group.messages));
        if (!replaced.length) throw fault(CONTEXT_ERROR.nothingOld, '没有可以整理的旧内容：对话还没有，或者全都算近期内容。', 'configuration');
        const old = withoutOldReasoning(messages.slice(0, messages.length - recent.length));
        // 以前留下的用户原话还在上下文里，接着留。
        const userMessages = settings.keepUserMessages ? [...view.compaction?.userMessages ?? [], ...replaced.flatMap(group => group.messages.flatMap(message => message.role === 'user' ? [message.content] : []))] : [];
        this.splits.push({ view, old: structuredClone(old), recent, userMessages, summarizedGroupIds: [...view.compaction?.summarizedGroupIds ?? [], ...replaced.map(group => group.messageGroupId)], settings: { ...settings } });
        return { old: structuredClone(old), recent: structuredClone(recent) };
      },
      update: async (summary, recent) => {
        const split = this.splits.findLast(item => same(item.recent, recent));
        if (!split) throw fault(CONTEXT_ERROR.split, '“更新上下文”的“近期内容”要接“划分历史”给出的“近期内容”。', 'configuration');
        const response = this.responses.findLast(item => (item.message.content ?? '') === summary), request = response && this.requests.get(response.callId);
        if (!response || !request || !request.messages.some((_message, index) => same(request.messages.slice(index, index + split.old.length), split.old))) throw fault(CONTEXT_ERROR.summarySource, '摘要要由模型来写，而且写之前要读到全部旧内容。检查“旧内容”和“摘要”的接线。', 'configuration');
        if (response.finishReason === 'length') throw fault('MODEL_OUTPUT_LENGTH', 'Model output reached its public output limit.', 'limit');
        if (response.completion !== 'complete' || response.message.tool_calls?.length) throw fault('MODEL_RESPONSE_INCOMPLETE', 'An incomplete response cannot become a summary.', 'protocol');
        if (!summary.trim()) throw fault(CONTEXT_ERROR.summaryEmpty, '模型写的摘要是空的。', 'solution');
        const length = [...summary].length;
        if (length > CONTEXT_BOUNDS.maxSummaryCodePoints) throw fault(CONTEXT_ERROR.summaryTooLong, `摘要有 ${length} 字，最多 ${CONTEXT_BOUNDS.maxSummaryCodePoints} 字。可以在压缩要求里写明更少的字数。`, 'limit');
        const body = { summary, userMessages: split.userMessages, summarizedGroupIds: split.summarizedGroupIds }, { messages } = applyCompaction(split.view.groups, body);
        const draft: CompactionDraft = { ...body, compactionId: `compaction-${sessionDigest([this.identity.runId, response.callId]).slice(0, 32)}`, workspaceId: this.identity.workspaceId, agentSessionId: this.identity.agentSessionId, runId: this.identity.runId, callId: response.callId, settings: split.settings, estimatedTokens: { before: estimateMessageTokens(split.view.messages), after: estimateMessageTokens(messages) }, request: structuredClone(request), usage: response.usage };
        try { await port.update(this.identity, draft, signal); } catch (error) { this.blocked = true; throw error; }
        return messages;
      },
      check: async percent => {
        const view = await port.read(this.identity, signal), keep = this.options.keepRecentTokens;
        // 方案里没有“划分历史”就不替它判断：照旧只看阈值。
        return { usage: { usedTokens: usedTokens(view.usage), thresholdTokens: thresholdTokens(windowTokens, percent), windowTokens }, compactable: keep === undefined || recentStart(view.groups, keep) > 0 };
      },
    };
  }
}
