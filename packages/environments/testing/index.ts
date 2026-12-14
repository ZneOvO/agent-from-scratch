/** Independent deterministic case resources; excluded from the production entry. */
import type { CasePlan, EnvironmentContext, PreparedEnvironment, TaskEnvironment } from '@agent-learning/contracts';
import { createModelInputEnvironment } from '../src/index';
import { frozenCopy } from '../src/support';

export interface FixtureEnvironmentHooks {
  prepare?(scenario: CasePlan, context: EnvironmentContext): void | Promise<void>;
  collect?: TaskEnvironment['collectEvidence'];
  dispose?: TaskEnvironment['dispose'];
}
export function createFixtureEnvironment(hooks: FixtureEnvironmentHooks = {}) {
  const base = createModelInputEnvironment();
  const prepared: { environment: PreparedEnvironment; scenario: CasePlan }[] = [];
  const disposed: string[] = [], released: string[] = [];
  const environment: TaskEnvironment = { id: base.id, version: base.version,
    async prepare(scenario, context) {
      const independent = structuredClone(scenario);
      context.registerCleanup(() => { released.push(context.attemptId); });
      await hooks.prepare?.(independent, context);
      const result = await base.prepare(independent, context);
      prepared.push({ environment: structuredClone(result), scenario: frozenCopy(independent) });
      return result;
    },
    collectEvidence: hooks.collect ?? ((...args) => base.collectEvidence(...args)),
    async dispose(value, reason, context) {
      disposed.push(context.attemptId);
      if (hooks.dispose) return hooks.dispose(value, reason, context);
      return base.dispose(value, reason, context);
    }
  };
  return { environment, prepared, disposed, released, base };
}
