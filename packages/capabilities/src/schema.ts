import { z } from 'zod';
import { FlowSpecSchema, JsonSchemaSchema, JsonValueSchema, IdSchema, PredicateSchema, ToolDeclarationSchema, ToolExecutionBindingSchema } from '@agent-learning/contracts';
import type { JsonSchema, JsonValue } from '@agent-learning/contracts';

export const MessagesConfig = z.strictObject({ mode: z.enum(['provided', 'compose']), autoHistory: z.boolean() });
export const ModelConfig = z.strictObject({ bindingId: IdSchema, maxOutputTokens: z.number().int().positive(), tools: z.array(ToolDeclarationSchema), requiredCapabilities: z.array(z.enum(['streaming', 'toolCalls', 'jsonOutput'])) });
export const ToolsConfig = z.strictObject({ bindings: z.array(z.strictObject({ name: IdSchema, bindingId: IdSchema, parameters: JsonSchemaSchema })) }).superRefine((config, ctx) => {
  if (new Set(config.bindings.map(binding => binding.name)).size !== config.bindings.length) ctx.addIssue({ code: 'custom', path: ['bindings'], message: 'Tool names must be unique' });
});
export const StateConfig = z.strictObject({ key: IdSchema, operation: z.enum(['set', 'append', 'delete']) });
export const BranchConfig = z.strictObject({ predicate: PredicateSchema }).refine(config => config.predicate.input === 'value', { path: ['predicate', 'input'], message: 'Predicate input must name the value port' });
export const EmptyConfig = z.strictObject({});
export const ConversationConfig = z.strictObject({ messages: MessagesConfig, model: ModelConfig });
export const LoopToolsConfig = z.strictObject({ bindings: z.array(ToolExecutionBindingSchema) }).refine(config => new Set(config.bindings.map(binding => binding.name)).size === config.bindings.length, { path: ['bindings'], message: 'Tool names must be unique' });
export const ToolLoopConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  const result = config.flow.nodes.find(node => node.id === config.resultNodeId);
  if (result?.kind !== 'finish') ctx.addIssue({ code: 'custom', path: ['resultNodeId'], message: 'Result must identify the actual finish node' });
  if (config.flow.nodes.some(node => !['messages.build', 'llm.call', 'tools.requests', 'tools.execute', 'messages.appendToolResults', 'state.write', 'branch', 'finish'].includes(node.kind))) ctx.addIssue({ code: 'custom', path: ['flow'], message: 'Tool loop must contain supported primitives' });
  if (!config.flow.nodes.some(node => node.kind === 'tools.execute' && node.version === '1.1.0') || !config.flow.nodes.some(node => node.kind === 'messages.appendToolResults' && node.version === '1.1.0') || !config.flow.nodes.some(node => node.kind === 'tools.requests' && node.version === '1.1.0')) ctx.addIssue({ code: 'custom', path: ['flow'], message: 'Tool loop requires the versioned request, execution and append primitives' });
});

/** Validator for the explicitly supported, declarative JSON Schema subset. No coercion or scripts. */
export function matchesSchema(value: JsonValue, schema: JsonSchema): boolean {
  if (schema.anyOf && !schema.anyOf.some(option => matchesSchema(value, option))) return false;
  if ('const' in schema && stableJson(value) !== stableJson(schema.const)) return false;
  if (schema.enum && !schema.enum.some(option => stableJson(value) === stableJson(option))) return false;
  if (schema.type) {
    const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    if (schema.type === 'integer' ? typeof value !== 'number' || !Number.isInteger(value) : type !== schema.type) return false;
  }
  if (typeof value === 'string' && ((schema.minLength !== undefined && [...value].length < schema.minLength) || (schema.maxLength !== undefined && [...value].length > schema.maxLength))) return false;
  if (typeof value === 'number' && ((schema.minimum !== undefined && value < schema.minimum) || (schema.maximum !== undefined && value > schema.maximum))) return false;
  if (Array.isArray(value)) {
    if ((schema.minItems !== undefined && value.length < schema.minItems) || (schema.maxItems !== undefined && value.length > schema.maxItems)) return false;
    if (schema.items && !value.every(item => matchesSchema(item, schema.items!))) return false;
  } else if (value && typeof value === 'object') {
    if (schema.required?.some(key => !Object.hasOwn(value, key))) return false;
    for (const [key, child] of Object.entries(value)) {
      const childSchema = schema.properties?.[key];
      if (childSchema && !matchesSchema(child, childSchema)) return false;
      if (!childSchema && schema.additionalProperties === false) return false;
    }
  }
  return true;
}

export function stableJson(value: unknown): string {
  function canonical(item: unknown): unknown {
    if (Array.isArray(item)) return item.map(canonical);
    if (!item || typeof item !== 'object') return item;
    // Array.prototype.sort without a comparator orders strings by UTF-16 code units, the same as `<`.
    const source = item as Record<string, unknown>, sorted: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      if (key === '__proto__') Object.defineProperty(sorted, key, { value: canonical(source[key]), enumerable: true, configurable: true, writable: true });
      else sorted[key] = canonical(source[key]);
    }
    return sorted;
  }
  return JSON.stringify(canonical(value));
}

/** Computed property spelling preserves JSON's own __proto__ data key in JavaScript object literals. */
export function javascriptLiteral(value: unknown, indent?: number): string {
  return JSON.stringify(value, null, indent).replace(/"__proto__":/g, '["__proto__"]:');
}

export function parseArguments(raw: string, schema: JsonSchema): JsonValue | undefined {
  try {
    const parsed = JsonValueSchema.safeParse(JSON.parse(raw));
    return parsed.success && matchesSchema(parsed.data, schema) ? parsed.data : undefined;
  } catch { return undefined; }
}
