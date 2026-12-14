import fs from 'node:fs';
import { Buffer } from 'node:buffer';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const root = 'docs/work-products/level-05-session-control/g01';
const read = path => JSON.parse(gunzipSync(fs.readFileSync(`${root}/${path}.json.gz`)));
const bytes = value => Buffer.byteLength(JSON.stringify(value));
const data = read('real-commandcode-repair-conditionals/interrupted-evidence');
const measured = read('real-final-closeout-verified/context-sizing');
// Same stored-row assembly as SessionStore.read; no source, output or old row omitted.
const archives = data.agentSessions.map(session => {
  const scoped = item => item.workspaceId === session.workspaceId && item.agentSessionId === session.agentSessionId;
  const head = data.sessionHeads.find(scoped);
  const groups = head.groupIds.map(id => data.sessionBlobs.find(blob => blob.digest === data.sessionGroups.find(group => group.messageGroupId === id).digest).content);
  const evidence = data.sessionEvidence.filter(item => scoped(item.payload)).map(envelope => ({ envelope, content: data.sessionBlobs.find(blob => blob.digest === envelope.payload.contentDigest).content }));
  const reports = [...new Map([...data.sessionRuns.filter(row => scoped(row.response.state.connection)).flatMap(row => row.response.report ? [row.response.report] : []), ...head.reports].map(report => [report.runId, report])).values()];
  const archive = { schemaVersion: '1.0.0', session, history: { workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, revision: head.revision, groups, messages: groups.flatMap(group => group.messages), unverifiableGroupIds: head.unverifiableGroupIds }, inputs: data.sessionInputs.filter(scoped), consumptions: data.sessionConsumptions.filter(scoped), evidence, reports };
  return { topic: session.topic, groups: groups.length, messages: archive.history.messages.length, historyBytes: bytes(archive.history), archiveBytes: bytes(archive), archiveSha256: createHash('sha256').update(JSON.stringify(archive)).digest('hex'), below64MiB: bytes(archive) <= 64 * 1024 * 1024, measurement: 'Complete SessionStore.read row assembly, uncompressed UTF-8; not whole-browser storageState.' };
});
const growth = [];
for (const [directory, rounds] of [['real', [1, 2, 3]], ['real-commandcode', [4, 5]], ['real-commandcode-repair-arithmetic', [5]], ['real-commandcode-repair-conditionals', [5]]]) {
  for (const round of rounds) for (const topic of round === 1 ? [''] : ['arithmetic', 'conditionals']) {
    const name = `${directory}/round-${round}${topic ? '-' + topic : ''}`;
    if (!fs.existsSync(`${root}/${name}.json.gz`)) continue;
    const checkpoint = read(name);
    growth.push({ evidence: name + '.json.gz', checkpointJsonBytes: bytes(checkpoint), groups: checkpoint.sessionGroups.length, sessionBlobsLogicalBytes: bytes(checkpoint.sessionBlobs), signedEnvelopes: checkpoint.sessionEvidence.length });
  }
}
const previous = JSON.parse(fs.readFileSync(`${root}/context-sizing.json`));
const calls = measured.calls;
const real = { sourceAuthorization: 'approved; B exception explicitly approved', cumulativePermits: 25, signedActualCourseModelCalls: calls.length, standaloneProbe: 1, permanentlyUnknown: 1, rejectedBeforeHttp: 2, ...measured, archives, historyGrowth: growth, maxPerRequestInputTokens: Math.max(...calls.map(call => typeof call.inputTokens === 'number' ? call.inputTokens : 0)), maxPerRequestOutputTokens: Math.max(...calls.map(call => typeof call.outputTokens === 'number' ? call.outputTokens : 0)), maxProviderBodyBytes: Math.max(...calls.map(call => call.providerBodyBytes)), maxProviderBodyCodePoints: Math.max(...calls.map(call => call.providerBodyCodePoints)), actualReasoningTokens: 'unknown: production contract does not retain reasoning_tokens', completeJson: true, finalFormalStatus: 'passed', noImplicitCropping: true, originalLowLevelPreparationFailuresPreserved: true };
const report = { ...previous, status: 'actual-real-dual-work-passed', measuredAt: new Date().toISOString(), providerOfficial: { verifiedAt: '2026-10-10', endpoint: 'https://api.commandcode.ai/provider/v1', model: 'deepseek/deepseek-v4.1-flash', contextWindowOfficialWording: '1M tokens', routeMaxOutput: 'unknown; not inferred from upstream DeepSeek limit', requestedOutput: 4096, requestedReasoningEffort: 'off', actualReasoningTokens: 'unknown', links: ['https://commandcode.ai/docs/reference/cli/models', 'https://commandcode.ai/models/deepseek-v4-1-flash', 'https://commandcode.ai/docs/provider'], runTotalsAreNotContextPeaks: true }, real };
fs.writeFileSync(`${root}/context-sizing.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ calls: calls.length, archives, maxInput: real.maxPerRequestInputTokens, maxOutput: real.maxPerRequestOutputTokens, maxBodyBytes: real.maxProviderBodyBytes, maxBodyCodePoints: real.maxProviderBodyCodePoints }));

