import type { BuildRules, EnvironmentRegistry, EvidenceSource, ExecutionProfile, FixedInput, JudgeRegistry, LevelManifest, PublicLevelCatalog, Result, RunPurpose, SolutionSpec, TaskAttemptResult, PreparedRun, SessionBudgetPolicy } from '@agent-learning/contracts';
import { VERSIONS } from '@agent-learning/contracts';
import { createEnvironmentRegistry, createModelInputEnvironment, createReadonlyWebpageEnvironment } from '../../../packages/environments/src';
import { createJudgeRegistry } from '../../../packages/evaluation/src';

/** Server-owned course packages resolve cases and purposes; clients never supply a profile. */
export interface RetainedAttempt { result: TaskAttemptResult; preparedRun: PreparedRun; evidenceSource: EvidenceSource }
export interface AuthoringBoundary { baseline: SolutionSpec; rules: BuildRules }
export interface ApplicationRegistration {
  catalog: PublicLevelCatalog;
  resolveSessionLevel?(level: LevelManifest, budgetPolicy?: SessionBudgetPolicy): LevelManifest;
  environments: EnvironmentRegistry;
  judges: JudgeRegistry;
  resolveAuthoring?(level: LevelManifest, solution: unknown, input?: FixedInput, budgetPolicy?: SessionBudgetPolicy): Result<AuthoringBoundary>;
  validateRetainedInput?(level: LevelManifest, input: FixedInput, find: (runId: string) => RetainedAttempt | undefined): Result<null>;
  resolveProfile(level: LevelManifest, input: FixedInput, purpose: RunPurpose, budgetPolicy?: SessionBudgetPolicy): Result<ExecutionProfile>;
}

/** N07 replaces this catalog provider with the three-level course registration. */
export function pendingCourseRegistration(): ApplicationRegistration {
  return {
    catalog: {
      getCourse: version => version === VERSIONS.course ? { id: 'agent-learning', version: VERSIONS.course, productVersion: VERSIONS.product, title: '从零开始的 Agent 学习', levels: [], futureRoute: [{ title: '课程正在装配', description: '本地服务已连接；正式关卡须在应用门禁通过后发布。' }] } : undefined,
      getLevel: () => undefined, getTeaching: () => undefined, getHint: () => undefined,
    },
    environments: createEnvironmentRegistry([createModelInputEnvironment(), createReadonlyWebpageEnvironment()]),
    judges: createJudgeRegistry([]),
    resolveProfile: () => ({ ok: false, diagnostics: [{ code: 'LEVEL_UNREGISTERED', message: '该关卡尚未注册。', source: 'configuration', severity: 'error', path: [], retryable: false }] }),
  };
}
