// 回放适配器：把手写的回复变成和真实模型接口一样的逐段输出。
import { describe, expect, it } from 'vitest';
import { createReplayFetch, REPLAY_FALLBACK_TEXT, REPLAY_INSTANT } from '../src/replay';
import type { ReplayPace, ReplayRequest } from '../src/replay';

const pace = { firstDelayMs: 0, chunkDelayMs: 0, chunkCharacters: 3 };
const body = (messages: unknown[], tools: unknown[] = []) => JSON.stringify({ model: 'demo-model', stream: true, messages, tools });
/** 把一段 SSE 读完，拆成一帧一帧的 JSON。 */
async function read(response: Response) {
  const text = await response.text();
  const lines = text.split('\n\n').filter(Boolean).map(line => line.replace(/^data: /, ''));
  return { done: lines.at(-1), frames: lines.slice(0, -1).map(line => JSON.parse(line) as { choices: [{ delta: { content?: string; tool_calls?: { index: number; id?: string; function: { name?: string; arguments: string } }[] }; finish_reason: string | null }] }) };
}

describe('回放适配器', () => {
  it('文字回复分成很多小段逐字给出，拼起来和脚本里写的一样', async () => {
    const seen: ReplayRequest[] = [], text = '演示里的回复是事先写好的，这里按顺序一小段一小段地送出来。';
    const fetcher = createReplayFetch(request => { seen.push(request); return { text }; }, pace);
    const response = await fetcher('https://api.example.com/v1/chat/completions', { method: 'POST', headers: {}, body: body([{ role: 'user', content: '你好' }]) });
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    const { frames, done } = await read(response);
    expect(done).toBe('[DONE]');
    const parts = frames.map(item => item.choices[0].delta.content).filter((item): item is string => item !== undefined);
    expect(parts.length).toBeGreaterThan(5);
    expect(parts.every(item => [...item].length <= 3)).toBe(true);
    expect(parts.join('')).toBe(text);
    expect(frames.at(-1)!.choices[0].finish_reason).toBe('stop');
    // 脚本拿到的是页面真正发出的消息、工具声明和模型名。
    expect(seen).toEqual([{ messages: [{ role: 'user', content: '你好' }], tools: [], model: 'demo-model' }]);
  });
  it('工具调用先给编号和工具名，参数再分段到达，最后以 tool_calls 结束', async () => {
    const calls = [{ name: 'read_webpage', arguments: { url: 'https://docs.python.org/3/tutorial/introduction.html' } }, { name: 'read_webpage', arguments: { url: 'https://docs.python.org/3/tutorial/controlflow.html' } }];
    const fetcher = createReplayFetch(() => ({ toolCalls: calls }), pace);
    const first = await read(await fetcher('https://api.example.com/v1', { method: 'POST', headers: {}, body: body([]) }));
    const collected = new Map<number, { id: string; name: string; arguments: string }>();
    for (const item of first.frames) for (const call of item.choices[0].delta.tool_calls ?? []) {
      const entry = collected.get(call.index) ?? { id: '', name: '', arguments: '' };
      collected.set(call.index, { id: call.id ?? entry.id, name: call.function.name ?? entry.name, arguments: entry.arguments + call.function.arguments });
    }
    expect([...collected.values()].map(item => ({ name: item.name, arguments: JSON.parse(item.arguments) as unknown }))).toEqual(calls);
    expect(first.frames.at(-1)!.choices[0].finish_reason).toBe('tool_calls');
    // 每次回复里的调用编号都不重复，下一次回复接着往后编。
    const second = await read(await fetcher('https://api.example.com/v1', { method: 'POST', headers: {}, body: body([]) }));
    const ids = [...first.frames, ...second.frames].flatMap(item => item.choices[0].delta.tool_calls ?? []).map(call => call.id).filter(Boolean);
    expect(new Set(ids).size).toBe(4);
  });
  it('脚本里没有的请求，回一句说明，而不是假装模型答了', async () => {
    const fetcher = createReplayFetch(() => undefined, pace);
    const { frames } = await read(await fetcher('https://api.example.com/v1', { method: 'POST', headers: {}, body: '不是 JSON' }));
    expect(frames.map(item => item.choices[0].delta.content ?? '').join('')).toBe(REPLAY_FALLBACK_TEXT); expect(REPLAY_FALLBACK_TEXT).toContain('示例文字');
  });
  it('脚本能让一次回复晚点开口：照节奏翻几倍；等的时候停得住；不等待的节奏，几倍也还是不等', async () => {
    const ask = async (given: ReplayPace, slow?: number) => { const since = performance.now(); await read(await createReplayFetch(() => ({ text: '好', ...slow ? { slow } : {} }), given)('https://api.example.com/v1', { method: 'POST', headers: {}, body: body([]) })); return performance.now() - since; };
    const paced = { firstDelayMs: 40, chunkDelayMs: 0, chunkCharacters: 48 };
    expect(await ask(paced)).toBeLessThan(150); expect(await ask(paced, 6)).toBeGreaterThan(220); expect(await ask(REPLAY_INSTANT, 1000)).toBeLessThan(150);
    const control = new AbortController(), response = await createReplayFetch(() => ({ text: '好', slow: 1000 }), paced)('https://api.example.com/v1', { method: 'POST', headers: {}, body: body([]), signal: control.signal });
    setTimeout(() => control.abort(new Error('stopped by the learner')), 20); await expect(response.body!.getReader().read()).rejects.toThrow('stopped by the learner');
  });
  it('按节奏输出时可以中途停止', async () => {
    const control = new AbortController();
    const fetcher = createReplayFetch(() => ({ text: '一二三四五六七八九十'.repeat(20) }), { firstDelayMs: 0, chunkDelayMs: 20, chunkCharacters: 1 });
    const response = await fetcher('https://api.example.com/v1', { method: 'POST', headers: {}, body: body([]), signal: control.signal });
    const reader = response.body!.getReader();
    expect((await reader.read()).done).toBe(false);
    control.abort(new Error('stopped by the learner'));
    await expect((async () => { for (;;) if ((await reader.read()).done) return; })()).rejects.toThrow('stopped by the learner');
    // 已经停止的请求不会再开始回放。
    await expect(fetcher('https://api.example.com/v1', { method: 'POST', headers: {}, body: body([]), signal: control.signal })).rejects.toThrow('stopped by the learner');
  });
});
