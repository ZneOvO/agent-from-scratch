import {
  CallRecordSchema, DiagnosticSchema, ExecutionEvidenceSchema, JsonValueSchema, ModelDeltaSchema, ModelRequestSchema, ModelResponseSchema,
  CANVAS_VERSION, CONTEXT_ERROR, PLATFORM_DEFAULTS, PreparedRunSchema, RunReportSchema, StepResultSchema, ToolInvocationSchema,
  ToolResultSchema, validateCapabilityRegistration, TOOL_LOOP_VERSION, toolRequestsPerResponse,
  decidePermission, PERMISSION_ERROR, PERMISSION_RECORD, PermissionAnswerSchema, PermissionSettingsSchema, permissionAskedMessage, permissionDeniedMessage, permissionNoPromptMessage,
  permissionQuestion, permissionRequest, permissionRuleAddedMessage, TOOL_USE_PERMISSION_VERSION, userDeniedMessage, withAddedRules, measureContextCodePoints, projectToolResult, toolFailureDisposition, unrefTimer, usageWithoutReasoning, utf8ByteLength
} from '@agent-learning/contracts';
import type {
  ActivationOutput, BudgetUsage, CallRecord, CapabilityContext, CapabilityRegistration, ComponentGroup, ContentRef,
  Diagnostic, ExternalCallContext, InputRef, JsonObject, JsonValue, ModelBinding, ModelRequest, ModelResponse,
  NodeSpec, PreparedRun, Result, RunHandle, RunObservation, RunReport, RunStatus, RuntimeDependencies, ExecutionEvidence,
  RuntimeService, TerminalRunStatus, ToolInvocation, ToolResult, Message, ToolExecutionBinding, ToolRequest, PermissionRule, PermissionSettings
} from '@agent-learning/contracts';
import { parseArguments, stableJson } from '../../capabilities/src/schema';
import { teachingComponent } from '../../capabilities/src/teaching';
import { EventJournal } from './events';
import { abortable, diagnostic, failureDiagnostic, fault, RuntimeFault } from './fault';
import { RunSession } from './session';

export interface RuntimeOptions {
  /** Defaults are the published platform values; smaller values are useful for isolated tests. */
  maxActivePerProcess?: number;
  maxQueuedPerSession?: number;
  eventBufferBytes?: number;
  largeContentBytes?: number;
  terminalRetentionMs?: number;
  now?: () => number;
}

interface Activation {
  id: string;
  node: NodeSpec;
  parentEventId: string;
  open: boolean;
  pending: number;
  controller: AbortController;
}

type TokenUsage = NonNullable<ModelResponse['usage']>;

interface Run {
  id: string;
  agentId: string;
  prepared: PreparedRun;
  dependencies: RuntimeDependencies;
  registrations: Map<string, CapabilityRegistration>;
  status: RunStatus;
  reserved: boolean;
  createdAt: number;
  startedAt: number | null;
  /** 等用户决定用掉的时间，不算进运行时长。waits：现在有几处在等。 */
  waits: number; waitingSince: number | null; waitedMs: number;
  endedAt: number | null;
  controller: AbortController;
  deadline?: ReturnType<typeof setTimeout>;
  retention?: ReturnType<typeof setTimeout>;
  journal: EventJournal;
  state: JsonObject;
  outputs: JsonObject;
  visible: Map<string, ActivationOutput>;
  iterations: Record<string, number>;
  usage: BudgetUsage;
  tokenUsage: TokenUsage | null;
  modelResponses: number;
  calls: Map<string, CallRecord>;
  responses: Map<string, ModelResponse>;
  batches: Map<string, { results: ToolResult[]; history?: Message[]; appended?: Message[] }>;
  diagnostics: Diagnostic[];
  reportId: string;
  finalReport?: RunReport;
  completion: Promise<RunReport>;
  resolveCompletion(report: RunReport): void;
  session?: RunSession;
  activationRequests: Map<string, ModelRequest>;
  evidence: ExecutionEvidence;
  evidenceBytes: number;
  stateWriters: Map<string, string>;
  /** 第九关：这次运行里站长点“以后都允许”加的规则。本次运行接下来的请求照新规则办。 */
  permissionRules: PermissionRule[];
}

function terminal(status: RunStatus): status is TerminalRunStatus { return status !== 'queued' && status !== 'running'; }
function codePoints(value: string): number { return Array.from(value).length; }
function taskSize(value: JsonValue): number {
  if (typeof value === 'string') return codePoints(value);
  if (Array.isArray(value)) return value.reduce<number>((sum, item) => sum + taskSize(item), 0);
  if (value && typeof value === 'object') return Object.values(value).reduce<number>((sum, item) => sum + taskSize(item), 0);
  return 0;
}
/** Recognize the executable v2 input contract, never a caller-supplied task/version flag. */
function newTaskSize(prepared: PreparedRun): number {
  const nodes = prepared.program.agents[0]!.flow.nodes;
  const canvas = (node: NodeSpec) => node.version === CANVAS_VERSION && (teachingComponent(node.kind, node.version) !== undefined || node.kind === 'history.read');
  const canonicalSource = (node: NodeSpec, port: string, path: string) => {
    const ref = node.inputs[port];
    return Object.keys(node.inputs).length === 1 && ref?.kind === 'input' && ref.path.length === 2 && ref.path[0] === 'task' && ref.path[1] === path;
  };
  const canvasInputs = nodes.some(canvas) && nodes.every(node => {
    if (!canvas(node) && !(node.version === '1.0.0' && ['finish', 'state.write'].includes(node.kind))) return false;
    if (node.kind === 'input.current') return canonicalSource(node, 'text', 'currentInput');
    if (node.kind === 'input.history') return canonicalSource(node, 'messages', 'history');
    return Object.values(node.inputs).every(ref => ref.kind !== 'input');
  });
  // History and run metadata are separate from new text. All model messages still pass
  // the existing role-specific and complete-context checks, including history-only graphs.
  return canvasInputs && typeof prepared.input.task.currentInput === 'string'
    ? codePoints(prepared.input.task.currentInput) : taskSize(prepared.input.task);
}
/** 只运行一组组件时，是哪一组。 */
function selectedGroup(prepared: PreparedRun): ComponentGroup | undefined { return prepared.groupId === undefined ? undefined : prepared.program.groups?.find(group => group.groupId === prepared.groupId); }
function cloneObject(value: JsonObject): JsonObject { return structuredClone(value); }

/** An in-memory, single-Agent scheduler. Construct one service for a server process. */
export class MemoryRuntimeService implements RuntimeService {
  private readonly runs = new Map<string, Run>();
  private readonly queue: string[] = [];
  private readonly activeSessions = new Set<string>();
  private activeCount = 0;
  private readonly now: () => number;
  private readonly maxActive: number;
  private readonly maxQueued: number;
  private readonly retentionMs: number;

  constructor(private readonly options: RuntimeOptions = {}) {
    this.now = options.now ?? Date.now;
    this.maxActive = options.maxActivePerProcess ?? PLATFORM_DEFAULTS.maxActivePerProcess;
    this.maxQueued = options.maxQueuedPerSession ?? PLATFORM_DEFAULTS.maxQueuedPerSession;
    this.retentionMs = options.terminalRetentionMs ?? PLATFORM_DEFAULTS.terminalRetentionMs;
    if (!Number.isInteger(this.maxActive) || this.maxActive < 1 || this.maxActive > PLATFORM_DEFAULTS.maxActivePerProcess) throw new RangeError('Active capacity must be between 1 and the platform limit');
    if (!Number.isInteger(this.maxQueued) || this.maxQueued < 0 || this.maxQueued > PLATFORM_DEFAULTS.maxQueuedPerSession) throw new RangeError('Queued capacity must be within the platform limit');
    if (this.retentionMs < 0 || this.retentionMs > PLATFORM_DEFAULTS.terminalRetentionMs) throw new RangeError('Retention must be within the platform limit');
  }

  start(prepared: PreparedRun, dependencies: RuntimeDependencies): Result<RunHandle> {
    this.sweepExpired();
    const parsed = PreparedRunSchema.safeParse(prepared);
    if (!parsed.success) return { ok: false, diagnostics: parsed.error.issues.map(issue => ({
      ...diagnostic('INVALID_PREPARED_RUN', issue.message, 'configuration'), path: issue.path.map(String)
    })) };
    const fixed = parsed.data;
    const registrations = this.checkProgram(fixed, dependencies);
    if (!registrations.ok) return registrations;
    const canReserve = !this.activeSessions.has(dependencies.sessionId) && this.activeCount < this.maxActive;
    const queued = this.queue.filter(id => this.runs.get(id)?.dependencies.sessionId === dependencies.sessionId).length;
    if (!canReserve && queued >= this.maxQueued) return { ok: false, diagnostics: [diagnostic('RUN_CAPACITY', 'Session run queue is full; retry after an active run finishes.', 'limit', true)] };

    const id = `run-${crypto.randomUUID()}`;
    let resolveCompletion!: (report: RunReport) => void;
    const completion = new Promise<RunReport>(resolve => { resolveCompletion = resolve; });
    const journal = new EventJournal(id, value => dependencies.redact(value), {
      ...(this.options.eventBufferBytes === undefined ? {} : { maxBytes: this.options.eventBufferBytes }),
      ...(this.options.largeContentBytes === undefined ? {} : { largeContentBytes: this.options.largeContentBytes }), now: this.now
    });
    const run: Run = {
      id, agentId: `agent-${crypto.randomUUID()}`, prepared: fixed,
      // Snapshot references: later replacement of a caller's dependency object cannot swap adapters.
      dependencies: { ...dependencies }, registrations: registrations.value,
      status: 'queued', reserved: false, createdAt: this.now(), startedAt: null, waits: 0, waitingSince: null, waitedMs: 0, endedAt: null,
      controller: new AbortController(), journal, state: {}, outputs: {}, visible: new Map(),
      iterations: Object.fromEntries(fixed.program.loopRegions.map(region => [region.regionId, 0])),
      usage: { steps: 0, modelCalls: 0, toolCalls: 0, elapsedMs: 0, contextCodePoints: 0 }, tokenUsage: null, modelResponses: 0,
      calls: new Map(), responses: new Map(), batches: new Map(), diagnostics: [], reportId: `report-${crypto.randomUUID()}`, completion, resolveCompletion, activationRequests: new Map(),
      evidence: { version: '2.0.0', runId: id, activations: [], controlEdges: [], modelCalls: [], toolCalls: [] }, evidenceBytes: 0, stateWriters: new Map(), permissionRules: []
    };
    if (dependencies.sessionPort) run.session = new RunSession(dependencies.sessionPort, id, run.controller.signal, (response, results, messages) => {
      this.assertToolResponse(run, response);
      if (!['stop', 'tool_calls'].includes(response.finishReason ?? '')) throw fault('MODEL_FINISH_REASON', 'Unsupported complete response cannot enter session history.', 'protocol');
      const calls = response.message.tool_calls ?? [];
      if (calls.length) {
        const batch = run.batches.get(response.callId);
        if (!batch || batch.results.length !== calls.length || (results !== undefined && stableJson(results) !== stableJson(batch.results)) || (messages !== undefined && stableJson(messages) !== stableJson(batch.appended))) throw fault('SESSION_GROUP_INVALID', 'Session boundary requires the trusted complete ordered tool batch.', 'protocol');
      } else if (results?.length) throw fault('SESSION_GROUP_INVALID', 'Ordinary answer cannot include tool results.', 'protocol');
    }, { taskless: fixed.groupId !== undefined, ...(fixed.limits.contextWindowTokens === undefined ? {} : { windowTokens: fixed.limits.contextWindowTokens }) });
    this.runs.set(id, run);
    journal.append({ type: 'run.status', payload: { status: 'queued' } });
    this.queue.push(id);
    this.drain();
    return { ok: true, value: { runId: id, status: 'queued' } };
  }

  cancel(runId: string): RunStatus | undefined {
    const run = this.find(runId);
    if (!run) return undefined;
    if (!terminal(run.status)) this.finish(run, 'cancelled', diagnostic('RUN_CANCELLED', 'Run was stopped.', 'cancellation'));
    return run.status;
  }

  /** Host shutdown/session teardown can distinguish interruption from a user stop. */
  interrupt(runId: string): RunStatus | undefined {
    const run = this.find(runId);
    if (!run) return undefined;
    if (!terminal(run.status)) this.finish(run, 'interrupted', diagnostic('RUN_INTERRUPTED', 'The runtime was interrupted.', 'platform', true));
    return run.status;
  }

  cancelSession(sessionId: string): void {
    for (const run of this.runs.values()) if (run.dependencies.sessionId === sessionId && !terminal(run.status)) this.cancel(run.id);
  }

  observe(runId: string, afterSeq: number): RunObservation | undefined {
    const run = this.find(runId);
    if (!run) return undefined;
    return { runId, afterSeq, ...run.journal.read(afterSeq), status: run.status };
  }

  getReport(runId: string): RunReport | undefined {
    const run = this.find(runId);
    return run ? structuredClone(run.finalReport ?? this.report(run)) : undefined;
  }

  /** Server-owned full evidence, independent of the bounded display journal. Persist before terminal acknowledgement. */
  getExecutionEvidence(runId: string): ExecutionEvidence | undefined {
    const run = this.find(runId);
    return run ? ExecutionEvidenceSchema.parse(run.journal.sanitize(run.evidence)) : undefined;
  }

  private retainEvidence(run: Run, value: unknown): void {
    run.evidenceBytes += utf8ByteLength(JSON.stringify(value));
    if (run.evidenceBytes > 32 * 1024 * 1024) this.exhaust(run, 'EVIDENCE_LIMIT', 'Complete execution evidence exceeds 32 MiB; no truncated evidence is accepted.');
  }

  wait(runId: string, signal?: AbortSignal): Promise<RunReport> {
    const run = this.find(runId);
    if (!run) return Promise.reject(fault('RUN_EXPIRED', 'Run does not exist or its retention period ended.', 'environment'));
    const pending = run.completion.then(report => structuredClone(report));
    return signal ? abortable(pending, signal) : pending;
  }

  /** The HTTP boundary must verify session ownership before using this server-only accessor. */
  getContent(runId: string, contentId: string): { ref: ContentRef; value: JsonValue } | undefined {
    return this.find(runId)?.journal.getContent(contentId);
  }

  private find(runId: string): Run | undefined {
    const run = this.runs.get(runId);
    if (run?.endedAt !== null && run?.endedAt !== undefined && this.now() - run.endedAt >= this.retentionMs) {
      if (run.retention) clearTimeout(run.retention);
      this.runs.delete(runId);
      return undefined;
    }
    return run;
  }

  private sweepExpired(): void { for (const id of this.runs.keys()) this.find(id); }

  private checkProgram(prepared: PreparedRun, dependencies: RuntimeDependencies): Result<Map<string, CapabilityRegistration>> {
    const { program } = prepared;
    const agent = program.agents[0]!;
    const registrations = new Map<string, CapabilityRegistration>();
    const errors: Diagnostic[] = [];
    const add = (code: string, message: string) => errors.push(diagnostic(code, message, 'configuration'));
    if (agent.id !== program.entryAgentId || !agent.flow.nodes.some(node => node.id === agent.flow.entryNodeId)) add('PROGRAM_ENTRY', 'Program must have a valid single Agent and node entry.');
    const nodeIds = new Set(agent.flow.nodes.map(node => node.id));
    if (nodeIds.size !== agent.flow.nodes.length) add('PROGRAM_NODE_IDS', 'Program node IDs must be unique.');
    if (new Set(prepared.bindings.map(binding => binding.bindingId)).size !== prepared.bindings.length) add('PROGRAM_BINDINGS', 'Prepared binding IDs must be unique.');
    for (const group of program.groups ?? []) if (group.agentSpecId !== agent.id || group.nodeIds.some(id => !nodeIds.has(id)) || !group.nodeIds.includes(group.entryNodeId) || !group.nodeIds.includes(group.exitNodeId)) add('PROGRAM_GROUP', 'Component group references are invalid.');
    if (prepared.groupId !== undefined && (!selectedGroup(prepared) || !dependencies.sessionPort)) add('PROGRAM_GROUP', 'The selected component group is not part of this program, or has no session to work on.');
    const exits = new Set<string>();
    for (const edge of agent.flow.edges) {
      const key = JSON.stringify([edge.from, edge.exit]);
      if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to) || exits.has(key)) add('PROGRAM_EDGE', 'Control edges must name existing nodes and one successor per exit.');
      exits.add(key);
    }
    for (const node of agent.flow.nodes) {
      const registration = dependencies.capabilities.getRegistration(node.kind, node.version);
      if (!registration || registration.definition.kind !== 'primitive' || !registration.execute) {
        errors.push({ ...diagnostic('UNSUPPORTED_CAPABILITY', `No primitive executor registered for ${node.kind}@${node.version}.`, 'unsupported_capability'), nodeId: node.id });
        continue;
      }
      errors.push(...validateCapabilityRegistration(registration));
      if (registration.definition.id !== node.kind || registration.definition.version !== node.version) add('CAPABILITY_IDENTITY', 'Capability registration identity does not match the Program.');
      registrations.set(node.id, registration);
      for (const edge of agent.flow.edges.filter(edge => edge.from === node.id)) if (!registration.definition.exits.includes(edge.exit)) add('PROGRAM_EXIT', 'Control edge uses an undeclared capability exit.');
      for (const [inputPort, ref] of Object.entries(node.inputs)) if (ref.kind === 'output') {
        const proof = program.inputAvailability.find(item => item.agentSpecId === agent.id && item.nodeId === node.id && item.inputPort === inputPort && item.producerNodeId === ref.nodeId && item.producerPort === ref.port);
        if (!proof || !nodeIds.has(ref.nodeId)) add('PROGRAM_INPUT_PROOF', `Output reference ${node.id}.${inputPort} has no compiler availability proof.`);
      }
    }
    const regionIds = new Set(program.loopRegions.map(region => region.regionId));
    if (regionIds.size !== program.loopRegions.length) add('PROGRAM_REGION', 'Loop region IDs must be unique.');
    for (const region of program.loopRegions) {
      if (region.agentSpecId !== agent.id || !region.nodeIds.includes(region.headerNodeId) || region.nodeIds.some(id => !nodeIds.has(id)) || (region.parentRegionId !== null && !regionIds.has(region.parentRegionId))) add('PROGRAM_REGION', 'Loop region references are invalid.');
      const parents = new Set([region.regionId]);
      let parent = region.parentRegionId;
      while (parent !== null) {
        if (parents.has(parent)) { add('PROGRAM_REGION', 'Loop hierarchy must be acyclic.'); break; }
        parents.add(parent);
        const enclosing = program.loopRegions.find(item => item.regionId === parent);
        if (!enclosing) break;
        if (region.nodeIds.some(id => !enclosing.nodeIds.includes(id))) add('PROGRAM_REGION', 'Child region must be contained in its parent.');
        parent = enclosing.parentRegionId;
      }
      for (const edge of region.backEdges) if (edge.to !== region.headerNodeId || !region.nodeIds.includes(edge.from) || !agent.flow.edges.some(item => item.from === edge.from && item.exit === edge.exit && item.to === edge.to)) add('PROGRAM_REGION', 'Loop back edge does not match compiled flow.');
    }
    return errors.length ? { ok: false, diagnostics: errors } : { ok: true, value: registrations };
  }

  private drain(): void {
    for (let index = 0; index < this.queue.length && this.activeCount < this.maxActive;) {
      const id = this.queue[index]!;
      const run = this.runs.get(id);
      if (!run || terminal(run.status)) { this.queue.splice(index, 1); continue; }
      if (this.activeSessions.has(run.dependencies.sessionId)) { index++; continue; }
      this.queue.splice(index, 1);
      this.activeCount++;
      this.activeSessions.add(run.dependencies.sessionId);
      run.reserved = true;
      queueMicrotask(() => { void this.execute(run); });
    }
  }

  private ensureRunning(run: Run, activation?: Activation): void {
    if (run.controller.signal.aborted || terminal(run.status)) throw run.controller.signal.reason ?? fault('RUN_CANCELLED', 'Run is no longer active.', 'cancellation');
    if (activation && !activation.open) throw fault('ACTIVATION_CLOSED', 'Node activation has already ended.', 'cancellation');
    if (run.startedAt !== null && this.elapsed(run) >= run.prepared.limits.maxDurationMs) this.exhaust(run, 'DURATION_LIMIT', 'The run exceeded its total duration limit.');
  }

  private exhaust(run: Run, code: string, message: string): never {
    const error = diagnostic(code, message, 'limit');
    this.finish(run, 'failed', error);
    throw new RuntimeFault(error);
  }

  private budget(run: Run): BudgetUsage {
    return { ...run.usage, elapsedMs: this.elapsed(run) };
  }

  /** 已经运行了多久。等用户决定的时间不算。 */
  private elapsed(run: Run): number {
    if (run.startedAt === null) return 0;
    const end = run.endedAt ?? this.now(), waiting = run.waitingSince === null ? 0 : Math.max(0, end - run.waitingSince);
    return Math.max(0, end - run.startedAt - run.waitedMs - waiting);
  }
  private startClock(run: Run): void {
    run.deadline = setTimeout(() => this.finish(run, 'failed', diagnostic('DURATION_LIMIT', 'The run exceeded its total duration limit.', 'limit')), Math.max(0, run.prepared.limits.maxDurationMs - this.elapsed(run)));
    unrefTimer(run.deadline);
  }
  private async waitForUser<T>(run: Run, activation: Activation, wait: (signal: AbortSignal) => Promise<T>): Promise<T> {
    this.ensureRunning(run, activation);
    if (run.waits++ === 0) { run.waitingSince = this.now(); if (run.deadline) clearTimeout(run.deadline); }
    try { return await abortable(Promise.resolve().then(() => wait(activation.controller.signal)), activation.controller.signal); }
    finally {
      if (--run.waits === 0 && run.waitingSince !== null) {
        run.waitedMs += Math.max(0, (run.endedAt ?? this.now()) - run.waitingSince); run.waitingSince = null;
        if (!terminal(run.status)) this.startClock(run);
      }
    }
  }

  private recordBudget(run: Run, activation?: Activation): void {
    run.journal.append({ ...this.identity(run, activation), type: 'budget.updated', payload: this.budget(run) });
  }

  private identity(run: Run, activation?: Activation) {
    return { agentId: run.agentId, agentSpecId: run.prepared.program.entryAgentId, ...(activation ? { nodeId: activation.node.id, activationId: activation.id, parentEventId: activation.parentEventId } : {}) };
  }

  private async execute(run: Run): Promise<void> {
    if (terminal(run.status)) return;
    run.status = 'running';
    run.startedAt = this.now();
    run.journal.append({ ...this.identity(run), type: 'run.status', payload: { status: 'running' } });
    this.startClock(run);
    const flow = run.prepared.program.agents[0]!.flow, group = selectedGroup(run.prepared);
    let current = group?.entryNodeId ?? flow.entryNodeId;
    let activation: Activation | undefined;
    try {
      if (run.session) await run.session.prepare();
      this.ensureRunning(run);
      if (newTaskSize(run.prepared) > run.prepared.limits.maxInputCodePoints) this.exhaust(run, 'INPUT_LIMIT', 'Task input exceeds the configured Unicode code point limit.');
      this.checkMessages(run, run.prepared.input.messages);
      while (!terminal(run.status)) {
        this.ensureRunning(run);
        const node = flow.nodes.find(candidate => candidate.id === current)!;
        const registration = run.registrations.get(current)!;
        const config = registration.configValidator.safeParse(node.config);
        if (!config.success) throw fault('CAPABILITY_CONFIG', `Invalid configuration for ${node.id}: ${config.error.issues.map(issue => issue.message).join('; ')}`);
        const inputs = this.resolveInputs(run, node, registration);
        if (run.usage.steps >= run.prepared.limits.maxSteps) this.exhaust(run, 'STEP_LIMIT', 'The run exhausted its node activation budget.');
        run.usage.steps++;
        const id = `activation-${crypto.randomUUID()}`;
        const started = run.journal.append({ ...this.identity(run), nodeId: node.id, activationId: id, type: 'node.started', payload: { kind: node.kind, regionIterations: { ...run.iterations } } });
        activation = { id, node, parentEventId: started.eventId, open: true, pending: 0, controller: new AbortController() };
        const evidence: ExecutionEvidence['activations'][number] = { activationId: id, nodeId: node.id, inputs: cloneObject(inputs), sources: Object.fromEntries(Object.entries(node.inputs).map(([port, ref]) => [port, { ref: structuredClone(ref), producerActivationId: ref.kind === 'output' ? run.visible.get(ref.nodeId)?.activationId ?? null : ref.kind === 'state' ? run.stateWriters.get(ref.key) ?? null : null }])), outputs: null, exit: null, regionIterations: { ...run.iterations } };
        this.retainEvidence(run, evidence);
        run.evidence.activations.push(evidence);
        const scope = activation;
        const onAbort = () => scope.controller.abort(run.controller.signal.reason);
        run.controller.signal.addEventListener('abort', onAbort, { once: true });
        this.recordBudget(run, activation);
        let result;
        try {
          const context = this.context(run, scope, registration);
          const pending = Promise.resolve().then(() => {
            this.ensureRunning(run, scope);
            return registration.execute!(cloneObject(config.data), cloneObject(inputs), context);
          });
          result = StepResultSchema.parse(await abortable(pending, scope.controller.signal));
          this.ensureRunning(run, scope);
          if (scope.pending !== 0) throw fault('UNAWAITED_CALL', 'Capability returned before its external calls settled.');
          if (!registration.definition.exits.includes(result.exit)) throw fault('CAPABILITY_EXIT', `Undeclared exit ${result.exit} from ${node.id}.`);
          this.validatePorts(result.outputs, registration, 'outputs');
        } finally {
          scope.open = false;
          scope.controller.abort(fault('ACTIVATION_CLOSED', 'Node activation has ended.', 'cancellation'));
          run.controller.signal.removeEventListener('abort', onAbort);
        }
        // No await between the terminal check and these commits: cancellation wins or
        // the entire step commits. Late async completions never enter this section.
        this.ensureRunning(run);
        for (const change of result.stateChanges) {
          if (change.operation === 'delete') delete run.state[change.key];
          else Object.defineProperty(run.state, change.key, { value: structuredClone(change.value), configurable: true, enumerable: true, writable: true });
          if (change.operation === 'delete') run.stateWriters.delete(change.key);
          else run.stateWriters.set(change.key, id);
        }
        this.retainEvidence(run, result.outputs);
        evidence.outputs = cloneObject(result.outputs); evidence.exit = result.exit;
        run.visible.set(node.id, { agentId: run.agentId, nodeId: node.id, activationId: id, regionIterations: { ...run.iterations }, outputs: cloneObject(result.outputs) });
        run.outputs = cloneObject(result.outputs);
        if (result.stateChanges.length) run.journal.append({ ...this.identity(run, activation), type: 'state.changed', payload: { keys: result.stateChanges.map(change => change.key) } });
        run.journal.append({ ...this.identity(run, activation), type: 'node.completed', payload: { exit: result.exit, outputs: result.outputs } });
        // 只运行一组组件时，到它的出口就结束，不管后面还接着什么。
        const edge = node.id === group?.exitNodeId ? undefined : flow.edges.find(item => item.from === node.id && item.exit === result.exit);
        if (!edge) { this.finish(run, 'completed'); return; }
        const traversed = { fromActivationId: id, ...edge, backEdge: run.prepared.program.loopRegions.some(region => region.backEdges.some(back => back.from === edge.from && back.exit === edge.exit && back.to === edge.to)) };
        this.retainEvidence(run, traversed); run.evidence.controlEdges.push(traversed);
        for (const region of run.prepared.program.loopRegions) if (region.backEdges.some(back => back.from === edge.from && back.exit === edge.exit && back.to === edge.to)) {
          run.iterations[region.regionId] = (run.iterations[region.regionId] ?? 0) + 1;
          for (const nodeId of region.nodeIds) run.visible.delete(nodeId);
          for (const child of run.prepared.program.loopRegions) if (child.regionId !== region.regionId && child.nodeIds.every(nodeId => region.nodeIds.includes(nodeId))) run.iterations[child.regionId] = 0;
        }
        current = edge.to;
      }
    } catch (error) {
      if (terminal(run.status)) return;
      const detail = { ...failureDiagnostic(error), ...(activation ? { nodeId: activation.node.id, agentSpecId: run.prepared.program.entryAgentId } : {}) };
      const status = detail.source === 'cancellation' ? 'cancelled' : ['network', 'protocol', 'provider', 'platform', 'environment'].includes(detail.source) ? 'interrupted' : 'failed';
      this.finish(run, status, detail);
    }
  }

  private resolveInputs(run: Run, node: NodeSpec, registration: CapabilityRegistration): JsonObject {
    const result: JsonObject = {};
    for (const [port, ref] of Object.entries(node.inputs)) {
      const value = this.resolveRef(run, ref);
      if (value === undefined) {
        if (ref.kind === 'state' && !registration.definition.inputs.find(input => input.name === port)?.required) continue;
        throw fault('INPUT_UNAVAILABLE', `Input ${node.id}.${port} is not defined in the current activation.`);
      }
      Object.defineProperty(result, port, { value: structuredClone(value), enumerable: true, configurable: true, writable: true });
    }
    this.validatePorts(result, registration, 'inputs');
    return result;
  }

  private resolveRef(run: Run, ref: InputRef): JsonValue | undefined {
    if (ref.kind === 'constant') return ref.value;
    if (ref.kind === 'state') return Object.hasOwn(run.state, ref.key) ? run.state[ref.key] : undefined;
    if (ref.kind === 'output') {
      const output = run.visible.get(ref.nodeId)?.outputs;
      return output && Object.hasOwn(output, ref.port) ? output[ref.port] : undefined;
    }
    let value: JsonValue | undefined = JsonValueSchema.parse(JSON.parse(JSON.stringify(run.prepared.input)));
    for (const key of ref.path) {
      if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
      if (Array.isArray(value)) value = typeof key === 'number' ? value[key] : undefined;
      else value = value[String(key)];
    }
    return value;
  }

  private validatePorts(values: JsonObject, registration: CapabilityRegistration, direction: 'inputs' | 'outputs'): void {
    const definitions = registration.definition[direction];
    const validators = direction === 'inputs' ? registration.inputValidators : registration.outputValidators;
    for (const name of Object.keys(values)) if (!definitions.some(port => port.name === name)) throw fault('CAPABILITY_PORT', `Undeclared ${direction} port ${name}.`);
    for (const port of definitions) {
      const present = Object.hasOwn(values, port.name);
      if (!present && !port.required) continue;
      const parsed = validators[port.name]!.safeParse(present ? values[port.name] : undefined);
      if (!present || !parsed.success) throw fault('CAPABILITY_PORT', `Invalid or missing ${direction} port ${port.name}.`);
    }
  }

  private context(run: Run, activation: Activation, registration: CapabilityRegistration): CapabilityContext {
    const readBudget = () => this.budget(run);
    return {
      runId: run.id, agentId: run.agentId, agentSpecId: run.prepared.program.entryAgentId, activationId: activation.id, nodeId: activation.node.id,
      signal: activation.controller.signal, limits: Object.freeze(structuredClone(run.prepared.limits)),
      ...(run.session ? { session: run.session.handle(activation.controller.signal) } : {}),
      get budget() { return Object.freeze(readBudget()); },
      waitForUser: wait => this.waitForUser(run, activation, wait),
      readState: key => Object.hasOwn(run.state, key) ? structuredClone(run.state[key]) : undefined,
      model: { callModel: request => this.callModel(run, activation, registration, request) },
      tools: {
        invokeTool: request => this.invokeTool(run, activation, request),
        executeBatch: (response, requests, bindings, maxRequests, permissions) => this.executeToolBatch(run, activation, response, requests ?? [], bindings, maxRequests, permissions ?? null),
        appendResults: (response, messages, results) => this.appendResults(run, activation, response, messages, results)
      },
      emit: event => {
        this.ensureRunning(run, activation);
        // Lifecycle and trusted evidence come from the scheduler/adapters only.
        if (event.type !== 'diagnostic') throw fault('RESERVED_EVENT', 'Capability event emission accepts diagnostics; execution and call events are runtime-owned.');
        const parsed = DiagnosticSchema.parse(event.payload);
        this.addDiagnostic(run, parsed, activation);
      }
    };
  }

  private checkMessages(run: Run, messages: ModelRequest['messages']): void {
    const limits = run.prepared.limits;
    let total = 0;
    for (const message of messages) {
      const length = codePoints(message.content ?? '');
      total += length;
      if (message.role === 'system' && length > limits.maxSystemCodePoints) this.exhaust(run, 'SYSTEM_LIMIT', 'A system message exceeds the configured Unicode code point limit.');
      if (message.role === 'user' && length > limits.maxUserCodePoints) this.exhaust(run, 'USER_LIMIT', 'A user message exceeds the configured Unicode code point limit.');
    }
    total = measureContextCodePoints(messages, run.prepared.contextMeasurement);
    if (total > limits.maxContextCodePoints) this.exhaust(run, 'CONTEXT_LIMIT', 'Messages exceed the configured context capacity.');
    run.usage.contextCodePoints = Math.max(run.usage.contextCodePoints, total);
  }

  private authorize(run: Run, activation: Activation, bindingId: string, kind: 'model' | 'tool'): void {
    this.ensureRunning(run, activation);
    const authorization = run.dependencies.authorize(bindingId, kind);
    if (!authorization.ok) {
      const first = authorization.diagnostics[0] ?? diagnostic('NOT_AUTHORIZED', 'Binding is not authorized.', 'configuration');
      this.finish(run, first.source === 'cancellation' ? 'cancelled' : 'failed', first);
      throw new RuntimeFault(first);
    }
    // Authorization is injected code; it may have synchronously revoked the run.
    this.ensureRunning(run, activation);
  }

  private reserveCall(run: Run, activation: Activation, kind: 'model' | 'tool'): void {
    this.ensureRunning(run, activation);
    const key = kind === 'model' ? 'modelCalls' : 'toolCalls';
    const limit = kind === 'model' ? run.prepared.limits.maxModelCalls : run.prepared.limits.maxToolCalls;
    if (run.usage[key] >= limit) this.exhaust(run, kind === 'model' ? 'MODEL_CALL_LIMIT' : 'TOOL_CALL_LIMIT', `The run exhausted its ${kind} call budget.`);
    run.usage[key]++;
    this.recordBudget(run, activation);
  }

  private async callModel(run: Run, activation: Activation, registration: CapabilityRegistration, request: ModelRequest): Promise<ModelResponse> {
    if (run.session) await run.session.guard(activation.controller.signal);
    this.ensureRunning(run, activation);
    const parsed = ModelRequestSchema.safeParse(request);
    if (!parsed.success) throw fault('MODEL_REQUEST', 'Model request does not match the execution contract.');
    const fixed = parsed.data;
    const binding = run.prepared.bindings.find(candidate => candidate.bindingId === fixed.bindingId && candidate.kind === 'model');
    if (!binding || binding.kind !== 'model') throw fault('MODEL_BINDING', 'Model binding is not part of this PreparedRun.', 'configuration');
    this.authorize(run, activation, binding.bindingId, 'model');
    this.checkMessages(run, fixed.messages);
    if (fixed.maxOutputTokens > run.prepared.limits.maxOutputTokens) this.exhaust(run, 'OUTPUT_LIMIT', 'Requested output tokens exceed the configured limit.');
    const window = run.dependencies.validateModelContext?.(structuredClone(binding), structuredClone(fixed));
    if (window && !window.ok) throw new RuntimeFault(window.diagnostics[0] ?? diagnostic('SESSION_MODEL_WINDOW', 'Known model context-window fit failed.', 'unsupported_capability'));
    fixed.requiredCapabilities = [...new Set([...fixed.requiredCapabilities, ...registration.definition.requiredModelCapabilities, ...(fixed.tools.length ? ['toolCalls' as const] : [])])];
    const description = run.dependencies.model.describeBinding(structuredClone(binding));
    for (const capability of fixed.requiredCapabilities) if (description.capabilities[capability] === 'unsupported') throw fault('MODEL_CAPABILITY', `Binding does not support ${capability}.`, 'unsupported_capability');
    // No await occurs between authorization, budget reservation and adapter dispatch.
    this.reserveCall(run, activation, 'model');
    run.activationRequests.set(activation.id, structuredClone(fixed));
    const response = await this.external(run, activation, binding.bindingId, 'model', context => run.dependencies.model.callModel(structuredClone(binding), fixed, context));
    const valid = ModelResponseSchema.safeParse(response);
    if (!valid.success) throw fault('MODEL_RESPONSE', 'Adapter returned an invalid model response.', 'protocol');
    this.ensureRunning(run, activation);
    this.accumulateUsage(run, valid.data.usage);
    if (run.responses.has(valid.data.callId) && run.prepared.program.agents[0]!.flow.nodes.some(node => [TOOL_LOOP_VERSION, '2.0.0', TOOL_USE_PERMISSION_VERSION].includes(node.version) && ['llm.call', 'tools.requests', 'tools.execute', 'messages.appendToolResults'].includes(node.kind))) throw fault('MODEL_CALL_ID_COLLISION', 'Model response reused another call identity.', 'protocol');
    run.responses.set(valid.data.callId, structuredClone(valid.data));
    const evidence = { activationId: activation.id, request: structuredClone(fixed), response: structuredClone(valid.data) };
    this.retainEvidence(run, evidence); run.evidence.modelCalls.push(evidence);
    run.session?.request(valid.data, fixed);
    await this.checkWindow(run, activation, valid.data, fixed, binding);
    return valid.data;
  }

  /** 教学窗口。先存下真实用量，再判断；超过就停，这次回答还没交给后面的组件，所以不会保存。写摘要的调用要读完整段旧内容，不受它限制，也不算“上一次的用量”。思考不算在内。 */
  private async checkWindow(run: Run, activation: Activation, response: ModelResponse, request: ModelRequest, binding: ModelBinding): Promise<void> {
    const window = run.prepared.limits.contextWindowTokens;
    if (window === undefined || run.prepared.program.groups?.some(group => group.nodeIds.includes(activation.node.id))) return;
    const counted = usageWithoutReasoning(binding, request.messages, response.usage);
    await run.session?.usage(response.callId, counted, request, activation.controller.signal);
    this.ensureRunning(run, activation);
    const input = counted.inputTokens;
    if (input !== null && input > window) this.exhaust(run, CONTEXT_ERROR.window, `这次发给模型 ${input} token，超过了教学窗口 ${window} token。运行停下了，这次的回答没有保存。`);
  }

  private assertToolResponse(run: Run, response: ModelResponse): void {
    if (!run.responses.has(response.callId) || stableJson(run.responses.get(response.callId)) !== stableJson(response)) throw fault('TOOL_BATCH_RESPONSE', 'Tool batch must reference the unchanged model response from this run.', 'protocol');
    if (response.finishReason === 'length') this.exhaust(run, 'MODEL_OUTPUT_LENGTH', 'Model output reached its public output limit.');
    if (response.completion !== 'complete') throw fault('MODEL_RESPONSE_INCOMPLETE', 'Incomplete model response cannot form a tool batch.', 'protocol');
  }

  private async executeToolBatch(run: Run, activation: Activation, response: ModelResponse, requests: ToolRequest[], bindings: ToolExecutionBinding[], maxRequests: number, permissions: PermissionSettings | null = null): Promise<ToolResult[]> {
    this.ensureRunning(run, activation);
    if (activation.node.kind !== 'tools.execute' || ![TOOL_LOOP_VERSION, '2.0.0', TOOL_USE_PERMISSION_VERSION].includes(activation.node.version)) throw fault('TOOL_BATCH_CAPABILITY', 'Batch processing requires a versioned tools.execute capability.');
    // 门禁只在 Tool Use 2.1.0 上，而且接了权限设置才有；没接时只有平台边界（在项目工具里挡）。
    if (permissions !== null && activation.node.version !== TOOL_USE_PERMISSION_VERSION) throw fault('TOOL_BATCH_CAPABILITY', 'Only Tool Use 2.1.0 accepts permission settings.');
    const settings = permissions === null ? null : PermissionSettingsSchema.parse(permissions);
    this.assertToolResponse(run, response);
    const original = response.message.tool_calls ?? [];
    if (!original.length || stableJson(original) !== stableJson(requests) || new Set(requests.map(request => request.id)).size !== requests.length) throw fault('TOOL_BATCH_PROTOCOL', 'Batch requests must match every original assistant request in order.', 'protocol');
    if (requests.length > Math.min(maxRequests, toolRequestsPerResponse(run.prepared.limits))) this.exhaust(run, 'TOOL_BATCH_LIMIT', 'A model response contains too many tool requests.');
    if (run.batches.has(response.callId)) throw fault('TOOL_BATCH_ALREADY_PROCESSED', 'This model response has already been processed.', 'protocol');
    if (run.usage.toolCalls + requests.length > run.prepared.limits.maxToolCalls) this.exhaust(run, 'TOOL_REQUEST_LIMIT', 'The run exhausted its processed tool request budget.');
    // Claim before dispatch: duplicate nodes cannot process this response twice.
    const batch = { results: [] as ToolResult[] };
    run.batches.set(response.callId, batch);
    for (const request of requests) {
      if (run.session) await run.session.guard(activation.controller.signal);
      this.ensureRunning(run, activation);
      run.usage.toolCalls++;
      this.recordBudget(run, activation);
      const binding = bindings.find(item => item.name === request.function.name);
      let result: ToolResult;
      if (!binding || parseArguments(request.function.arguments, binding.parameters) === undefined) {
        result = { status: 'error', tool_call_id: request.id, error: { ...diagnostic(binding ? 'TOOL_ARGUMENTS' : 'UNKNOWN_TOOL', binding ? 'Arguments do not match the declared tool schema.' : 'Requested tool is not declared.'), path: ['requests', request.id] } };
      } else if (settings === null) result = await this.invokeTool(run, activation, { bindingId: binding.bindingId, request }, true);
      else result = await this.gatedTool(run, activation, binding, request, settings);
      if (result.status === 'error' && toolFailureDisposition(result.error) !== 'recoverable') throw new RuntimeFault(result.error);
      batch.results.push(structuredClone(result));
    }
    return structuredClone(batch.results);
  }

  /**
   * 一条请求过门禁（细案第七节）：平台边界 → 规则 → 档位。
   * 允许的照常执行；拒绝的回一句为什么；询问的停下来等站长，等待不计时；停止或刷新时这条不执行。
   * 平台边界不在这里回结果：交给项目工具，由它回 OUTSIDE_PROJECT，同一种错只有一个出处。
   */
  private async gatedTool(run: Run, activation: Activation, binding: ToolExecutionBinding, request: ToolRequest, settings: PermissionSettings): Promise<ToolResult> {
    const invoke = () => this.invokeTool(run, activation, { bindingId: binding.bindingId, request }, true);
    const fixed = run.prepared.bindings.find(candidate => candidate.bindingId === binding.bindingId && candidate.kind === 'tool');
    const asked = permissionRequest(fixed?.kind === 'tool' ? fixed.tool : request.function.name, parseArguments(request.function.arguments, binding.parameters));
    if (!asked) return invoke();
    const effective = withAddedRules(settings, run.permissionRules), decision = decidePermission(effective, asked);
    if (decision.source === 'boundary' || decision.source === 'unwired' || decision.effect === 'allow') return invoke();
    const denied = (code: string, message: string): ToolResult => ({ status: 'error', tool_call_id: request.id, error: { ...diagnostic(code, message), path: ['requests', request.id] } });
    if (decision.effect === 'deny') return denied(PERMISSION_ERROR.denied, permissionDeniedMessage(decision, asked));
    const ask = run.dependencies.askPermission;
    if (!ask) return denied(PERMISSION_ERROR.denied, permissionNoPromptMessage(asked));
    const question = permissionQuestion(run.id, request.id, asked, decision, effective);
    const parsed = PermissionAnswerSchema.safeParse(await this.waitForUser(run, activation, signal => ask(structuredClone(question), signal)));
    this.ensureRunning(run, activation);
    if (!parsed.success || parsed.data === 'always' && !question.alwaysRule) throw fault('PERMISSION_ANSWER', 'The permission answer is not one of the choices on this card.', 'protocol');
    this.recordPermission(run, activation, request, PERMISSION_RECORD.asked, permissionAskedMessage(asked, parsed.data));
    if (parsed.data === 'deny') return denied(PERMISSION_ERROR.userDenied, userDeniedMessage(asked));
    if (parsed.data === 'always' && question.alwaysRule) {
      run.permissionRules.push(structuredClone(question.alwaysRule));
      this.recordPermission(run, activation, request, PERMISSION_RECORD.ruleAdded, permissionRuleAddedMessage(question.alwaysRule));
    }
    return invoke();
  }
  /** 问过站长、站长加了规则：info 级别的诊断，跟着运行报告存下来，运行记录里能看到。 */
  private recordPermission(run: Run, activation: Activation, request: ToolRequest, code: string, message: string): void {
    this.addDiagnostic(run, { ...diagnostic(code, message, 'environment'), severity: 'info', path: ['requests', request.id] }, activation);
  }

  private appendResults(run: Run, activation: Activation, response: ModelResponse, messages: Message[], results: ToolResult[]): Message[] {
    this.ensureRunning(run, activation);
    if (activation.node.kind !== 'messages.appendToolResults' || ![TOOL_LOOP_VERSION, '2.0.0'].includes(activation.node.version)) throw fault('TOOL_APPEND_CAPABILITY', 'Group append requires a versioned history append capability.');
    this.assertToolResponse(run, response);
    const batch = run.batches.get(response.callId);
    if (activation.node.version === '2.0.0' && stableJson(run.evidence.modelCalls.find(call => call.response.callId === response.callId)?.request.messages) !== stableJson(messages)) throw fault('TOOL_GROUP_HISTORY', 'History return must extend the messages of the actual originating model request.', 'protocol');
    const calls = response.message.tool_calls ?? [];
    if (!batch || results.length !== calls.length || new Set(results.map(result => result.tool_call_id)).size !== results.length) throw fault('TOOL_RESULT_ID', 'Every original assistant request requires exactly one processed result.', 'protocol');
    const ordered = calls.map(call => results.find(result => result.tool_call_id === call.id));
    if (ordered.some(result => result === undefined) || stableJson(ordered) !== stableJson(batch.results)) throw fault('TOOL_RESULT_ID', 'Tool results must match the trusted processed batch.', 'protocol');
    if (batch.appended) {
      if (stableJson(messages) !== stableJson(batch.history) && stableJson(messages) !== stableJson(batch.appended)) throw fault('TOOL_GROUP_HISTORY', 'A previously appended group cannot overwrite a different history.', 'protocol');
      return structuredClone(batch.appended);
    }
    batch.history = structuredClone(messages);
    batch.appended = [...structuredClone(messages), structuredClone(response.message), ...batch.results.map(result => ({ role: 'tool' as const, tool_call_id: result.tool_call_id, content: projectToolResult(result) }))];
    return structuredClone(batch.appended);
  }

  private async invokeTool(run: Run, activation: Activation, request: ToolInvocation, alreadyProcessed = false): Promise<ToolResult> {
    if (run.session) await run.session.guard(activation.controller.signal);
    this.ensureRunning(run, activation);
    const parsed = ToolInvocationSchema.safeParse(request);
    if (!parsed.success) throw fault('TOOL_REQUEST', 'Tool request does not match the execution contract.');
    const fixed = parsed.data;
    const binding = run.prepared.bindings.find(candidate => candidate.bindingId === fixed.bindingId && candidate.kind === 'tool');
    if (!binding || binding.kind !== 'tool') throw fault('TOOL_BINDING', 'Tool binding is not part of this PreparedRun.', 'configuration');
    if (binding.tool !== fixed.request.function.name) throw fault('TOOL_BINDING', 'Tool request name does not match the fixed binding.');
    this.authorize(run, activation, binding.bindingId, 'tool');
    if (!alreadyProcessed) this.reserveCall(run, activation, 'tool');
    const result = await this.external(run, activation, binding.bindingId, 'tool', context => run.dependencies.tools.invokeTool(structuredClone(binding), fixed, context));
    const valid = ToolResultSchema.safeParse(result);
    if (!valid.success || valid.data.tool_call_id !== fixed.request.id) throw fault('TOOL_RESPONSE', 'Adapter returned an invalid or unassociated tool result.', 'protocol');
    this.ensureRunning(run, activation);
    const evidence = { activationId: activation.id, invocation: structuredClone(fixed), result: structuredClone(valid.data) };
    this.retainEvidence(run, evidence); run.evidence.toolCalls.push(evidence);
    return valid.data;
  }

  private async external<T>(run: Run, activation: Activation, bindingId: string, kind: 'model' | 'tool', invoke: (context: ExternalCallContext) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const onAbort = () => controller.abort(activation.controller.signal.reason);
    activation.controller.signal.addEventListener('abort', onAbort, { once: true });
    const timeoutMs = kind === 'model' ? run.prepared.limits.modelTimeoutMs : run.prepared.limits.toolTimeoutMs;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const wait = () => { clearTimeout(timeout); timeout = setTimeout(() => controller.abort(fault('CALL_TIMEOUT', `${kind} call exceeded its configured timeout.`, run.prepared.contextMeasurement === 'wireMessages' ? 'limit' : 'network')), timeoutMs); unrefTimer(timeout); };
    wait();
    activation.pending++;
    const context: ExternalCallContext = {
      sessionId: run.dependencies.sessionId, runId: run.id, agentId: run.agentId, activationId: activation.id,
      signal: controller.signal, limits: Object.freeze(structuredClone(run.prepared.limits)), ...(run.prepared.contextMeasurement ? { contextMeasurement: run.prepared.contextMeasurement } : {}),
      emitDelta: (callId, delta) => {
        if (terminal(run.status) || !activation.open || controller.signal.aborted) return;
        run.journal.append({ ...this.identity(run, activation), type: 'model.delta', payload: { callId, delta: ModelDeltaSchema.parse(delta) } });
      },
      recordCall: record => this.recordCall(run, activation, bindingId, kind, record, controller.signal.aborted),
      // 模型有新内容就重新等。思考强度高时一次回复可能要写十几分钟，总时间由 maxDurationMs 管。工具不重新计时。
      ...(kind === 'model' ? { progress: () => { if (!controller.signal.aborted) wait(); } } : {})
    };
    try {
      this.ensureRunning(run, activation);
      // Invoke synchronously so authorization/reservation really precede this dispatch.
      return await abortable(Promise.resolve(invoke(context)), controller.signal);
    } finally {
      activation.pending--;
      clearTimeout(timeout);
      activation.controller.signal.removeEventListener('abort', onAbort);
      controller.abort(fault('CALL_CLOSED', 'External call wait has ended.', 'cancellation'));
    }
  }

  private recordCall(run: Run, activation: Activation, bindingId: string, kind: 'model' | 'tool', record: CallRecord, callClosed = false): void {
    // A late transport may append diagnostics to its original retained run, but the
    // finalized report and scheduler state are immutable. Expired runs retain nothing.
    if (this.runs.get(run.id) !== run) return;
    const origin = kind === 'model' ? run.dependencies.model.origin : run.dependencies.tools.origin;
    const parsed = CallRecordSchema.safeParse(run.journal.sanitize({ ...record, runId: run.id, agentId: run.agentId, activationId: activation.id, bindingId, kind, origin }));
    if (!parsed.success) {
      this.addDiagnostic(run, diagnostic('CALL_RECORD_INVALID', 'Adapter supplied an invalid call record.', 'protocol'), activation);
      return;
    }
    const trusted = parsed.data;
    const previous = run.calls.get(trusted.callId);
    if (previous && (previous.activationId !== activation.id || previous.bindingId !== bindingId || previous.kind !== kind)) {
      this.addDiagnostic(run, diagnostic('CALL_ID_COLLISION', 'Adapter reused a call ID belonging to another activation.', 'protocol'), activation);
      return;
    }
    if (terminal(run.status) || !activation.open || callClosed) {
      run.journal.append({ ...this.identity(run, activation), type: 'call.recorded', payload: trusted });
      run.journal.append({ ...this.identity(run, activation), type: 'diagnostic', payload: { ...diagnostic('LATE_CALL_RESULT', 'Late call evidence was retained for the old activation; its report and state stay finalized.', 'cancellation'), severity: 'info', callId: trusted.callId } });
      return;
    }
    if (previous && previous.status !== 'sent') return;
    run.calls.set(trusted.callId, trusted);
    if (trusted.kind === 'model' && trusted.status === 'sent') {
      const request = run.activationRequests.get(activation.id);
      if (request) run.session?.sent(trusted, request);
    }
    run.journal.append({ ...this.identity(run, activation), type: 'call.recorded', payload: trusted });
  }

  private accumulateUsage(run: Run, usage: TokenUsage | null): void {
    run.modelResponses++;
    if (!usage) { run.tokenUsage = null; return; }
    if (run.modelResponses === 1) { run.tokenUsage = { ...usage }; return; }
    if (!run.tokenUsage) return;
    for (const key of ['inputTokens', 'outputTokens', 'totalTokens'] as const) {
      const previous = run.tokenUsage[key];
      const value = usage[key];
      run.tokenUsage[key] = previous === null || value === null ? null : previous + value;
    }
    const reasoning = [run.tokenUsage.reasoningTokens, usage.reasoningTokens];
    if (reasoning.some(value => value != null)) run.tokenUsage.reasoningTokens = (reasoning[0] ?? 0) + (reasoning[1] ?? 0);
  }

  private addDiagnostic(run: Run, detail: Diagnostic, activation?: Activation): void {
    const parsed = DiagnosticSchema.safeParse(run.journal.sanitize(detail));
    const safe = parsed.success ? parsed.data : diagnostic('DIAGNOSTIC_REDACTED', 'Diagnostic details were removed by the redactor.', 'platform');
    if (!terminal(run.status)) run.diagnostics.push(safe);
    run.journal.append({ ...this.identity(run, activation), type: 'diagnostic', payload: safe });
  }

  private report(run: Run): RunReport {
    const safeObject = (value: JsonObject): JsonObject => {
      const safe = run.journal.sanitize(value);
      return safe && !Array.isArray(safe) && typeof safe === 'object' ? safe : { redaction: 'Content was removed by the redactor.' };
    };
    return RunReportSchema.parse({
      runId: run.id, reportId: run.reportId, preparedRunId: run.prepared.preparedRunId, status: run.status,
      createdAt: new Date(run.createdAt).toISOString(), startedAt: run.startedAt === null ? null : new Date(run.startedAt).toISOString(), endedAt: run.endedAt === null ? null : new Date(run.endedAt).toISOString(),
      outputs: safeObject(run.outputs), agentStates: { [run.agentId]: safeObject(run.state) }, budget: this.budget(run),
      calls: [...run.calls.values()], diagnostics: run.diagnostics,
      usage: run.modelResponses === run.usage.modelCalls ? run.tokenUsage : null, lastSeq: run.journal.lastSeq
    });
  }

  private finish(run: Run, status: TerminalRunStatus, detail?: Diagnostic): void {
    if (terminal(run.status)) return;
    if (detail) this.addDiagnostic(run, detail);
    run.status = status; // The one-way latch is set before abort listeners can reenter.
    try { run.session?.end(status); } catch { /* Port cleanup cannot prevent the terminal latch. */ }
    run.endedAt = this.now();
    if (run.deadline) clearTimeout(run.deadline);
    const reason = new RuntimeFault(detail ?? diagnostic('RUN_ENDED', 'Run has ended.', 'cancellation'));
    run.controller.abort(reason);
    for (const [id, call] of run.calls) if (call.status === 'sent') {
      const incomplete: CallRecord = { ...call, completedAt: new Date(run.endedAt).toISOString(), status: 'incomplete', error: detail ? failureDiagnostic(reason) : diagnostic('CALL_INCOMPLETE', 'Call completion was not observed.', 'platform') };
      const safe = CallRecordSchema.safeParse(run.journal.sanitize(incomplete));
      if (safe.success) {
        run.calls.set(id, safe.data);
        run.journal.append({ ...this.identity(run), activationId: call.activationId, type: 'call.recorded', payload: safe.data });
      }
    }
    run.journal.append({ ...this.identity(run), type: 'run.status', payload: { status } });
    run.journal.append({ ...this.identity(run), type: 'run.completed', payload: { status, reportId: run.reportId } });
    run.finalReport = this.report(run);
    run.resolveCompletion(run.finalReport);
    const queued = this.queue.indexOf(run.id);
    if (queued >= 0) this.queue.splice(queued, 1);
    if (run.reserved) {
      run.reserved = false;
      this.activeCount--;
      this.activeSessions.delete(run.dependencies.sessionId);
    }
    run.retention = setTimeout(() => { this.find(run.id); }, this.retentionMs);
    unrefTimer(run.retention);
    this.drain();
  }
}

export function createRuntimeService(options: RuntimeOptions = {}): MemoryRuntimeService { return new MemoryRuntimeService(options); }
