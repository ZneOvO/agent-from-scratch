// 上下文页读的是会话存档：真的跑两次，再看每次调用带了什么。
import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { contextUsage } from '../src/context/context-usage';
import { sessionContextCalls } from '../src/levels/session/presentation';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';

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
  const url = 'https://docs.python.org/3/tutorial/introduction.html';
  const wire = withUsage(sessionWire({ steps: [{ urls: [url] }, { text: '第一次的回答' }, { text: '第二次的回答' }] }), [{ prompt_tokens: 350, completion_tokens: 51 }, { prompt_tokens: 4857, completion_tokens: 400 }, { prompt_tokens: 5300, completion_tokens: 60 }]);
  const solution = sessionSolution(3), page = await sessionPage({ wire, solution }); closes.push(page.close);
  await page.control.create('A', 'arithmetic'); const configuration = await page.configure(solution);
  await page.runTask(configuration, '读教程'); await page.runTask(configuration, '整理成速查版');

  const calls = sessionContextCalls(page.archive()), usages = calls.map(call => { const content = call.read()!; return contextUsage(content.request, content.usage, content.firstRequest); });
  expect(calls.map(call => call.run)).toEqual([1, 1, 2]); expect(new Set(calls.map(call => call.id)).size).toBe(3);
  expect(usages.map(usage => [usage.inputTokens, usage.outputTokens, usage.estimated])).toEqual([[350, 51, false], [4857, 400, false], [5300, 60, false]]);
  expect(usages.map(usage => usage.parts.some(part => part.id === 'toolResult'))).toEqual([false, true, true]);
  // 第一次运行开始时没有之前的对话；第二次带着整段。
  expect(usages[0]!.earlierTokens).toBe(0); expect(usages[1]!.earlierTokens).toBe(0); expect(usages[2]!.earlierTokens).toBeGreaterThan(4000);
}, 60_000);
