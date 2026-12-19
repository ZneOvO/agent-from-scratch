// 第九关确认卡在本地后端这一头：问题挂出来、页面读、站长答了交回运行；停止信号一到撤卡；规则要问的卡点“以后都允许”不算。
import { describe, expect, it, vi } from 'vitest';
import type { PermissionQuestion } from '@agent-learning/contracts';
import { PermissionPrompts } from '../src/local-backend/permission-prompt';

const DELETE: PermissionQuestion = { runId: 'run-1', toolCallId: 'call-1', tool: 'delete_file', kind: 'delete', path: 'data/parcels.csv', text: '她要删 data/parcels.csv。', rule: null, alwaysRule: { kinds: ['delete'], path: 'data/parcels.csv', effect: 'allow' } };
const RULE_ASK: PermissionQuestion = { ...DELETE, toolCallId: 'call-2', rule: { kinds: ['delete'], path: '**', effect: 'ask' }, alwaysRule: null };

describe('确认卡的等待', () => {
  it('挂出来之后 current 读得到；答了交回运行，卡撤掉，订阅的人都知道', async () => {
    const prompts = new PermissionPrompts(), seen = vi.fn();
    prompts.subscribe(seen);
    const answer = prompts.ask(DELETE, new AbortController().signal);
    expect(prompts.current()).toEqual(DELETE);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(prompts.answer('run-1', 'call-1', 'once')).toEqual(DELETE);
    await expect(answer).resolves.toBe('once');
    expect(prompts.current()).toBeNull();
    expect(seen).toHaveBeenCalledTimes(2);
    // 已经答过的再答一次不算。
    expect(prompts.answer('run-1', 'call-1', 'deny')).toBeNull();
  });
  it('“以后都允许”交回去，返回那张卡，页面用它把规则写进方案', async () => {
    const prompts = new PermissionPrompts();
    const answer = prompts.ask(DELETE, new AbortController().signal);
    expect(prompts.answer('run-1', 'call-1', 'always')?.alwaysRule).toEqual({ kinds: ['delete'], path: 'data/parcels.csv', effect: 'allow' });
    await expect(answer).resolves.toBe('always');
  });
  it('规则要问的卡没有“以后都允许”：点了不算，卡还在；对不上号的、乱答的也不算', async () => {
    const prompts = new PermissionPrompts();
    const answer = prompts.ask(RULE_ASK, new AbortController().signal);
    expect(prompts.answer('run-1', 'call-2', 'always')).toBeNull();
    expect(prompts.answer('run-2', 'call-2', 'once')).toBeNull();
    expect(prompts.answer('run-1', 'call-2', 'later' as never)).toBeNull();
    expect(prompts.current()?.toolCallId).toBe('call-2');
    expect(prompts.answer('run-1', 'call-2', 'deny')).not.toBeNull();
    await expect(answer).resolves.toBe('deny');
  });
  it('卡开着时点停止：卡撤掉，运行那头收到停止的原因', async () => {
    const prompts = new PermissionPrompts(), stop = new AbortController();
    const answer = prompts.ask(DELETE, stop.signal);
    stop.abort(new Error('CANCELLED'));
    await expect(answer).rejects.toThrow('CANCELLED');
    expect(prompts.current()).toBeNull();
    // 已经停了的运行不再挂卡。
    await expect(prompts.ask(DELETE, stop.signal)).rejects.toThrow('CANCELLED');
    expect(prompts.current()).toBeNull();
  });
  it('问题的样子不对就不挂；取消订阅后不再通知', () => {
    const prompts = new PermissionPrompts(), seen = vi.fn();
    expect(() => prompts.ask({ ...DELETE, kind: 'burn' } as never, new AbortController().signal)).toThrow();
    const stop = prompts.subscribe(seen);
    stop();
    void prompts.ask(DELETE, new AbortController().signal);
    expect(seen).not.toHaveBeenCalled();
  });
});
