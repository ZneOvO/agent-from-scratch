import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { SessionArchive, SessionSubmissionResponse, SubmitSessionWorksRequest } from '@agent-learning/contracts';
import { HttpSessionApiClient } from '../src/api/session-client';
import { WorkspaceHttpIdentity } from '../src/api/workspace-identity';
import { bundleFor, consumptionFor, makeConnection, makeInput, makeSession, submissionFor } from './session-protocol-fixture';

let submission: SessionSubmissionResponse;
beforeAll(async () => {
  const archive = async (topic: 'arithmetic' | 'conditionals'): Promise<SessionArchive> => {
    const session = { ...makeSession(topic), topic }, connection = makeConnection(session);
    const consumption = await consumptionFor(connection, makeInput(session)), bundle = await bundleFor(connection, consumption);
    return { schemaVersion: '1.0.0', session, history: { workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, revision: 1, groups: [bundle.checkpoint.group], messages: bundle.checkpoint.group.messages, unverifiableGroupIds: [] }, inputs: consumption.inputs, consumptions: [consumption], evidence: bundle.evidence, reports: [] };
  };
  // Existing schema-valid test-origin material, including the original evidence envelopes.
  submission = submissionFor(await archive('arithmetic'), await archive('conditionals'));
});
beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
function delivery(api: HttpSessionApiClient, operation: 'submit' | 'read') {
  const request: SubmitSessionWorksRequest = { schemaVersion: '1.0.0', commandId: 'same-delivery', workspaceId: submission.snapshot.workspaceId, configurationFingerprint: submission.snapshot.configurationFingerprint, arithmetic: submission.snapshot.arithmetic, conditionals: submission.snapshot.conditionals };
  return operation === 'submit' ? api.submitWorks(request) : api.submission(request.workspaceId, submission.snapshot.submissionId);
}
function observed<T>(request: Promise<T>) {
  let settled = false;
  const result = request.then(value => { settled = true; return { value, error: null }; }, error => { settled = true; return { value: null, error }; });
  return { result, settled: () => settled };
}

it.each(['submit', 'read'] as const)('heavy %s accepts a valid response after 15s without replay or material changes', async operation => {
  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++; await new Promise(resolve => setTimeout(resolve, 10_000));
    return new Response(new ReadableStream({ start(controller) { setTimeout(() => { controller.enqueue(new TextEncoder().encode(JSON.stringify(submission))); controller.close(); }, 10_000); } }));
  };
  const api = new HttpSessionApiClient(undefined, transport, new WorkspaceHttpIdentity());
  const pending = observed(delivery(api, operation));
  await vi.advanceTimersByTimeAsync(15_001); expect(pending.settled()).toBe(false);
  await vi.advanceTimersByTimeAsync(4_999);
  expect(await pending.result).toEqual({ value: submission, error: null }); expect(calls).toBe(1); expect(vi.getTimerCount()).toBe(0);
});

it.each(['status', 'archive'] as const)('ordinary %s still stops a hanging response at 15s', async operation => {
  let signal: AbortSignal | null | undefined;
  const transport: typeof fetch = async (_url, init) => { signal = init?.signal; return new Promise(() => undefined); };
  const api = new HttpSessionApiClient(undefined, transport, new WorkspaceHttpIdentity());
  const pending = observed<unknown>(operation === 'status' ? api.workspaceStatus('workspace-a') : api.read('workspace-a', 'arithmetic'));
  await vi.advanceTimersByTimeAsync(14_999); expect(pending.settled()).toBe(false);
  await vi.advanceTimersByTimeAsync(1); expect((await pending.result).error).toMatchObject({ message: expect.stringContaining('SESSION_REQUEST_TIMEOUT') }); expect(signal?.aborted).toBe(true);
});

it.each(['submit', 'read'] as const)('heavy %s still aborts a permanently hanging body at 60s', async operation => {
  let calls = 0, signal: AbortSignal | null | undefined;
  const transport: typeof fetch = async (_url, init) => { calls++; signal = init?.signal; return new Response(new ReadableStream({ start() { /* deliberately never completes */ } })); };
  const api = new HttpSessionApiClient(undefined, transport, new WorkspaceHttpIdentity());
  const pending = observed(delivery(api, operation));
  await vi.advanceTimersByTimeAsync(59_999); expect(pending.settled()).toBe(false);
  await vi.advanceTimersByTimeAsync(1); expect((await pending.result).error).toMatchObject({ message: expect.stringContaining('SESSION_REQUEST_TIMEOUT') }); expect(signal?.aborted).toBe(true); expect(calls).toBe(1);
});

it.each(['submit', 'read'] as const)('explicit numeric deadline also overrides heavy %s', async operation => {
  const transport: typeof fetch = async () => new Promise(() => undefined);
  const api = new HttpSessionApiClient(undefined, transport, new WorkspaceHttpIdentity(), 25);
  const pending = observed(delivery(api, operation));
  await vi.advanceTimersByTimeAsync(24); expect(pending.settled()).toBe(false);
  await vi.advanceTimersByTimeAsync(1); expect((await pending.result).error).toMatchObject({ message: expect.stringContaining('SESSION_REQUEST_TIMEOUT') });
});
