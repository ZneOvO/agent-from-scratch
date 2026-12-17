import { describe, expect, it } from 'vitest';
import { CANVAS_CURRENT_BUDGET, CANVAS_LEGACY_BUDGET } from '@agent-learning/contracts';
import { canvasBudgetLimits, canvasPolicyForLimits } from '../src';

describe('scoped output budget whitelist', () => {
  it('changes only output tokens, retains all other dimensions and rejects widened historic limits', () => {
    for (const levelId of ['connect-model','compose-messages','call-tools','build-loop']) {
      for (const calls of [2,4,6]) {
        const legacy = canvasBudgetLimits(levelId,calls,CANVAS_LEGACY_BUDGET), current = canvasBudgetLimits(levelId,calls,CANVAS_CURRENT_BUDGET);
        expect(current).toEqual({...legacy,maxOutputTokens:131072});
        expect(canvasPolicyForLimits(levelId,legacy)).toBe(CANVAS_LEGACY_BUDGET);
        expect(canvasPolicyForLimits(levelId,current)).toBe(CANVAS_CURRENT_BUDGET);
        for (const field of ['maxDurationMs','maxContextCodePoints','modelTimeoutMs','maxToolCalls'] as const) expect(()=>canvasPolicyForLimits(levelId,{...legacy,[field]:legacy[field]+1})).toThrow();
      }
    }
    expect(()=>canvasBudgetLimits('connect-model',7,CANVAS_CURRENT_BUDGET)).toThrow();
  });
});
