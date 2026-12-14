import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { WebpageResultSchema } from '@agent-learning/contracts';
import { ARTICLE_HTML, harness, toolBinding, toolInvocation, wire } from './fixtures';
import { extractWebpageBlocks } from '../src/blocks';

describe('read_webpage executor', () => {
  it('extracts static article text and readable code blocks with immutable source evidence', async () => {
    let calls = 0;
    const h = harness(() => ++calls === 1 ? wire('', { status: 302, headers: { location: '/final' } }) : wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    const result = await h.tools.invokeTool(toolBinding, toolInvocation('HTTPS://EXAMPLE.COM:443/article#start'), h.context);
    expect(result.status).toBe('success'); if (result.status !== 'success') throw new Error('fixture failed');
    const page = WebpageResultSchema.parse(result.value);
    expect(page).toMatchObject({ requestedUrl: 'https://example.com/article', finalUrl: 'https://example.com/final', redirectChain: ['https://example.com/final'], title: 'Fixture Python Guide' });
    expect(page.textContent).toContain('Python offers convenient arithmetic');
    expect(page.blocks).toContainEqual({ kind: 'code', text: 'x = 2 + 3\nprint(x)', language: 'python' });
    expect(page.textContent).not.toContain('fixtureScriptExecuted'); expect(h.dispatch).toHaveBeenCalledTimes(2);
    expect(Number.isFinite(Date.parse(page.fetchedAt))).toBe(true); expect(page.contentDigest).toMatch(/^[0-9a-f]{64}$/);
    const source = h.host.evidence.forSession('session-1'), record = source.getCallRecords('run-1')[0]!;
    expect(source.readContent(record.resultRef!)).toEqual(result); expect(record).toMatchObject({ kind: 'tool', origin: 'test', status: 'completed' });
    expect(h.host.evidence.forSession('another-session').getCallRecords('run-1')).toEqual([]);
    h.host.evidence.disposeSession('session-1'); expect(source.readContent(record.resultRef!)).toBeUndefined(); h.vault.disposeSession('session-1');
  });
  it.each([
    [404, 'text/html', ARTICLE_HTML, 'WEBPAGE_HTTP_ERROR'],
    [200, 'application/json', '{"content":"hello"}', 'WEBPAGE_NOT_HTML'],
    [200, 'text/html', '<html><head><title>Empty</title></head><body></body></html>', 'WEBPAGE_EMPTY'],
    [200, 'text/html', '<html><head><title>SPA</title></head><body><div id="root"></div><script>render()</script></body></html>', 'WEBPAGE_JS_REQUIRED']
  ] as const)('reports %s / %s page failure without manufacturing a result', async (status, type, content, code) => {
    const h = harness(() => wire(content, { status, headers: { 'content-type': type } }));
    expect(await h.tools.invokeTool(toolBinding, toolInvocation(), h.context)).toMatchObject({ status: 'error', error: { code, source: 'environment' } });
    expect(h.dispatch).toHaveBeenCalledTimes(1); h.vault.disposeSession('session-1');
  });
  it('rejects an over-limit page even if the partial HTML would have been readable', async () => {
    const h = harness(() => wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html' } }));
    expect(await h.tools.invokeTool(toolBinding, toolInvocation(), { ...h.context, limits: { ...h.context.limits, maxDownloadBytes: 128 } })).toMatchObject({ status: 'error', error: { code: 'DOWNLOAD_LIMIT', source: 'limit' } }); h.vault.disposeSession('session-1');
  });
  it('preserves code nested inside list items, including loop indentation and print end argument', async () => {
    const code = ">>> while a &lt; 1000:\n...     print(a, end=',')\n...     a, b = b, a+b";
    const html = ARTICLE_HTML.replace('<ul><li>Read the example</li><li>Try Python</li></ul>', '<ul><li><p>Use print with an end argument:</p><div class="highlight"><pre>' + code + '</pre></div><p>Then continue learning.</p></li><li>A following item.</li></ul>');
    const h = harness(() => wire(html, { headers: { 'content-type': 'text/html' } }));
    const result = await h.tools.invokeTool(toolBinding, toolInvocation(), h.context); if (result.status !== 'success') throw new Error('fixture failed');
    const page = WebpageResultSchema.parse(result.value);
    expect(page.blocks).toContainEqual({ kind: 'code', text: ">>> while a < 1000:\n...     print(a, end=',')\n...     a, b = b, a+b" });
    // Isolate the actual list-to-block conversion from Readability's article selection.
    const article = new JSDOM(html);
    const blocks = extractWebpageBlocks(article.window.document.body);
    const index = blocks.findIndex(block => block.kind === 'code' && block.text.includes('while a < 1000'));
    expect(blocks[index - 1]).toMatchObject({ kind: 'list', items: ['Use print with an end argument:'] });
    expect(blocks[index + 1]).toMatchObject({ kind: 'list', items: ['Then continue learning.'] });
    article.window.close();
    expect(page.textContent).toContain("\n...     print(a, end=',')\n"); h.vault.disposeSession('session-1');
  });
  it('validates both teaching declaration and fixed executor args before network access', async () => {
    const h = harness(() => wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html' } }));
    expect(await h.tools.invokeTool({ ...toolBinding, schema: { type: 'object', properties: { url: { type: 'number' } } } }, toolInvocation(), h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_DECLARATION_ARGUMENTS' } });
    const invalid = toolInvocation(); invalid.request.function.arguments = '{"url":5}';
    expect(await h.tools.invokeTool({ ...toolBinding, schema: { type: 'object' } }, invalid, h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_ARGUMENTS_INVALID' } });
    invalid.request.function.arguments = '{"url":';
    expect(await h.tools.invokeTool(toolBinding, invalid, h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_ARGUMENTS_JSON' } });
    invalid.request.function.arguments = '{"url":"https://example.com","__proto__":{"x":1}}';
    expect(await h.tools.invokeTool(toolBinding, invalid, h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_ARGUMENTS_JSON' } });
    invalid.request.function.name = 'unknown_tool';
    expect(await h.tools.invokeTool(toolBinding, invalid, h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_UNSUPPORTED' } });
    expect(h.dispatch).not.toHaveBeenCalled(); expect(h.records.every(record => record.status === 'rejected')).toBe(true); h.vault.disposeSession('session-1');
  });
});
