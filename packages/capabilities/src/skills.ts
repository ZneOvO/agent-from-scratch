// “Skill 清单”组件（第七关起用）：把这次运行的可用列表里每份 Skill 的名称和用途，接在系统提示后面。正文不在这里，要用 read_skill 读。
// 和别的组件一样，自己不存东西：可用列表通过 runtime 给的 context.session.skills 拿，是运行开始时存下的那一份。
// 没有设置。清单的写法是固定的，在 contracts 的 skill.ts 里。定义会算进方案身份：发布以后要改行为，就出新版本，不要改这里。
// 这里还有第七关的通关奖励“Skill”：只给人看、只能展开的复合组件。
import { z } from 'zod';
import { FlowSpecSchema, IdSchema, JsonObjectSchema, JsonValueSchema, SKILL_READ_ERROR, withSkillList } from '@agent-learning/contracts';
import type { CapabilityContext, CapabilityRegistration, ControlledSkillsHandle } from '@agent-learning/contracts';
import { presentation, publicSchema } from './metadata';
import { registration, step } from './session';

/** 通关奖励里装着整份通过的方案，所以“Skill 清单”和真正的结束都要在。 */
export const SkillsResourcesConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  if (!config.flow.nodes.some(node => node.kind === 'skills.list') || config.flow.nodes.find(node => node.id === config.resultNodeId)?.kind !== 'finish') ctx.addIssue({ code: 'custom', message: 'SKILLS_RESOURCES_FLOW: the skill list and the actual finish are required' });
});
function skillsResources(): CapabilityRegistration {
  const result = registration('skills.resources', '通过的 Skill（可展开）', [], [['result', 'json', true, JsonValueSchema]], () => step({ result: null }, 'done'), ['done']);
  result.definition.kind = 'composite'; result.definition.configSchema = publicSchema(SkillsResourcesConfig); result.definition.presentation = presentation(result.definition.configSchema);
  result.configValidator = { safeParse(value) { const parsed = SkillsResourcesConfig.safeParse(value); return parsed.success ? JsonObjectSchema.safeParse(value) : parsed; } };
  delete result.execute;
  result.expand = raw => { const config = SkillsResourcesConfig.parse(raw); return { flow: structuredClone(config.flow), inputTargets: {}, outputSources: { result: { nodeId: config.resultNodeId, port: 'result' } }, exitSources: { done: [{ nodeId: config.resultNodeId, exit: 'done' }] } }; };
  return result;
}

function handle(context: CapabilityContext): ControlledSkillsHandle {
  if (context.session?.skills) return context.session.skills;
  const message = '这一关没有 Skill 可用列表，不能用这个组件。';
  throw Object.assign(new Error(message), { diagnostic: { code: SKILL_READ_ERROR.unavailable, source: 'configuration', severity: 'error', message, path: [], retryable: false } });
}
export function skillRegistrations(): CapabilityRegistration[] {
  return [
    skillsResources(),
    registration('skills.list', '把 Skill 清单接在系统提示后面', [['system', 'string', false, z.string()]], [['system', 'string', true, z.string()]], async (_config, inputs, context) => step({ system: withSkillList(inputs.system === undefined ? undefined : z.string().parse(inputs.system), await handle(context).list()) })),
  ];
}
