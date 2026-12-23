import {
  CallRecordSchema, DiagnosticSchema, ExecutionEvidenceSchema, JsonValueSchema, ModelDeltaSchema, ModelRequestSchema, ModelResponseSchema,
  CANVAS_VERSION, CompactionSettingsSchema, CONTEXT_ERROR, estimateMessageTokens, PLATFORM_DEFAULTS, PreparedRunSchema, RunReportSchema, StepResultSchema, ToolInvocationSchema,
  ToolResultSchema, validateCapabilityRegistration, TOOL_LOOP_VERSION,
  decidePermission, PERMISSION_ERROR, PERMISSION_RECORD, PermissionAnswerSchema, PermissionSettingsSchema, permissionAskedMessage, permissionDeniedMessage, permissionNoPromptMessage,
  permissionQuestion, permissionRequest, permissionRuleAddedMessage, TOOL_USE_PERMISSION_VERSION, userDeniedMessage, withAddedRules, measureContextCodePoints, projectToolResult, toolFailureDisposition, unrefTimer, usageWithoutReasoning, utf8ByteLength,
  DELEGATE_ERROR, DELEGATE_TOOL, HELPER_AGENT_PREFIX, delegateArguments, delegateErrorMessage, helperActionText, helperAskedMessage, helperDeniedMessage, helperDoneValue, helperFailedValue, helperFailureText, helperFirstMessages,
  helperNoPromptMessage, helperPermissionQuestion, helperReturnText, isProjectTool, PROJECT_ERROR, helperRuleAddedMessage, helperUserDeniedMessage, RosterSchema, stackedPermission, SUBAGENT_LIMITS, TOOL_USE_DELEGATE_VERSION,
  helperUnattendedMessage, UNATTENDED_DENIED, unattendedDeniedMessage
} from '@agent-learning/contracts';
import type {
  ActivationOutput, BudgetUsage, CallRecord, CapabilityContext, CapabilityRegistration, ComponentGroup, ContentRef,
  Diagnostic, ExternalCallContext, InputRef, JsonObject, JsonValue, ModelBinding, ModelRequest, ModelResponse,
  NodeSpec, PreparedRun, Result, RunHandle, RunObservation, RunReport, RunStatus, RuntimeDependencies, ExecutionEvidence,
  RuntimeService, TerminalRunStatus, ToolInvocation, ToolResult, Message, ToolExecutionBinding, ToolRequest, PermissionRule, PermissionSettings,
  HelperCard, HelperCopyOutcome, HelperFailure, HelperRun, MemoryNote, Roster, StateChange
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
  /** 第十关：一个帮手最长干多久。不写是 3 分钟；测试里可以调小。 */
  helperTimeoutMs?: number;
}

interface Activation {
  id: string;
  node: NodeSpec;
  parentEventId: string;
  open: boolean;
  pending: number;
  controller: AbortController;
  /** 第十关：帮手干活时的那一份。帮手不是方案里的组件，借她那一步 Tool Use 的节点，身份是帮手自己的。 */
  helper?: HelperInstance;
}

/** 一张派活单开出来的帮手：记录（进运行报告）、完整证据、帮手卡、自己的停止开关和计时。 */
interface HelperInstance {
  record: HelperRun;
  evidence: NonNullable<ExecutionEvidence['helpers']>[number];
  card: HelperCard;
  activation: Activation;
  /** 帮手干了多久。等站长回答确认卡的时间不算。 */
  clock: { startedAt: number | null; waitedMs: number; waitingSince: number | null; timer?: ReturnType<typeof setTimeout> };
  timedOut: boolean;
  /** 正在用的工具。出错时写进原因。 */
  tool: string | null;
}
/** 没办成交回里出错的不是工具、是模型调用时写的名字。 */
const HELPER_MODEL = '模型调用';
/** 交回时合并副本出错，“没办成”里写的那一项。 */
const HELPER_MERGE = '合并';
/** 同时几个：一批派活请求共用一个队，多出来的等前面的交回。 */
function helperQueue(limit: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= limit) await new Promise<void>(resolve => waiting.push(resolve));
    active++;
    try { return await task(); } finally { active--; waiting.shift()?.(); }
  };
}
type HelperQueue = ReturnType<typeof helperQueue>;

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
  batches: Map<string, { results: ToolResult[]; appended?: Message[] }>;
  /** 已经加进“本轮新增上下文”的：她的哪次话、哪批工具结果、哪次补充。 */
  added: Set<string>;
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
  /** 第十关：这一趟派过的帮手，一张派活单一个。 */
  helpers: HelperInstance[];
  /** 第十关：站长在帮手的确认卡上点“以后都允许”加的规则，按帮手卡的名字记。本次运行同一张卡的帮手照新规则办。 */
  helperRules: Map<string, PermissionRule[]>;
  /** 确认卡一次只出一张：她和帮手同时要问，后来的排在后面。 */
  asking: Promise<void>;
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
/** 方案里“划分历史”留多少近期内容。有几个就取最小的：只要有一个能整理出旧内容，“检查用量”就可以走“超过”。没有这个组件就不写。 */
function keptRecent(program: PreparedRun['program']): { keepRecentTokens?: number } {
  const kept = program.agents.flatMap(agent => agent.flow.nodes).flatMap(node => { const settings = node.kind === 'context.split' ? CompactionSettingsSchema.safeParse(node.config) : null; return settings?.success ? [settings.data.keepRecentTokens] : []; });
  return kept.length ? { keepRecentTokens: Math.min(...kept) } : {};
}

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
      calls: new Map(), responses: new Map(), batches: new Map(), added: new Set(), diagnostics: [], reportId: `report-${crypto.randomUUID()}`, completion, resolveCompletion, activationRequests: new Map(),
      evidence: { version: '2.0.0', runId: id, activations: [], controlEdges: [], modelCalls: [], toolCalls: [] }, evidenceBytes: 0, stateWriters: new Map(), permissionRules: [],
      helpers: [], helperRules: new Map(), asking: Promise.resolve()
    };
    if (dependencies.sessionPort) run.session = new RunSession(dependencies.sessionPort, id, run.controller.signal, (response, results, messages) => {
      this.assertToolResponse(run, response);
      if (!['stop', 'tool_calls'].includes(response.finishReason ?? '')) throw fault('MODEL_FINISH_REASON', 'Unsupported complete response cannot enter session history.', 'protocol');
      const calls = response.message.tool_calls ?? [];
      if (calls.length) {
        const batch = run.batches.get(response.callId);
        if (!batch || batch.results.length !== calls.length || (results !== undefined && stableJson(results) !== stableJson(batch.results)) || (messages !== undefined && !this.isRoundAddition(run, response, messages))) throw fault('SESSION_GROUP_INVALID', 'Session boundary requires the trusted complete ordered tool batch.', 'protocol');
      } else if (results?.length) throw fault('SESSION_GROUP_INVALID', 'Ordinary answer cannot include tool results.', 'protocol');
    }, { taskless: fixed.groupId !== undefined, ...(fixed.limits.contextWindowTokens === undefined ? {} : { windowTokens: fixed.limits.contextWindowTokens }), ...keptRecent(fixed.program) });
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
    const helper = activation?.helper;
    return {
      agentId: helper ? helper.record.agentId : run.agentId, agentSpecId: run.prepared.program.entryAgentId, ...(helper ? { parentAgentId: run.agentId } : {}),
      ...(activation ? { nodeId: activation.node.id, activationId: activation.id, parentEventId: activation.parentEventId } : {})
    };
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
          else Object.defineProperty(run.state, change.key, { value: change.operation === 'append' ? this.appendState(run, change) : structuredClone(change.value), configurable: true, enumerable: true, writable: true });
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
        executeBatch: (response, requests, bindings, permissions, roster) => this.executeToolBatch(run, activation, response, requests ?? [], bindings, permissions ?? null, roster ?? null),
        appendResults: (response, results) => this.appendResults(run, activation, response, results),
        addToRound: value => this.addToRound(run, activation, value)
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
    this.checkToolPairs(run, fixed.messages);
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
    if (run.responses.has(valid.data.callId) && run.prepared.program.agents[0]!.flow.nodes.some(node => [TOOL_LOOP_VERSION, '2.0.0', TOOL_USE_PERMISSION_VERSION, TOOL_USE_DELEGATE_VERSION].includes(node.version) && ['llm.call', 'tools.requests', 'tools.execute', 'messages.appendToolResults'].includes(node.kind))) throw fault('MODEL_CALL_ID_COLLISION', 'Model response reused another call identity.', 'protocol');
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
    await run.session?.usage(response, counted, request, activation.controller.signal);
    this.ensureRunning(run, activation);
    // 服务商没报输入用了多少，就按课程的估算数判，话里写明是估的。
    const input = counted.inputTokens ?? estimateMessageTokens(request.messages);
    if (input > window) this.exhaust(run, CONTEXT_ERROR.window, counted.inputTokens === null ? `这个服务不报用量。按字数估，这次发给模型约 ${input} token，超过了教学窗口 ${window} token。运行停下了，这次的回答没有保存。` : `这次发给模型 ${input} token，超过了教学窗口 ${window} token。运行停下了，这次的回答没有保存。`);
  }

  private assertToolResponse(run: Run, response: ModelResponse): void {
    if (!run.responses.has(response.callId) || stableJson(run.responses.get(response.callId)) !== stableJson(response)) throw fault('TOOL_BATCH_RESPONSE', 'Tool batch must reference the unchanged model response from this run.', 'protocol');
    if (response.finishReason === 'length') this.exhaust(run, 'MODEL_OUTPUT_LENGTH', 'Model output reached its public output limit.');
    if (response.completion !== 'complete') throw fault('MODEL_RESPONSE_INCOMPLETE', 'Incomplete model response cannot form a tool batch.', 'protocol');
  }

  private async executeToolBatch(run: Run, activation: Activation, response: ModelResponse, requests: ToolRequest[], bindings: ToolExecutionBinding[], permissions: PermissionSettings | null = null, helpers: Roster | null = null): Promise<ToolResult[]> {
    this.ensureRunning(run, activation);
    if (activation.helper || activation.node.kind !== 'tools.execute' || ![TOOL_LOOP_VERSION, '2.0.0', TOOL_USE_PERMISSION_VERSION, TOOL_USE_DELEGATE_VERSION].includes(activation.node.version)) throw fault('TOOL_BATCH_CAPABILITY', 'Batch processing requires a versioned tools.execute capability.');
    // 门禁只在 Tool Use 2.1.0 起才有，而且接了权限设置才有；没接时只有平台边界（在项目工具里挡）。
    const delegating = activation.node.version === TOOL_USE_DELEGATE_VERSION;
    if (permissions !== null && activation.node.version !== TOOL_USE_PERMISSION_VERSION && !delegating) throw fault('TOOL_BATCH_CAPABILITY', 'Only Tool Use 2.1.0 and later accept permission settings.');
    if (helpers !== null && !delegating) throw fault('TOOL_BATCH_CAPABILITY', 'Only Tool Use 2.2.0 accepts a helper roster.');
    const settings = permissions === null ? null : PermissionSettingsSchema.parse(permissions);
    const roster = helpers === null ? null : RosterSchema.parse(helpers);
    this.assertToolResponse(run, response);
    const original = response.message.tool_calls ?? [];
    if (!original.length || stableJson(original) !== stableJson(requests) || new Set(requests.map(request => request.id)).size !== requests.length) throw fault('TOOL_BATCH_PROTOCOL', 'Batch requests must match every original assistant request in order.', 'protocol');
    if (run.batches.has(response.callId)) throw fault('TOOL_BATCH_ALREADY_PROCESSED', 'This model response has already been processed.', 'protocol');
    if (run.usage.toolCalls + requests.length > run.prepared.limits.maxToolCalls) this.exhaust(run, 'TOOL_REQUEST_LIMIT', 'The run exhausted its processed tool request budget.');
    // Claim before dispatch: duplicate nodes cannot process this response twice.
    const batch = { results: [] as ToolResult[] };
    run.batches.set(response.callId, batch);
    // 第十关：派活请求一起开始（超过“同时几个”的排队），别的工具照顺序执行；整批回来了，按原来的顺序一起交给她。
    const slots: (ToolResult | Promise<ToolResult | null>)[] = [];
    const queue = delegating && roster ? helperQueue(Math.min(roster.concurrency, run.prepared.limits.maxConcurrentHelpers ?? SUBAGENT_LIMITS.maxConcurrency)) : null;
    for (const request of requests) {
      if (run.session) await run.session.guard(activation.controller.signal);
      this.ensureRunning(run, activation);
      run.usage.toolCalls++;
      this.recordBudget(run, activation);
      const binding = bindings.find(item => item.name === request.function.name);
      if (delegating && binding && this.isDelegate(run, binding)) {
        // 派活请求本身不过门禁：它不碰文件。帮手干活时，它的每个请求过门禁。
        const outcome = await this.delegate(run, activation, response, request, roster, settings, bindings, queue);
        if ('now' in outcome) slots.push(outcome.now);
        else { outcome.later.catch(() => undefined); slots.push(outcome.later); }
        continue;
      }
      let result: ToolResult;
      if (!binding || parseArguments(request.function.arguments, binding.parameters) === undefined) {
        result = { status: 'error', tool_call_id: request.id, error: { ...diagnostic(binding ? 'TOOL_ARGUMENTS' : 'UNKNOWN_TOOL', binding ? 'Arguments do not match the declared tool schema.' : 'Requested tool is not declared.'), path: ['requests', request.id] } };
      } else if (settings === null) result = await this.invokeTool(run, activation, { bindingId: binding.bindingId, request }, true);
      else result = await this.gatedTool(run, activation, binding, request, settings);
      if (result.status === 'error' && toolFailureDisposition(result.error) !== 'recoverable') throw new RuntimeFault(result.error);
      slots.push(result);
    }
    // 她这时在等帮手，不打电话。帮手被停下（null）只会是这一趟在停。
    for (const slot of slots) {
      const value = await abortable(Promise.resolve(slot), activation.controller.signal);
      this.ensureRunning(run, activation);
      if (value === null) throw run.controller.signal.reason ?? fault('RUN_CANCELLED', 'Run was stopped.', 'cancellation');
      batch.results.push(structuredClone(value));
    }
    return structuredClone(batch.results);
  }

  /** 派活工具：名单里叫 delegate、固定绑定也是 delegate 的那一个。运行引擎自己办，不交给工具适配器。 */
  private isDelegate(run: Run, binding: ToolExecutionBinding): boolean {
    const fixed = run.prepared.bindings.find(candidate => candidate.bindingId === binding.bindingId && candidate.kind === 'tool');
    return binding.name === DELEGATE_TOOL && fixed?.kind === 'tool' && fixed.tool === DELEGATE_TOOL;
  }

  /** 确认卡一次只出一张：她和帮手同时要问，后来的排在后面。前一张的结果不影响后一张。 */
  private askInTurn<T>(run: Run, ask: () => Promise<T>): Promise<T> {
    const turn = run.asking.then(ask);
    run.asking = turn.then(() => undefined, () => undefined);
    return turn;
  }

  /**
   * 一张派活单（细案第五、六节）。先查单子本身：没名册、名字不对、单子太长、记忆太多或没有这条、派到上限、电话不够，
   * 直接回一条可恢复的错误，帮手不开始。单子成立就开一个帮手，排进这一批的队，交回时再把结果放回原来的位置。
   */
  private async delegate(run: Run, activation: Activation, response: ModelResponse, request: ToolRequest, roster: Roster | null, settings: PermissionSettings | null, bindings: ToolExecutionBinding[], queue: HelperQueue | null): Promise<{ now: ToolResult } | { later: Promise<ToolResult | null> }> {
    const refuse = (code: string, message: string): { now: ToolResult } => ({ now: { status: 'error', tool_call_id: request.id, error: { ...diagnostic(code, message), path: ['requests', request.id] } } });
    if (!roster || !queue) return refuse(DELEGATE_ERROR.noRoster, delegateErrorMessage.noRoster());
    const args = delegateArguments(request.function.arguments);
    if (!args) return refuse('TOOL_ARGUMENTS', '派活要写 helper（帮手的名字）和 task（派活单），可以带 memories（记忆编号的列表）。');
    const card = roster.helpers.find(item => item.name === args.helper);
    if (!card) return refuse(DELEGATE_ERROR.unknownHelper, delegateErrorMessage.unknownHelper(args.helper, roster.helpers.map(item => item.name)));
    if ([...args.task].length > SUBAGENT_LIMITS.taskCodePoints) return refuse(DELEGATE_ERROR.taskTooLong, delegateErrorMessage.taskTooLong());
    if (args.memories.length > SUBAGENT_LIMITS.maxMemories) return refuse(DELEGATE_ERROR.tooManyMemories, delegateErrorMessage.tooManyMemories());
    let memories: MemoryNote[] = [];
    if (args.memories.length) {
      const book = run.session?.handle(activation.controller.signal).memory;
      const notes = book ? await book.notes() : [];
      this.ensureRunning(run, activation);
      const missing = args.memories.find(id => !notes.some(note => note.id === id));
      if (missing !== undefined) return refuse(DELEGATE_ERROR.memoryNotFound, delegateErrorMessage.memoryNotFound(missing));
      memories = args.memories.map(id => notes.find(note => note.id === id)!);
    }
    const limits = run.prepared.limits;
    if (run.helpers.length >= (limits.maxDelegations ?? SUBAGENT_LIMITS.maxDelegations)) return refuse(DELEGATE_ERROR.helperLimit, delegateErrorMessage.helperLimit());
    if (run.usage.modelCalls >= limits.maxModelCalls - this.reservedMain(run)) return refuse(DELEGATE_ERROR.noBudget, delegateErrorMessage.noBudget());
    const origin = run.evidence.modelCalls.find(call => call.response.callId === response.callId);
    if (!origin) throw fault('TOOL_BATCH_RESPONSE', 'The delegating response has no recorded request.', 'protocol');
    const declarations = origin.request.tools.filter(tool => tool.function.name !== DELEGATE_TOOL && card.keys.includes(tool.function.name));
    const keys = bindings.filter(binding => binding.name !== DELEGATE_TOOL && card.keys.includes(binding.name) && declarations.some(tool => tool.function.name === binding.name));
    const agentId = `${HELPER_AGENT_PREFIX}${crypto.randomUUID()}`, activationId = `activation-${crypto.randomUUID()}`;
    // 钥匙里有项目工具的帮手，派活这一刻拷一份工作副本（细案第七节）。拷不出来，帮手不开始。
    const workspaces = keys.some(key => isProjectTool(key.name)) ? run.dependencies.workspaces ?? null : null;
    if (workspaces) {
      try { await workspaces.open(agentId); } catch { return refuse(PROJECT_ERROR.storage, '没拷出工作副本：浏览器读不出项目，帮手没开始。'); }
      try { this.ensureRunning(run, activation); } catch (error) { workspaces.discard(agentId); throw error; }
    }
    const record: HelperRun = {
      agentId, parentAgentId: run.agentId, parentActivationId: activation.id, toolCallId: request.id, responseCallId: response.callId,
      helper: card.name, task: args.task, memories: memories.map(note => note.id), status: 'queued', reason: null,
      queuedAt: this.elapsed(run), startedAt: null, endedAt: null, usedModelCalls: 0, usedToolCalls: 0, maxModelCalls: card.maxModelCalls,
      maxInputTokens: null, windowTokens: limits.contextWindowTokens ?? null, done: [], result: null, addedRules: [],
      ...(workspaces ? { copy: { takenAt: this.elapsed(run), mergedAt: null, merge: 'open' as const, changes: [], conflicts: [] } } : {})
    };
    const evidence: NonNullable<ExecutionEvidence['helpers']>[number] = { agentId, activationId, parentActivationId: activation.id, toolCallId: request.id, helper: card.name, messages: helperFirstMessages(card, args.task, memories), modelCalls: [], toolCalls: [], result: null };
    // 帮手借她这一步的节点，开自己的停止开关：她这一步结束、这一趟停下，帮手跟着停。
    const scope: Activation = { id: activationId, node: activation.node, parentEventId: activation.parentEventId, open: true, pending: 0, controller: new AbortController() };
    const helper: HelperInstance = { record, evidence, card, activation: scope, clock: { startedAt: null, waitedMs: 0, waitingSince: null }, timedOut: false, tool: null };
    scope.helper = helper;
    const follow = () => scope.controller.abort(activation.controller.signal.reason);
    if (activation.controller.signal.aborted) follow(); else activation.controller.signal.addEventListener('abort', follow, { once: true });
    this.retainEvidence(run, evidence);
    run.helpers.push(helper);
    (run.evidence.helpers ??= []).push(evidence);
    this.helperChanged(run, helper);
    const binding = bindings.find(item => item.name === DELEGATE_TOOL)!;
    // 帮手交回了，就由她的派活工具记一次调用、原样交给她：会话保存和评测都只认调用记录。被停下的不交。
    const later = queue(() => this.runHelper(run, helper, origin.request, declarations, keys, settings))
      .then(async value => {
        if (value === null) return null;
        const result = await this.invokeTool(run, activation, { bindingId: binding.bindingId, request }, true, value);
        if (result.status !== 'success' || stableJson(result.value) !== stableJson(value)) throw fault('DELEGATE_RESULT', 'The delegate tool must hand back the helper result unchanged.', 'protocol');
        return result;
      })
      .finally(() => activation.controller.signal.removeEventListener('abort', follow));
    return { later };
  }

  /** 最后几次电话留给她收尾。帮手不能用。 */
  private reservedMain(run: Run): number {
    return run.prepared.limits.reservedMainModelCalls ?? SUBAGENT_LIMITS.reservedMainModelCalls;
  }

  /**
   * 办完交回时合并副本（细案第七节）：一个帮手全合或全不合，结果记在帮手的记录里。
   * 合之前这一趟已经停了就不合（抛出，由帮手的循环照“被停下”处理）。合的时候出错照常抛出，帮手交回“没办成”。
   */
  private async mergeCopy(run: Run, helper: HelperInstance): Promise<HelperCopyOutcome | null> {
    const workspaces = run.dependencies.workspaces, record = helper.record;
    if (!workspaces || record.copy?.merge !== 'open') return null;
    this.ensureRunning(run, helper.activation);
    helper.tool = HELPER_MERGE;
    const outcome = await workspaces.merge(record.agentId);
    helper.tool = null;
    record.copy = { ...record.copy, ...structuredClone(outcome), mergedAt: this.elapsed(run) };
    return outcome;
  }
  /** 没办成、被停下：副本丢掉，记下它在副本里改过什么。 */
  private dropCopy(run: Run, helper: HelperInstance): HelperCopyOutcome | null {
    const record = helper.record;
    if (record.copy?.merge !== 'open') return null;
    const outcome = run.dependencies.workspaces?.discard(record.agentId) ?? null;
    record.copy = { ...record.copy, merge: 'discarded', ...(outcome ? { changes: structuredClone(outcome.changes) } : {}) };
    return outcome;
  }

  private helperChanged(run: Run, helper: HelperInstance): void {
    if (terminal(run.status)) return;
    run.journal.append({ ...this.identity(run, helper.activation), type: 'helper.updated', payload: structuredClone(helper.record) });
  }

  /** 帮手干了多久。等站长回答确认卡的时间不算。 */
  private helperElapsed(helper: HelperInstance): number {
    const clock = helper.clock;
    if (clock.startedAt === null) return 0;
    const waiting = clock.waitingSince === null ? 0 : Math.max(0, this.now() - clock.waitingSince);
    return Math.max(0, this.now() - clock.startedAt - clock.waitedMs - waiting);
  }
  private helperTimer(run: Run, helper: HelperInstance): void {
    const limit = this.options.helperTimeoutMs ?? SUBAGENT_LIMITS.helperTimeoutMs;
    if (helper.clock.timer) clearTimeout(helper.clock.timer);
    helper.clock.timer = setTimeout(() => {
      if (terminal(run.status) || helper.record.status !== 'running') return;
      helper.timedOut = true;
      helper.activation.controller.abort(fault('HELPER_TIMEOUT', 'The helper exceeded its time limit.', 'limit'));
    }, Math.max(0, limit - this.helperElapsed(helper)));
    unrefTimer(helper.clock.timer);
  }

  /**
   * 一个帮手干活（细案第五节）：平台写好的标准循环。消息一开始只有工牌、派活单、点名带上的记忆；
   * 每一轮先看次数和工作台，再打电话；有工具请求就过两道门禁执行，结果接回去；不再要工具时，最后一次回复就是交回的话。
   * 交回 null 表示被停下：这一趟在停，结果不交给她。
   */
  private async runHelper(run: Run, helper: HelperInstance, origin: ModelRequest, declarations: ModelRequest['tools'], keys: ToolExecutionBinding[], settings: PermissionSettings | null): Promise<JsonValue | null> {
    const { record, activation, card } = helper, limits = run.prepared.limits;
    const binding = run.prepared.bindings.find(candidate => candidate.bindingId === origin.bindingId && candidate.kind === 'model');
    const stopped = () => terminal(run.status) || record.status === 'stopped' || (activation.controller.signal.aborted && !helper.timedOut);
    const used = () => ({ 电话: record.usedModelCalls, 工具: record.usedToolCalls });
    const end = (status: 'done' | 'failed', value: JsonValue, reason: string | null): JsonValue => {
      record.status = status; record.reason = reason; record.endedAt = this.elapsed(run);
      record.result = projectToolResult({ status: 'success', tool_call_id: record.toolCallId, callId: record.agentId, value });
      helper.evidence.result = structuredClone(value);
      this.helperChanged(run, helper);
      return value;
    };
    const fail = (failure: HelperFailure) => end('failed', helperFailedValue(card.name, failure, record.done, used(), this.dropCopy(run, helper)), helperFailureText(failure));
    let messages = structuredClone(helper.evidence.messages);
    try {
      if (stopped()) return null;
      this.ensureRunning(run, activation);
      if (!binding || binding.kind !== 'model') throw fault('MODEL_BINDING', 'Model binding is not part of this PreparedRun.', 'configuration');
      record.status = 'running'; record.startedAt = this.elapsed(run);
      helper.clock.startedAt = this.now();
      this.helperTimer(run, helper);
      this.helperChanged(run, helper);
      for (;;) {
        this.ensureRunning(run, activation);
        if (record.usedModelCalls >= card.maxModelCalls) return fail({ kind: 'ownCalls', limit: card.maxModelCalls });
        if (run.usage.modelCalls >= limits.maxModelCalls - this.reservedMain(run)) return fail({ kind: 'totalCalls' });
        if (measureContextCodePoints(messages, run.prepared.contextMeasurement) > limits.maxContextCodePoints) return fail({ kind: 'window' });
        const request: ModelRequest = { bindingId: origin.bindingId, messages: structuredClone(messages), maxOutputTokens: origin.maxOutputTokens, tools: structuredClone(declarations), requiredCapabilities: declarations.length ? ['toolCalls'] : [] };
        helper.tool = HELPER_MODEL;
        const response = await this.helperCallModel(run, helper, binding, request);
        if (response === 'window') return fail({ kind: 'window' });
        helper.tool = null;
        if (response.finishReason === 'length') return fail({ kind: 'error', tool: HELPER_MODEL, code: 'MODEL_OUTPUT_LENGTH' });
        if (response.completion !== 'complete') return fail({ kind: 'error', tool: HELPER_MODEL, code: 'MODEL_RESPONSE_INCOMPLETE' });
        const counted = usageWithoutReasoning(binding, request.messages, response.usage).inputTokens;
        if (counted !== null) record.maxInputTokens = Math.max(record.maxInputTokens ?? 0, counted);
        if (counted !== null && limits.contextWindowTokens !== undefined && counted > limits.contextWindowTokens) return fail({ kind: 'window' });
        const calls = response.message.tool_calls ?? [];
        if (!calls.length) {
          const text = helperReturnText(response.message.content ?? '', limits.maxHelperReturnCodePoints ?? SUBAGENT_LIMITS.returnCodePoints);
          const copy = await this.mergeCopy(run, helper);
          if (stopped()) return null;
          return end('done', helperDoneValue(card.name, text, used(), record.maxInputTokens, copy), null);
        }
        if (run.usage.toolCalls + calls.length > limits.maxToolCalls) return fail({ kind: 'totalCalls' });
        const results: ToolResult[] = [];
        for (const call of calls) {
          if (run.session) await run.session.guard(activation.controller.signal);
          this.ensureRunning(run, activation);
          run.usage.toolCalls++; record.usedToolCalls++;
          this.recordBudget(run, activation);
          const key = keys.find(item => item.name === call.function.name);
          let result: ToolResult;
          if (!key || parseArguments(call.function.arguments, key.parameters) === undefined) {
            result = { status: 'error', tool_call_id: call.id, error: { ...diagnostic(key ? 'TOOL_ARGUMENTS' : 'UNKNOWN_TOOL', key ? 'Arguments do not match the declared tool schema.' : 'Requested tool is not declared.'), path: ['requests', call.id] } };
          } else {
            helper.tool = key.name;
            result = await this.helperTool(run, helper, key, call, settings);
            helper.tool = null;
            if (!(result.status === 'error' && ([PERMISSION_ERROR.denied, PERMISSION_ERROR.userDenied] as string[]).includes(result.error.code))) record.done.push(helperActionText(key.name, parseArguments(call.function.arguments, key.parameters)));
          }
          this.helperChanged(run, helper);
          if (result.status === 'error' && toolFailureDisposition(result.error) !== 'recoverable') return fail({ kind: 'error', tool: call.function.name, code: result.error.code });
          results.push(result);
        }
        messages = [...messages, structuredClone(response.message), ...results.map(result => ({ role: 'tool' as const, tool_call_id: result.tool_call_id, content: projectToolResult(result) }))];
        helper.evidence.messages = structuredClone(messages);
      }
    } catch (error) {
      if (stopped()) return null;
      if (helper.timedOut) return fail({ kind: 'timeout' });
      return fail({ kind: 'error', tool: helper.tool ?? HELPER_MODEL, code: failureDiagnostic(error).code });
    } finally {
      if (helper.clock.timer) clearTimeout(helper.clock.timer);
      if (this.dropCopy(run, helper)) this.helperChanged(run, helper);
      activation.open = false;
      activation.controller.abort(fault('ACTIVATION_CLOSED', 'Helper activation has ended.', 'cancellation'));
    }
  }

  /**
   * 帮手打一次电话。和她的 callModel 一样先授权、先记次数再发出去，但不碰她的消息记录：
   * 证据记在帮手自己那里，也不进会话（会话只保存她和站长的对话）。工作台装不下回 'window'，不停这一趟。
   */
  private async helperCallModel(run: Run, helper: HelperInstance, binding: ModelBinding, request: ModelRequest): Promise<ModelResponse | 'window'> {
    const activation = helper.activation;
    if (run.session) await run.session.guard(activation.controller.signal);
    this.ensureRunning(run, activation);
    const fixed = ModelRequestSchema.parse(request);
    this.authorize(run, activation, binding.bindingId, 'model');
    const window = run.dependencies.validateModelContext?.(structuredClone(binding), structuredClone(fixed));
    if (window && !window.ok) return 'window';
    const description = run.dependencies.model.describeBinding(structuredClone(binding));
    for (const capability of fixed.requiredCapabilities) if (description.capabilities[capability] === 'unsupported') throw fault('MODEL_CAPABILITY', `Binding does not support ${capability}.`, 'unsupported_capability');
    // 授权、记次数、发出去之间没有 await：和她的电话一样，次数先占上。
    this.ensureRunning(run, activation);
    run.usage.modelCalls++; helper.record.usedModelCalls++;
    run.usage.contextCodePoints = Math.max(run.usage.contextCodePoints, measureContextCodePoints(fixed.messages, run.prepared.contextMeasurement));
    this.recordBudget(run, activation);
    const response = await this.external(run, activation, binding.bindingId, 'model', context => run.dependencies.model.callModel(structuredClone(binding), fixed, context));
    const valid = ModelResponseSchema.safeParse(response);
    if (!valid.success) throw fault('MODEL_RESPONSE', 'Adapter returned an invalid model response.', 'protocol');
    this.ensureRunning(run, activation);
    this.accumulateUsage(run, valid.data.usage);
    const evidence = { request: structuredClone(fixed), response: structuredClone(valid.data) };
    this.retainEvidence(run, evidence); helper.evidence.modelCalls.push(evidence);
    return valid.data;
  }

  /**
   * 帮手的一个工具请求过门禁（细案第七节）：平台边界先挡，再叠她的和帮手卡上的，取更严的。
   * 要问的照样出确认卡，卡上写明是哪个帮手；问的时候帮手的计时停下。“以后都允许”加进这张帮手卡（本次运行先照办，运行结束后写进卡里）。
   */
  private async helperTool(run: Run, helper: HelperInstance, binding: ToolExecutionBinding, request: ToolRequest, settings: PermissionSettings | null): Promise<ToolResult> {
    const activation = helper.activation, name = helper.card.name;
    const invoke = () => this.invokeTool(run, activation, { bindingId: binding.bindingId, request }, true);
    const fixed = run.prepared.bindings.find(candidate => candidate.bindingId === binding.bindingId && candidate.kind === 'tool');
    const asked = permissionRequest(fixed?.kind === 'tool' ? fixed.tool : request.function.name, parseArguments(request.function.arguments, binding.parameters));
    if (!asked) return invoke();
    const her = settings === null ? null : withAddedRules(settings, run.permissionRules);
    const card = withAddedRules(helper.card.permissions, run.helperRules.get(name) ?? []);
    const decision = stackedPermission(her, card, asked);
    if (decision.source === 'boundary' || decision.effect === 'allow') return invoke();
    const denied = (code: string, message: string): ToolResult => ({ status: 'error', tool_call_id: request.id, error: { ...diagnostic(code, message), path: ['requests', request.id] } });
    if (decision.effect === 'deny') return denied(PERMISSION_ERROR.denied, helperDeniedMessage(name, decision, asked));
    if (run.dependencies.unattended) return denied(UNATTENDED_DENIED, helperUnattendedMessage(name, asked));
    const ask = run.dependencies.askPermission;
    if (!ask) return denied(PERMISSION_ERROR.denied, helperNoPromptMessage(name, asked));
    const question = helperPermissionQuestion(run.id, request.id, name, asked, decision, card);
    const clock = helper.clock;
    clock.waitingSince = this.now();
    if (clock.timer) clearTimeout(clock.timer);
    let answer: unknown;
    try {
      answer = await abortable(this.askInTurn(run, () => this.waitForUser(run, activation, signal => ask(structuredClone(question), signal))), activation.controller.signal);
    } finally {
      if (clock.waitingSince !== null) clock.waitedMs += Math.max(0, this.now() - clock.waitingSince);
      clock.waitingSince = null;
    }
    this.ensureRunning(run, activation);
    this.helperTimer(run, helper);
    const parsed = PermissionAnswerSchema.safeParse(answer);
    if (!parsed.success || parsed.data === 'always' && !question.alwaysRule) throw fault('PERMISSION_ANSWER', 'The permission answer is not one of the choices on this card.', 'protocol');
    this.recordPermission(run, activation, request, PERMISSION_RECORD.asked, helperAskedMessage(name, asked, parsed.data));
    if (parsed.data === 'deny') return denied(PERMISSION_ERROR.userDenied, helperUserDeniedMessage(name, asked));
    if (parsed.data === 'always' && question.alwaysRule) {
      run.helperRules.set(name, [...run.helperRules.get(name) ?? [], structuredClone(question.alwaysRule)]);
      helper.record.addedRules.push(structuredClone(question.alwaysRule));
      this.recordPermission(run, activation, request, PERMISSION_RECORD.ruleAdded, helperRuleAddedMessage(name, question.alwaysRule));
    }
    return invoke();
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
    if (run.dependencies.unattended) return denied(UNATTENDED_DENIED, unattendedDeniedMessage(asked));
    const ask = run.dependencies.askPermission;
    if (!ask) return denied(PERMISSION_ERROR.denied, permissionNoPromptMessage(asked));
    const question = permissionQuestion(run.id, request.id, asked, decision, effective);
    const parsed = PermissionAnswerSchema.safeParse(await this.askInTurn(run, () => this.waitForUser(run, activation, signal => ask(structuredClone(question), signal))));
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

  /**
   * 工具这一圈交给“读取补充”的，正好是“本轮新增上下文”交出的那几条。
   * 1.1.0 的旧组件交出整串：这次调用收到的消息，后面接上那几条。
   */
  private isRoundAddition(run: Run, response: ModelResponse, messages: Message[]): boolean {
    const added = run.batches.get(response.callId)?.appended;
    if (!added) return false;
    if (stableJson(messages) === stableJson(added)) return true;
    const request = run.evidence.modelCalls.find(call => call.response.callId === response.callId)?.request.messages;
    return request !== undefined && stableJson(messages) === stableJson([...request, ...added]);
  }

  /** 接在已经存着的那一串后面。没有存过，或者存的不是一串，都不能接，不当成空的。 */
  private appendState(run: Run, change: Extract<StateChange, { operation: 'append' }>): JsonValue[] {
    const stored = Object.hasOwn(run.state, change.key) ? run.state[change.key] : undefined;
    if (!Array.isArray(stored)) throw fault('STATE_APPEND', `State ${change.key} must hold a list before more items can be appended.`, 'configuration');
    return structuredClone([...stored, ...change.value]);
  }

  /**
   * 更新本轮上下文：先查来路，再交出要接上去的几条。空的一批（没有补充）就是空，不算加过。
   * 一样加两遍、工具结果跑到她的请求前面，真的发出去也会被拒收或者说重话。这里先停下，才说得清是哪一张。
   */
  private addToRound(run: Run, activation: Activation, value: JsonValue): Message[] {
    this.ensureRunning(run, activation);
    if (activation.node.kind !== 'round.append') throw fault('ROUND_CAPABILITY', 'Only the round update can add to the round context.');
    const once = (key: string) => { if (run.added.has(key)) throw fault('ROUND_DUPLICATE', '这一样已经加过了。去掉一张“更新本轮上下文”。', 'protocol'); run.added.add(key); };
    const response = ModelResponseSchema.safeParse(value);
    if (response.success) { this.assertToolResponse(run, response.data); once(`response:${response.data.callId}`); return [structuredClone(response.data.message)]; }
    if (!Array.isArray(value) || !value.length) return [];
    const batch = [...run.batches].findLast(([, item]) => stableJson(item.results) === stableJson(value));
    if (batch) {
      const [callId, { results }] = batch;
      if (!run.added.has(`response:${callId}`)) throw fault('ROUND_ORDER', '工具结果前面，少了她的工具请求。LLM Call 后面少一张“更新本轮上下文”。', 'protocol');
      once(`results:${callId}`);
      return results.map(result => ({ role: 'tool' as const, tool_call_id: result.tool_call_id, content: projectToolResult(result) }));
    }
    const read = run.session?.supplementsRead(value);
    if (!read) throw fault('ROUND_SOURCE', 'The round accepts only the responses, tool results and supplements of this run.', 'protocol');
    once(`supplements:${read.callId}`);
    return read.supplements;
  }
  /** 用新做法的方案，发给模型以前再查一遍：她提的每条工具请求，后面都跟着它的结果。少了，模型服务会拒收。 */
  private checkToolPairs(run: Run, messages: Message[]): void {
    if (!run.prepared.program.agents[0]!.flow.nodes.some(node => node.kind === 'round.append')) return;
    let waiting: string[] = [];
    const missing = () => fault('ROUND_RESULTS_MISSING', '她要了资料，后面没跟着工具结果。Tool Use 后面少一张“更新本轮上下文”。', 'protocol');
    for (const message of messages) {
      if (message.role === 'tool') {
        if (waiting.shift() !== message.tool_call_id) throw fault('ROUND_ORDER', '工具结果前面，少了她的工具请求。LLM Call 后面少一张“更新本轮上下文”。', 'protocol');
        continue;
      }
      if (waiting.length) throw missing();
      if (message.role === 'assistant') waiting = (message.tool_calls ?? []).map(call => call.id);
    }
    if (waiting.length) throw missing();
  }

  private appendResults(run: Run, activation: Activation, response: ModelResponse, results: ToolResult[]): Message[] {
    this.ensureRunning(run, activation);
    if (activation.node.kind !== 'messages.appendToolResults' || ![TOOL_LOOP_VERSION, '2.0.0'].includes(activation.node.version)) throw fault('TOOL_APPEND_CAPABILITY', 'Group append requires a versioned history append capability.');
    this.assertToolResponse(run, response);
    const batch = run.batches.get(response.callId);
    const calls = response.message.tool_calls ?? [];
    if (!batch || results.length !== calls.length || new Set(results.map(result => result.tool_call_id)).size !== results.length) throw fault('TOOL_RESULT_ID', 'Every original assistant request requires exactly one processed result.', 'protocol');
    const ordered = calls.map(call => results.find(result => result.tool_call_id === call.id));
    if (ordered.some(result => result === undefined) || stableJson(ordered) !== stableJson(batch.results)) throw fault('TOOL_RESULT_ID', 'Tool results must match the trusted processed batch.', 'protocol');
    if (batch.appended) return structuredClone(batch.appended);
    batch.appended = [structuredClone(response.message), ...batch.results.map(result => ({ role: 'tool' as const, tool_call_id: result.tool_call_id, content: projectToolResult(result) }))];
    return structuredClone(batch.appended);
  }

  private async invokeTool(run: Run, activation: Activation, request: ToolInvocation, alreadyProcessed = false, delegation?: JsonValue): Promise<ToolResult> {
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
    const result = await this.external(run, activation, binding.bindingId, 'tool', context => run.dependencies.tools.invokeTool(structuredClone(binding), fixed, context), delegation);
    const valid = ToolResultSchema.safeParse(result);
    if (!valid.success || valid.data.tool_call_id !== fixed.request.id) throw fault('TOOL_RESPONSE', 'Adapter returned an invalid or unassociated tool result.', 'protocol');
    this.ensureRunning(run, activation);
    const evidence = { activationId: activation.id, invocation: structuredClone(fixed), result: structuredClone(valid.data) };
    this.retainEvidence(run, evidence);
    // 帮手的调用记在帮手自己的证据里：evidence.toolCalls 只记方案里组件的调用。
    if (activation.helper) activation.helper.evidence.toolCalls.push({ invocation: evidence.invocation, result: evidence.result });
    else run.evidence.toolCalls.push(evidence);
    return valid.data;
  }

  private async external<T>(run: Run, activation: Activation, bindingId: string, kind: 'model' | 'tool', invoke: (context: ExternalCallContext) => Promise<T>, delegation?: JsonValue): Promise<T> {
    const controller = new AbortController();
    const onAbort = () => controller.abort(activation.controller.signal.reason);
    activation.controller.signal.addEventListener('abort', onAbort, { once: true });
    const timeoutMs = kind === 'model' ? run.prepared.limits.modelTimeoutMs : run.prepared.limits.toolTimeoutMs;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const wait = () => { clearTimeout(timeout); timeout = setTimeout(() => controller.abort(fault('CALL_TIMEOUT', `${kind} call exceeded its configured timeout.`, run.prepared.contextMeasurement === 'wireMessages' ? 'limit' : 'network')), timeoutMs); unrefTimer(timeout); };
    wait();
    activation.pending++;
    const context: ExternalCallContext = {
      sessionId: run.dependencies.sessionId, runId: run.id, agentId: activation.helper?.record.agentId ?? run.agentId, activationId: activation.id,
      signal: controller.signal, limits: Object.freeze(structuredClone(run.prepared.limits)), ...(run.prepared.contextMeasurement ? { contextMeasurement: run.prepared.contextMeasurement } : {}),
      emitDelta: (callId, delta) => {
        if (terminal(run.status) || !activation.open || controller.signal.aborted) return;
        run.journal.append({ ...this.identity(run, activation), type: 'model.delta', payload: { callId, delta: ModelDeltaSchema.parse(delta) } });
      },
      recordCall: record => this.recordCall(run, activation, bindingId, kind, record, controller.signal.aborted),
      // 模型有新内容就重新等。思考强度高时一次回复可能要写十几分钟，总时间由 maxDurationMs 管。工具不重新计时。
      ...(kind === 'model' ? { progress: () => { if (!controller.signal.aborted) wait(); } } : {}),
      ...(delegation === undefined ? {} : { delegation: structuredClone(delegation) })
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
    const parsed = CallRecordSchema.safeParse(run.journal.sanitize({ ...record, runId: run.id, agentId: activation.helper?.record.agentId ?? run.agentId, activationId: activation.id, bindingId, kind, origin }));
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
      usage: run.modelResponses === run.usage.modelCalls ? run.tokenUsage : null, lastSeq: run.journal.lastSeq,
      ...(run.helpers.length ? { helpers: run.journal.sanitize(run.helpers.map(helper => structuredClone(helper.record))) } : {}),
      ...(run.dependencies.unattended ? { unattended: true as const } : {})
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
    // 停止向下传递：没交回的帮手一起停，排队的不再开始。记录里写“被停下”；停下以后才回来的结果不再交给她。
    for (const helper of run.helpers) if (helper.record.status === 'queued' || helper.record.status === 'running') {
      helper.record.status = 'stopped'; helper.record.endedAt = run.endedAt;
      if (helper.clock.timer) clearTimeout(helper.clock.timer);
      // 停下以后才交回的不合并：副本丢掉。正在合的那一个照它合完的样子记。
      if (helper.tool !== HELPER_MERGE) this.dropCopy(run, helper);
      helper.activation.controller.abort(reason);
      run.journal.append({ ...this.identity(run, helper.activation), type: 'helper.updated', payload: structuredClone(helper.record) });
    }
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
