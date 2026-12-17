import { createHash } from 'node:crypto';
import { JsonValueSchema, measureContextCodePoints, PLATFORM_DEFAULTS, projectToolResult, serializeWireMessages, toolLoopLimits, type Message, type ModelRequest, type WebpageResult } from '../packages/contracts/src';
import { DEEPSEEK_SAMPLE, READ_WEBPAGE_DECLARATION, serializeModelRequestBody } from '../packages/integrations/src';

const bytes = (value: unknown) => Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value), 'utf8');
export const SIZING_ALLOWANCES = Object.freeze({ systemCodePoints: 2_000, userCodePoints: 2_000, assistantCodePointsPerToolResponse: 8_192, additionalStructureCodePoints: 4_096, proportionalMargin: 0.2 });

/** Computes capacity samples from complete extracted pages; it makes no claim about their origin. */
export function measureLevel04Context(pages: readonly WebpageResult[]) {
  if (pages.length !== 2) throw new Error('Two complete extracted pages are required');
  const pageStats = pages.map(page => ({ requestedUrl: page.requestedUrl, finalUrl: page.finalUrl, redirectChain: page.redirectChain, fetchedAt: page.fetchedAt, title: page.title, contentDigest: page.contentDigest, blocksDigest: createHash('sha256').update(JSON.stringify(page.blocks)).digest('hex'),
    textCodePoints: [...page.textContent].length,
    threeFieldJsonCodePoints: [...projectToolResult({ status: 'success', callId: page.callId, tool_call_id: 'sizing', value: JsonValueSchema.parse(JSON.parse(JSON.stringify(page))) })].length,
    completeBackendResultBytes: bytes(page), blockCount: page.blocks.length, codeBlocksWithNewlines: page.blocks.filter(block => block.kind === 'code' && block.text.includes('\n')).length,
    keySegments: page.blocks.filter(block => block.kind === 'code' || block.kind === 'heading').slice(0, 6) }));
  const fourRequestPaths: number[][][] = [];
  for (let mask = 1; mask < 15; mask++) {
    const sequence = Array.from({ length: 4 }, (_, index) => (mask >> index) & 1);
    for (const sizes of [[2, 2], [2, 1, 1], [1, 2, 1], [1, 1, 2]]) {
      let cursor = 0;
      fourRequestPaths.push(sizes.map(size => { const batch = sequence.slice(cursor, cursor + size); cursor += size; return batch; }));
    }
  }
  const paths = [
    { name: 'single-page-continuation', candidates: [[[0]]] },
    { name: 'two-page-summary', candidates: [[[0, 1]], [[1, 0]], [[0], [1]], [[1], [0]]] },
    { name: 'four-request-default-path', candidates: fourRequestPaths }
  ];
  const measurePath = (name: string, batches: number[][]) => {
    // Four-byte Unicode reserves bound UTF-8 size of allowed human message content.
    const messages: Message[] = [{ role: 'system', content: '🌏'.repeat(SIZING_ALLOWANCES.systemCodePoints) }, { role: 'user', content: '🌏'.repeat(SIZING_ALLOWANCES.userCodePoints) }];
    const histories: Message[][] = [];
    for (const [batchIndex, batch] of batches.entries()) {
      const requests = batch.map((pageIndex, item) => ({ id: `batch-${batchIndex}-request-${item}`, type: 'function' as const, function: { name: 'read_webpage', arguments: JSON.stringify({ url: pages[pageIndex]!.requestedUrl }) } }));
      messages.push({ role: 'assistant', content: '🌏'.repeat(SIZING_ALLOWANCES.assistantCodePointsPerToolResponse), tool_calls: requests });
      for (const [item, pageIndex] of batch.entries()) messages.push({ role: 'tool', tool_call_id: requests[item]!.id, content: projectToolResult({ status: 'success', callId: pages[pageIndex]!.callId, tool_call_id: requests[item]!.id, value: JsonValueSchema.parse(JSON.parse(JSON.stringify(pages[pageIndex]))) }) });
      histories.push(structuredClone(messages));
    }
    const request: ModelRequest = { bindingId: 'sizing-model', messages, maxOutputTokens: 2_048, tools: [READ_WEBPAGE_DECLARATION], requiredCapabilities: ['toolCalls', 'jsonOutput'] };
    const modelBody = serializeModelRequestBody({ bindingId: request.bindingId, kind: 'model', ...DEEPSEEK_SAMPLE }, request);
    // FixedInput.messages in the actual start-run DTO is the relevant local API body
    // contribution. Solution/bindings/metadata receive a separately disclosed 64 KiB reserve.
    const localApiContentBytes = bytes({ inputVersion: '1.0.0', task: {}, messages, conversationRevisionId: 'sizing-conversation', conversationGeneration: 0 });
    const apiWithMetadataReserveBytes = localApiContentBytes + 64 * 1024;
    // Conservative material envelope: each history is represented as model request,
    // append output, state-write output, state/report and saved observation twice.
    // Large event payloads use refs at 64 KiB; this counts full material anyway.
    const localTraceMaterialBytes = histories.reduce((sum, history) => sum + 6 * bytes(history), 0) + batches.flat().reduce((sum, index) => sum + 2 * bytes(pages[index]), 0) + bytes(modelBody) + 64 * 1024;
    return { name, batches, processedRequests: batches.flat().length, wireMessagesCodePoints: measureContextCodePoints(messages, 'wireMessages'), wireMessagesUtf8Bytes: bytes(serializeWireMessages(messages)), modelRequestBodyUtf8Bytes: bytes(modelBody), localApiContentBytes, apiWithMetadataReserveBytes, apiFits512KiB: apiWithMetadataReserveBytes <= PLATFORM_DEFAULTS.jsonBodyBytes,
      localTraceMaterialBytes, traceFits5MiB: localTraceMaterialBytes <= PLATFORM_DEFAULTS.localTraceBytes };
  };
  const scenarios = paths.map(path => {
    const candidates = path.candidates.map(batches => measurePath(path.name, batches));
    const maximum = (field: 'wireMessagesCodePoints' | 'modelRequestBodyUtf8Bytes' | 'apiWithMetadataReserveBytes' | 'localTraceMaterialBytes') => candidates.reduce((left, right) => left[field] >= right[field] ? left : right);
    return { ...maximum('wireMessagesCodePoints'), candidateCount: candidates.length,
      byteEnvelopes: { model: maximum('modelRequestBodyUtf8Bytes'), localApi: maximum('apiWithMetadataReserveBytes'), localTrace: maximum('localTraceMaterialBytes') } };
  });
  const maximum = Math.max(...scenarios.map(scenario => scenario.wireMessagesCodePoints));
  const proposedContextCodePoints = Math.ceil((maximum * (1 + SIZING_ALLOWANCES.proportionalMargin) + SIZING_ALLOWANCES.additionalStructureCodePoints) / 1024) * 1024;
  return { pages: pageStats, allowances: SIZING_ALLOWANCES, scenarios, maximumSampleCodePoints: maximum, proposedContextCodePoints, marginCodePoints: proposedContextCodePoints - maximum,
    fixedLimits: { ...toolLoopLimits(), maxContextCodePoints: proposedContextCodePoints },
    platformBounds: { jsonBodyBytes: PLATFORM_DEFAULTS.jsonBodyBytes, localTraceBytes: PLATFORM_DEFAULTS.localTraceBytes, eventBufferBytes: PLATFORM_DEFAULTS.eventBufferBytes },
    assumptions: ['Assistant 8192-code-point allowance is a capacity sample, not a guaranteed token-to-character ratio; unusually long output/arguments still fail explicitly.', 'The local API comparison includes 64 KiB of solution and metadata reserve. The trace comparison is a conservative material estimate, not a browser trace measurement.', 'All extracted page text is sent, without blocks duplication or truncation. No model was called.'] };
}
