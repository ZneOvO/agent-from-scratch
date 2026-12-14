import { describe, expect, it } from 'vitest';
import { type JsonObject, type SessionConfigurationSnapshot, type ExecutionProfile, sessionControlLimits } from '@agent-learning/contracts';
import { compile, configurationFingerprint, inheritSessionCapability, compileSessionForExecution } from '../src';
import { fixtureRules } from '../fixtures';
import { sessionKernelFixture, sessionFixtureInput } from '../fixtures/session';
import { createCapabilityRegistry } from '../../capabilities/src';

const registry = createCapabilityRegistry();
function build() {
  const solution = sessionKernelFixture(), rules = fixtureRules(true);
  rules.availableCapabilities = registry.listDefinitions().map(definition => ({ id: definition.id, version: definition.version })); rules.limits = sessionControlLimits();
  const compiled = compile(solution, rules, registry, { fixedInput: sessionFixtureInput }); if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const snapshot: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: 'session-control', levelVersion: '1.0.0', solution, program: structuredClone(compiled.program), limits: rules.limits };
  return { solution, rules, compiled, snapshot };
}
describe('session authoring contracts', () => {
  it('compiles explicit control exits and pinpoints a missing save response connection', () => {
    const { solution, rules } = build(); delete solution.agents[0]!.flow.nodes.find(node => node.id === 'saveAnswer')!.inputs.response;
    const checked = compile(solution, rules, registry); expect(checked.ok).toBe(false); expect(checked.diagnostics).toContainEqual(expect.objectContaining({ code: 'MISSING_INPUT', nodeId: 'saveAnswer' }));
  });
  it('rejects a reward that omits a session capability', () => {
    const { solution, rules } = build(); const composite = sessionKernelFixture({ save: false, composite: true }); const result = compile(composite, rules, registry); expect(result.ok).toBe(false); expect(solution.bindings).toEqual(composite.bindings);
  });
  it('fingerprints A/B inputs equally while preserving configuration, limits, dependency and model changes', async () => {
    const { snapshot } = build();
    const profile = { level: { id: 'session-control', version: '1.0.0' }, limits: snapshot.limits, allowedPurposes: ['session'], cases: [{ input: { messages: [{ role: 'user', content: 'A' }] } }], scenarioConfig: { task: 'A' }, evaluatorConfig: { topic: 'arithmetic' } };
    snapshot.program.dependencies.push({ kind: 'resource', id: 'execution-profile/session-control', version: '1.0.0', digest: 'input-dependent', content: profile as unknown as JsonObject });
    const changed = structuredClone(snapshot); const dependency = changed.program.dependencies.at(-1)!; dependency.digest = 'other-case'; dependency.content = { ...profile, cases: [{ input: { messages: [{ role: 'user', content: 'B and long history' }] } }], scenarioConfig: { task: 'B' }, evaluatorConfig: { topic: 'conditionals' } } as unknown as JsonObject;
    changed.program.sourceMap.entries.reverse();
    expect(await configurationFingerprint(changed)).toBe(await configurationFingerprint(snapshot));
    const model = structuredClone(snapshot); const binding = model.solution.bindings.find(binding => binding.kind === 'model')!; if (binding.kind === 'model') binding.options.temperature = 0.9;
    expect(await configurationFingerprint(model)).not.toBe(await configurationFingerprint(snapshot));
    const limits = structuredClone(snapshot); limits.limits.maxModelCalls = 8;
    expect(await configurationFingerprint(limits)).not.toBe(await configurationFingerprint(snapshot));
    const capability = structuredClone(snapshot); capability.program.dependencies[0]!.content = { changed: true };
    expect(await configurationFingerprint(capability)).not.toBe(await configurationFingerprint(snapshot));
  });
  it('trusted session compile rejects other purposes and carries no dynamic messages in profile dependencies', () => {
    const { solution, rules } = build();
    const profile: ExecutionProfile = { level: { id: 'session-control', version: '1.0.0' }, origin: 'test', scenario: { id: 'session', version: '1.0.0' }, evaluator: { id: 'submission', version: '1.0.0' }, scenarioConfig: { task: 'dynamic-A' }, evaluatorConfig: {}, cases: [], evaluation: { trials: 1, requiredSuccesses: 1 }, limits: rules.limits, contextMeasurement: 'wireMessages', allowedPurposes: ['session'], requiredEvidenceOrigin: 'test', dependencies: [] };
    const input = { solution, baseline: solution, rules, capabilities: registry, bindingDescriptions: solution.bindings.filter(binding => binding.kind === 'model').map(binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known' as const, toolCalls: 'known' as const, jsonOutput: 'known' as const }, diagnostics: [] })), fixedInput: sessionFixtureInput, profile };
    const result = compileSessionForExecution(input); expect(result.ok).toBe(true); if (result.ok) expect(JSON.stringify(result.program.dependencies.find(dependency => dependency.id.startsWith('execution-profile/')))).not.toContain('dynamic-A');
    expect(compileSessionForExecution({ ...input, profile: { ...profile, allowedPurposes: ['teaching'] } }).ok).toBe(false);
  });
  it('inherits actual model/tool/message/loop configuration with empty receiving sessions', async () => {
    const { snapshot } = build(); const inheritance = { schemaVersion: '1.0.0' as const, fromLevelId: 'build-loop', toLevelId: 'session-control', acceptedSnapshotId: 'actual-completion', solution: snapshot.solution, program: snapshot.program, configurationFingerprint: await configurationFingerprint(snapshot), createEmptySessions: true as const };
    const result = inheritSessionCapability(inheritance); expect(result).toEqual(inheritance); expect(result.solution.bindings).toEqual(snapshot.solution.bindings); expect(result).not.toHaveProperty('history'); result.solution.bindings.pop(); expect(inheritance.solution.bindings.length).toBeGreaterThan(result.solution.bindings.length);
  });
});
