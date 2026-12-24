// 上下文管理的三个组件：检查用量、划分历史、换上摘要。写摘要用的是普通的 LLM Call。
// 和别的组件一样，自己不存东西、不调用模型，只通过 runtime 给的 context.session.context 做事。
import { z } from 'zod';
import { CompactionSettingsSchema, CONTEXT_BOUNDS, CONTEXT_ERROR, ContextCheckSchema, FlowSpecSchema, IdSchema, JsonObjectSchema, JsonValueSchema, MessageSchema, overThreshold } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistration, ControlledContextHandle, JsonValue } from '@agent-learning/contracts';
import { presentation, publicSchema } from './metadata';
import { StateConfig } from './schema';
import { registration, step } from './session';

/** 压缩要求最多多少字。 */
export const MAX_COMPACTION_INSTRUCTIONS = 2000;
/** instructions：压缩要求，接在旧内容后面，当最后一句话。 */
export const ContextSplitConfig = CompactionSettingsSchema.extend({ instructions: z.string().min(1).max(MAX_COMPACTION_INSTRUCTIONS) });
/** key：循环历史那份状态的名字，从它的设置里抄，学习者不填。 */
export const ContextUpdateConfig = StateConfig.extend({ operation: z.literal('set') });
export const ContextCheckConfig = z.strictObject({ thresholdPercent: z.number().int().min(CONTEXT_BOUNDS.minThresholdPercent).max(CONTEXT_BOUNDS.maxThresholdPercent) });
/** 通关奖励里装着整份通过的方案，所以三个上下文组件都要在。 */
export const ContextManagementConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  if (['context.split', 'context.update', 'context.check'].some(kind => !config.flow.nodes.some(node => node.kind === kind)) || config.flow.nodes.find(node => node.id === config.resultNodeId)?.kind !== 'finish') ctx.addIssue({ code: 'custom', message: 'CONTEXT_MANAGEMENT_FLOW: every context component and the actual finish are required' });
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
    registration('context.split', '把现在的上下文分成旧内容和近期内容', [], [['old', 'messages', true, messages], ['recent', 'messages', true, messages]], async (config, _inputs, context) => {
      const { instructions, ...settings } = ContextSplitConfig.parse(config);
      return step(await handle(context).split(settings, instructions));
    }, ['next'], ContextSplitConfig),
    // 改的是循环历史手里那叠，不往下交东西。单独点“压缩”时没有循环历史，只存压缩记录。
    registration('context.update', '把循环历史里的旧内容换成摘要和近期内容', [['summary', 'string', true, z.string()], ['recent', 'messages', true, messages]], [], async (config, inputs, context) => {
      const { key } = ContextUpdateConfig.parse(config), stored = context.readState(key);
      const value = await handle(context).update(z.string().parse(inputs.summary), messages.parse(inputs.recent), stored === undefined ? undefined : messages.parse(stored));
      return { ...step({}), stateChanges: stored === undefined ? [] : [{ operation: 'set', key, value: JSON.parse(JSON.stringify(value)) as JsonValue }] };
    }, ['next'], ContextUpdateConfig),
    // 放在每次叫模型之前。超过阈值、可是没有旧内容可以整理（刚整理完又满了），也走“没超过”：照常叫模型，真放不下由教学窗口来停。
    registration('context.check', '叫模型之前，看上一次的用量有没有超过阈值', [], [['usage', 'json', true, ContextCheckSchema]], async (config, _inputs, context) => { const { usage, compactable } = await handle(context).check(ContextCheckConfig.parse(config).thresholdPercent); return step({ usage }, overThreshold(usage) && compactable ? 'over' : 'under'); }, ['over', 'under'], ContextCheckConfig),
  ];
}
