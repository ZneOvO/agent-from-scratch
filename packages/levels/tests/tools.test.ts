import { expect, it } from 'vitest';
import { getCourse, getLevel, normalizeTaskUrl, TOOL_TASK_URL } from '../src';
import { createCallToolsPackage } from '../server';

it('keeps the third level and fixed 1/1, 300/30/3600 seconds, 131072 tokens, 2MiB', () => {
  expect(getCourse('1.3.0')?.levels.map(item => item.id)).toEqual(['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control', 'context-management', 'skills-resources', 'long-term-memory', 'coding-permissions', 'subagents', 'integrated']); expect(getLevel('loop-agent', '1.0.0')).toBeUndefined();
  expect(createCallToolsPackage().profile.limits).toMatchObject({ maxModelCalls: 1, maxToolCalls: 1, modelTimeoutMs: 300000, toolTimeoutMs: 30000, maxDurationMs: 3600000, maxOutputTokens: 131072, maxDownloadBytes: 2097152, maxDecodedBytes: 2097152 });
  expect(normalizeTaskUrl('https://YIZHAN.EXAMPLE:443/cabinet/mailing-rules#weight')).toBe(TOOL_TASK_URL); expect(normalizeTaskUrl(TOOL_TASK_URL + '?different=1')).not.toBe(TOOL_TASK_URL);
});
