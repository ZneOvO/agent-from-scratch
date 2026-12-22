import { z } from 'zod';

export const VERSIONS = Object.freeze({ product: '0.11.0', course: '1.3.0', level: '1.0.0', capability: '1.0.0', solutionSchema: '1.0.0', program: '1.0.0', event: '1.0.0', api: '1.0.0', config: '1.0.0', storage: '1.0.0' } as const);
export const VersionSchema = z.string().regex(/^\d+\.\d+\.\d+$/, 'Expected an explicit semantic version');
export const IdSchema = z.string().min(1).max(160).regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/, 'Invalid stable identifier');
export const TimestampSchema = z.iso.datetime();
export const VersionedRefSchema = z.strictObject({ id: IdSchema, version: VersionSchema });
export type VersionedRef = z.infer<typeof VersionedRefSchema>;
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };
/** Run before Zod's JSON/record transforms, which otherwise silently skip own __proto__ keys. */
export const JsonInputGuardSchema = z.unknown().superRefine((value, ctx) => {
  const visited = new WeakSet<object>(), path: (string | number)[] = [];
  function visit(current: unknown): void {
    if (current === null || typeof current !== 'object' || visited.has(current)) return;
    visited.add(current);
    const list = Array.isArray(current);
    for (const key of Object.keys(current)) {
      const child: unknown = key === '__proto__' ? undefined : Object.getOwnPropertyDescriptor(current, key)?.value;
      if (key !== '__proto__' && (child === null || typeof child !== 'object')) continue;
      path.push(list && /^(0|[1-9]\d*)$/.test(key) ? Number(key) : key);
      if (key === '__proto__') ctx.addIssue({ code: 'custom', path: [...path], message: 'JSON_RESERVED_KEY: own __proto__ properties cannot be represented safely' });
      else visit(child);
      path.pop();
    }
  }
  visit(value);
});
export const JsonValueSchema: z.ZodType<JsonValue> = JsonInputGuardSchema.pipe(z.json());
/** The guard has already walked the whole tree, so the values only need the JSON check, not the guard again. */
export const JsonObjectSchema = JsonInputGuardSchema.pipe(z.record(z.string(), z.json() as z.ZodType<JsonValue>));

/** Serializable data is extensible only within the registered kind/version's validator. */
const FORBIDDEN_KEY = /^(?:api[_-]?key|secret|password|authorization|access[_-]?token|refresh[_-]?token|session[_-]?token|credential[_-]?ref|cookie|set-cookie)$/i;
/** The value is already checked JSON; this only looks for keys that may hold credentials. */
function refuseSensitiveKeys(value: JsonValue, ctx: z.RefinementCtx): void {
  const path: (string | number)[] = [];
  function visit(current: JsonValue): void {
    if (Array.isArray(current)) for (let i = 0; i < current.length; i++) { path.push(i); visit(current[i]!); path.pop(); }
    else if (current && typeof current === 'object') for (const key of Object.keys(current)) {
      path.push(key);
      if (FORBIDDEN_KEY.test(key)) ctx.addIssue({ code: 'custom', path: [...path], message: 'SENSITIVE_FIELD: use the explicit credentials channel' });
      visit(current[key]!); path.pop();
    }
  }
  visit(value);
}
export const NonSensitiveJsonSchema = JsonValueSchema.superRefine(refuseSensitiveKeys);
export const NonSensitiveObjectSchema = JsonObjectSchema.superRefine(refuseSensitiveKeys);
export const EndpointSchema = z.url().superRefine((value, ctx) => {
  if (!URL.canParse(value)) return;
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) ctx.addIssue({ code: 'custom', message: 'ENDPOINT_CONFIG: expected an HTTP(S) endpoint without userinfo, query or fragment' });
  if (url.port && !((url.protocol === 'https:' && url.port === '443') || (url.protocol === 'http:' && url.port === '80'))) ctx.addIssue({ code: 'custom', message: 'ENDPOINT_PORT: only HTTP 80 / HTTPS 443 are supported' });
});

export const ErrorSourceSchema = z.enum(['configuration', 'unsupported_capability', 'solution', 'limit', 'network', 'protocol', 'provider', 'platform', 'environment', 'cancellation']);
export const DiagnosticSchema = z.strictObject({
  code: z.string().min(1), source: ErrorSourceSchema, message: z.string(), severity: z.enum(['error', 'warning', 'info']),
  path: z.array(z.union([z.string(), z.number().int().nonnegative()])), retryable: z.boolean(),
  nodeId: IdSchema.optional(), agentSpecId: IdSchema.optional(), slotId: IdSchema.optional(),
  providerStatus: z.number().int().optional(), callId: IdSchema.optional()
});
export type Diagnostic = z.infer<typeof DiagnosticSchema>;
export type ErrorSource = z.infer<typeof ErrorSourceSchema>;
export const ContentRefSchema = z.strictObject({ contentId: IdSchema, digest: z.string().min(1), mediaType: z.string(), byteLength: z.number().int().nonnegative() });
export type ContentRef = z.infer<typeof ContentRefSchema>;
export const DependencySnapshotSchema = z.strictObject({ kind: z.enum(['course', 'level', 'capability', 'scenario', 'evaluator', 'view', 'resource', 'tool']), id: IdSchema, version: VersionSchema, digest: z.string().min(1), content: NonSensitiveJsonSchema });
export type DependencySnapshot = z.infer<typeof DependencySnapshotSchema>;

export interface JsonSchema {
  type?: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null' | undefined;
  description?: string | undefined;
  properties?: Record<string, JsonSchema> | undefined;
  required?: string[] | undefined;
  items?: JsonSchema | undefined;
  additionalProperties?: boolean | undefined;
  enum?: JsonValue[] | undefined;
  const?: JsonValue | undefined;
  minLength?: number | undefined;
  maxLength?: number | undefined;
  minimum?: number | undefined;
  maximum?: number | undefined;
  minItems?: number | undefined;
  maxItems?: number | undefined;
  anyOf?: JsonSchema[] | undefined;
}
export const JsonSchemaSchema: z.ZodType<JsonSchema> = z.lazy(() => z.strictObject({
  type: z.enum(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']).optional(), description: z.string().optional(),
  properties: JsonInputGuardSchema.pipe(z.record(z.string(), JsonSchemaSchema)).optional(), required: z.array(z.string()).optional(), items: JsonSchemaSchema.optional(),
  additionalProperties: z.boolean().optional(), enum: z.array(JsonValueSchema).optional(), const: JsonValueSchema.optional(),
  minLength: z.number().int().nonnegative().optional(), maxLength: z.number().int().nonnegative().optional(),
  minimum: z.number().optional(), maximum: z.number().optional(), minItems: z.number().int().nonnegative().optional(), maxItems: z.number().int().nonnegative().optional(),
  anyOf: z.array(JsonSchemaSchema).optional()
}));
export interface Validator<T> { safeParse(value: unknown): { success: true; data: T } | { success: false; error: { issues: readonly { message: string; path: readonly PropertyKey[] }[] } } }
export type Result<T> = { ok: true; value: T } | { ok: false; diagnostics: Diagnostic[] };
export const SUPPORTED_EXECUTION_VERSIONS = Object.freeze({ solutionSchema: [VERSIONS.solutionSchema], program: [VERSIONS.program], api: [VERSIONS.api], capability: [VERSIONS.capability] });
export function checkExecutionVersion(kind: keyof typeof SUPPORTED_EXECUTION_VERSIONS, version: string): Diagnostic[] {
  return SUPPORTED_EXECUTION_VERSIONS[kind].some(supported => supported === version) ? [] : [{ code: 'UNSUPPORTED_VERSION', source: 'configuration', severity: 'error', message: `Unsupported ${kind} version: ${version}`, path: [kind === 'solutionSchema' ? 'schemaVersion' : `${kind}Version`], retryable: false }];
}
export interface CopyMigration<T> { kind: 'draft'; fromVersion: string; toVersion: string; migrate(source: Readonly<JsonObject>): Result<T> }
export interface MigrationRegistry<T> { get(kind: 'draft', fromVersion: string, toVersion: string): CopyMigration<T> | undefined }
