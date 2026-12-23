import { z } from 'zod';
import { IdSchema, JsonSchemaSchema, VersionSchema } from './common';
import type { Diagnostic, JsonObject, JsonValue, Result, Validator } from './common';
import type { BindingDescription, CallRecord, Message, ModelBinding, ModelDelta, ModelRequest, ModelResponse, ToolBinding, ToolInvocation, ToolResult } from './model';
import type { ToolExecutionBinding } from './tool-loop';
import type { PermissionAnswer, PermissionQuestion, PermissionSettings } from './permissions';
import type { HelperWorkspaces, Roster } from './subagents';
import type { ContextMeasurement } from './wire-messages';
import type { BudgetUsage, LimitSpec, PreparedRun, RunEventInput, RunHandle, RunObservation, RunReport, RunStatus, StepResult } from './runtime';
import type { FlowSpec, NodeSpec, Program, SourceMap } from './solution';
import type { ControlledSessionHandle, SessionPort } from './session';
import type { ExecutionEvidence } from './canvas';

export const DataTypeSchema = z.enum(['json', 'string', 'number', 'boolean', 'messages', 'modelResponse', 'toolRequests', 'toolResults', 'webpage', 'supplements', 'addition']);
/** accepts：这个输入收哪几种，不写就只收和自己一样的（`json` 照旧什么都收）。 */
export const PortDefinitionSchema = z.strictObject({ name: IdSchema, dataType: DataTypeSchema, required: z.boolean(), schema: JsonSchemaSchema, accepts: z.array(DataTypeSchema).min(1).optional() });
export const CapabilityDefinitionSchema = z.strictObject({
  id: IdSchema, version: VersionSchema, kind: z.enum(['primitive', 'composite']), title: z.string(), description: z.string(),
  configSchema: JsonSchemaSchema, inputs: z.array(PortDefinitionSchema), outputs: z.array(PortDefinitionSchema), exits: z.array(IdSchema).min(1),
  requiredModelCapabilities: z.array(z.enum(['streaming', 'toolCalls', 'jsonOutput'])),
  presentation: z.strictObject({ fields: z.array(z.strictObject({ path: z.string(), label: z.string(), help: z.string(), control: z.enum(['text', 'textarea', 'number', 'toggle', 'binding', 'json', 'reference']) })) })
}).superRefine((definition, ctx) => {
  for (const field of ['inputs', 'outputs'] as const) if (new Set(definition[field].map(port => port.name)).size !== definition[field].length) ctx.addIssue({ code: 'custom', path: [field], message: 'DUPLICATE_PORT: port names must be unique' });
  if (new Set(definition.exits).size !== definition.exits.length) ctx.addIssue({ code: 'custom', path: ['exits'], message: 'DUPLICATE_EXIT: exit names must be unique' });
});
export type CapabilityDefinition = z.infer<typeof CapabilityDefinitionSchema>;
export type PortDefinition = z.infer<typeof PortDefinitionSchema>;
export interface ControlledModelHandle { callModel(request: ModelRequest): Promise<ModelResponse> }
export interface ControlledToolHandle {
  invokeTool(request: ToolInvocation): Promise<ToolResult>;
  /**
   * Version 1.1: runtime owns response identity, request processing quota, dispatch and group deduplication.
   * permissions：第九关 Tool Use 新版本接上的权限设置。不给或 null 就只有平台边界；给了，每条请求先过门禁。
   * roster：第十关 Tool Use 2.2.0 接上的帮手名册。派活请求要它；不给或 null，派活回 NO_ROSTER。
   */
  executeBatch?(response: ModelResponse, requests: ModelResponse['message']['tool_calls'], bindings: ToolExecutionBinding[], permissions?: PermissionSettings | null, roster?: Roster | null): Promise<ToolResult[]>;
  /** 只交出这一圈新增的几条：她的回复，和每条工具结果。顺序照工具请求的顺序。 */
  appendResults?(response: ModelResponse, results: ToolResult[]): Message[];
  /**
   * 把一样东西加进“本轮新增上下文”：她这次的话、一批工具结果，或者客人的补充。交出要接上去的几条，空的就是空。
   * 必须是这次运行里真有的；一样只能加一次；工具结果要跟在她的请求后面。
   */
  addToRound?(value: JsonValue): Message[];
}
export interface CapabilityContext {
  readonly runId: string; readonly agentId: string; readonly agentSpecId: string; readonly activationId: string;
  readonly nodeId?: string;
  readonly signal: AbortSignal; readonly model: ControlledModelHandle; readonly tools: ControlledToolHandle;
  readonly budget: Readonly<BudgetUsage>; readonly limits: Readonly<LimitSpec>;
  readonly session?: ControlledSessionHandle;
  /** 停下来等用户决定。等的时间不算进运行时长；用户点停止时，等待会带着原因结束。 */
  waitForUser<T>(wait: (signal: AbortSignal) => Promise<T>): Promise<T>;
  readState(key: string): JsonValue | undefined;
  emit(event: RunEventInput): void;
}
export type CapabilityExecutor = (config: JsonObject, resolvedInputs: JsonObject, context: CapabilityContext) => Promise<StepResult> | StepResult;
export interface ProjectionContext { inputExpressions: Readonly<Record<string, string>>; bindingExpression(bindingId: string): string }
export interface NodeProjection { code: string; outputExpressions: Record<string, string> }
export interface CompositeExpansion { flow: FlowSpec; inputTargets: Record<string, { nodeId: string; port: string }[]>; outputSources: Record<string, { nodeId: string; port: string }>; exitSources: Record<string, { nodeId: string; exit: string }[]> }
export interface CapabilityRegistration {
  definition: CapabilityDefinition;
  configValidator: Validator<JsonObject>;
  inputValidators: Record<string, Validator<JsonValue>>;
  outputValidators: Record<string, Validator<JsonValue>>;
  projectNode(node: NodeSpec, context: ProjectionContext): NodeProjection;
  execute?: CapabilityExecutor;
  expand?: (config: JsonObject) => CompositeExpansion;
}
export interface CapabilityRegistry {
  getDefinition(id: string, version: string): CapabilityDefinition | undefined;
  getRegistration(id: string, version: string): CapabilityRegistration | undefined;
  listDefinitions(): CapabilityDefinition[];
}
/** This validation checks registration shape; registered config/port validators own executable data semantics. */
export function validateCapabilityRegistration(registration: CapabilityRegistration): Diagnostic[] {
  const parsed = CapabilityDefinitionSchema.safeParse(registration.definition);
  const diagnostics: Diagnostic[] = [];
  const fail = (code: string, path: string[], message: string) => diagnostics.push({ code, path, message, source: 'configuration', severity: 'error', retryable: false });
  if (!parsed.success) for (const issue of parsed.error.issues) fail('CAPABILITY_DEFINITION', issue.path.map(String), issue.message);
  if (typeof registration.projectNode !== 'function') fail('MISSING_PROJECTION', ['projectNode'], 'Every executable capability requires code projection');
  if (registration.definition.kind === 'primitive' && typeof registration.execute !== 'function') fail('MISSING_EXECUTOR', ['execute'], 'Primitive capability requires execute');
  if (registration.definition.kind === 'composite' && typeof registration.expand !== 'function') fail('MISSING_EXPANSION', ['expand'], 'Composite capability requires expansion');
  if (typeof registration.configValidator?.safeParse !== 'function') fail('MISSING_CONFIG_VALIDATOR', ['configValidator'], 'Configuration must be validated');
  for (const direction of ['inputs', 'outputs'] as const) for (const port of registration.definition[direction]) {
    const validators = direction === 'inputs' ? registration.inputValidators : registration.outputValidators;
    if (typeof validators[port.name]?.safeParse !== 'function') fail('MISSING_PORT_VALIDATOR', [direction, port.name], 'Every port requires a validator');
  }
  return diagnostics;
}
export interface ExternalCallContext {
  readonly sessionId: string; readonly runId: string; readonly agentId: string; readonly activationId: string;
  readonly signal: AbortSignal; readonly limits: Readonly<LimitSpec>;
  readonly contextMeasurement?: ContextMeasurement;
  emitDelta(callId: string, delta: ModelDelta): void;
  recordCall(record: CallRecord): void;
  /** 模型服务有动静就报一次，等待重新计时。不能用 emitDelta 代替：有的服务思考时只发保持连接的空行，没有内容。 */
  progress?(): void;
  /**
   * 第十关：派活工具（delegate）交回时才有。帮手是运行引擎带着干的，干完把交回的结果放在这里；
   * 派活工具的适配器不再做别的，照它记一次调用（证据和会话都认调用记录），把它原样交回。
   */
  readonly delegation?: JsonValue;
}
export interface ModelAdapter { readonly origin: 'real' | 'test'; describeBinding(binding: ModelBinding): BindingDescription; callModel(binding: ModelBinding, request: ModelRequest, context: ExternalCallContext): Promise<ModelResponse> }
export interface ToolAdapter { readonly origin: 'real' | 'test'; invokeTool(binding: ToolBinding, request: ToolInvocation, context: ExternalCallContext): Promise<ToolResult> }
export interface RuntimeDependencies {
  sessionId: string; capabilities: CapabilityRegistry; model: ModelAdapter; tools: ToolAdapter;
  sessionPort?: SessionPort;
  /** Trusted window/token preflight. Unknown windows are disclosed by the host; known failures
   * must reject here before the runtime reserves or dispatches a model call. */
  validateModelContext?(binding: ModelBinding, request: ModelRequest): Result<null>;
  /** Must fail before reservation/transmission when a binding generation or session is revoked. */
  authorize(bindingId: string, kind: 'model' | 'tool'): Result<null>;
  /** Redaction occurs before any event/error is buffered. */
  redact(value: JsonValue): JsonValue;
  /**
   * 第九关：门禁要问站长时，把确认卡交给页面，等站长选。等的时间不算进运行时长；点停止时 signal 带着原因结束。
   * 没有这一项（比如没人在看的运行）时，要问的请求按拒绝处理。
   */
  askPermission?(question: PermissionQuestion, signal: AbortSignal): Promise<PermissionAnswer>;
  /** 第十关：改程序的帮手的工作副本（这一趟有项目时才有）。没有这一项，帮手直接改她这边的项目。 */
  workspaces?: HelperWorkspaces;
  /**
   * 第十一关：没人在旁边。她和帮手的询问不停下、不弹卡，直接按拒绝（UNATTENDED_DENIED），有 askPermission 也不问。
   * 运行报告里记 unattended: true。彩排和评测一定打开。
   */
  unattended?: boolean;
}
export interface RuntimeService {
  start(prepared: PreparedRun, dependencies: RuntimeDependencies): Result<RunHandle>;
  cancel(runId: string): RunStatus | undefined;
  observe(runId: string, afterSeq: number): RunObservation | undefined;
  getReport(runId: string): RunReport | undefined;
  /** Legacy/custom runtimes may omit this; v2 acceptance must fail closed when unavailable. */
  getExecutionEvidence?(runId: string): ExecutionEvidence | undefined;
  wait(runId: string, signal?: AbortSignal): Promise<RunReport>;
}
export interface CodeProjection { code: string; sourceMap: SourceMap }
export interface ProgramProjector { renderCode(program: Program): Result<CodeProjection> }
