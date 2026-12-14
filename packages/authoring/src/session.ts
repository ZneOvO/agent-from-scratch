import { ExecutionProfileSchema, SessionCapabilityInheritanceSchema, SessionConfigurationSnapshotSchema } from '@agent-learning/contracts';
import type { BindingDescription, BuildRules, CapabilityRegistry, CompileResult, ExecutionProfile, FixedInput, JsonObject, SessionCapabilityInheritance, SessionConfigurationSnapshot, SolutionSpec } from '@agent-learning/contracts';
import { stableJson } from '../../capabilities/src/schema';
import { compileForExecution } from './compiler';

/** Task cases, scenario/evaluator per-task configuration are evidence, not kernel configuration.
 * Their registered scenario/evaluator dependency contents remain in the fingerprint separately.
 */
function configurationProfile(content: JsonObject): JsonObject {
  const keys = ['level', 'origin', 'scenario', 'evaluator', 'evaluation', 'limits', 'allowedPurposes', 'requiredEvidenceOrigin', 'contextMeasurement', 'adjustableModelCalls'];
  return Object.fromEntries(keys.filter(key => Object.hasOwn(content, key)).map(key => [key, content[key]!])) as JsonObject;
}

/** One canonical algorithm shared by browser and server. Array ordering is semantic.
 * Source locations, dependency digest/display entries and any runtime/session/credential generation
 * are excluded. Actual expanded graph, registered dependency contents, bindings and limits remain.
 */
export function canonicalSessionConfiguration(input: SessionConfigurationSnapshot): string {
  const snapshot = SessionConfigurationSnapshotSchema.parse(input);
  const program = snapshot.program;
  return stableJson({ schemaVersion: snapshot.schemaVersion, levelId: snapshot.levelId, levelVersion: snapshot.levelVersion, solution: snapshot.solution,
    program: { programVersion: program.programVersion, solutionSchemaVersion: program.solutionSchemaVersion, agents: program.agents, entryAgentId: program.entryAgentId, bindings: program.bindings,
      dependencies: program.dependencies.map(({ kind, id, version, content }) => ({ kind, id, version, content: kind === 'resource' && id.startsWith('execution-profile/') && content && !Array.isArray(content) && typeof content === 'object' ? configurationProfile(content) : content })).sort((a, b) => { const left = `${a.kind}/${a.id}/${a.version}`, right = `${b.kind}/${b.id}/${b.version}`; return left < right ? -1 : left > right ? 1 : 0; }), loopRegions: program.loopRegions, inputAvailability: program.inputAvailability }, limits: snapshot.limits });
}
export async function sessionContentDigest(input: unknown): Promise<string> {
  const canonical = stableJson(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function configurationFingerprint(input: SessionConfigurationSnapshot): Promise<string> { return sessionContentDigest(JSON.parse(canonicalSessionConfiguration(input))); }
/** Rewards pass the actual accepted kernel with existing non-sensitive binding configuration.
 * A receiving course creates empty task sessions; no L05 A/B history or model credentials travel.
 */
export function inheritSessionCapability(input: SessionCapabilityInheritance): SessionCapabilityInheritance {
  return structuredClone(SessionCapabilityInheritanceSchema.parse(input));
}

/** Dedicated trusted compiler entry. It preserves existing bindings and publishes no dynamic
 * session input in Program dependencies. Server still verifies credential generations and ownership.
 */
export function compileSessionForExecution(input: { solution: unknown; baseline: SolutionSpec; rules: BuildRules; capabilities: CapabilityRegistry; bindingDescriptions: BindingDescription[]; fixedInput: FixedInput; profile: ExecutionProfile }): CompileResult {
  const checked = ExecutionProfileSchema.safeParse(input.profile);
  const fail = (code: string, message: string): CompileResult => ({ ok: false, diagnostics: [{ code, message, source: 'configuration', severity: 'error', retryable: false, path: [] }] });
  if (!checked.success || !checked.data.allowedPurposes.includes('session')) return fail('SESSION_PROFILE', 'Trusted execution profile must explicitly allow session runs.');
  const profile = checked.data;
  if (stableJson(profile.limits) !== stableJson(input.rules.limits)) return fail('SESSION_PROFILE_LIMITS', 'Trusted profile and compilation limits must agree.');
  const profileContent = configurationProfile(JSON.parse(stableJson(profile)) as JsonObject);
  const dependencies = [...profile.dependencies, { kind: 'resource' as const, id: `execution-profile/${profile.level.id}`, version: profile.level.version, digest: `canonical-json:${stableJson(profileContent)}`, content: profileContent }];
  return compileForExecution(input.solution, input.rules, input.capabilities, { baseline: input.baseline, bindingDescriptions: input.bindingDescriptions, fixedInput: input.fixedInput, dependencies });
}
