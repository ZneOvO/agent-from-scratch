import { z } from 'zod';
import { JsonSchemaSchema } from '@agent-learning/contracts';
import type { CapabilityDefinition, JsonSchema, Validator } from '@agent-learning/contracts';

const projected = new WeakMap<object, JsonSchema>();
/** The projection only depends on the validator, and every page builds the same registry, so each validator is projected once.
 * Callers get their own copy: registrations edit their definitions afterwards. */
export function publicSchema(validator: Validator<unknown>): JsonSchema {
  let schema = projected.get(validator);
  if (!schema) projected.set(validator, schema = project(validator));
  return structuredClone(schema);
}
/** Project the shared JSON Schema subset; remaining regex/recursive details stay explicit in descriptions. */
function project(validator: Validator<unknown>): JsonSchema {
  if (!(validator instanceof z.ZodType)) return { description: 'Validated by the registered capability port validator' };
  const root = z.toJSONSchema(validator, { unrepresentable: 'any' });
  const convert = (raw: Record<string, unknown>, seen: Set<string>): JsonSchema => {
    if (typeof raw.$ref === 'string') {
      if (seen.has(raw.$ref)) return { description: 'Recursive JSON value/schema; validated by the shared versioned schema' };
      const target = raw.$ref.split('/').slice(1).reduce<unknown>((value, key) => value && typeof value === 'object' ? Reflect.get(value, key) : undefined, root);
      return target && typeof target === 'object' ? convert(Object.fromEntries(Object.entries(target)), new Set([...seen, raw.$ref])) : { description: 'Versioned shared schema reference' };
    }
    const output: Record<string, unknown> = {};
    for (const key of ['type', 'description', 'required', 'enum', 'const', 'minLength', 'maxLength', 'minimum', 'maximum', 'minItems', 'maxItems']) if (raw[key] !== undefined) output[key] = raw[key];
    if (Array.isArray(raw.type)) { delete output.type; output.anyOf = raw.type.map(type => ({ type })); }
    if (typeof raw.pattern === 'string') output.description = `${raw.description ?? ''} Pattern: ${raw.pattern}`.trim();
    if (typeof raw.additionalProperties === 'boolean') output.additionalProperties = raw.additionalProperties;
    if (raw.properties && typeof raw.properties === 'object') output.properties = Object.fromEntries(Object.entries(raw.properties).map(([key, child]) => [key, convert(child, seen)]));
    if (raw.items && typeof raw.items === 'object') output.items = convert(Object.fromEntries(Object.entries(raw.items)), seen);
    const variants = raw.anyOf ?? raw.oneOf;
    if (Array.isArray(variants)) output.anyOf = variants.map(variant => convert(variant, seen));
    return JsonSchemaSchema.parse(output);
  };
  return convert(root, new Set());
}

const labels: Record<string, [string, string, CapabilityDefinition['presentation']['fields'][number]['control']]> = {
  mode: ['消息来源', 'provided 使用固定消息列表；compose 依次组装 system、history 和 currentInput。', 'text'],
  autoHistory: ['自动拼装会话历史', '显式会话保存策略。由会话工作区按完整响应和 runId 去重执行；消息原语不自行保存历史或调用模型。', 'toggle'],
  bindingId: ['模型绑定', '引用本方案已配置的稳定绑定 ID；密钥由会话提供。', 'binding'],
  maxOutputTokens: ['输出 token 上限', '本次模型请求的明确输出上限，受公开运行限制约束。', 'number'],
  tools: ['给模型的工具声明', '只声明可请求的工具名称、说明与参数 schema，不执行工具。', 'json'],
  requiredCapabilities: ['所需模型能力', '显式要求 streaming、toolCalls 或 jsonOutput；不调用模型探测能力。', 'json'],
  bindings: ['工具执行绑定', '工具名称、稳定 bindingId 与本层参数 schema；固定执行器仍独立校验。', 'json'],
  key: ['状态键', '仅当前 Agent 的显式状态，不读取其他运行的历史。', 'text'],
  operation: ['状态操作', 'set 需要 value 输入，整份换掉；append 需要 value 输入，接在已经存着的那一串后面；delete 删除指定状态键。', 'text'],
  predicate: ['分支条件', '有限谓词，仅使用 value 输入；不执行 JavaScript。', 'json'],
  messages: ['消息组件配置', '可展开查看 messages.build，包含消息来源与明确历史策略。', 'json'],
  model: ['模型调用配置', '可展开查看一次 llm.call；不追加工具回传或循环。', 'json'],
  keepRecentTokens: ['近期内容留多少 token', '从最新一段往前留，放得下才留；一次工具请求和它的结果算一段，不拆开。填 0 就全部整理成摘要。', 'number'],
  keepUserMessages: ['留下用户说过的原话', '勾上以后，旧内容里用户说过的话一个字不改，排在摘要前面。', 'toggle'],
  thresholdPercent: ['阈值', '上一次的输入加输出超过教学窗口的百分之几，就走“超过”这个出口。', 'number']
};
export function presentation(schema: JsonSchema): CapabilityDefinition['presentation'] {
  return { fields: Object.entries(schema.properties ?? {}).map(([path, field]) => {
    const metadata = labels[path];
    return { path, label: metadata?.[0] ?? path, help: metadata?.[1] ?? field.description ?? '按此版本 schema 配置', control: metadata?.[2] ?? 'json' };
  }) };
}
