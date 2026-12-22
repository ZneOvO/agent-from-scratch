import { describe, expect, it } from 'vitest';
import { applyCompaction, CompactionRecordSchema, estimateMessageTokens, estimateTextTokens, LimitSpecSchema, overThreshold, sessionContextView, sessionControlLimits, SUMMARY_PREFIX, recentStart, thresholdTokens, usageEstimated, usedTokens } from '../src';
import type { CompactionRecord, ContextUsage, SessionContextArchive } from '../src';

const group = (id: string) => ({ messageGroupId: id, messages: [{ role: 'user' as const, content: `问 ${id}` }, { role: 'assistant' as const, content: `答 ${id}` }] });
const record = (id: string, summarizedGroupIds: string[], userMessages: string[] = []): CompactionRecord => ({ compactionId: id, workspaceId: 'w', agentSessionId: 's', runId: 'r', callId: 'c', settings: { keepRecentTokens: 0, keepUserMessages: false }, summary: `摘要 ${id}`, userMessages, summarizedGroupIds, estimatedTokens: { before: 1, after: 1 }, request: { bindingId: 'm', messages: [], maxOutputTokens: 1, tools: [], requiredCapabilities: [] }, usage: null, trigger: 'manual', createdAt: '2026-12-15T00:00:00.000Z' });
const usage = (compactionId: string | null): ContextUsage => ({ runId: 'r', callId: 'c', compactionId, inputTokens: 900, outputTokens: 50, estimatedInputTokens: 1, at: '2026-12-15T00:00:00.000Z' });
const view = (context?: SessionContextArchive) => sessionContextView({ session: { workspaceId: 'w', agentSessionId: 's' }, history: { revision: 3, groups: ['1', '2', '3'].map(group), unverifiableGroupIds: ['2'] }, context });

describe('现在的上下文', () => {
  it('没压缩过就是全部对话；压缩过是用户原话、摘要、没换掉的对话；后来存的对话自动接在后面', () => {
    expect(view().messages).toEqual(['1', '2', '3'].flatMap(id => group(id).messages)); expect(view()).toMatchObject({ compaction: null, usage: null, untrustedGroupIds: ['2'] });
    const { groups, messages } = applyCompaction(['1', '2', '3'].map(group), record('a', ['1'], ['原话'])); expect(groups.map(item => item.messageGroupId)).toEqual(['2', '3']);
    expect(messages.map(message => message.content)).toEqual(['原话', `${SUMMARY_PREFIX}\n摘要 a`, '问 2', '答 2', '问 3', '答 3']);
  });
  it('上一次的用量只在它量的就是这份上下文时才算数', () => {
    const context = (applied: string[], measured: string | null): SessionContextArchive => ({ version: 1, applied, compactions: [record('a', ['1']), record('b', ['1', '2'])], usage: usage(measured), runs: [] });
    expect(view(context([], null)).usage).not.toBeNull(); expect(view(context(['a'], null)).usage).toBeNull(); expect(view(context(['a'], 'a')).usage).not.toBeNull(); expect(view(context(['a', 'b'], 'a')).usage).toBeNull(); expect(view(context(['a', 'b'], 'b')).compaction!.compactionId).toBe('b');
  });
  it('用量和阈值：输入加输出，超过才算；没有真实数就不算超', () => {
    expect(usedTokens(usage(null))).toBe(950); expect(usedTokens({ inputTokens: 900, outputTokens: null })).toBe(900); expect(usedTokens({ inputTokens: null, outputTokens: 5 })).toBeNull(); expect(usedTokens(null)).toBeNull();
    // 服务商没报输入：用课程估的输入，输出有真实数就用真实数。
    expect(usedTokens({ inputTokens: null, outputTokens: null, estimatedInputTokens: 700, estimatedOutputTokens: 30 })).toBe(730); expect(usedTokens({ inputTokens: null, outputTokens: 5, estimatedInputTokens: 700, estimatedOutputTokens: 30 })).toBe(705); expect(usedTokens({ inputTokens: null, outputTokens: null, estimatedInputTokens: 700 })).toBe(700);
    expect([usageEstimated(null), usageEstimated({ inputTokens: 1 }), usageEstimated({ inputTokens: null })]).toEqual([false, false, true]);
    const sized = [300, 200, 100].map(size => ({ messages: [{ role: 'user' as const, content: '字'.repeat(size / 0.75) }] })); expect([0, 99, 100, 299, 300, 599, 600].map(keep => recentStart(sized, keep))).toEqual([3, 3, 2, 2, 1, 1, 0]); expect(recentStart([], 600)).toBe(0); expect(thresholdTokens(12_000, 80)).toBe(9600);
    const check = (used: number | null) => overThreshold({ usedTokens: used, thresholdTokens: 9600, windowTokens: 12_000 }); expect([9600, 9601, null].map(check)).toEqual([false, true, false]);
  });
  it('按字数估 token：中文和全角标点 0.75，其余 0.3；工具请求的参数也算', () => {
    expect(estimateTextTokens('一二三四五六七八九十')).toBe(8); expect(estimateTextTokens('，。！？：；（）、～')).toBe(8); expect(estimateTextTokens('abcdefghij')).toBe(3); expect(estimateTextTokens('')).toBe(0);
    expect(estimateMessageTokens([{ role: 'assistant', content: null, tool_calls: [{ id: '1', type: 'function', function: { name: 'abcde', arguments: 'fghij' } }] }])).toBe(3);
  });
  it('摘要最多 1,900 字；教学窗口不写就没有这一项', () => {
    expect(CompactionRecordSchema.safeParse({ ...record('a', ['1']), summary: '字'.repeat(1900) }).success).toBe(true); expect(CompactionRecordSchema.safeParse({ ...record('a', ['1']), summary: '字'.repeat(1901) }).success).toBe(false);
    expect(sessionControlLimits()).not.toHaveProperty('contextWindowTokens'); expect(LimitSpecSchema.parse({ ...sessionControlLimits(), contextWindowTokens: 12_000 }).contextWindowTokens).toBe(12_000);
  });
});
