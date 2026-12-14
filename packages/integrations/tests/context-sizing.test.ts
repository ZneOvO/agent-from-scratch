import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { toolLoopLimits, WebpageResultSchema } from '@agent-learning/contracts';
import { extractWebpage } from '../src/webpage';
import { measureLevel04Context } from '../../../scripts/level04-context-sizing';
import { ARTICLE_HTML } from './fixtures';

describe('capacity calculation (test fixtures, never real measurement evidence)', () => {
  it('sizes all three full-content paths and includes body/trace boundaries with explicit allowances', () => {
    const page = (slug: string) => extractWebpage(Buffer.from(ARTICLE_HTML), 'text/html', { requestedUrl: `https://example.com/${slug}`, finalUrl: `https://example.com/${slug}`, redirectChain: [], callId: `test-${slug}` });
    const pages = [page('first'), page('second')];
    const report = measureLevel04Context(pages);
    expect(report.scenarios.map(scenario => scenario.processedRequests)).toEqual([1, 2, 4]);
    expect(report.scenarios[2]!.wireMessagesCodePoints).toBeGreaterThan(report.scenarios[1]!.wireMessagesCodePoints);
    expect(report.scenarios.every(scenario => scenario.modelRequestBodyUtf8Bytes > scenario.wireMessagesCodePoints)).toBe(true);
    expect(report.pages.every(stats => stats.codeBlocksWithNewlines > 0)).toBe(true);
    expect(report.proposedContextCodePoints).toBeGreaterThan(report.maximumSampleCodePoints);
    expect(report.platformBounds.jsonBodyBytes).toBe(512 * 1024);
    expect(report.fixedLimits.maxDurationMs).toBe(300_000);
    expect(report.fixedLimits.maxContextCodePoints).toBe(report.proposedContextCodePoints);
  });
  it('chooses split summaries and three copies of the longer page for the worst default context', () => {
    const source = { requestedUrl: 'https://example.com/first', finalUrl: 'https://example.com/first', redirectChain: [], callId: 'test-first' };
    const first = extractWebpage(Buffer.from(ARTICLE_HTML), 'text/html', source);
    const second = { ...structuredClone(first), ...source, textContent: first.textContent.repeat(10) };
    const report = measureLevel04Context([first, second]);
    expect(report.scenarios[1]!.batches).toHaveLength(2);
    expect(report.scenarios[2]!.candidateCount).toBe(56);
    expect(report.scenarios[2]!.batches).toHaveLength(3);
    expect(report.scenarios[2]!.batches.flat().filter(index => index === 1)).toHaveLength(3);
    expect(report.scenarios[2]!.batches.flat().filter(index => index === 0)).toHaveLength(1);
  });
});

describe('saved real controlled extraction capacity (offline verification, no new HTTP)', () => {
  it('reproduces complete page hashes, preserved code, all capacity envelopes and the frozen public limit', async () => {
    const directory = new URL('../../../docs/work-products/level-04-build-loop/n01/', import.meta.url);
    const pages = await Promise.all(['introduction', 'controlflow'].map(async slug => WebpageResultSchema.parse(JSON.parse(await readFile(new URL(`${slug}.json`, directory), 'utf8')))));
    for (const page of pages) {
      expect(createHash('sha256').update(JSON.stringify({ title: page.title, textContent: page.textContent, blocks: page.blocks })).digest('hex')).toBe(page.contentDigest);
      expect(page.blocks.map(block => block.kind === 'list' ? block.items.join('\n') : block.text).join('\n\n').trim()).toBe(page.textContent);
    }
    expect(pages.map(page => [...page.textContent].length)).toEqual([16_039, 35_642]);
    expect(pages[0]!.textContent).toContain('17 // 3');
    expect(pages[0]!.textContent).toContain('17 % 3');
    expect(pages[1]!.textContent).toContain('zero or more elif');
    expect(pages[1]!.textContent).toContain('else part is optional');
    const recalculated = measureLevel04Context(pages);
    const saved = JSON.parse(await readFile(new URL('capacity.json', directory), 'utf8'));
    expect(recalculated.scenarios).toEqual(saved.scenarios);
    expect(recalculated.pages.map(page => page.codeBlocksWithNewlines)).toEqual([42, 55]);
    expect(recalculated.maximumSampleCodePoints).toBe(160_461);
    expect(recalculated.proposedContextCodePoints).toBe(toolLoopLimits().maxContextCodePoints);
    expect(recalculated.marginCodePoints).toBe(37_171);
    expect(Math.max(...recalculated.scenarios.map(scenario => scenario.byteEnvelopes.localApi.apiWithMetadataReserveBytes))).toBe(312_329);
    expect(Math.max(...recalculated.scenarios.map(scenario => scenario.byteEnvelopes.localTrace.localTraceMaterialBytes))).toBe(4_268_211);
    expect(recalculated.scenarios.every(scenario => scenario.byteEnvelopes.localApi.apiFits512KiB && scenario.byteEnvelopes.localTrace.traceFits5MiB)).toBe(true);
  });
});
