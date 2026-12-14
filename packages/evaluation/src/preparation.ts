import { EvaluationSnapshotSchema, ExecutionProfileSchema, FixedInputSchema, NonSensitiveJsonSchema, PreparedRunSchema } from '@agent-learning/contracts';
import type { BindingDescription, BuildRules, CapabilityRegistry, EvaluationSnapshot, ExecutionProfile, FixedInput, PreparedRun, Result, SolutionSpec } from '@agent-learning/contracts';
import { compileForExecution } from '../../authoring/src/index';
import { canonical, diagnostic, frozenCopy, id, now } from '../../environments/src/support';

export interface EvaluationPreparationRequest {
  solution: unknown; baseline: SolutionSpec; rules: BuildRules; capabilities: CapabilityRegistry;
  bindingDescriptions: BindingDescription[]; fixedInput: FixedInput; profile: ExecutionProfile;
}
export interface EvaluationPreparation { snapshot: EvaluationSnapshot; preparedRun: PreparedRun; profile: ExecutionProfile }
const preparations = new WeakMap<EvaluationSnapshot, EvaluationPreparation>();
export const getPreparation = (snapshot: EvaluationSnapshot) => preparations.get(snapshot);

/** Server-only compiler boundary. Never accept a client Program or a separately supplied snapshot. */
export function prepareEvaluation(input: EvaluationPreparationRequest): Result<EvaluationPreparation> {
  const profileParse = ExecutionProfileSchema.safeParse(input.profile), fixedParse = FixedInputSchema.safeParse(input.fixedInput);
  if (!profileParse.success || !fixedParse.success) return { ok: false, diagnostics: [diagnostic('EVALUATION_INPUT_SCHEMA', 'Evaluation profile or fixed input is invalid.', 'configuration')] };
  const profile = profileParse.data, fixedInput = fixedParse.data;
  profile.cases = profile.cases.map(scenario => ({ ...scenario, scenarioConfig: { ...profile.scenarioConfig, ...scenario.scenarioConfig } }));
  if (canonical(profile.limits) !== canonical(input.rules.limits)) return { ok: false, diagnostics: [diagnostic('EVALUATION_LIMITS', 'Compilation and execution limits must match the published profile.', 'configuration')] };
  if (profile.cases.length !== profile.evaluation.trials || !profile.cases.some(item => canonical(item.input) === canonical(fixedInput))) return { ok: false, diagnostics: [diagnostic('EVALUATION_CASES', 'Every slot must have fixed case content; the initial fixed input must be one of these cases.', 'configuration')] };
  for (const kind of ['course', 'level', 'scenario', 'evaluator'] as const) {
    const ref = kind === 'level' ? profile.level : kind === 'scenario' ? profile.scenario : kind === 'evaluator' ? profile.evaluator : undefined;
    if (!profile.dependencies.some(item => item.kind === kind && (!ref || item.id === ref.id && item.version === ref.version))) return { ok: false, diagnostics: [diagnostic('EVALUATION_DEPENDENCY_CONTENT', `Frozen ${kind} content is required.`, 'configuration')] };
  }
  const profileContent = NonSensitiveJsonSchema.parse({ level: profile.level, origin: profile.origin, scenario: profile.scenario, evaluator: profile.evaluator, scenarioConfig: profile.scenarioConfig, evaluatorConfig: profile.evaluatorConfig, cases: profile.cases, evaluation: profile.evaluation, limits: profile.limits, allowedPurposes: profile.allowedPurposes, requiredEvidenceOrigin: profile.requiredEvidenceOrigin, ...(profile.contextMeasurement ? { contextMeasurement: profile.contextMeasurement } : {}), ...(profile.adjustableModelCalls ? { adjustableModelCalls: profile.adjustableModelCalls } : {}) });
  const dependencies = [...profile.dependencies, { kind: 'resource' as const, id: `execution-profile/${profile.level.id}`, version: profile.level.version, digest: `canonical-json:${canonical(profileContent)}`, content: profileContent }];
  const compile = (fixedInput: FixedInput) => compileForExecution(input.solution, input.rules, input.capabilities, { baseline: input.baseline, bindingDescriptions: input.bindingDescriptions, fixedInput, dependencies });
  const compiled = compile(fixedInput);
  if (!compiled.ok) return compiled;
  // Cases share the exact program; validate each data shape before any external call.
  for (const scenario of profile.cases) {
    const checked = compile(scenario.input);
    if (!checked.ok) return checked;
    if (canonical(checked.program) !== canonical(compiled.program)) return { ok: false, diagnostics: [diagnostic('EVALUATION_PROGRAM_CHANGED', 'Case validation must not change the fixed program.', 'configuration')] };
  }
  const snapshotParse = EvaluationSnapshotSchema.safeParse({ snapshotId: id(), createdAt: now(), levelId: profile.level.id, levelVersion: profile.level.version, solution: compiled.solution, program: compiled.program, sourceMap: compiled.sourceMap, bindings: compiled.program.bindings, dependencies: compiled.program.dependencies, fixedInput, cases: profile.cases, scenario: profile.scenario, evaluator: profile.evaluator, rule: profile.evaluation });
  if (!snapshotParse.success) return { ok: false, diagnostics: [diagnostic('EVALUATION_SNAPSHOT', 'Snapshot case identities or contents are invalid.', 'configuration')] };
  const preparedRun = PreparedRunSchema.parse({ preparedRunId: id(), program: compiled.program, bindings: compiled.program.bindings, input: fixedInput, limits: profile.limits, ...(profile.contextMeasurement ? { contextMeasurement: profile.contextMeasurement } : {}), environmentId: id(), evidenceOrigin: profile.requiredEvidenceOrigin });
  const result = frozenCopy({ snapshot: snapshotParse.data, preparedRun, profile });
  preparations.set(result.snapshot, result);
  return { ok: true, value: result };
}
