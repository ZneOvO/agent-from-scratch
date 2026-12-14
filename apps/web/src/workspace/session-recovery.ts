import { SESSION_CONTROL_CAPACITY, SESSION_CONTROL_VERSION } from '@agent-learning/contracts';
import type { SessionApiClient, SessionArchive } from '@agent-learning/contracts';
import { sessionContentDigest } from '../../../../packages/authoring/src';

/** UTF-8 bounded chunks never cut a multi-byte character; the service verifies existing signatures. */
export async function restoreSessionArchive(api: SessionApiClient, archive: SessionArchive) {
  const digest = await sessionContentDigest(archive);
  // A timed-out upload is queried/retried with the same identity and bytes.
  const base = { schemaVersion: SESSION_CONTROL_VERSION, workspaceId: archive.session.workspaceId, agentSessionId: archive.session.agentSessionId, commandId: `restore-${digest}` } as const;
  const text = JSON.stringify(archive), bytes = new TextEncoder().encode(text);
  if (bytes.byteLength > SESSION_CONTROL_CAPACITY.maxArchiveBytes) throw new Error('SESSION_ARCHIVE_LIMIT');
  if (bytes.byteLength < SESSION_CONTROL_CAPACITY.maxApiBodyBytes - 1024) return api.restore({ ...base, archive });
  const chunks: string[] = [], decoder = new TextDecoder('utf-8', { fatal: true });
  for (let start = 0; start < bytes.length;) {
    let end = Math.min(start + SESSION_CONTROL_CAPACITY.maxArchiveChunkBytes, bytes.length);
    while (end < bytes.length && (bytes[end]! & 0xc0) === 0x80) end--;
    chunks.push(decoder.decode(bytes.subarray(start, end))); start = end;
  }
  if (chunks.length > 64) throw new Error('SESSION_ARCHIVE_LIMIT');
  const uploadId = `archive-${digest}`;
  const status = await api.beginArchiveUpload({ ...base, uploadId, totalBytes: bytes.length, chunkCount: chunks.length, digest });
  for (const [index, text] of chunks.entries()) if (!status.receivedIndices.includes(index)) await api.uploadArchiveChunk({ workspaceId: base.workspaceId, agentSessionId: base.agentSessionId, uploadId, index, text, digest: await sessionContentDigest(text) });
  return api.completeArchiveUpload({ workspaceId: base.workspaceId, agentSessionId: base.agentSessionId, commandId: base.commandId, uploadId });
}
