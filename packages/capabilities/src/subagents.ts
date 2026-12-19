// 第十关的帮手在画布上的两样：“帮手名册”组件和 Tool Use 的新版本。细案第七节“画布上的接法”。
// 帮手名册和 Skill 清单一样排在执行线上：把名册接在系统提示后面，再把帮手卡交给 Tool Use 新加的输入“帮手”。
// 组件自己不派活：派活请求怎么处理（排队、次数、门禁叠加、交回）在 runtime 的批次处理里，格式在 contracts 的 subagents.ts。
// Tool Use 出新版本（2.2.0），第九关的 2.1.0 一个字不改：组件定义的每个字都算在方案身份里。
// 这里还有第十关的通关奖励“子 Agent”：只给人看、只能展开的复合组件。
import { z } from 'zod';
import { DELEGATED_REWARD, FlowSpecSchema, IdSchema, JsonObjectSchema, JsonValueSchema, ModelResponseSchema, PERMISSION_PORT, PermissionSettingsSchema, ROSTER_COMPONENT, ROSTER_PORT, RosterSchema, TOOL_USE_DELEGATE_VERSION, ToolResultSchema, withRoster } from '@agent-learning/contracts';
import type { CapabilityRegistration, PortDefinition } from '@agent-learning/contracts';
import { presentation, publicSchema } from './metadata';
import { PermissionToolsConfig } from './permissions';
import { registration, step } from './session';

/** 通关奖励里装着整份通过的方案，所以“帮手名册”和真正的结束都要在。 */
export const DelegatedConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  if (!config.flow.nodes.some(node => node.kind === ROSTER_COMPONENT.kind) || config.flow.nodes.find(node => node.id === config.resultNodeId)?.kind !== 'finish') ctx.addIssue({ code: 'custom', message: 'DELEGATED_FLOW: the roster and the actual finish are required' });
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
  const roster = registration(ROSTER_COMPONENT.kind, '帮手名册：把帮手接在系统提示后面，再交给 Tool Use', [['system', 'string', false, z.string()]], [['system', 'string', true, z.string()], [ROSTER_PORT, 'json', true, RosterSchema]], (config, inputs) => {
    const parsed = RosterSchema.parse(config);
    return step({ system: withRoster(inputs.system === undefined ? undefined : z.string().parse(inputs.system), parsed), [ROSTER_PORT]: parsed });
  }, ['next'], RosterSchema);
  roster.definition.presentation.fields = [
    { path: 'helpers', label: '帮手卡', help: '每张卡写名字、什么时候找它、工牌、钥匙、门禁和电话次数。在帮手页编辑。', control: 'json' },
    { path: 'concurrency', label: '同时几个', help: '最多几个帮手同时干活，1 到 3 个。多出来的排队。', control: 'number' },
  ];
  const execute = primitive('tools.execute', '按顺序处理本批工具请求，派活的交给帮手', PermissionToolsConfig, [['toolRequests', 'modelResponse', true, ModelResponseSchema], [PERMISSION_PORT, 'json', false, PermissionSettingsSchema], [ROSTER_PORT, 'json', false, RosterSchema]], [['results', 'toolResults', true, z.array(ToolResultSchema)]], async (config, inputs, context) => {
    const response = ModelResponseSchema.parse(inputs.toolRequests), tools = PermissionToolsConfig.parse(config);
    const permissions = inputs[PERMISSION_PORT] === undefined ? null : PermissionSettingsSchema.parse(inputs[PERMISSION_PORT]);
    // 不接“帮手”，派活请求回 NO_ROSTER；别的工具照第九关。
    const helpers = inputs[ROSTER_PORT] === undefined ? null : RosterSchema.parse(inputs[ROSTER_PORT]);
    if (!context.tools.executeBatch) throw new Error('TOOL_BATCH_HANDLE');
    return step({ results: await context.tools.executeBatch(response, response.message.tool_calls, tools.bindings, tools.maxRequests, permissions, helpers) });
  });
  execute.definition.version = TOOL_USE_DELEGATE_VERSION;
  execute.definition.presentation.fields = execute.definition.presentation.fields.map(field => field.path === 'maxRequests' ? { ...field, help: '一次回复最多处理几个工具请求，1 到 4 个。派活请求一起派出去，别的照顺序执行，都回来了一起交给她。' } : field);
  return [roster, execute, delegated()];
}
