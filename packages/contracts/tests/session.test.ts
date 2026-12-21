import { describe, expect, it } from 'vitest';
import { BuildRulesSchema, EvaluationRuleSchema, SaveCheckpointSchema, SessionInputTextSchema, SessionMessageGroupSchema, SESSION_CURRENT_BUDGET, SessionAdjustableModelCallsSchema, sessionControlLimits, sessionPolicyForLimits, toolLoopLimits } from '../src';
const identity = { workspaceId: 'workspace', agentSessionId: 'a', runId: 'run', runChainId: 'chain', runLeaseFence: 1, configurationFingerprint: 'a'.repeat(64) };
const assistant = { role: 'assistant', content: null, tool_calls: ['one', 'two'].map(id => ({ id, type: 'function', function: { name: 'read_webpage', arguments: '{}' } })) };
const group = { ...identity, messageGroupId: 'group', callId: 'model', kind: 'toolBatch', messages: [{ role: 'user', content: 'initial' }, assistant, { role: 'tool', tool_call_id: 'one', content: 'one' }, { role: 'tool', tool_call_id: 'two', content: 'two' }], inputIds: ['initial'], sourceCallIds: ['tool-one', 'tool-two'], parentGroupIds: [], contentDigest: 'b'.repeat(64) };
describe('versioned session contracts preserve old families', () => {
  it('requires complete ordered tool batches and one user per new input', () => {
    expect(SessionMessageGroupSchema.safeParse(group).success).toBe(true);
    expect(SessionMessageGroupSchema.safeParse({ ...group, messages: group.messages.slice(0, -1) }).success).toBe(false);
    expect(SessionMessageGroupSchema.safeParse({ ...group, messages: [...group.messages.slice(0, 2), group.messages[3], group.messages[2]] }).success).toBe(false);
    expect(SessionMessageGroupSchema.safeParse({ ...group, inputIds: [] }).success).toBe(false);
  });
  it('rejects wrong checkpoint scope', () => {
    const checkpoint = { ...identity, checkpointId: 'checkpoint', expectedRevision: 0, nextRevision: 1, group, consumptions: [], digest: 'c'.repeat(64) };
    expect(SaveCheckpointSchema.safeParse(checkpoint).success).toBe(true);
    expect(SaveCheckpointSchema.safeParse({ ...checkpoint, agentSessionId: 'b' }).success).toBe(false);
  });
  it('counts Unicode code points, retains level-four bounds and accepts any N-of-M rule', () => {
    expect(SessionInputTextSchema.safeParse('🌏'.repeat(2000)).success).toBe(true); expect(SessionInputTextSchema.safeParse('🌏'.repeat(2001)).success).toBe(false);
    expect(sessionControlLimits().maxModelCalls).toBe(6); expect(sessionControlLimits(8).maxOutputTokens).toBe(131072); expect(() => sessionControlLimits(9)).toThrow();
    // 一关可以自己定叫模型的范围和工具次数；别的上限不变，认预算方案时不比这两项。
    const own = sessionControlLimits(20, undefined, { maxModelCalls: 30, maxToolCalls: 16 }); expect(own).toMatchObject({ maxModelCalls: 20, maxToolCalls: 16 }); expect({ ...own, maxModelCalls: 6, maxToolCalls: 4 }).toEqual(sessionControlLimits());
    expect(() => sessionControlLimits(31, undefined, { maxModelCalls: 30 })).toThrow('from 2 through 30'); expect(sessionPolicyForLimits(own)).toBe(SESSION_CURRENT_BUDGET); expect(() => sessionPolicyForLimits({ ...own, maxSteps: 12 })).toThrow('Unsupported historical session budget');
    expect(toolLoopLimits().maxModelCalls).toBe(4); expect(() => toolLoopLimits(8)).toThrow();
    expect(SessionAdjustableModelCallsSchema.safeParse({ field: 'maxModelCalls', minimum: 2, maximum: 8, default: 6 }).success).toBe(true);
    expect(BuildRulesSchema.safeParse({ availableCapabilities: [], editableSlots: [], allowedBindingKinds: [], allowedTools: [], maxAgents: 1, limits: sessionControlLimits(), adjustableModelCalls: { field: 'maxModelCalls', minimum: 2, maximum: 8, default: 6 } }).success).toBe(true);
    for (const [trials, requiredSuccesses] of [[1, 1], [5, 4], [3, 2]]) expect(EvaluationRuleSchema.safeParse({ trials, requiredSuccesses }).success).toBe(true);
    for (const [trials, requiredSuccesses] of [[2, 3], [3, 0], [0, 0], [11, 1]]) expect(EvaluationRuleSchema.safeParse({ trials, requiredSuccesses }).success).toBe(false);
    expect(SessionAdjustableModelCallsSchema.safeParse({ field: 'maxModelCalls', minimum: 4, maximum: 16, default: 12 }).success).toBe(true); expect(SessionAdjustableModelCallsSchema.safeParse({ field: 'maxModelCalls', minimum: 4, maximum: 16, default: 2 }).success).toBe(false);
  });
});
