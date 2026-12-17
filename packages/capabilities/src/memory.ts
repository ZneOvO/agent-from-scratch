// “记忆”组件（第八关起用）：把现在有效的记录接在系统提示后面（一般接在 Skill 清单后面）。组件每走一次就重新读一次。
// 和别的组件一样，自己不存东西：记录通过 runtime 给的 context.session.memory 拿，每次都重新读。
// 没有设置。接上去的写法是固定的，在 contracts 的 memory.ts 里。定义会算进方案身份：发布以后要改行为，就出新版本，不要改这里。
import { z } from 'zod';
import { MEMORY_ERROR, withMemory } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistration, ControlledMemoryHandle } from '@agent-learning/contracts';
import { registration, step } from './session';

function handle(context: CapabilityContext): ControlledMemoryHandle {
  if (context.session?.memory) return context.session.memory;
  const message = '这一关没有记忆，不能用这个组件。';
  throw Object.assign(new Error(message), { diagnostic: { code: MEMORY_ERROR.unavailable, source: 'configuration', severity: 'error', message, path: [], retryable: false } });
}
export function memoryRegistrations(): CapabilityRegistration[] {
  return [
    registration('memory.notes', '把站长的习惯接在系统提示后面', [['system', 'string', false, z.string()]], [['system', 'string', true, z.string()]], async (_config, inputs, context) => step({ system: withMemory(inputs.system === undefined ? undefined : z.string().parse(inputs.system), await handle(context).notes()) })),
  ];
}
