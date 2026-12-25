import { z } from 'zod';
import { CanvasBudgetPolicySchema } from './output-budget';
import { DependencySnapshotSchema, IdSchema, JsonInputGuardSchema, NonSensitiveJsonSchema, NonSensitiveObjectSchema, TimestampSchema, VersionedRefSchema, VersionSchema } from './common';
import { BindingSpecSchema, MessageSchema, ModelRequestSchema, ModelResponseSchema, ToolInvocationSchema, ToolResultSchema } from './model';
import { FixedInputSchema, LimitSpecSchema, RunStatusSchema } from './runtime';
import { InputRefSchema } from './solution';

/** Independent namespace: legacy Solution/Session contracts and L5's 5/4 rule stay unchanged. */
export const CANVAS_VERSION = '2.0.0' as const;
export const CanvasNodeSchema = z.strictObject({ id: IdSchema, kind: IdSchema, version: z.literal(CANVAS_VERSION), config: NonSensitiveObjectSchema });
export const CanvasEndpointSchema = z.strictObject({ nodeId: IdSchema, port: IdSchema });
export const CanvasEdgeSchema = z.strictObject({ id: IdSchema, kind: z.enum(['data', 'control']), from: CanvasEndpointSchema, to: CanvasEndpointSchema });
export const CanvasGraphSchema = z.strictObject({ version: z.literal(CANVAS_VERSION), nodes: z.array(CanvasNodeSchema).max(128), edges: z.array(CanvasEdgeSchema).max(512), entryNodeId: IdSchema.nullable(), bindings: z.array(BindingSpecSchema) });
export type CanvasNode = z.infer<typeof CanvasNodeSchema>;
export type CanvasEndpoint = z.infer<typeof CanvasEndpointSchema>;
export type CanvasEdge = z.infer<typeof CanvasEdgeSchema>;
export type CanvasGraph = z.infer<typeof CanvasGraphSchema>;
const point = z.strictObject({ x: z.number().finite(), y: z.number().finite() });
/** 画布上的四个模块：上下文组装、工具执行、答复处理、上下文压缩。圈到哪、有哪几个口在 packages/levels/src/modules.ts。 */
export const MODULE_KINDS = ['context', 'tools', 'answer', 'compaction'] as const;
export const ModuleKindSchema = z.enum(MODULE_KINDS);
export type ModuleKind = z.infer<typeof ModuleKindSchema>;
/** 接在模块口上的一段线。模块那一头的 nodeId 写模块卡的编号（module-tools），port 写模块的口（enter）。 */
export const ModuleSegmentSchema = z.strictObject({ kind: z.enum(['data', 'control']), from: CanvasEndpointSchema, to: CanvasEndpointSchema });
export type ModuleSegment = z.infer<typeof ModuleSegmentSchema>;
/**
 * 画布上收好的一个模块：只存在编辑状态里，不进方案，运行和成绩都不看它。编号、名字都是固定的，一张画布上一种只有一个，剩一样也还在。
 * collapsed 一直是 true。opened 记下进去看过没有：头一次进去替他排整齐，以后照他摆的。
 * segments 只记方案里看不出来的几段：里外只接了一头的，和没走默认那个输出的（module-wires.ts）。
 */
export const CanvasModuleSchema = z.strictObject({ id: IdSchema, name: z.string().trim().min(1).max(40), nodeIds: z.array(IdSchema).min(1).max(128), collapsed: z.boolean(), opened: z.boolean().optional(), module: ModuleKindSchema, segments: z.array(ModuleSegmentSchema).max(256).exactOptional() });
export type CanvasModule = z.infer<typeof CanvasModuleSchema>;
/** 随便合的一组。只有第十一关的老接线页（apps/web/src/editor/loop/）在用，等它换新画布时一起删。画布不合组了，旧存档里还可能有。 */
export const EditorGroupSchema = z.strictObject({ id: IdSchema, name: z.string().trim().min(1).max(40), nodeIds: z.array(IdSchema).min(1).max(128), collapsed: z.boolean(), opened: z.boolean().optional() });
export type EditorGroup = z.infer<typeof EditorGroupSchema>;
/** 画布上收好的几个模块。存档里这一栏一直叫 groups。以前随便合的组读进来就丢掉，里面几张卡照样在画布上。 */
const CanvasModulesSchema = z.array(z.union([CanvasModuleSchema, EditorGroupSchema])).max(64).transform(saved => saved.filter((item): item is CanvasModule => 'module' in item));
export const CanvasEditorStateSchema = z.strictObject({ version: z.literal(CANVAS_VERSION), positions: z.record(IdSchema, point), viewport: z.strictObject({ x: z.number().finite(), y: z.number().finite(), zoom: z.number().positive().max(8) }), edgeCurves: z.record(IdSchema, z.array(point).max(8)), selectedNodeIds: z.array(IdSchema), selectedEdgeIds: z.array(IdSchema), displayNames: z.record(IdSchema, z.string().max(200)), groups: CanvasModulesSchema.optional() });
export type CanvasEditorState = z.infer<typeof CanvasEditorStateSchema>;
export const CanvasPortTypeSchema = z.enum(['text', 'messages', 'response', 'toolRequests', 'toolResults', 'toolDefinitions', 'control', 'supplements', 'addition', 'permissions']);
export type CanvasPortType = z.infer<typeof CanvasPortTypeSchema>;
/** accepts：这个口收哪几种，不写就只收和自己一样的。全部的口里只有“更新本轮上下文”的“新增内容”写了。 */
export interface CanvasPort { name: string; direction: 'input' | 'output'; type: CanvasPortType; required: boolean; accepts?: readonly CanvasPortType[] }
export interface TeachingComponent { kind: string; version: typeof CANVAS_VERSION; title: string; /** 第几关起有。第 5 关起的只画在会话关的画布上。 */ minimumLevel: number; ports: CanvasPort[] }

export const CanvasDigestSchema = z.string().regex(/^sha256:[a-f0-9]{64}$/);
export const CaseIdentitySchema = z.strictObject({ taskSetId: IdSchema, taskSetVersion: VersionSchema, caseId: IdSchema, inputDigest: CanvasDigestSchema });
export type CaseIdentity = z.infer<typeof CaseIdentitySchema>;
export const MethodRevisionSchema = z.strictObject({ version: z.literal(CANVAS_VERSION), levelId: IdSchema, methodHash: CanvasDigestSchema, canonicalSolution: CanvasGraphSchema, dependencyVersions: z.array(DependencySnapshotSchema), modelBindingConfig: z.array(BindingSpecSchema), sharedConfig: NonSensitiveObjectSchema, limits: LimitSpecSchema });
export type MethodRevision = z.infer<typeof MethodRevisionSchema>;
export const RunInputIdentitySchema = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('teaching'), inputDigest: CanvasDigestSchema }), z.strictObject({ kind: z.literal('case'), case: CaseIdentitySchema })]);
export const RunReceiptSchema = z.strictObject({ version: z.literal(CANVAS_VERSION), workspaceId: IdSchema, runId: IdSchema, levelId: IdSchema, methodHash: CanvasDigestSchema, input: RunInputIdentitySchema, dependencyVersions: z.array(VersionedRefSchema), evaluatorVersion: VersionSchema, origin: z.enum(['real', 'test']), status: RunStatusSchema, evidenceDigest: CanvasDigestSchema, createdAt: TimestampSchema, endedAt: TimestampSchema.nullable() });
export type RunReceipt = z.infer<typeof RunReceiptSchema>;
export const AcceptedCaseSchema = z.strictObject({ workspaceId: IdSchema, levelId: IdSchema, methodHash: CanvasDigestSchema, case: CaseIdentitySchema, runId: IdSchema, evaluationId: IdSchema, evaluatorVersion: VersionSchema, origin: z.enum(['real', 'test']), acceptedAt: TimestampSchema });
export type AcceptedCase = z.infer<typeof AcceptedCaseSchema>;
/** IDs and required count are loaded from the server's catalog, never browser supplied scoring. */
export const CanvasCompletionSchema = z.strictObject({ version: z.literal(CANVAS_VERSION), workspaceId: IdSchema, levelId: IdSchema, method: MethodRevisionSchema, taskSetId: IdSchema, taskSetVersion: VersionSchema, acceptedCases: z.array(AcceptedCaseSchema).min(1), editorState: CanvasEditorStateSchema, completedAt: TimestampSchema }).superRefine((value, ctx) => {
  if (value.method.levelId !== value.levelId) ctx.addIssue({ code: 'custom', path: ['method'], message: 'COMPLETION_METHOD_LEVEL' });
  const ids = new Set<string>();
  value.acceptedCases.forEach((accepted, index) => {
    if (accepted.workspaceId !== value.workspaceId || accepted.levelId !== value.levelId || accepted.methodHash !== value.method.methodHash || accepted.case.taskSetId !== value.taskSetId || accepted.case.taskSetVersion !== value.taskSetVersion || accepted.origin !== value.acceptedCases[0]!.origin || ids.has(accepted.case.caseId)) ctx.addIssue({ code: 'custom', path: ['acceptedCases', index], message: 'COMPLETION_CASE_IDENTITY' });
    ids.add(accepted.case.caseId);
  });
});
export type CanvasCompletion = z.infer<typeof CanvasCompletionSchema>;
export const CanvasDraftSchema = z.strictObject({ version: z.literal(CANVAS_VERSION), workspaceId: IdSchema, levelId: IdSchema, graph: CanvasGraphSchema, budgetPolicy: CanvasBudgetPolicySchema.optional(), editorState: CanvasEditorStateSchema, teachingInput: FixedInputSchema, revision: z.number().int().nonnegative(), updatedAt: TimestampSchema });
export type CanvasDraft = z.infer<typeof CanvasDraftSchema>;

/** Both directions are explicit, including projected state init/update and extraction nodes. */
export const CanvasSourceMapSchema = z.strictObject({
  version: z.literal(CANVAS_VERSION),
  nodes: z.array(z.strictObject({ runtimeNodeId: IdSchema, userNodeId: IdSchema, role: z.string() })),
  ports: z.array(z.strictObject({ runtimeNodeId: IdSchema, direction: z.enum(['input', 'output']), runtimePort: IdSchema, userNodeId: IdSchema, userPort: IdSchema })),
  edges: z.array(z.strictObject({ runtimeFrom: IdSchema, runtimeExit: IdSchema, runtimeTo: IdSchema, userEdgeId: IdSchema.nullable(), role: z.enum(['data-order', 'control', 'loop-internal']) })),
  dataEdges: z.array(z.strictObject({ userEdgeId: IdSchema, producerNodeId: IdSchema, producerPort: IdSchema, consumerNodeId: IdSchema, consumerPort: IdSchema }))
});
export type CanvasSourceMap = z.infer<typeof CanvasSourceMapSchema>;

export const ExecutionEvidenceSchema = z.strictObject({
  version: z.literal(CANVAS_VERSION), runId: IdSchema,
  activations: z.array(z.strictObject({ activationId: IdSchema, nodeId: IdSchema, inputs: NonSensitiveObjectSchema, sources: JsonInputGuardSchema.pipe(z.record(IdSchema, z.strictObject({ ref: InputRefSchema, producerActivationId: IdSchema.nullable() }))), outputs: NonSensitiveObjectSchema.nullable(), exit: IdSchema.nullable(), regionIterations: z.record(IdSchema, z.number().int().nonnegative()) })),
  controlEdges: z.array(z.strictObject({ fromActivationId: IdSchema, from: IdSchema, exit: IdSchema, to: IdSchema, backEdge: z.boolean() })),
  modelCalls: z.array(z.strictObject({ activationId: IdSchema, request: ModelRequestSchema, response: ModelResponseSchema })),
  toolCalls: z.array(z.strictObject({ activationId: IdSchema, invocation: ToolInvocationSchema, result: ToolResultSchema })),
  /**
   * 第十关：每个帮手（一张派活单一个）自己的完整记录。帮手的调用不放进上面的 modelCalls、toolCalls：
   * 那两项只记方案里组件的调用。activationId 是帮手这次干活的编号，report.calls 里帮手的调用用的也是它。
   */
  helpers: z.array(z.strictObject({
    agentId: IdSchema, activationId: IdSchema, parentActivationId: IdSchema, toolCallId: IdSchema, helper: z.string().min(1),
    messages: z.array(MessageSchema), modelCalls: z.array(z.strictObject({ request: ModelRequestSchema, response: ModelResponseSchema })),
    toolCalls: z.array(z.strictObject({ invocation: ToolInvocationSchema, result: ToolResultSchema })),
    /** 交回的那一份（办完或没办成），被停下的是 null。交给她时由派活工具记一次调用，在上面的 toolCalls 里。 */
    result: NonSensitiveJsonSchema.nullable()
  })).optional()
});
export type ExecutionEvidence = z.infer<typeof ExecutionEvidenceSchema>;
