import { describe, expect, it } from 'vitest';
import { AdjustableModelCallsSchema, BuildRulesSchema, ExecutionProfileSchema, INITIAL_LEVEL_LIMITS, canvasOutputBudget, CANVAS_CURRENT_BUDGET, measureContextCodePoints, PreparedRunSchema, serializeWireMessages, TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, toolFailureDisposition, toolLoopLimits, toWireMessages, type Message } from '../src';
import { fixturePreparedRun } from '../fixtures';

describe('tool loop shared wire and public contracts', () => {
  it('counts precisely the wire array, including arguments, correlation and Unicode structure, excluding messageId', () => {
    const messages: Message[] = [{ messageId: 'internal-id', role: 'user', content: '你好🌏' }, { role: 'assistant', content: null, tool_calls: [{ id: 'read-1', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"🌏"}' } }] }, { messageId: 'private', role: 'tool', content: '正文', tool_call_id: 'read-1' }];
    const wire = JSON.stringify([{ role: 'user', content: '你好🌏' }, { role: 'assistant', content: null, tool_calls: [{ id: 'read-1', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"🌏"}' } }] }, { role: 'tool', content: '正文', tool_call_id: 'read-1' }]);
    expect(serializeWireMessages(messages)).toBe(wire);
    expect(measureContextCodePoints(messages, 'wireMessages')).toBe([...wire].length);
    expect(measureContextCodePoints(messages)).toBe(5);
    expect(toWireMessages(messages)).not.toBe(messages);
    expect(messages[0]!.messageId).toBe('internal-id');
  });
  it('accepts only the fixed public adjustable field/range/default and leaves legacy values intact', () => {
    expect(AdjustableModelCallsSchema.parse(TOOL_LOOP_ADJUSTABLE_MODEL_CALLS)).toEqual(TOOL_LOOP_ADJUSTABLE_MODEL_CALLS);
    for (const declaration of [{ ...TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, minimum: 1 }, { ...TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, maximum: 7 }, { ...TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, default: 4.5 }, { ...TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, field: 'toolTimeoutMs' }, { ...TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, maxToolCalls: 9 }]) expect(AdjustableModelCallsSchema.safeParse(declaration).success).toBe(false);
    expect(PreparedRunSchema.parse(fixturePreparedRun).contextMeasurement).toBeUndefined();
    expect(PreparedRunSchema.safeParse({ ...fixturePreparedRun, contextMeasurement: 'characters' }).success).toBe(false);
    expect(BuildRulesSchema.shape.adjustableModelCalls.safeParse(TOOL_LOOP_ADJUSTABLE_MODEL_CALLS).success).toBe(true);
    expect(ExecutionProfileSchema.shape.contextMeasurement.safeParse('wireMessages').success).toBe(true);
    expect(INITIAL_LEVEL_LIMITS['call-tools'].maxContextCodePoints).toBe(24_000);
    for (const value of [1, 7, 4.5]) expect(() => toolLoopLimits(value)).toThrow(RangeError);
    for (const value of [2, 4, 6]) expect(toolLoopLimits(value)).toMatchObject({ maxModelCalls: value, maxContextCodePoints: 197_632, maxOutputTokens: 32_768, maxToolCalls: 4 });
    expect(canvasOutputBudget('build-loop')).toBe(2_048);
    expect(canvasOutputBudget('build-loop', CANVAS_CURRENT_BUDGET)).toBe(32_768);
    expect(() => toolLoopLimits(0)).toThrow(RangeError);
  });
  it('does not confuse an associated tool error with authority to recover', () => {
    const diagnostic = { code: 'WEBPAGE_EMPTY', source: 'environment' as const, message: 'empty', path: [], severity: 'error' as const, retryable: false };
    expect(toolFailureDisposition(diagnostic)).toBe('recoverable');
    expect(toolFailureDisposition({ ...diagnostic, source: 'protocol' })).toBe('interrupted');
    expect(toolFailureDisposition({ ...diagnostic, code: 'UNKNOWN_ENVIRONMENT_FAILURE' })).toBe('interrupted');
    expect(toolFailureDisposition({ ...diagnostic, source: 'limit' })).toBe('limit');
    expect(toolFailureDisposition({ ...diagnostic, source: 'cancellation' })).toBe('cancelled');
  });
});
