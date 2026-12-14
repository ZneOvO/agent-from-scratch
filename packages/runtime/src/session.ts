import { createHash } from 'node:crypto';
import { InputConsumptionSchema, NextTaskIntentSchema, SaveAcknowledgementSchema, SaveCheckpointSchema, SessionConnectionSchema, SessionHistorySchema, SessionMessageGroupSchema, projectToolResult } from '@agent-learning/contracts';
import type { ControlledSessionHandle, InputConsumption, Message, ModelRequest, ModelResponse, SessionExecutionIdentity, SessionInput, SessionPort, ToolResult } from '@agent-learning/contracts';
import { stableJson } from '../../capabilities/src/schema';
import { fault } from './fault';

export function sessionDigest(value: unknown): string { return createHash('sha256').update(stableJson(value)).digest('hex'); }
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
  private blocked = false;

  constructor(private readonly port: SessionPort, runId: string, private readonly signal: AbortSignal, private readonly assertResponse: (response: ModelResponse, results?: ToolResult[], messages?: Message[]) => void) { this.identity = { ...structuredClone(port.identity), runId }; }
  private scope(value: SessionExecutionIdentity) {
    if (Object.keys(this.identity).some(key => Reflect.get(value, key) !== Reflect.get(this.identity, key))) throw fault('SESSION_SCOPE', 'Port returned a different session/run execution identity.', 'protocol');
  }
  async prepare() {
    const consumption = InputConsumptionSchema.parse(await this.port.prepareRun(this.identity.runId, this.signal));
    if (!consumption.inputs.length) throw fault('SESSION_INPUT_CONSUMED', 'A new Run requires a newly durably consumed initial/selected task.', 'configuration');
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
  request(response: ModelResponse, request: ModelRequest) { this.requests.set(response.callId, structuredClone(request)); }
  requestProof(request: ModelRequest): { inputIds: string[]; groupIds: string[] } {
    // Match logical messages without merging or rewriting them. Each input has a separate user.
    const inputs = this.consumptions.flatMap(item => item.inputs).filter(input => !this.savedInputs.has(input.inputId));
    const inputIds: string[] = [];
    const historicalPositions = new Set<number>();
    const groupIds: string[] = [];
    for (const group of this.loadedGroups) {
      let included = false;
      request.messages.forEach((_message, index) => {
        if (stableJson(request.messages.slice(index, index + group.messages.length)) === stableJson(group.messages)) {
          included = true;
          group.messages.forEach((_item, offset) => historicalPositions.add(index + offset));
        }
      });
      if (included && group.trusted) groupIds.push(group.id);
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
  handle(signal: AbortSignal): ControlledSessionHandle {
    return {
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
          const connection = SessionConnectionSchema.parse(this.port.connection(this.identity.runId));
          this.scope(connection);
          if (acknowledgement.connectionGeneration !== connection.connectionGeneration || acknowledgement.checkpointId !== checkpoint.checkpointId || acknowledgement.digest !== checkpoint.digest || acknowledgement.revision !== checkpoint.nextRevision) throw fault('SESSION_SAVE_ACK', 'Save acknowledgement does not match checkpoint/current connection.', 'protocol');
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
}
