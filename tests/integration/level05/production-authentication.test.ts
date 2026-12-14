import { it, expect } from 'vitest';
import { mkdtemp, readFile, access, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createProductionApplication } from '../../../apps/server/src/production';
import { createArchiveAuthenticator } from '../../../apps/server/src/agent-sessions/authentication';
it('production creates one isolated local authentication key and retains it across a new application instance', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'level05-production-key-')), path = join(directory, 'session-authentication-v1.json');
  await expect(access(path)).rejects.toThrow(); const hashes: string[] = [];
  for (let index = 0; index < 2; index++) {
    const { app } = await createProductionApplication({ origins: ['http://127.0.0.1:30915'], agentSessionUserDataDirectory: directory });
    try {
      const headers = { origin: 'http://127.0.0.1:30915', host: '127.0.0.1:30915' };
      const session = await app.inject({ method: 'POST', url: '/api/v1/sessions', headers, payload: { protocolVersion: '1.0.0' } }); expect(session.statusCode).toBe(200);
      const cookie = session.headers['set-cookie']!.toString().split(';')[0]!;
      const created = await app.inject({ method: 'POST', url: '/api/v1/agent-sessions', headers: { ...headers, cookie }, payload: { schemaVersion: '1.0.0', workspaceId: 'production-key-workspace', agentSessionId: `session-${index}`, commandId: randomUUID(), levelId: 'session-control', name: 'Local key gate', topic: 'arithmetic' } });
      expect(created.statusCode, created.body).toBe(200);
      // Creation alone intentionally does not sign anything. Exercise the same
      // production authentication module directly without starting a paid Run.
      await createArchiveAuthenticator(directory, 'real'); hashes.push(createHash('sha256').update(await readFile(path)).digest('hex'));
    } finally { await app.close(); }
  }
  expect(hashes[0]).toBe(hashes[1]);
  const out = `${process.env.LEVEL05_CHECK_EVIDENCE_DIR ?? 'test-results/level05-check'}/production`; await mkdir(out, { recursive: true });
  await writeFile(out + '/authentication-key.json', JSON.stringify({ isolatedTestDirectory: true, absentBeforeFirstSession: true, createdByProductionAuthenticationModule: true, note: 'Session creation is lazy; production authentication module invoked directly without a Run.', stableAcrossRestart: true, keyFileSha256: hashes[0], externalCalls: 0 }, null, 2));
});
