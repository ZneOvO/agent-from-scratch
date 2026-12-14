import { describe, expect, expectTypeOf, it } from 'vitest';
import { ContentResponseSchema } from '../src/index';
import type { ApiClient, ContentResponse } from '../src/index';
import { fixtureContentResponse, invalidFixtures } from '../fixtures/index';

describe('large-content API contract', () => {
  it('preserves run ownership context, content reference and actual JSON over the wire', () => {
    const restored = ContentResponseSchema.parse(JSON.parse(JSON.stringify(fixtureContentResponse)));
    expect(restored).toEqual(fixtureContentResponse);
    expect(restored.contentRef.byteLength).toBe(new TextEncoder().encode(JSON.stringify(restored.content)).byteLength);
    expectTypeOf<ApiClient['getContent']>().parameters.toEqualTypeOf<[runId: string, contentId: string]>();
    expectTypeOf<ApiClient['getContent']>().returns.toEqualTypeOf<Promise<ContentResponse>>();
  });

  it('requires the run context and current protocol version', () => {
    const { runId: _runId, ...withoutRun } = fixtureContentResponse;
    expect(ContentResponseSchema.safeParse(withoutRun).success).toBe(false);
    expect(ContentResponseSchema.safeParse({ ...fixtureContentResponse, protocolVersion: '99.0.0' }).success).toBe(false);
  });

  it('rejects sensitive content with its field path instead of exposing it through the content route', () => {
    const parsed = ContentResponseSchema.safeParse(invalidFixtures.content);
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues).toContainEqual(expect.objectContaining({
      path: ['content', 'secret'], message: expect.stringContaining('SENSITIVE_FIELD')
    }));
  });
});
