import { writeFile, readFile, rm, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { INITIAL_LEVEL_LIMITS, WebpageResultSchema, type CallRecord } from '@agent-learning/contracts';
import { createCredentialVault } from '../../../apps/server/credentials';
import { READ_WEBPAGE_DECLARATION } from '../src';
import { createNodeRealIntegrations } from '../node';

// Explicit public-page-only check; never discovers credentials or invokes a model.
const directory = 'docs/work-products/v0.1-local-first-three/N04';
const vault = createCredentialVault();
const host = createNodeRealIntegrations(vault.transport);
const { tools } = host.forRun('public-verification', []);
const records: CallRecord[] = [];
const result = await tools.invokeTool({ bindingId: 'read-webpage', kind: 'tool', tool: 'read_webpage', version: '1.0.0', schema: READ_WEBPAGE_DECLARATION.function.parameters }, { bindingId: 'read-webpage', request: { id: 'python-public-check', type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url: 'https://docs.python.org/3/tutorial/introduction.html' }) } } }, { sessionId: 'public-verification', runId: 'public-python-check', agentId: 'verification-agent', activationId: 'verification-activation', signal: new AbortController().signal, limits: INITIAL_LEVEL_LIMITS['call-tools'], emitDelta: () => {}, recordCall: record => records.push(record) });
await writeFile(`${directory}/python-public-result.json`, JSON.stringify({ checkedAt: new Date().toISOString(), result, records }, null, 2) + '\n');
if (result.status !== 'success') throw new Error('Public Python extraction failed: ' + result.error.code);
const page = WebpageResultSchema.parse(result.value);
console.log(JSON.stringify({ requestedUrl: page.requestedUrl, finalUrl: page.finalUrl, title: page.title, fetchedAt: page.fetchedAt, textCharacters: page.textContent.length, blocks: page.blocks.length, codeBlocks: page.blocks.filter(block => block.kind === 'code').length, hasCalculatorSection: page.textContent.includes('Using Python as a Calculator'), hasArithmeticCode: page.blocks.some(block => block.kind === 'code' && block.text.includes('>>>')), digest: page.contentDigest, origin: records.at(-1)?.origin }, null, 2));
for (const name of ['thinking_mode', 'quick_start', 'create-chat-completion']) {
  const file = `${directory}/official-${name}.html`;
  if (!(await access(file).then(() => true, () => false))) continue;
  const html = await readFile(file, 'utf8'); const dom = new JSDOM(html);
  const main = dom.window.document.querySelector('main');
  const fragments = [...(main?.querySelectorAll('p,tr') ?? [])].map(node => node.textContent?.trim() ?? '').filter(text => /deepseek-(?:v4-)?flash|thinking|non-thinking|include_usage|max_tokens|base_url|api.deepseek.com/i.test(text));
  const url = name === 'thinking_mode' ? 'https://api-docs.deepseek.com/guides/thinking_mode' : name === 'quick_start' ? 'https://api-docs.deepseek.com/quick_start' : 'https://api-docs.deepseek.com/api/create-chat-completion';
  await writeFile(`${directory}/official-${name}.json`, JSON.stringify({ url, checkedAt: new Date().toISOString(), htmlSha256: createHash('sha256').update(html).digest('hex'), fragments }, null, 2) + '\n');
  dom.window.close(); await rm(file); // Exact named temporary capture, no recursive deletion.
}
vault.disposeSession('public-verification');
