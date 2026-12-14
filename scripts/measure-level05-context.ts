import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createPublicTransport, readBytes, header } from '../packages/integrations/node/network';
import { extractWebpage } from '../packages/integrations/node/webpage';
import { IntegrationFault, fault, safeFailure } from '../packages/integrations/src/errors';
import { timedSignal } from '../packages/integrations/src/call';
import { WebpageResultSchema, type WebpageResult } from '../packages/contracts/src';
import { measureLevel05Context } from './level05-context-sizing';

// Exactly the two authorized URLs; no credentials, model, alternate resolver or HTTP bypass.
const replay = process.argv[2] === '--replay';
const directory = process.argv[replay ? 3 : 2] ?? 'docs/work-products/level-05-session-control/n01';
await mkdir(directory, { recursive: true });
const pages: WebpageResult[] = [];
if (replay) {
  const report = JSON.parse(await readFile(`${directory}/measurement.json`, 'utf8'));
  if (report.origin !== 'real' || report.complete !== true) throw new Error('Replay requires complete controlled real extraction');
  for (const slug of ['introduction', 'controlflow']) {
    const page = WebpageResultSchema.parse(JSON.parse(await readFile(`${directory}/${slug}.json`, 'utf8')));
    if (!report.attempts.some((attempt: { digest?: string }) => attempt.digest === page.contentDigest)) throw new Error('Replay digest mismatch');
    pages.push(page);
  }
  await writeFile(`${directory}/capacity-replay.json`, JSON.stringify(measureLevel05Context(pages), null, 2) + '\n');
} else {
  const transport = createPublicTransport();
  const attempts = [];
  for (const slug of ['introduction', 'controlflow']) {
    const url = `https://docs.python.org/3/tutorial/${slug}.html`;
    const timing = timedSignal(new AbortController().signal, 30_000, undefined, true);
    let response, sent = false;
    try {
      response = await transport.open({ url, method: 'GET', headers: { accept: 'text/html' }, signal: timing.signal, maxDownloadBytes: 2 * 1024 * 1024, maxDecodedBytes: 2 * 1024 * 1024, maxRedirects: 5, onSent() { sent = true; } });
      if (response.status !== 200) throw new IntegrationFault({ ...fault('WEBPAGE_HTTP_ERROR', 'environment', 'Measurement HTTP error.').diagnostic, providerStatus: response.status });
      const bytes = await readBytes(response.body);
      const page = extractWebpage(bytes, header(response.headers, 'content-type') ?? '', { requestedUrl: response.requestedUrl, finalUrl: response.finalUrl, redirectChain: response.redirectChain, callId: `level05-sizing-${slug}` });
      pages.push(page); await writeFile(`${directory}/${slug}.json`, JSON.stringify(page, null, 2) + '\n');
      attempts.push({ url, sent, status: 'success', htmlBytes: bytes.length, digest: page.contentDigest, textCodePoints: [...page.textContent].length, extractedAt: page.fetchedAt });
    } catch (error) { attempts.push({ url, sent, status: 'blocked', diagnostic: safeFailure(error, timing.signal) }); }
    finally { timing.close(); await response?.close(); }
  }
  const measurement = { measuredAt: new Date().toISOString(), origin: 'real', transport: 'createPublicTransport -> extractWebpage (Readability)', modelRequests: 0, complete: pages.length === 2, attempts };
  await writeFile(`${directory}/measurement.json`, JSON.stringify(measurement, null, 2) + '\n');
  console.log(JSON.stringify(measurement, null, 2));
  if (measurement.complete) { const capacity = measureLevel05Context(pages); await writeFile(`${directory}/capacity.json`, JSON.stringify(capacity, null, 2) + '\n'); console.log(JSON.stringify({ normalPeakCodePoints: capacity.normalPeakCodePoints, proposedContextCodePoints: capacity.proposedContextCodePoints })); }
  else process.exitCode = 1;
}
