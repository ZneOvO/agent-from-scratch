import { z } from 'zod';
import { DependencySnapshotSchema, DiagnosticSchema, IdSchema, JsonInputGuardSchema, NonSensitiveJsonSchema, NonSensitiveObjectSchema, VersionSchema, VERSIONS } from './common';
import { BindingSpecSchema } from './model';

export const InputRefSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('constant'), value: NonSensitiveJsonSchema }),
  z.strictObject({ kind: z.literal('input'), path: z.array(z.union([z.string().regex(/^(?!__proto__$|prototype$|constructor$).+$/), z.number().int().nonnegative()])) }),
  z.strictObject({ kind: z.literal('state'), key: IdSchema }),
  z.strictObject({ kind: z.literal('output'), nodeId: IdSchema, port: IdSchema })
]);
export type InputRef = z.infer<typeof InputRefSchema>;
export const NodeSpecSchema = z.strictObject({ id: IdSchema, kind: IdSchema, version: VersionSchema, config: NonSensitiveObjectSchema, inputs: JsonInputGuardSchema.pipe(z.record(IdSchema, InputRefSchema)) });
export const EdgeSpecSchema = z.strictObject({ from: IdSchema, exit: IdSchema, to: IdSchema });
export const FlowSpecSchema = z.strictObject({ entryNodeId: z.string(), nodes: z.array(NodeSpecSchema), edges: z.array(EdgeSpecSchema) });
export const AgentSpecSchema = z.strictObject({ id: IdSchema, role: z.literal('main'), flow: FlowSpecSchema });
export const SolutionSpecSchema = z.strictObject({ schemaVersion: z.literal(VERSIONS.solutionSchema), agents: z.array(AgentSpecSchema).length(1), entryAgentId: IdSchema, bindings: z.array(BindingSpecSchema) }).superRefine((value, ctx) => {
  if (value.agents[0]?.id !== value.entryAgentId) ctx.addIssue({ code: 'custom', path: ['entryAgentId'], message: 'ENTRY_AGENT: must identify the single main role' });
  if (new Set(value.bindings.map(binding => binding.bindingId)).size !== value.bindings.length) ctx.addIssue({ code: 'custom', path: ['bindings'], message: 'DUPLICATE_BINDING: stable binding IDs must be unique' });
});
export type NodeSpec = z.infer<typeof NodeSpecSchema>;
export type EdgeSpec = z.infer<typeof EdgeSpecSchema>;
export type FlowSpec = z.infer<typeof FlowSpecSchema>;
export type AgentSpec = z.infer<typeof AgentSpecSchema>;
export type SolutionSpec = z.infer<typeof SolutionSpecSchema>;
export const SourceLocationSchema = z.strictObject({ agentSpecId: IdSchema, nodeId: IdSchema, userNodeId: IdSchema, componentPath: z.array(IdSchema), slotId: IdSchema.optional(), configPath: z.array(z.string()).optional(), code: z.strictObject({ file: z.string(), startLine: z.number().int().positive(), endLine: z.number().int().positive() }).optional() });
export const SourceMapSchema = z.strictObject({ entries: z.array(SourceLocationSchema) });
export type SourceMap = z.infer<typeof SourceMapSchema>;
export const LoopRegionSchema = z.strictObject({ regionId: IdSchema, agentSpecId: IdSchema, headerNodeId: IdSchema, nodeIds: z.array(IdSchema).min(1), backEdges: z.array(EdgeSpecSchema).min(1), parentRegionId: IdSchema.nullable() });
export const InputAvailabilitySchema = z.strictObject({ agentSpecId: IdSchema, nodeId: IdSchema, inputPort: IdSchema, producerNodeId: IdSchema, producerPort: IdSchema, guaranteed: z.literal(true), regionIds: z.array(IdSchema) });
/** 能单独运行的一组组件，例如压缩组件群：从 entryNodeId 开始，做完 exitNodeId 就停。编译器从接线里认出来，不用学习者声明。 */
export const ComponentGroupSchema = z.strictObject({ groupId: IdSchema, agentSpecId: IdSchema, entryNodeId: IdSchema, exitNodeId: IdSchema, nodeIds: z.array(IdSchema).min(1) });
export type ComponentGroup = z.infer<typeof ComponentGroupSchema>;
export const ProgramSchema = z.strictObject({
  programVersion: z.literal(VERSIONS.program), solutionSchemaVersion: z.literal(VERSIONS.solutionSchema),
  agents: z.array(AgentSpecSchema).length(1), entryAgentId: IdSchema, bindings: z.array(BindingSpecSchema),
  dependencies: z.array(DependencySnapshotSchema), sourceMap: SourceMapSchema,
  loopRegions: z.array(LoopRegionSchema), inputAvailability: z.array(InputAvailabilitySchema),
  // 没有组件群的方案不写这一项：第 1–5 关的程序和以前一字不差。
  groups: z.array(ComponentGroupSchema).optional()
});
export type Program = z.infer<typeof ProgramSchema>;
export type LoopRegion = z.infer<typeof LoopRegionSchema>;
export type InputAvailability = z.infer<typeof InputAvailabilitySchema>;
export const CompileResultSchema = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), solution: SolutionSpecSchema, program: ProgramSchema, sourceMap: SourceMapSchema, code: z.string(), diagnostics: z.array(DiagnosticSchema) }),
  z.strictObject({ ok: z.literal(false), diagnostics: z.array(DiagnosticSchema) })
]);
export type CompileResult = z.infer<typeof CompileResultSchema>;
export const PredicateSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('hasToolRequests'), input: IdSchema }),
  z.strictObject({ kind: z.literal('countCompare'), input: IdSchema, operator: z.enum(['eq', 'ne', 'lt', 'lte', 'gt', 'gte']), value: z.number().int().nonnegative() }),
  z.strictObject({ kind: z.literal('resultStatus'), input: IdSchema, equals: z.enum(['success', 'error']) })
]);
export type Predicate = z.infer<typeof PredicateSchema>;
