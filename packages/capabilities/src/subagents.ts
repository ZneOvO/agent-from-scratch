// 第十关的帮手在画布上只有一样：Tool Use 的新版本（2.2.0）。帮手卡和“同时几个”就写在它的设置里，不用接线。
// 组件自己不派活：派活请求怎么处理（排队、次数、权限叠加、交回）在 runtime 的批次处理里，格式在 contracts 的 subagents.ts。
// 她怎么知道有哪些帮手：编译方案时把名单接在“派发子代理”的说明后面（authoring 的 compiler.ts）。
// 第九关的 2.1.0 一个字不改：组件定义的每个字都算在方案身份里。
// 这里还有第十关的通关奖励“子 Agent”：只给人看、只能展开的复合组件。
import { z } from 'zod';
import { DELEGATED_REWARD, FlowSpecSchema, IdSchema, JsonObjectSchema, JsonValueSchema, ModelResponseSchema, PERMISSION_PORT, PermissionSettingsSchema, RosterSchema, TOOL_USE_DELEGATE_VERSION, ToolExecutionBindingSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { CapabilityRegistration, PortDefinition } from '@agent-learning/contracts';
import { presentation, publicSchema } from './metadata';
import { registration, step } from './session';

/** 2.2.0 的设置：2.1.0 的那份，加上帮手卡和“同时几个”。 */
export const DelegateToolsConfig = z.strictObject({ bindings: z.array(ToolExecutionBindingSchema), ...RosterSchema.shape }).refine(config => new Set(config.bindings.map(binding => binding.name)).size === config.bindings.length, { path: ['bindings'], message: 'Tool names must be unique' });
const isDelegating = (node: { kind: string; version: string }) => node.kind === 'tools.execute' && node.version === TOOL_USE_DELEGATE_VERSION;
/** 通关奖励里装着整份通过的方案，所以能派活的 Tool Use 和真正的结束都要在。 */
export const DelegatedConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  if (!config.flow.nodes.some(isDelegating) || config.flow.nodes.find(node => node.id === config.resultNodeId)?.kind !== 'finish') ctx.addIssue({ code: 'custom', message: 'DELEGATED_FLOW: the delegating Tool Use and the actual finish are required' });
});
function delegated(): CapabilityRegistration {
  const result = registration(DELEGATED_REWARD, '通过的子 Agent（可展开）', [], [['result', 'json', true, JsonValueSchema]], () => step({ result: null }, 'done'), ['done']);
  result.definition.kind = 'composite'; result.definition.configSchema = publicSchema(DelegatedConfig); result.definition.presentation = presentation(result.definition.configSchema);
  result.configValidator = { safeParse(value) { const parsed = DelegatedConfig.safeParse(value); return parsed.success ? JsonObjectSchema.safeParse(value) : parsed; } };
  delete result.execute;
  result.expand = raw => { const config = DelegatedConfig.parse(raw); return { flow: structuredClone(config.flow), inputTargets: {}, outputSources: { result: { nodeId: config.resultNodeId, port: 'result' } }, exitSources: { done: [{ nodeId: config.resultNodeId, exit: 'done' }] } }; };
  return result;
}
type Primitive = (id: string, title: string, config: z.ZodType, inputs: [string, PortDefinition['dataType'], boolean, z.ZodType][], outputs: [string, PortDefinition['dataType'], boolean, z.ZodType][], execute: NonNullable<CapabilityRegistration['execute']>) => CapabilityRegistration;

export function subagentRegistrations(primitive: Primitive): CapabilityRegistration[] {
  const execute = primitive('tools.execute', '按顺序处理本批工具请求，派活的交给帮手', DelegateToolsConfig, [['toolRequests', 'modelResponse', true, ModelResponseSchema], [PERMISSION_PORT, 'json', false, PermissionSettingsSchema]], [['results', 'toolResults', true, z.array(ToolResultSchema)]], async (config, inputs, context) => {
    const response = ModelResponseSchema.parse(inputs.toolRequests), { bindings, ...helpers } = DelegateToolsConfig.parse(config);
    const permissions = inputs[PERMISSION_PORT] === undefined ? null : PermissionSettingsSchema.parse(inputs[PERMISSION_PORT]);
    // 一张帮手卡也没有，派活请求回 NO_ROSTER；别的工具照第九关。
    if (!context.tools.executeBatch) throw new Error('TOOL_BATCH_HANDLE');
    return step({ results: await context.tools.executeBatch(response, response.message.tool_calls, bindings, permissions, helpers) });
  });
  execute.definition.version = TOOL_USE_DELEGATE_VERSION;
  const fields = execute.definition.presentation.fields.filter(field => field.path !== 'helpers' && field.path !== 'concurrency');
  execute.definition.presentation.fields = [...fields,
    { path: 'helpers', label: '帮手卡', help: '每张卡写名字、什么时候找它、工牌、能用的工具、权限和最多叫它几次。在“帮手”页编辑。', control: 'json' },
    { path: 'concurrency', label: '同时几个', help: '最多几个帮手同时干活，1 到 3 个。多出来的排队。在“帮手”页编辑。', control: 'number' },
  ];
  return [execute, delegated()];
}
