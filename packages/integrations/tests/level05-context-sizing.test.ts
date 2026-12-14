import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { SESSION_CONTROL_CAPACITY, WebpageResultSchema } from '@agent-learning/contracts';
import { measureLevel05Context } from '../../../scripts/level05-context-sizing';

describe('fifth-level complete-page capacity candidate', () => {
  it('replays both complete controlled extractions and accounts for five rounds, stress, UTF8 and unmeasured tokens', async () => {
    const directory = 'docs/work-products/level-05-session-control/n01';
    const measurement = JSON.parse(await readFile(`${directory}/measurement.json`, 'utf8'));
    const pages = await Promise.all(['introduction', 'controlflow'].map(async slug => WebpageResultSchema.parse(JSON.parse(await readFile(`${directory}/${slug}.json`, 'utf8')))));
    expect(measurement.complete).toBe(true); expect(measurement.modelRequests).toBe(0); expect(measurement.attempts.every((attempt: { sent: boolean }) => attempt.sent)).toBe(true);
    const capacity = measureLevel05Context(pages);
    expect(capacity.proposedContextCodePoints).toBe(SESSION_CONTROL_CAPACITY.maxContextCodePoints);
    expect(capacity.proposedContextCodePoints).toBe(Math.ceil(capacity.normalPeakCodePoints * 1.25 / 1024) * 1024);
    expect(pages[0]!.textContent).toContain('Using Python as a Calculator'); expect(pages[1]!.textContent).toContain('elif');
    expect(capacity.scenarios.filter(scenario => scenario.mode === 'normal-five-rounds').every(scenario => scenario.pageReads === 3 && scenario.fitsCandidateContext && scenario.fitsApiBody && scenario.fitsArchive)).toBe(true);
    expect(capacity.scenarios.filter(scenario => scenario.mode !== 'normal-five-rounds').every(scenario => scenario.pageReads === 12 && !scenario.fitsCandidateContext)).toBe(true);
    expect(capacity.scenarios.every(scenario => scenario.inputTokens === 'unknown' && scenario.maximumModelHttpBodyBytes > scenario.maximumWireCodePoints)).toBe(true);
  });
});
