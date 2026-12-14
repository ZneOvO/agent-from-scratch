import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { CompletionSnapshotSchema } from '@agent-learning/contracts';
import { measureActualSubmission } from './real-capacity';
const out = 'docs/work-products/level-05-session-control/g01';
const bytes = gunzipSync(readFileSync(out + '/browser/completion.json.gz'));
const observations = JSON.parse(readFileSync(out + '/browser/observations.json', 'utf8'));
if (createHash('sha256').update(bytes).digest('hex') !== observations.completion.sha256) throw Error('Preserved full completion hash mismatch.');
const completion = CompletionSnapshotSchema.parse(JSON.parse(bytes.toString()));
const measured = measureActualSubmission(completion);
const report = {
  status: 'real-model-calibration-pending-source-authorization', measuredAt: new Date().toISOString(),
  publicPages: JSON.parse(readFileSync(out + '/context-replay/measurement.json', 'utf8')),
  replay: JSON.parse(readFileSync(out + '/context-replay/capacity-replay.json', 'utf8')),
  deterministicBrowser: { origin: 'test', ...measured, note: 'Complete actual HTTP/browser protocol evidence with deterministic external replies; not real model output.' },
  deliveryResponses: JSON.parse(readFileSync(out + '/browser/capacity.json', 'utf8')),
  limits: { archiveBytesPerSession: 64 * 1024 * 1024, archiveChunkBytes: 1024 * 1024, sessionRequestBodyBytes: 16 * 1024 * 1024, outputTokens: 4096, requestModelCallsDefault: 6, requestModelCallsSelectable: [2, 8], modelContextCodePoints: 290816, sampleMargin: 0.25, marginIsTokenGuarantee: false },
  providerOfficial: { verifiedBy: 'Manager', verifiedAt: '2026-10-10', modelAlias: 'deepseek-v4-flash', serves: 'DeepSeek-V4.1-Flash', contextWindowOfficialWording: '1M', maxOutputOfficialWording: '384K', links: ['https://api-docs.deepseek.com/quick_start/pricing/', 'https://api-docs.deepseek.com/api/create-chat-completion/', 'https://api-docs.deepseek.com/guides/thinking_mode/'], actualEachRequestTokens: 'pending', runTotalsAreNotContextPeaks: true },
  real: { sourceAuthorization: 'pending', modelRequests: 0, ledgerCreated: false, requests: [], completeJson: 'pending', normalFiveRoundFitsWithoutTruncation: 'pending' },
};
writeFileSync(out + '/context-sizing.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ completeBytes: bytes.length, measuredCalls: measured.calls.length, works: measured.works, realCalibration: 'pending' }));
