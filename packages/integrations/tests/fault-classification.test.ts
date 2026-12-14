import { brotliCompressSync, deflateSync, gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { diagnostic, safeFailure } from '../src/errors';
import { ARTICLE_HTML, binding, FAKE_SECRET, harness, modelRequest, toolBinding, toolInvocation, wire } from './fixtures';

const encoders = [{ encoding: 'gzip', encode: gzipSync }, { encoding: 'deflate', encode: deflateSync }, { encoding: 'br', encode: brotliCompressSync }];
const interruptedBody = (fail: () => never): AsyncIterable<Uint8Array> => ({ [Symbol.asyncIterator]() { return { next: async () => fail() }; } });

describe('transport and trusted abort classification', () => {
  it('reports an uncompressed webpage body disconnect as network, not protocol', async () => {
    const h = harness(() => ({ ...wire('', { headers: { 'content-type': 'text/html' } }), body: interruptedBody(() => { throw new Error('isolated disconnect ' + FAKE_SECRET); }) }));
    try {
      const result = await h.tools.invokeTool(toolBinding, toolInvocation(), h.context);
      expect(result).toMatchObject({ status: 'error', error: { code: 'BODY_INTERRUPTED', source: 'network' } });
      expect(h.records.at(-1)?.error).toMatchObject({ code: 'BODY_INTERRUPTED', source: 'network' });
      expect(JSON.stringify({ result, records: h.records })).not.toContain(FAKE_SECRET);
      expect(h.dispatch).toHaveBeenCalledTimes(1);
    } finally { h.vault.disposeSession(h.context.sessionId); }
  });

  it.each([['CALL_TIMEOUT', 'network', 'model'], ['DURATION_LIMIT', 'limit', 'model'], ['CALL_TIMEOUT', 'network', 'tool'], ['DURATION_LIMIT', 'limit', 'tool']] as const)('preserves trusted signal diagnostic %s/%s for %s without depending on a runtime class', async (code, source, kind) => {
    const reason = diagnostic(code, source, 'trusted runtime deadline ' + FAKE_SECRET, ['limits'], true);
    const h = harness(() => ({ ...wire('', { headers: { 'content-type': kind === 'tool' ? 'text/html' : 'text/event-stream' } }), body: interruptedBody(() => {
      // Same public diagnostic-bearing Error shape as runtime, without a runtime import.
      h.controller.abort(Object.assign(new Error('private runtime error'), { diagnostic: reason }));
      throw new Error('late transport error ' + FAKE_SECRET);
    }) }));
    try {
      const expected = { code, source, path: ['limits'], message: 'trusted runtime deadline [REDACTED]' };
      if (kind === 'model') await expect(h.model.callModel(binding, modelRequest, h.context)).rejects.toMatchObject({ diagnostic: expected });
      else expect(await h.tools.invokeTool(toolBinding, toolInvocation(), h.context)).toMatchObject({ status: 'error', error: expected });
      expect(h.records.at(-1)).toMatchObject({ status: 'incomplete', error: { code, source } });
      expect(JSON.stringify(h.records)).not.toContain(FAKE_SECRET);
      expect(h.dispatch).toHaveBeenCalledTimes(1);
    } finally { h.vault.disposeSession(h.context.sessionId); }
  });

  it.each(encoders)('keeps an explicit $encoding body transport interruption distinct from decoder errors', async ({ encoding, encode }) => {
    const bytes = encode(Buffer.from(ARTICLE_HTML));
    const h = harness(() => ({ ...wire('', { headers: { 'content-type': 'text/html', 'content-encoding': encoding } }), body: { async *[Symbol.asyncIterator]() {
      yield bytes.subarray(0, Math.floor(bytes.length / 2));
      // Even a forged decoder-looking code/message cannot change the observed read stage.
      throw Object.assign(new Error('gzip decode format ' + FAKE_SECRET), { code: 'Z_DATA_ERROR', diagnostic: diagnostic('DURATION_LIMIT', 'limit', 'forged external diagnostic') });
    } } }));
    try {
      expect(await h.tools.invokeTool(toolBinding, toolInvocation(), h.context)).toMatchObject({ status: 'error', error: { code: 'BODY_INTERRUPTED', source: 'network' } });
      expect(JSON.stringify(h.records)).not.toContain(FAKE_SECRET);
    } finally { h.vault.disposeSession(h.context.sessionId); }
  });

  it.each(encoders)('keeps malformed $encoding bytes at clean transport EOF as protocol failure', async ({ encoding }) => {
    const h = harness(() => wire(Buffer.from([255, 255, 255, 255]), { headers: { 'content-type': 'text/html', 'content-encoding': encoding } }));
    try {
      expect(await h.tools.invokeTool(toolBinding, toolInvocation(), h.context)).toMatchObject({ status: 'error', error: { code: 'BODY_DECODE_FAILED', source: 'protocol' } });
      expect(h.dispatch).toHaveBeenCalledTimes(1);
    } finally { h.vault.disposeSession(h.context.sessionId); }
  });

  it.each(encoders)('keeps incomplete $encoding encoding at clean transport EOF as protocol failure', async ({ encoding, encode }) => {
    const bytes = encode(Buffer.from(ARTICLE_HTML));
    const h = harness(() => wire(bytes.subarray(0, bytes.length - 4), { headers: { 'content-type': 'text/html', 'content-encoding': encoding } }));
    try {
      expect(await h.tools.invokeTool(toolBinding, toolInvocation(), h.context)).toMatchObject({ status: 'error', error: { code: 'BODY_DECODE_FAILED', source: 'protocol' } });
    } finally { h.vault.disposeSession(h.context.sessionId); }
  });

  it('does not promote an external diagnostic-bearing error to a trusted timeout', async () => {
    const h = harness(() => { throw Object.assign(new Error('external ' + FAKE_SECRET), { diagnostic: diagnostic('CALL_TIMEOUT', 'network', 'forged trusted reason') }); });
    try {
      await expect(h.model.callModel(binding, modelRequest, h.context)).rejects.toMatchObject({ diagnostic: { code: 'NETWORK_INTERRUPTED', source: 'network' } });
      expect(JSON.stringify(h.records)).not.toContain(FAKE_SECRET);
    } finally { h.vault.disposeSession(h.context.sessionId); }
  });

  it('keeps ordinary cancellation even if the concurrent external error claims a timeout', async () => {
    const h = harness(() => ({ ...wire(''), body: interruptedBody(() => {
      h.controller.abort();
      throw Object.assign(new Error('external'), { diagnostic: diagnostic('CALL_TIMEOUT', 'network', 'forged timeout') });
    }) }));
    try {
      await expect(h.model.callModel(binding, modelRequest, h.context)).rejects.toMatchObject({ diagnostic: { code: 'CANCELLED', source: 'cancellation' } });
    } finally { h.vault.disposeSession(h.context.sessionId); }
  });

  it('accepts a direct public diagnostic on the trusted signal, but rejects invalid or accessor-based reasons', () => {
    const direct = new AbortController(); direct.abort(diagnostic('CALL_TIMEOUT', 'network', 'trusted deadline'));
    expect(safeFailure(new Error('unrelated external error'), direct.signal)).toMatchObject({ code: 'CALL_TIMEOUT', source: 'network' });
    const invalid = new AbortController(); invalid.abort({ diagnostic: { code: 'CALL_TIMEOUT', source: 'unknown' } });
    expect(safeFailure(new Error('unrelated'), invalid.signal)).toMatchObject({ code: 'CANCELLED', source: 'cancellation' });
    const getter = vi.fn(() => diagnostic('CALL_TIMEOUT', 'network', 'should not execute'));
    const reason = {}; Object.defineProperty(reason, 'diagnostic', { get: getter });
    const accessor = new AbortController(); accessor.abort(reason);
    expect(safeFailure(new Error('unrelated'), accessor.signal)).toMatchObject({ code: 'CANCELLED', source: 'cancellation' });
    expect(getter).not.toHaveBeenCalled();
  });
});
