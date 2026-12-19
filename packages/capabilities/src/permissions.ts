// 第九关的门禁在画布上的两样：“权限设置”组件和 Tool Use 的新版本。细案第七节“画布上的接法”。
// 权限设置和工具定义一样排在执行线上，每次运行开始时交出这份设置；数据线接到 Tool Use 新加的输入“权限”。
// 组件自己不判断：一批请求怎么过门禁在 runtime 的批次处理里，判断用 contracts 的 decidePermission。
// Tool Use 出新版本（2.1.0），第 4–8 关用的 2.0.0 一个字不改：组件定义的每个字都算在方案身份里。
// 这里还有第九关的通关奖励“编程工具与门禁”：只给人看、只能展开的复合组件。
import { z } from 'zod';
import { FlowSpecSchema, IdSchema, JsonObjectSchema, JsonValueSchema, ModelResponseSchema, PERMISSION_COMPONENT, PERMISSION_PORT, PermissionSettingsSchema, TOOL_USE_PERMISSION_VERSION, ToolExecutionBindingSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { CapabilityRegistration, PortDefinition } from '@agent-learning/contracts';
import { presentation, publicSchema } from './metadata';
import { registration, step } from './session';

/** 新版本的设置：和 2.0.0 一样，只是一次回复的请求数放到 1–4。 */
export const PermissionToolsConfig = z.strictObject({ bindings: z.array(ToolExecutionBindingSchema), maxRequests: z.number().int().min(1).max(4) }).refine(config => new Set(config.bindings.map(binding => binding.name)).size === config.bindings.length, { path: ['bindings'], message: 'Tool names must be unique' });
/** 通关奖励里装着整份通过的方案，所以“权限设置”和真正的结束都要在。 */
export const GuardedCodingConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  if (!config.flow.nodes.some(node => node.kind === PERMISSION_COMPONENT.kind) || config.flow.nodes.find(node => node.id === config.resultNodeId)?.kind !== 'finish') ctx.addIssue({ code: 'custom', message: 'GUARDED_CODING_FLOW: the permission settings and the actual finish are required' });
});
function guardedCoding(): CapabilityRegistration {
  const result = registration('coding.guarded', '通过的编程工具与门禁（可展开）', [], [['result', 'json', true, JsonValueSchema]], () => step({ result: null }, 'done'), ['done']);
  result.definition.kind = 'composite'; result.definition.configSchema = publicSchema(GuardedCodingConfig); result.definition.presentation = presentation(result.definition.configSchema);
  result.configValidator = { safeParse(value) { const parsed = GuardedCodingConfig.safeParse(value); return parsed.success ? JsonObjectSchema.safeParse(value) : parsed; } };
  delete result.execute;
  result.expand = raw => { const config = GuardedCodingConfig.parse(raw); return { flow: structuredClone(config.flow), inputTargets: {}, outputSources: { result: { nodeId: config.resultNodeId, port: 'result' } }, exitSources: { done: [{ nodeId: config.resultNodeId, exit: 'done' }] } }; };
  return result;
}
type Primitive = (id: string, title: string, config: z.ZodType, inputs: [string, PortDefinition['dataType'], boolean, z.ZodType][], outputs: [string, PortDefinition['dataType'], boolean, z.ZodType][], execute: NonNullable<CapabilityRegistration['execute']>) => CapabilityRegistration;

export function permissionRegistrations(primitive: Primitive): CapabilityRegistration[] {
  const settings = registration(PERMISSION_COMPONENT.kind, '权限设置：门上的规则和档位', [], [[PERMISSION_PORT, 'json', true, PermissionSettingsSchema]], config => step({ [PERMISSION_PORT]: PermissionSettingsSchema.parse(config) }), ['next'], PermissionSettingsSchema);
  // 设置字段的名字和别的组件重了（消息组装也有 mode），这里单独写。
  settings.definition.presentation.fields = [
    { path: 'mode', label: '档位', help: '没有规则命中时怎么办：只读、编辑前询问、自动编辑、完全放行。', control: 'text' },
    { path: 'rules', label: '规则', help: '每条写成“哪种工具 · 哪些文件 → 允许 / 询问 / 拒绝”。几条同时命中，拒绝 > 询问 > 允许；拒绝在哪一档都管用。', control: 'json' },
  ];
  const execute = primitive('tools.execute', '按顺序处理本批工具请求，每条先过门禁', PermissionToolsConfig, [['toolRequests', 'modelResponse', true, ModelResponseSchema], [PERMISSION_PORT, 'json', false, PermissionSettingsSchema]], [['results', 'toolResults', true, z.array(ToolResultSchema)]], async (config, inputs, context) => {
    const response = ModelResponseSchema.parse(inputs.toolRequests), tools = PermissionToolsConfig.parse(config);
    // 不接“权限”就只有平台边界（在项目工具里挡）。
    const permissions = inputs[PERMISSION_PORT] === undefined ? null : PermissionSettingsSchema.parse(inputs[PERMISSION_PORT]);
    if (!context.tools.executeBatch) throw new Error('TOOL_BATCH_HANDLE');
    return step({ results: await context.tools.executeBatch(response, response.message.tool_calls, tools.bindings, tools.maxRequests, permissions) });
  });
  execute.definition.version = TOOL_USE_PERMISSION_VERSION;
  execute.definition.presentation.fields = execute.definition.presentation.fields.map(field => field.path === 'maxRequests' ? { ...field, help: '一次回复最多处理几个工具请求，1 到 4 个。每个请求先过门禁：允许的执行，拒绝的回一句为什么，询问的停下来等站长。' } : field);
  return [settings, execute, guardedCoding()];
}
