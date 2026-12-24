// 跑着的时候对话底下那行说什么、哪些字算她说的（session-page-spec.md 第三节）。
import { describe, expect, it } from 'vitest';
import { VERSIONS } from '@agent-learning/contracts';
import type { DisplayEvent } from '@agent-learning/contracts';
import { doingNow, herTexts } from './live-status';

let sequence = 0;
const event = (type: string, payload: object, more: object = {}) => ({ schemaVersion: VERSIONS.event, type, runId: 'run', seq: sequence += 1, eventId: `e${sequence}`, timestamp: '2026-12-24T00:00:00.000Z', payload, ...more }) as unknown as DisplayEvent;
const start = (kind: string, id = kind, more: object = {}) => event('node.started', { kind, regionIterations: {} }, { nodeId: id, activationId: `at-${id}`, ...more });
const done = (id: string, more: object = {}) => event('node.completed', { exit: 'next', outputs: {} }, { nodeId: id, activationId: `at-${id}`, ...more });
const says = (callId: string, delta: string, more: object = {}) => event('model.delta', { callId, delta: { kind: 'text', text: delta } }, more);

describe('她现在在做什么', () => {
  it('想着、动手、写作品；动完手又回到想', () => {
    expect(doingNow({ events: [] })).toBe('她在想');
    expect(doingNow({ events: [start('llm.call'), says('c1', '好')] })).toBe('她在想');
    expect(doingNow({ events: [start('tools.execute', 'tool')] })).toBe('她在用工具');
    expect(doingNow({ events: [start('tools.execute', 'tool'), done('tool')] })).toBe('她在想');
    expect(doingNow({ events: [], writing: '练习卷' })).toBe('正在写练习卷');
  });
  it('停下、存、等您、压缩，先说这些', () => {
    const events = [start('tools.execute', 'tool')];
    expect(doingNow({ events, stopping: true, asking: true })).toBe('正在停下，等她把手上这一句说完');
    expect(doingNow({ events, saving: true })).toBe('正在把这次的对话存好');
    expect(doingNow({ events, asking: true })).toBe('她在等您决定');
    expect(doingNow({ events, compacting: true })).toBe('正在把前面的写成摘要');
  });
  it('她自己压缩的那一段说“快满了”；换上摘要就不说了', () => {
    const split = [start('context.split', 'split'), done('split'), start('llm.call', 'write'), says('s1', '摘要')];
    expect(doingNow({ events: split })).toBe('快满了，正在把前面的写成摘要');
    expect(doingNow({ events: [...split, done('write'), start('context.update', 'swap'), done('swap')] })).toBe('她在想');
  });
  it('帮手动手不算她动手', () => { expect(doingNow({ events: [start('tools.execute', 'tool', { agentId: 'helper-1', parentAgentId: 'agent' })] })).toBe('她在想'); });
});

describe('哪些字算她说的', () => {
  it('写摘要那次不画进对话；前后几次都在', () => {
    const events = [says('c1', '先读'), start('context.split', 'split'), says('s1', '摘要：'), start('context.update', 'swap'), done('swap'), says('c2', '读完了')];
    expect(herTexts(events).map(call => call.text)).toEqual(['先读', '读完了']);
    // 您点的“压缩”“试一次”，整次都在写摘要。
    expect(herTexts(events, true)).toEqual([]);
  });
});
