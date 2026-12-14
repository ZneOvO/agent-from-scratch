import { createHash } from 'node:crypto';
import { JsonValueSchema, measureContextCodePoints, projectToolResult, SESSION_CONTROL_CAPACITY, type Message, type ModelRequest, type WebpageResult } from '../packages/contracts/src';
import { DEEPSEEK_SAMPLE, READ_WEBPAGE_DECLARATION, serializeChatRequestBody } from '../packages/integrations/src';

export const LEVEL05_SIZING_ALLOWANCES = Object.freeze({ systemCodePoints: 2000, userCodePoints: 2000, assistantAnswerCodePoints: 16384, assistantToolCodePoints: 1024, metadataBytes: 64 * 1024, proportionalMargin: 0.25 });
const byteLength = (value: unknown) => Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value), 'utf8');
/** Complete real pages plus disclosed synthetic answer allowances. No tokenizer/model is invoked. */
export function measureLevel05Context(pages: readonly WebpageResult[]) {
  if (pages.length !== 2 || !pages.some(page => page.requestedUrl.endsWith('/introduction.html')) || !pages.some(page => page.requestedUrl.endsWith('/controlflow.html'))) throw new Error('Both specified complete pages are required');
  const topics = ['arithmetic', 'conditionals'] as const;
  const scenarios = pages.flatMap((page, pageIndex) => {
    const pageText = projectToolResult({ status: 'success', callId: page.callId, tool_call_id: 'sizing', value: JsonValueSchema.parse(JSON.parse(JSON.stringify(page))) });
    return [false, true].map(stress => {
      const history: Message[] = [];
      const requests: { label: string; wireMessagesCodePoints: number; modelHttpBodyBytes: number; localApiBodyBytes: number; inputTokens: 'unknown'; outputComplete: 'synthetic-allowance' }[] = [];
      let call = 0;
      const user = () => history.push({ role: 'user', content: '🌏'.repeat(2000) });
      const answer = () => history.push({ role: 'assistant', content: '🌏'.repeat(LEVEL05_SIZING_ALLOWANCES.assistantAnswerCodePoints) });
      const sample = (label: string) => {
        const messages: Message[] = [{ role: 'system', content: '🌏'.repeat(2000) }, ...history];
        const request: ModelRequest = { bindingId: 'sizing-model', messages, maxOutputTokens: 4096, tools: [READ_WEBPAGE_DECLARATION], requiredCapabilities: ['toolCalls'] };
        const body = serializeChatRequestBody({ bindingId: request.bindingId, kind: 'model', ...DEEPSEEK_SAMPLE }, request);
        requests.push({ label, wireMessagesCodePoints: measureContextCodePoints(messages, 'wireMessages'), modelHttpBodyBytes: byteLength(body), localApiBodyBytes: byteLength(messages) + LEVEL05_SIZING_ALLOWANCES.metadataBytes, inputTokens: 'unknown', outputComplete: 'synthetic-allowance' });
      };
      const read = (round: string) => {
        // Stress uses all four processed tools in each reading Run, in two complete batches.
        const batches = stress ? [2, 2] : [1];
        for (const size of batches) {
          sample(`${round}/read-${call}`);
          const calls = Array.from({ length: size }, () => ({ id: `sizing-tool-${++call}`, type: 'function' as const, function: { name: 'read_webpage', arguments: JSON.stringify({ url: page.requestedUrl }) } }));
          history.push({ role: 'assistant', content: '🌏'.repeat(1024), tool_calls: calls });
          calls.forEach(item => history.push({ role: 'tool', tool_call_id: item.id, content: pageText }));
        }
      };
      // R1: independent empty sessions; R2 saves a reading group and notes.
      user(); read('R2'); sample('R2/notes'); answer();
      user(); sample('R3/quick-reference'); answer();
      for (const round of ['R4', 'R5']) {
        user(); read(round); sample(`${round}/exercise`); answer();
        for (let index = 0; index < (stress ? 3 : 1); index++) user();
        sample(`${round}/supplements`); answer();
        if (round === 'R5') for (let index = 0; index < (stress ? 3 : 1); index++) { user(); sample(`R5/follow-up-${index + 1}`); answer(); }
      }
      const maxWire = Math.max(...requests.map(request => request.wireMessagesCodePoints));
      const maxBody = Math.max(...requests.map(request => request.modelHttpBodyBytes));
      // Physical dedup keeps page bodies once; logical history retains each read message.
      const evidenceBytes = byteLength(page) + requests.reduce((sum, request) => sum + request.modelHttpBodyBytes, 0);
      const idbHistoryBytes = byteLength(history);
      const archiveBytes = idbHistoryBytes + evidenceBytes + LEVEL05_SIZING_ALLOWANCES.metadataBytes;
      const detailsMaterialBytes = requests.reduce((sum, request) => sum + 6 * request.modelHttpBodyBytes, 0) + archiveBytes;
      return { topic: topics[pageIndex], mode: stress ? 'four-tools-three-supplements-three-follow-ups' : 'normal-five-rounds', requests, maximumWireCodePoints: maxWire, maximumModelHttpBodyBytes: maxBody, maximumLocalApiBodyBytes: Math.max(...requests.map(request => request.localApiBodyBytes)), idbHistoryBytes, idbEvidenceBytes: evidenceBytes, archiveUploadBytes: archiveBytes, eventAndDetailMaterialBytes: detailsMaterialBytes, inputTokens: 'unknown', outputCompleteness: 'not-model-validated', pageReads: call };
    });
  });
  const normalPeak = Math.max(...scenarios.filter(scenario => scenario.mode === 'normal-five-rounds').map(scenario => scenario.maximumWireCodePoints));
  const candidate = Math.ceil(normalPeak * 1.25 / 1024) * 1024;
  return { pages: pages.map(page => ({ requestedUrl: page.requestedUrl, finalUrl: page.finalUrl, fetchedAt: page.fetchedAt, contentDigest: page.contentDigest, textCodePoints: [...page.textContent].length, extractionVersion: 'Readability@0.6.0/blocks@1.0.0', blocksSha256: createHash('sha256').update(JSON.stringify(page.blocks)).digest('hex'), resultBytes: byteLength(page) })), allowances: LEVEL05_SIZING_ALLOWANCES, scenarios: scenarios.map(scenario => ({ ...scenario, fitsCandidateContext: scenario.maximumWireCodePoints <= candidate, fitsApiBody: scenario.maximumLocalApiBodyBytes <= SESSION_CONTROL_CAPACITY.maxApiBodyBytes, fitsArchive: scenario.archiveUploadBytes <= SESSION_CONTROL_CAPACITY.maxArchiveBytes })), normalPeakCodePoints: normalPeak, proposedContextCodePoints: candidate, marginCodePoints: candidate - normalPeak, bounds: SESSION_CONTROL_CAPACITY, assumptions: ['Each normal topic carries three full page reads across R2/R4/R5; no text truncation or history compaction.', 'Assistant 16384 Unicode code points reserve is a synthetic allowance, not a token conversion guarantee.', 'inputTokens are unknown because this script performs zero model calls; g01 records each actual request usage/window.', 'Stress cases above candidate capacity must fail before dispatch; they are not silently shortened.', 'Detail traces may be trimmed; effective history and authenticated evidence require independent storage.'] };
}
