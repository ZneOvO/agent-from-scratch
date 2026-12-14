import type { JsonSchema, JsonValue } from '@agent-learning/contracts';

/** Interpreter for the contracts' finite JSON Schema subset. Never executes source. */
export function matchesSchema(value: JsonValue, schema: JsonSchema): boolean {
  if (schema.anyOf && !schema.anyOf.some(item => matchesSchema(value, item))) return false;
  if (schema.enum && !schema.enum.some(item => equal(item, value))) return false;
  if (schema.const !== undefined && !equal(value, schema.const)) return false;
  if (schema.type) {
    const correct = schema.type === 'null' ? value === null : schema.type === 'array' ? Array.isArray(value) : schema.type === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value) : schema.type === 'integer' ? typeof value === 'number' && Number.isInteger(value) : typeof value === schema.type;
    if (!correct) return false;
  }
  if (typeof value === 'string' && ((schema.minLength !== undefined && [...value].length < schema.minLength) || (schema.maxLength !== undefined && [...value].length > schema.maxLength))) return false;
  if (typeof value === 'number' && ((schema.minimum !== undefined && value < schema.minimum) || (schema.maximum !== undefined && value > schema.maximum))) return false;
  if (Array.isArray(value)) {
    if ((schema.minItems !== undefined && value.length < schema.minItems) || (schema.maxItems !== undefined && value.length > schema.maxItems)) return false;
    if (schema.items && !value.every(item => matchesSchema(item, schema.items!))) return false;
  } else if (value && typeof value === 'object') {
    if (schema.required?.some(key => !Object.hasOwn(value, key))) return false;
    for (const [key, child] of Object.entries(value)) {
      const declared = schema.properties && Object.hasOwn(schema.properties, key) ? schema.properties[key] : undefined;
      if (declared && !matchesSchema(child, declared)) return false;
      if (!declared && schema.additionalProperties === false) return false;
    }
  }
  return true;
}
function equal(left: JsonValue, right: JsonValue): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) return left.length === right.length && left.every((value, i) => equal(value, right[i]!));
  if (left && right && typeof left === 'object' && typeof right === 'object' && !Array.isArray(left) && !Array.isArray(right)) return Object.keys(left).length === Object.keys(right).length && Object.keys(left).every(key => Object.hasOwn(right, key) && equal(left[key]!, right[key]!));
  return false;
}
