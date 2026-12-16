// read_skill 工具的适配器（第七关起用）：按名称读一份 Skill 的正文。不上网，读的是这次运行开始时存下的可用列表。
// 检查参数、记录证据、脱敏、算内容摘要都在这里，和 read_webpage 一样。名称找不到、正文读不出，结果是一条错误，回传给模型，运行继续。
import { z } from 'zod';
import { JsonValueSchema, READ_SKILL_TOOL, sha256Hex, SKILL_LIMITS, SKILL_READ_ERROR, skillBodyReadable, SkillReadResultSchema, ToolBindingSchema, ToolInvocationSchema, type JsonValue, type SkillEntry, type SkillSnapshot, type ToolAdapter, type ToolDeclaration, type ToolResult } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import type { EvidenceWriter } from './evidence';
import { createCall, timedSignal } from './call';
import { fault, safeFailure } from './errors';
import { jsonData } from './redaction';
import { matchesSchema } from './schema';

export const READ_SKILL_VERSION = '1.0.0';
export const READ_SKILL_DECLARATION: ToolDeclaration = Object.freeze<ToolDeclaration>({ type: 'function', function: { name: READ_SKILL_TOOL, description: '按名称读取一份 Skill 的正文。名称见系统提示里的清单。', parameters: { type: 'object', properties: { name: { type: 'string', description: '清单里的 Skill 名称。' } }, required: ['name'], additionalProperties: false } } });
const ArgumentsSchema = z.strictObject({ name: z.string() });

/** 判分时用同样的算法复核，所以参与摘要的内容和顺序不能改。 */
export function skillDigest(skill: Pick<SkillEntry, 'name' | 'description' | 'body'>): string {
  return sha256Hex(JSON.stringify({ name: skill.name, description: skill.description, body: skill.body }));
}
/** 模型写的名称可能很长，回话里只留开头一段。 */
const shown = (name: string) => { const letters = [...name]; return letters.length > SKILL_LIMITS.maxNameCharacters ? `${letters.slice(0, SKILL_LIMITS.maxNameCharacters).join('')}…` : name; };

/** skills：这次运行的可用列表。null 表示这一关没有可用列表。 */
export function createSkillAdapter(dependencies: { origin: 'real' | 'test'; skills: SkillSnapshot | null; credentials: Pick<TransportCredentials, 'redactor'>; writer: EvidenceWriter }): ToolAdapter {
  const skills = dependencies.skills === null ? null : structuredClone(dependencies.skills);
  return { origin: dependencies.origin, async invokeTool(binding, request, context) {
    const redactor = dependencies.credentials.redactor(context.sessionId);
    const call = createCall(context, binding.bindingId, 'tool', dependencies.origin, { binding, request }, dependencies.writer, redactor);
    const timing = timedSignal(context.signal, context.limits.toolTimeoutMs, undefined, context.contextMeasurement === 'wireMessages');
    try {
      if (!ToolBindingSchema.safeParse(binding).success || !ToolInvocationSchema.safeParse(request).success || binding.bindingId !== request.bindingId) throw fault('TOOL_BINDING_INVALID', 'solution', '工具请求与固定绑定不一致。', ['binding']);
      if (binding.tool !== READ_SKILL_TOOL || binding.version !== READ_SKILL_VERSION || request.request.function.name !== binding.tool) throw fault('TOOL_UNSUPPORTED', 'unsupported_capability', '工具名称或版本未注册。', ['request', 'function', 'name']);
      let args: JsonValue;
      try { args = JsonValueSchema.parse(JSON.parse(request.request.function.arguments)); } catch { throw fault('TOOL_ARGUMENTS_JSON', 'solution', '工具参数不是完整有效的 JSON。', ['request', 'function', 'arguments']); }
      if (!matchesSchema(args, binding.schema)) throw fault('TOOL_DECLARATION_ARGUMENTS', 'solution', '工具参数不符合本次提供的工具声明。', ['request', 'function', 'arguments']);
      const validated = ArgumentsSchema.safeParse(args);
      if (!validated.success) throw fault('TOOL_ARGUMENTS_INVALID', 'solution', 'read_skill 需要且只接受 name 字符串参数。', ['request', 'function', 'arguments', 'name']);
      if (skills === null) throw fault(SKILL_READ_ERROR.unavailable, 'configuration', '这一关没有 Skill 可用列表，不能用 read_skill。', ['binding']);
      // 从这里起是真的去读了。读的是本地存下的一份，没有网络请求。
      call.sent(); timing.signal.throwIfAborted();
      const name = validated.data.name.trim(), found = skills.find(skill => skill.name === name);
      if (!found) throw fault(SKILL_READ_ERROR.notFound, 'environment', `没有叫 ${shown(name)} 的 Skill。${skills.length ? `可用的有：${skills.map(skill => skill.name).join('、')}。` : '可用列表是空的。'}`, ['request', 'function', 'arguments', 'name']);
      if (!skillBodyReadable(found.body)) throw fault(SKILL_READ_ERROR.unreadable, 'environment', `${found.name} 的正文读不出来。请到 Skill 页检查这一份。`, ['request', 'function', 'arguments', 'name']);
      const clean = SkillReadResultSchema.parse(redactor.redact(jsonData({ skill: found.name, description: found.description, body: found.body.trim(), contentDigest: 'pending', callId: call.callId })));
      clean.contentDigest = skillDigest({ name: clean.skill, description: clean.description, body: clean.body });
      const result: ToolResult = { status: 'success', tool_call_id: request.request.id, callId: call.callId, value: jsonData(clean) };
      call.finish(result, 'success'); return result;
    } catch (error) {
      const failure = safeFailure(error, timing.signal, redactor);
      const result: ToolResult = { status: 'error', tool_call_id: request.request.id, callId: call.callId, error: { ...failure, callId: call.callId } };
      call.finish(result, null, failure); return result;
    } finally { timing.close(); }
  } };
}
