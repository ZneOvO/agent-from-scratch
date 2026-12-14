import { expect, it } from 'vitest';
import { API_ROUTES, CompileRequestSchema, SessionCompilationRequestSchema, SessionCompilationResponseSchema, sessionControlLimits } from '../src';
import { fixtureCompileRequest, fixtureCompileResponse } from '../fixtures';

it('keeps plain compile compatible and exposes a read-only session compile without Run identity', () => {
  expect(CompileRequestSchema.safeParse(fixtureCompileRequest).success).toBe(true);
  const request = { schemaVersion: '1.0.0', workspaceId: 'workspace', levelId: 'session-control', levelVersion: '1.0.0', solution: fixtureCompileRequest.solution, bindingRefs: [{ bindingId: 'model-main', generation: 1 }], maxModelCalls: 6, topic: 'arithmetic', currentInput: '准备资料' };
  expect(SessionCompilationRequestSchema.safeParse(request).success).toBe(true);
  expect(SessionCompilationRequestSchema.safeParse({ ...request, runId: 'run' }).success).toBe(false);
  expect(SessionCompilationRequestSchema.safeParse({ ...request, maxModelCalls: 9 }).success).toBe(false);
  expect(SessionCompilationRequestSchema.safeParse({ ...request, bindingRefs: [{ bindingId: 'model-main', generation: -1 }] }).success).toBe(false);
  expect(API_ROUTES.compileSession).toBe('/session-compile');
});

it('requires nullable failed compilation and exact successful configuration projections', () => {
  const failure = { schemaVersion: '1.0.0', result: { ok: false, diagnostics: [] }, configurationFingerprint: null, configuration: null };
  expect(SessionCompilationResponseSchema.safeParse(failure).success).toBe(true);
  expect(SessionCompilationResponseSchema.safeParse({ ...failure, configurationFingerprint: 'a'.repeat(64) }).success).toBe(false);
  const result = fixtureCompileResponse.result;
  if (!result.ok) throw Error('Expected successful contract fixture');
  const success = { schemaVersion: '1.0.0', result, configurationFingerprint: 'a'.repeat(64), configuration: { schemaVersion: '1.0.0', levelId: 'session-control', levelVersion: '1.0.0', solution: result.solution, program: result.program, limits: sessionControlLimits() } };
  expect(SessionCompilationResponseSchema.safeParse(success).success).toBe(true);
  expect(SessionCompilationResponseSchema.safeParse({ ...success, configuration: null }).success).toBe(false);
  const changed = structuredClone(success); changed.configuration.program = structuredClone(changed.configuration.program); changed.configuration.program.sourceMap.entries = [];
  expect(SessionCompilationResponseSchema.safeParse(changed).success).toBe(false);
});
