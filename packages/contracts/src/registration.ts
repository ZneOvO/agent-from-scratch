// 课程包向应用登记自己时用的接口。原来在 apps/server/src/registration.ts，
// 阶段 1 挪到这里：packages/levels/server 要实现它，不能反过来依赖服务端。这里只有类型。
import type { Result } from './common';
import type { EnvironmentRegistry, EvidenceSource, JudgeRegistry, TaskAttemptResult } from './evaluation';
import type { BuildRules, ExecutionProfile, LevelManifest, PublicLevelCatalog, RunPurpose } from './levels';
import type { SessionBudgetPolicy } from './output-budget';
import type { FixedInput, PreparedRun } from './runtime';
import type { SolutionSpec } from './solution';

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
