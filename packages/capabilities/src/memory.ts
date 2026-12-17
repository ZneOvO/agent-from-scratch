// “记忆”组件（第八关起用）：把现在有效的记录接在系统提示后面（一般接在 Skill 清单后面）。组件每走一次就重新读一次。
// 和别的组件一样，自己不存东西：记录通过 runtime 给的 context.session.memory 拿，每次都重新读。
// 没有设置。接上去的写法是固定的，在 contracts 的 memory.ts 里。定义会算进方案身份：发布以后要改行为，就出新版本，不要改这里。
// 这里还有第八关的通关奖励“长期记忆”：只给人看、只能展开的复合组件。
import { z } from 'zod';
import { FlowSpecSchema, IdSchema, JsonObjectSchema, JsonValueSchema, MEMORY_ERROR, withMemory } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistration, ControlledMemoryHandle } from '@agent-learning/contracts';
import { presentation, publicSchema } from './metadata';
import { registration, step } from './session';

/** 通关奖励里装着整份通过的方案，所以“记忆”和真正的结束都要在。 */
export const LongTermMemoryConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  if (!config.flow.nodes.some(node => node.kind === 'memory.notes') || config.flow.nodes.find(node => node.id === config.resultNodeId)?.kind !== 'finish') ctx.addIssue({ code: 'custom', message: 'LONG_TERM_MEMORY_FLOW: the memory component and the actual finish are required' });
});
function longTermMemory(): CapabilityRegistration {
  const result = registration('memory.longTerm', '通过的长期记忆（可展开）', [], [['result', 'json', true, JsonValueSchema]], () => step({ result: null }, 'done'), ['done']);
  result.definition.kind = 'composite'; result.definition.configSchema = publicSchema(LongTermMemoryConfig); result.definition.presentation = presentation(result.definition.configSchema);
  result.configValidator = { safeParse(value) { const parsed = LongTermMemoryConfig.safeParse(value); return parsed.success ? JsonObjectSchema.safeParse(value) : parsed; } };
  delete result.execute;
  result.expand = raw => { const config = LongTermMemoryConfig.parse(raw); return { flow: structuredClone(config.flow), inputTargets: {}, outputSources: { result: { nodeId: config.resultNodeId, port: 'result' } }, exitSources: { done: [{ nodeId: config.resultNodeId, exit: 'done' }] } }; };
  return result;
}

function handle(context: CapabilityContext): ControlledMemoryHandle {
  if (context.session?.memory) return context.session.memory;
  const message = '这一关没有记忆，不能用这个组件。';
  throw Object.assign(new Error(message), { diagnostic: { code: MEMORY_ERROR.unavailable, source: 'configuration', severity: 'error', message, path: [], retryable: false } });
}
export function memoryRegistrations(): CapabilityRegistration[] {
  return [
    longTermMemory(),
    registration('memory.notes', '把站长的习惯接在系统提示后面', [['system', 'string', false, z.string()]], [['system', 'string', true, z.string()]], async (_config, inputs, context) => step({ system: withMemory(inputs.system === undefined ? undefined : z.string().parse(inputs.system), await handle(context).notes()) })),
  ];
}
