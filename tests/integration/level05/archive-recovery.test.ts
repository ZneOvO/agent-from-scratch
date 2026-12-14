import { request as httpRequest } from 'node:http';
import { expect, it } from 'vitest';
import { CompleteSessionArchiveUploadRequestSchema, SESSION_CONTROL_CAPACITY, SessionArchiveSchema } from '@agent-learning/contracts';
import { HttpSessionApiClient } from '../../../apps/web/src/api/session-client';
import { WorkspaceHttpIdentity } from '../../../apps/web/src/api/workspace-identity';
import { restoreSessionArchive } from '../../../apps/web/src/workspace/session-recovery';
import { SecretGuard } from '../../../apps/web/src/workspace/privacy';
import { bundleFor, consumptionFor, makeConnection, makeInput, makeSession } from '../../../apps/web/tests/session-protocol-fixture';
import { submissionApplicationFixture } from '../../fixtures/level05/submission-application';

it.each([false, true])('restores through the real HTTP routes with the correct payload (chunked=%s)', async chunked => {
  const f = await submissionApplicationFixture();
  try {
    const session = makeSession('archive-recovery', 'workspace'), connection = makeConnection(session);
    const consumption = await consumptionFor(connection, makeInput(session)), bundle = await bundleFor(connection, consumption);
    // Deliberately untrusted test evidence: restoration must retain the existing verification result.
    bundle.evidence[0]!.content.fullText = chunked ? '😀'.repeat(4_200_000) : 'small archive 原文🙂';
    const archive = SessionArchiveSchema.parse({ schemaVersion: '1.0.0', session: { ...session, revision: 1 }, history: { workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, revision: 1, groups: [bundle.checkpoint.group], messages: bundle.checkpoint.group.messages, unverifiableGroupIds: [] }, inputs: consumption.inputs, consumptions: [consumption], evidence: bundle.evidence, reports: [] });
    expect(new TextEncoder().encode(JSON.stringify(archive)).byteLength > SESSION_CONTROL_CAPACITY.maxApiBodyBytes).toBe(chunked);
    const origin = await f.app.listen({ host: '127.0.0.1', port: 0 });
    const identity = new WorkspaceHttpIdentity(); identity.set('workspace');
    const requests: { path: string; body: Record<string, unknown>; status: number }[] = [];
    const transport: typeof fetch = async (url, init) => {
      const response = await new Promise<Response>((resolve, reject) => {
        const request = httpRequest(origin + String(url), { method: init?.method, headers: { ...f.headers, ...Object.fromEntries(new Headers(init?.headers).entries()) } }, response => {
          const chunks: Buffer[] = [];
          response.on('data', chunk => chunks.push(Buffer.from(chunk)));
          response.on('end', () => resolve(new Response(Buffer.concat(chunks).toString(), { status: response.statusCode ?? 500 })));
          response.on('error', reject);
        });
        request.on('error', reject);
        request.end(String(init?.body));
      });
      requests.push({ path: String(url), body: JSON.parse(String(init?.body)), status: response.status });
      return response;
    };
    const restored = await restoreSessionArchive(new HttpSessionApiClient(new SecretGuard(), transport, identity), archive);
    expect(requests.every(request => request.status === 200)).toBe(true);
    expect(restored.archive.evidence).toEqual(archive.evidence);
    expect(restored.verifiedEnvelopeIds).toEqual([]);
    expect(restored.unverifiableEnvelopeIds).toEqual(['envelope-run-a']);
    expect(f.requests).toHaveLength(0);
    expect(f.toolRequests).toHaveLength(0);
    if (chunked) {
      const begin = requests[0]!, complete = requests.at(-1)!;
      expect(begin.path).toMatch(/\/archive-uploads$/);
      expect(begin.body.schemaVersion).toBe('1.0.0');
      expect(requests.filter(request => request.path.includes('/chunks/')).length).toBeGreaterThan(16);
      expect(complete.path).toMatch(/\/archive-uploads\/[^/]+\/complete$/);
      expect(CompleteSessionArchiveUploadRequestSchema.safeParse(complete.body).success).toBe(true);
      expect(complete.body).toEqual({ workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, commandId: begin.body.commandId, uploadId: begin.body.uploadId });
    } else {
      expect(requests).toHaveLength(1);
      expect(requests[0]!.path).toMatch(/\/restore$/);
      expect(requests[0]!.body.schemaVersion).toBe('1.0.0');
      expect(requests[0]!.body.archive).toEqual(archive);
    }
  } finally { await f.cleanup(); }
});
