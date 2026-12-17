import { describe, expect, it } from 'vitest';
import { extractWebpage } from '../node/webpage';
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
    expect(report.fixedLimits.maxDurationMs).toBe(3_600_000);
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
