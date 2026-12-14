import { describe, expect, it } from 'vitest';
import { CancelSessionStartRequestSchema, CancelSessionStartResponseSchema } from '../src';
import { API_ROUTES, BuildRulesSchema, EvaluationRuleSchema, SaveCheckpointSchema, SessionInputTextSchema, SessionMessageGroupSchema, StartSessionRunRequestSchema, SessionAdjustableModelCallsSchema, WORKSPACE_ID_HEADER, WorkspaceIdentityHeaderSchema, sessionControlLimits, toolLoopLimits } from '../src';
const identity = { workspaceId: 'workspace', agentSessionId: 'a', runId: 'run', runChainId: 'chain', runLeaseFence: 1, configurationFingerprint: 'a'.repeat(64) };
const assistant = { role: 'assistant', content: null, tool_calls: ['one', 'two'].map(id => ({ id, type: 'function', function: { name: 'read_webpage', arguments: '{}' } })) };
const group = { ...identity, messageGroupId: 'group', callId: 'model', kind: 'toolBatch', messages: [{ role: 'user', content: 'initial' }, assistant, { role: 'tool', tool_call_id: 'one', content: 'one' }, { role: 'tool', tool_call_id: 'two', content: 'two' }], inputIds: ['initial'], sourceCallIds: ['tool-one', 'tool-two'], parentGroupIds: [], contentDigest: 'b'.repeat(64) };
describe('versioned session contracts preserve old families', () => {
  it('requires a target start command and a closed cancellation result', () => {
    expect(CancelSessionStartRequestSchema.safeParse({ schemaVersion: '1.0.0', workspaceId: 'w', agentSessionId: 's', commandId: 'cancel', startCommandId: 'start' }).success).toBe(true);
    expect(CancelSessionStartResponseSchema.safeParse({ schemaVersion: '1.0.0', commandId: 'cancel', state: null, settled: true }).success).toBe(true);
    expect(CancelSessionStartResponseSchema.safeParse({ schemaVersion: '1.0.0', commandId: 'cancel', state: null, settled: false }).success).toBe(false);
    expect(API_ROUTES.cancelSessionStart).toContain(':startCommandId/cancel');
  });
  it('publishes an optional legacy coordination header without relaxing old body schemas', () => {
    expect(WORKSPACE_ID_HEADER).toBe('x-agent-workspace-id');
    expect(WorkspaceIdentityHeaderSchema.safeParse('workspace-stable').success).toBe(true);
    expect(WorkspaceIdentityHeaderSchema.safeParse('workspace with spaces').success).toBe(false);
  });
  it('requires complete ordered tool batches and one user per new input', () => {
    expect(SessionMessageGroupSchema.safeParse(group).success).toBe(true);
    expect(SessionMessageGroupSchema.safeParse({ ...group, messages: group.messages.slice(0, -1) }).success).toBe(false);
    expect(SessionMessageGroupSchema.safeParse({ ...group, messages: [...group.messages.slice(0, 2), group.messages[3], group.messages[2]] }).success).toBe(false);
    expect(SessionMessageGroupSchema.safeParse({ ...group, inputIds: [] }).success).toBe(false);
  });
  it('rejects wrong checkpoint scope and keeps run fence separate from connection generation', () => {
    const checkpoint = { ...identity, checkpointId: 'checkpoint', expectedRevision: 0, nextRevision: 1, group, consumptions: [], digest: 'c'.repeat(64) };
    expect(SaveCheckpointSchema.safeParse(checkpoint).success).toBe(true);
    expect(SaveCheckpointSchema.safeParse({ ...checkpoint, agentSessionId: 'b' }).success).toBe(false);
    expect(StartSessionRunRequestSchema.safeParse({ purpose: 'teaching' }).success).toBe(false);
    expect(API_ROUTES.sessionCheckpoint).toContain('checkpoints/:checkpointId'); expect(API_ROUTES.stopSessionRun).toContain('/stop');
  });
  it('counts Unicode code points and retains level-four literal bounds and old 1/1,4/5 scores', () => {
    expect(SessionInputTextSchema.safeParse('🌏'.repeat(2000)).success).toBe(true); expect(SessionInputTextSchema.safeParse('🌏'.repeat(2001)).success).toBe(false);
    expect(sessionControlLimits().maxModelCalls).toBe(6); expect(sessionControlLimits(8).maxOutputTokens).toBe(8192); expect(() => sessionControlLimits(9)).toThrow();
    expect(toolLoopLimits().maxModelCalls).toBe(4); expect(() => toolLoopLimits(8)).toThrow();
    expect(SessionAdjustableModelCallsSchema.safeParse({ field: 'maxModelCalls', minimum: 2, maximum: 8, default: 6 }).success).toBe(true);
    expect(BuildRulesSchema.safeParse({ availableCapabilities: [], editableSlots: [], allowedBindingKinds: [], allowedTools: [], maxAgents: 1, limits: sessionControlLimits(), adjustableModelCalls: { field: 'maxModelCalls', minimum: 2, maximum: 8, default: 6 } }).success).toBe(true);
    expect(EvaluationRuleSchema.safeParse({ trials: 2, requiredSuccesses: 2 }).success).toBe(false);
  });
});
