// 上下文管理的四个组件：读取上下文、划分历史、更新上下文、检查用量。
// 和别的组件一样，自己不存东西、不调用模型，只通过 runtime 给的 context.session.context 做事。
// 定义（端口、出口、配置、说明文字）会算进方案身份：发布以后要改行为，就出新版本，不要改这里。
import { z } from 'zod';
import { CompactionSettingsSchema, CONTEXT_BOUNDS, CONTEXT_ERROR, ContextCheckSchema, FlowSpecSchema, IdSchema, JsonObjectSchema, JsonValueSchema, MessageSchema, overThreshold } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistration, ControlledContextHandle } from '@agent-learning/contracts';
import { presentation, publicSchema } from './metadata';
import { registration, step } from './session';

export const ContextSplitConfig = CompactionSettingsSchema;
export const ContextCheckConfig = z.strictObject({ thresholdPercent: z.number().int().min(CONTEXT_BOUNDS.minThresholdPercent).max(CONTEXT_BOUNDS.maxThresholdPercent) });
/** 通关奖励里装着整份通过的方案，所以四个上下文组件都要在。 */
export const ContextManagementConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  if (['context.read', 'context.split', 'context.update', 'context.check'].some(kind => !config.flow.nodes.some(node => node.kind === kind)) || config.flow.nodes.find(node => node.id === config.resultNodeId)?.kind !== 'finish') ctx.addIssue({ code: 'custom', message: 'CONTEXT_MANAGEMENT_FLOW: every context component and the actual finish are required' });
});
const messages = z.array(MessageSchema);
function handle(context: CapabilityContext): ControlledContextHandle {
  if (context.session?.context) return context.session.context;
  const message = '这一关没有开启上下文管理，不能用这个组件。';
  throw Object.assign(new Error(message), { diagnostic: { code: CONTEXT_ERROR.unavailable, source: 'configuration', severity: 'error', message, path: [], retryable: false } });
}
/** 只给人看的复合组件：不执行，只能展开。 */
function contextManagement(): CapabilityRegistration {
  const result = registration('context.management', '通过的上下文管理（可展开）', [], [['result', 'json', true, JsonValueSchema]], () => step({ result: null }, 'done'), ['done']);
  result.definition.kind = 'composite'; result.definition.configSchema = publicSchema(ContextManagementConfig); result.definition.presentation = presentation(result.definition.configSchema);
  result.configValidator = { safeParse(value) { const parsed = ContextManagementConfig.safeParse(value); return parsed.success ? JsonObjectSchema.safeParse(value) : parsed; } };
  delete result.execute;
  result.expand = raw => { const config = ContextManagementConfig.parse(raw); return { flow: structuredClone(config.flow), inputTargets: {}, outputSources: { result: { nodeId: config.resultNodeId, port: 'result' } }, exitSources: { done: [{ nodeId: config.resultNodeId, exit: 'done' }] } }; };
  return result;
}
export function contextRegistrations(): CapabilityRegistration[] {
  return [
    contextManagement(),
    registration('context.read', '读取现在的上下文', [], [['context', 'messages', true, messages]], async (_config, _inputs, context) => step({ context: await handle(context).read() })),
    registration('context.split', '把上下文分成旧内容和近期内容', [['context', 'messages', true, messages]], [['old', 'messages', true, messages], ['recent', 'messages', true, messages]], (config, inputs, context) => step(handle(context).split(messages.parse(inputs.context), ContextSplitConfig.parse(config))), ['next'], ContextSplitConfig),
    registration('context.update', '用摘要和近期内容更新上下文', [['summary', 'string', true, z.string()], ['recent', 'messages', true, messages]], [['context', 'messages', true, messages]], async (_config, inputs, context) => step({ context: await handle(context).update(z.string().parse(inputs.summary), messages.parse(inputs.recent)) })),
    registration('context.check', '上一次的真实用量有没有超过阈值', [], [['usage', 'json', true, ContextCheckSchema]], async (config, _inputs, context) => { const usage = await handle(context).check(ContextCheckConfig.parse(config).thresholdPercent); return step({ usage }, overThreshold(usage) ? 'over' : 'under'); }, ['over', 'under'], ContextCheckConfig),
  ];
}
