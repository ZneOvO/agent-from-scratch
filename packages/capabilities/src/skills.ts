// “Skill 清单”组件（第七关起用）：把这次运行的可用列表里每份 Skill 的名称和用途，接在系统提示后面。正文不在这里，要用 read_skill 读。
// 和别的组件一样，自己不存东西：可用列表通过 runtime 给的 context.session.skills 拿，是运行开始时存下的那一份。
// 没有设置。清单的写法是固定的，在 contracts 的 skill.ts 里。定义会算进方案身份：发布以后要改行为，就出新版本，不要改这里。
import { z } from 'zod';
import { SKILL_READ_ERROR, withSkillList } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistration, ControlledSkillsHandle } from '@agent-learning/contracts';
import { registration, step } from './session';

function handle(context: CapabilityContext): ControlledSkillsHandle {
  if (context.session?.skills) return context.session.skills;
  const message = '这一关没有 Skill 可用列表，不能用这个组件。';
  throw Object.assign(new Error(message), { diagnostic: { code: SKILL_READ_ERROR.unavailable, source: 'configuration', severity: 'error', message, path: [], retryable: false } });
}
export function skillRegistrations(): CapabilityRegistration[] {
  return [
    registration('skills.list', '把 Skill 清单接在系统提示后面', [['system', 'string', false, z.string()]], [['system', 'string', true, z.string()]], async (_config, inputs, context) => step({ system: withSkillList(inputs.system === undefined ? undefined : z.string().parse(inputs.system), await handle(context).list()) })),
  ];
}
