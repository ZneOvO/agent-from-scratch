import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createPublicTransport, readBytes, header } from '../packages/integrations/node/network';
import { extractWebpage } from '../packages/integrations/node/webpage';
import { fault, IntegrationFault, safeFailure } from '../packages/integrations/src/errors';
import { timedSignal } from '../packages/integrations/src/call';
import { WebpageResultSchema, type WebpageResult } from '../packages/contracts/src';
import { measureLevel04Context } from './level04-context-sizing';

// No credentials, model calls, alternate resolver, proxy, or unvalidated HTTP path.
const replay = process.argv[2] === '--replay';
const directory = process.argv[replay ? 3 : 2] ?? 'docs/work-products/level-04-build-loop/n01';
await mkdir(directory, { recursive: true });
const transport = createPublicTransport();
const pages: WebpageResult[] = [];
const attempts = [];
if (replay) {
  const previous = JSON.parse(await readFile(`${directory}/measurement.json`, 'utf8'));
  if (previous.origin !== 'real' || previous.complete !== true || previous.transport !== 'createPublicTransport -> extractWebpage (Readability)') throw new Error('Replay requires a previously complete real controlled extraction report');
  for (const slug of ['introduction', 'controlflow']) pages.push(WebpageResultSchema.parse(JSON.parse(await readFile(`${directory}/${slug}.json`, 'utf8'))));
  if (pages.some(page => !previous.attempts.some((attempt: { status: string; page?: WebpageResult }) => attempt.status === 'success' && attempt.page?.contentDigest === page.contentDigest && attempt.page?.textContent === page.textContent))) throw new Error('Replay pages do not match the recorded controlled extraction');
  await writeFile(`${directory}/capacity-replay.json`, JSON.stringify({ mode: 'replay-of-saved-real-extraction', calculatedAt: new Date().toISOString(), originalMeasuredAt: previous.measuredAt, ...measureLevel04Context(pages) }, null, 2) + '\n');
  console.log('Replayed saved extraction capacity without network or model calls.');
} else {
  for (const [index, slug] of ['introduction', 'controlflow'].entries()) {
    const url = `https://docs.python.org/3/tutorial/${slug}.html`;
    const timing = timedSignal(new AbortController().signal, 30_000, undefined, true);
    let response;
    let sent = false;
    try {
      response = await transport.open({ url, method: 'GET', headers: { accept: 'text/html' }, signal: timing.signal, maxDownloadBytes: 2 * 1024 * 1024, maxDecodedBytes: 2 * 1024 * 1024, maxRedirects: 5, onSent() { sent = true; } });
      if (response.status !== 200) throw new IntegrationFault({ ...fault('WEBPAGE_HTTP_ERROR', 'environment', 'Measurement received an HTTP error.').diagnostic, providerStatus: response.status });
      const bytes = await readBytes(response.body);
      timing.signal.throwIfAborted();
      const page = extractWebpage(bytes, header(response.headers, 'content-type') ?? '', { requestedUrl: response.requestedUrl, finalUrl: response.finalUrl, redirectChain: response.redirectChain, callId: `measurement-${index}` });
      pages.push(page);
      await writeFile(`${directory}/${slug}.json`, JSON.stringify(page, null, 2) + '\n');
      attempts.push({ url, sent, status: 'success', htmlBytes: bytes.length, page });
    } catch (error) { attempts.push({ url, sent, status: 'blocked', diagnostic: safeFailure(error, timing.signal) }); }
    finally { timing.close(); await response?.close(); }
  }
  const report = { measuredAt: new Date().toISOString(), origin: 'real', transport: 'createPublicTransport -> extractWebpage (Readability)', complete: pages.length === 2, attempts };
  await writeFile(`${directory}/measurement.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ ...report, attempts: attempts.map(attempt => ({ ...attempt, ...('page' in attempt ? { page: { title: attempt.page.title, contentDigest: attempt.page.contentDigest, textCodePoints: [...attempt.page.textContent].length } } : {}) })) }, null, 2));
  if (!report.complete) process.exitCode = 1;
  else {
    const capacity = measureLevel04Context(pages);
    await writeFile(`${directory}/capacity.json`, JSON.stringify({ origin: 'real-page-extraction/synthetic-history-allowance', measuredAt: report.measuredAt, ...capacity }, null, 2) + '\n');
    console.log(JSON.stringify(capacity, null, 2));
  }
}
