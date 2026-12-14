import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { ModelBindingSchema, ModelRequestSchema, ModelResponseSchema } from '@agent-learning/contracts';
import { serializeChatRequestBody } from '../../../packages/integrations/src/model';
const out = 'docs/work-products/level-05-session-control/g01';
const browser = JSON.parse(gunzipSync(readFileSync(out + '/real/browser-state.json.gz')).toString()) as { origins: { indexedDB: { stores: { name: string; records: { value: { content?: { record?: { kind: string; runId: string; callId: string; origin: string }; request?: { binding: unknown; request: unknown }; response?: unknown } } }[] }[] }[] }[] };
const blobs = browser.origins[0]!.indexedDB[0]!.stores.find(store => store.name === 'sessionBlobs')!.records;
const calls = new Map<string, unknown>();
for (const { value } of blobs) {
  const c = value.content; if (c?.record?.kind !== 'model' || c.response === undefined || !c.request) continue;
  const request = ModelRequestSchema.parse(c.request.request), binding = ModelBindingSchema.parse(c.request.binding), response = ModelResponseSchema.parse(c.response);
  const body = serializeChatRequestBody(binding, request);
  calls.set(c.record.callId, { runId: c.record.runId, callId: c.record.callId, origin: c.record.origin, messagesCodePoints: [...JSON.stringify(request.messages)].length, providerBodyBytes: Buffer.byteLength(body), providerBodyCodePoints: [...body].length, providerBodySha256: createHash('sha256').update(body).digest('hex'), inputTokens: response.usage?.inputTokens ?? 'unknown', outputTokens: response.usage?.outputTokens ?? 'unknown', finishReason: response.finishReason, completion: response.completion, maxOutputTokens: request.maxOutputTokens });
}
if (calls.size !== 7) throw Error('Partial actual-call audit changed.');
const partial = { status: 'interrupted-at-round-4-A-runner-window-sampling', permits: 8, signedActualCalls: 7, unresolvedPermit: 1, measurement: 'Same production serializer of original signed call request; per-call usage, not Run aggregate.', completedRounds: [2, 3], calls: [...calls.values()], paidDispatchFrozen: true, originalEvidenceUnmodified: true };
writeFileSync(out + '/real-partial-capacity.json', JSON.stringify(partial, null, 2));
console.log(JSON.stringify({ signedActualCalls: calls.size, permits: 8, unresolvedPermit: 1 }));
