import { describe, expect, it, vi } from 'vitest';
import { measureContextCodePoints, toolLoopLimits } from '@agent-learning/contracts';
import { timedSignal } from '../src/call';
import { IntegrationFault } from '../src/errors';
import { binding, harness, modelRequest, sse, textChunk, toolBinding, toolInvocation, wire } from './fixtures';

describe('versioned adapter boundaries', () => {
  it.each([false, true])('classifies the actual adapter timeout for publicBoundary=%s', async enabled => {
    vi.useFakeTimers();
    const timing = timedSignal(new AbortController().signal, 10, undefined, enabled);
    try {
      await vi.advanceTimersByTimeAsync(10);
      expect(timing.signal.aborted).toBe(true);
      expect((timing.signal.reason as IntegrationFault).diagnostic.source).toBe(enabled ? 'limit' : 'network');
    } finally { timing.close(); vi.useRealTimers(); }
  });
  it('uses the same wire projection at the adapter and rejects oversized arguments before dispatch', async () => {
    const fixture = harness(() => wire(sse(textChunk('done', 'stop'), '[DONE]')));
    const request = { ...modelRequest, messages: [{ role: 'assistant' as const, messageId: 'internal', content: null, tool_calls: [{ id: 'a', type: 'function' as const, function: { name: 'read_webpage', arguments: '🌏'.repeat(200) } }] }, { role: 'tool' as const, tool_call_id: 'a', content: '完整正文' }] };
    const count = measureContextCodePoints(request.messages, 'wireMessages');
    const context = { ...fixture.context, contextMeasurement: 'wireMessages' as const, limits: { ...fixture.context.limits, maxContextCodePoints: count - 1 } };
    await expect(fixture.model.callModel(binding, request, context)).rejects.toMatchObject({ diagnostic: { source: 'limit', code: 'MODEL_REQUEST_LIMIT' } });
    expect(fixture.dispatch).not.toHaveBeenCalled();
    await fixture.model.callModel(binding, request, { ...context, limits: { ...context.limits, maxContextCodePoints: count } });
    const body = JSON.parse(fixture.dispatch.mock.calls[0]![0].body!);
    expect(body.messages).toEqual(request.messages.map(({ messageId: _messageId, ...message }) => message));
    fixture.vault.disposeSession('session-1');
  });
  it('retains a null assistant content for a complete tool-only response in the new profile', async () => {
    const fixture = harness(() => wire(sse({ choices: [{ index: 0, delta: { content: null, tool_calls: [{ index: 0, id: 'a', type: 'function', function: { name: 'read_webpage', arguments: '{}' } }] }, finish_reason: 'tool_calls' }] }, '[DONE]')));
    expect((await fixture.model.callModel(binding, modelRequest, { ...fixture.context, contextMeasurement: 'wireMessages' })).message.content).toBeNull();
    fixture.vault.disposeSession('session-1');
  });
  it('accepts exactly the frozen public wire limit and rejects one extra code point without another dispatch', async () => {
    const fixture = harness(() => wire(sse(textChunk('done', 'stop'), '[DONE]')));
    const limits = toolLoopLimits();
    const messages = [{ role: 'tool' as const, tool_call_id: 'saved-page', content: '' }];
    const structure = measureContextCodePoints(messages, 'wireMessages');
    messages[0]!.content = '🌏'.repeat(limits.maxContextCodePoints - structure);
    const request = { ...modelRequest, messages };
    const context = { ...fixture.context, contextMeasurement: 'wireMessages' as const, limits };
    await fixture.model.callModel(binding, request, context);
    expect(fixture.dispatch).toHaveBeenCalledTimes(1);
    messages[0]!.content += '🌏';
    await expect(fixture.model.callModel(binding, request, context)).rejects.toMatchObject({ diagnostic: { source: 'limit', code: 'MODEL_REQUEST_LIMIT' } });
    expect(fixture.dispatch).toHaveBeenCalledTimes(1);
    fixture.vault.disposeSession('session-1');
  });
  it.each(['content', 'wireMessages'] as const)('propagates the real model and webpage adapter timeout for %s', async strategy => {
    const fixture = harness(input => new Promise((_resolve, reject) => input.signal.addEventListener('abort', () => reject(input.signal.reason), { once: true })));
    const context = { ...fixture.context, contextMeasurement: strategy, limits: { ...fixture.context.limits, modelTimeoutMs: 10, toolTimeoutMs: 10 } };
    const source = strategy === 'wireMessages' ? 'limit' : 'network';
    await expect(fixture.model.callModel(binding, modelRequest, context)).rejects.toMatchObject({ diagnostic: { source, code: 'EXTERNAL_TIMEOUT' } });
    const result = await fixture.tools.invokeTool(toolBinding, toolInvocation(), context);
    expect(result).toMatchObject({ status: 'error', error: { source, code: 'EXTERNAL_TIMEOUT' } });
    expect(fixture.records.every(record => record.status === 'sent' || record.error?.source === source)).toBe(true);
    fixture.vault.disposeSession('session-1');
  });
});
