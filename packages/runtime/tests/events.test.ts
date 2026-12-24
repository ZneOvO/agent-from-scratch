import { expect, it, vi } from 'vitest';
import { DisplayEventSchema, RunEventSchema } from '@agent-learning/contracts';
import { createRuntimeService, EventJournal } from '../src';
import { dependencies, node, prepared, result } from './fixtures';

it('keeps monotonic unique identities, an exact retention gap, and afterSeq semantics', () => {
  const journal = new EventJournal('run-events', value => value, { maxBytes: 1000 });
  const ids = new Set<string>();
  for (let index = 0; index < 20; index++) ids.add(journal.append({ type: 'run.status', payload: { status: 'running' } }).eventId);
  expect(ids.size).toBe(20);
  expect(journal.retainedBytes).toBeLessThanOrEqual(1000);
  const observed = journal.read(0);
  expect(observed.gap).toMatchObject({ fromSeq: 1, toSeq: observed.events[0]!.seq - 1, reason: 'retention' });
  expect(observed.events.at(-1)!.seq).toBe(20);
  expect(observed.nextSeq).toBe(20);
  expect(journal.read(20)).toEqual({ events: [], gap: null, nextSeq: 20 });
  expect(journal.read(22).nextSeq).toBe(22);
  expect(() => journal.read(-1)).toThrow();
});

it('retains unknown display events and stores full large payloads under separate redacted content refs', () => {
  const journal = new EventJournal('run-large', value => JSON.parse(JSON.stringify(value).replaceAll('sensitive-value', '[redacted]')), { maxBytes: 2000, largeContentBytes: 100 });
  const event = journal.append({ schemaVersion: '99.0.0', type: 'future.presentation', payload: { content: 'sensitive-value'.repeat(200) } });
  expect(DisplayEventSchema.safeParse(event).success).toBe(true);
  expect(event.schemaVersion).toBe('99.0.0');
  const payload = event.payload;
  if (!payload || Array.isArray(payload) || typeof payload !== 'object') throw new Error('missing content ref');
  const ref = payload['contentRef'];
  if (!ref || Array.isArray(ref) || typeof ref !== 'object' || typeof ref['contentId'] !== 'string') throw new Error('missing content ID');
  const content = journal.getContent(ref['contentId'])!;
  expect(content.value).toEqual({ content: '[redacted]'.repeat(200) });
  expect(JSON.stringify(journal.read(0))).not.toContain('sensitive-value');
  expect(content.ref.byteLength).toBe(Buffer.byteLength(JSON.stringify(content.value)));
});

it('一步做完的记录太大：只把放不下的那几样换成引用，出口和小的数留着，还认得出是“一步做完”', () => {
  const journal = new EventJournal('run-big-step', value => JSON.parse(JSON.stringify(value).replaceAll('sensitive-value', '[redacted]')), { largeContentBytes: 1000 });
  const messages = ['sensitive-value'.repeat(200)], event = journal.append({ type: 'node.completed', nodeId: 'session-load', activationId: 'a1', payload: { exit: 'next', outputs: { count: 2, note: '短的', messages } } });
  const parsed = RunEventSchema.parse(event); if (parsed.type !== 'node.completed') throw new Error('type');
  expect(parsed.payload).toMatchObject({ exit: 'next', outputs: { count: 2, note: '短的', messages: { contentRef: { mediaType: 'application/json' } } } });
  const ref = parsed.payload.outputs.messages as { contentRef: { contentId: string } };
  expect(journal.getContent(ref.contentRef.contentId)!.value).toEqual(['[redacted]'.repeat(200)]); expect(JSON.stringify(event)).not.toContain('sensitive-value');
  // 每样都不大、加起来放不下：从最大的换起，换到放得下为止。
  const many = journal.append({ type: 'node.completed', nodeId: 'compose', activationId: 'a2', payload: { exit: 'next', outputs: { a: 'a'.repeat(700), b: 'b'.repeat(500) } } });
  expect(many.payload).toMatchObject({ exit: 'next', outputs: { a: { contentRef: {} }, b: 'b'.repeat(500) } });
});

it('fails closed when redaction throws or leaves forbidden fields', () => {
  const throwing = new EventJournal('run-throws', () => { throw new Error('secret-in-error'); });
  const badShape = new EventJournal('run-bad', () => ({ secret: 'must-not-store' }));
  throwing.append({ type: 'unknown', payload: 'private-content' });
  badShape.append({ type: 'unknown', payload: 'private-content' });
  for (const journal of [throwing, badShape]) {
    expect(JSON.stringify(journal.read(0))).not.toMatch(/private-content|must-not-store|secret-in-error/);
    expect(journal.read(0).events[0]!.payload).toBe('[redacted: invalid or unavailable redactor output]');
  }
});

it('expires terminal run reports, event windows and content together without replay', async () => {
  vi.useFakeTimers();
  try {
    const runtime = createRuntimeService({ terminalRetentionMs: 100, eventBufferBytes: 1500, largeContentBytes: 50 });
    const execute = vi.fn(() => result('large-output'.repeat(100)));
    const started = runtime.start(prepared([node('once')]), dependencies({ once: execute }));
    if (!started.ok) throw new Error('start failed');
    const id = started.value.runId;
    await runtime.wait(id);
    const events = runtime.observe(id, 0)!;
    expect(events.gap).not.toBeNull();
    expect(events.events.at(-1)?.type).toBe('run.completed');
    await vi.advanceTimersByTimeAsync(101);
    expect(runtime.getReport(id)).toBeUndefined();
    expect(runtime.observe(id, events.nextSeq)).toBeUndefined();
    expect(runtime.cancel(id)).toBeUndefined();
    await expect(runtime.wait(id)).rejects.toMatchObject({ diagnostic: { code: 'RUN_EXPIRED' } });
    expect(execute).toHaveBeenCalledTimes(1);
  } finally { vi.useRealTimers(); }
});
