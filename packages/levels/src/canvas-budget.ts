import { CANVAS_CURRENT_BUDGET, CANVAS_LEGACY_BUDGET, canvasOutputBudget } from '@agent-learning/contracts';
import type { CanvasBudgetPolicy, LimitSpec } from '@agent-learning/contracts';
import { canvasExplorationLimits } from '../../authoring/src';
import { stableJson } from '../../capabilities/src/schema';
import { publishedPackages } from './index';

export function canvasBudgetLimits(levelId: string, maxModelCalls = 4, policy?: CanvasBudgetPolicy): LimitSpec {
  const manifest = publishedPackages.find(p => p.level.id === levelId)?.level;
  if (!manifest) throw new Error('Unknown canvas budget scope');
  return { ...canvasExplorationLimits(manifest.challenge.limits, maxModelCalls), maxOutputTokens: canvasOutputBudget(levelId, policy) };
}
/** This matches EVERY limit. A historical snapshot must already be authenticated by its store. */
export function canvasPolicyForLimits(levelId: string, limits: LimitSpec): CanvasBudgetPolicy {
  for (const policy of [CANVAS_LEGACY_BUDGET, CANVAS_CURRENT_BUDGET]) {
    if (stableJson(canvasBudgetLimits(levelId, limits.maxModelCalls, policy)) === stableJson(limits)) return policy;
  }
  throw new Error('Unsupported historical canvas budget');
}
