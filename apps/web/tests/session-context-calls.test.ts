// 上下文页读的是会话存档：真的跑两次，再看每次调用带了什么。
import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { gate, until } from '../../../tests/fixtures/level05/page';
import { contextUsage } from '../src/context/context-usage';
import { sessionContextCalls } from '../src/levels/session/presentation';
import { compactionOptions, withCompactionOptions } from '../../../packages/authoring/src';
import { contextReference, CONTEXT_MODEL_CALLS } from '../../../packages/levels/src/context-management';
import { RAIN_NIGHT_PIECES } from '../../../packages/levels/src/rain-night';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { WireStep } from '../../../tests/fixtures/level05/page';

const closes: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of closes.splice(0)) await close(); });
/** 让假线路像真的服务那样，在最后返回用量。 */
function withUsage(wire: ReturnType<typeof sessionWire>, usages: { prompt_tokens: number; completion_tokens: number }[]): ReturnType<typeof sessionWire> {
  let index = 0;
  return { ...wire, dispatch: async request => {
    const response = await wire.dispatch(request); if (request.method !== 'POST') return response;
    const decoder = new TextDecoder(); let text = ''; for await (const chunk of response.body) text += decoder.decode(chunk);
    const body = text.replace('data: [DONE]', `data: ${JSON.stringify({ choices: [], usage: usages[index++] })}\n\ndata: [DONE]`);
    return { ...response, body: { async *[Symbol.asyncIterator]() { yield new TextEncoder().encode(body); } } };
  } };
}

it('按发送先后列出每次调用，跨运行编号；第二次运行带着第一次存下的对话', async () => {
  const url = 'https://yizhan.example/cabinet/mailing-rules';
  const wire = withUsage(sessionWire({ steps: [{ urls: [url] }, { text: '第一次的回答' }, { text: '第二次的回答' }] }), [{ prompt_tokens: 350, completion_tokens: 51 }, { prompt_tokens: 4857, completion_tokens: 400 }, { prompt_tokens: 5300, completion_tokens: 60 }]);
  const solution = sessionSolution(3), page = await sessionPage({ wire, solution }); closes.push(page.close);
  await page.control.create('A', 'mailing'); const configuration = await page.configure(solution);
  await page.runTask(configuration, '读资料'); await page.runTask(configuration, '整理成速查版');

  const calls = sessionContextCalls(page.archive()), usages = calls.map(call => { const content = call.read()!; return contextUsage(content.request, content.usage, content.firstRequest); });
  expect(calls.map(call => call.run)).toEqual([1, 1, 2]); expect(new Set(calls.map(call => call.id)).size).toBe(3);
  expect(usages.map(usage => [usage.inputTokens, usage.outputTokens, usage.estimated])).toEqual([[350, 51, false], [4857, 400, false], [5300, 60, false]]);
  expect(usages.map(usage => usage.parts.some(part => part.id === 'toolResult'))).toEqual([false, true, true]);
  // 第一次运行开始时没有之前的对话；第二次带着整段。
  expect(usages[0]!.earlierTokens).toBe(0); expect(usages[1]!.earlierTokens).toBe(0); expect(usages[2]!.earlierTokens).toBeGreaterThan(4000);
}, 60_000);

it('第几次运行照他跑过的数：前一次什么都没存下，这一次也是第 2 次', async () => {
  const wire = sessionWire({ steps: [{ text: '没人记' }, { text: '记下了' }] }), page = await sessionPage({ wire, solution: sessionSolution(1) }); closes.push(page.close);
  await page.control.create('A', 'mailing'); await page.runTask(await page.configure(sessionSolution(1)), '第一回'); await page.runTask(await page.configure(sessionSolution(3)), '第二回');
  expect(page.archive().reports).toHaveLength(2); expect(sessionContextCalls(page.archive()).map(call => call.run)).toEqual([2]);
}, 60_000);

it('第几次运行照对话里数得出来的数：停掉的算一次，手动压缩不算', async () => {
  const held = gate(); let calls = 0;
  const wire = sessionWire({ steps: [{ text: '第一次说完' }, { text: '停掉的' }, { text: '写好的摘要' }, { text: '第三次说完' }], beforeModel: async () => { if (++calls === 2) await held.wait; } });
  const solution = contextReference(sessionSolution(5), 3), page = await sessionPage({ levelId: 'context-management', solution, wire }); closes.push(page.close);
  const configure = () => page.configure(withCompactionOptions(solution, { ...compactionOptions(solution)!, keepRecentTokens: 0 }), { maxModelCalls: CONTEXT_MODEL_CALLS.default });
  await page.control.create('暴雨夜', 'rain-night'); await page.runTask(await configure(), '第一回');
  // 第二回刚叫她就停掉：她一句都没说完，什么都没存下，可是对话里看得见这一次。
  const second = page.runTask(await configure(), '第二回'); await until(() => calls, count => count === 2); await page.control.stop(); held.release(); await second.catch(() => {}); await page.settle();
  await page.control.compact(await configure()); await page.settle(); expect(page.archive().context!.compactions).toHaveLength(1);
  await page.runTask(await configure(), '第三回'); expect(page.archive().reports).toHaveLength(3); expect(sessionContextCalls(page.archive()).map(call => call.run)).toEqual([1, 3]);
}, 60_000);

it('放不下、停掉的那一次也列出来：刚读回来的都在里面，数用那次真实的；一上来就放不下的、压缩完还放不下的也一样', async () => {
  const url = (index: number) => RAIN_NIGHT_PIECES[index - 1]!.url, read = (index: number, input: number): WireStep => ({ urls: [url(index)], usage: { input, output: 40 } }), full = (input: number): WireStep => ({ text: '会被丢掉', usage: { input, output: 300 } });
  const page = await sessionPage({ levelId: 'context-management', solution: contextReference(sessionSolution(5), 2), wire: sessionWire({ steps: [read(1, 900), read(2, 2200), full(12_500), full(12_900), { text: '写好的摘要', usage: { input: 12_000, output: 100 } }, full(12_700), { text: '这次说完了', usage: { input: 800, output: 30 } }] }) }); closes.push(page.close);
  await page.control.create('暴雨夜', 'rain-night'); const run = async (round: number, text: string) => page.runTask(await page.configure(contextReference(sessionSolution(5), round), { maxModelCalls: CONTEXT_MODEL_CALLS.default }), text);
  const shown = () => sessionContextCalls(page.archive()).map(call => { const content = call.read()!, usage = contextUsage(content.request, content.usage, content.firstRequest); return { run: call.run, stopped: !!call.stopped, tokens: usage.inputTokens, reads: RAIN_NIGHT_PIECES.filter(piece => content.request.messages.some(message => message.role === 'tool' && message.content.includes(piece.url))).length, parts: usage.parts.map(part => part.id), asked: content.request.messages.filter(message => message.role === 'user').map(message => message.content) }; });
  // 读了两份以后放不下：第二份在停掉的那一次里才看得到。
  await run(2, '顺着读'); expect(shown().map(({ run: at, stopped, tokens, reads }) => [at, stopped, tokens, reads])).toEqual([[1, false, 900, 0], [1, false, 2200, 1], [1, true, 12_500, 2]]);
  expect(shown().at(-1)!.parts).toEqual(['system', 'tools', 'user', 'assistant', 'toolResult']); expect(shown().at(-1)!.asked).toEqual(['顺着读']);
  // 再跑一次，一上来就放不下：带着以前的对话和这次的话。上一次停掉的数还在。
  await run(2, '再跑一次'); expect(shown().slice(2).map(({ run: at, stopped, tokens, reads, asked }) => [at, stopped, tokens, reads, asked])).toEqual([[1, true, 12_500, 2, ['顺着读']], [2, true, 12_900, 2, ['顺着读', '再跑一次']]]);
  // 先自动压缩，压完还是放不下：带的是摘要。
  const tidy = contextReference(sessionSolution(5), 4); await page.runTask(await page.configure(withCompactionOptions(tidy, { ...compactionOptions(tidy)!, keepRecentTokens: 0 }), { maxModelCalls: CONTEXT_MODEL_CALLS.default }), '第三次'); const third = shown().at(-1)!; expect([third.run, third.stopped, third.tokens]).toEqual([3, true, 12_700]); expect(third.parts).toContain('summary'); expect(third.asked).toContain('第三次');
  // 后来跑成了：停掉的几次还在原来的位置。
  await run(2, '第四次'); expect(shown().map(({ run: at, stopped }) => [at, stopped])).toEqual([[1, false], [1, false], [1, true], [2, true], [3, true], [4, false]]);
}, 90_000);
