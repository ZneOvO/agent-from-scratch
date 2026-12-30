// 体验模式用的回放宿主：模型的回复来自事先写好的脚本，不出网，也不需要 API key。
// 只换掉"模型回答什么"这一件事。请求照常组装，回复照常按 SSE 一段一段解析，
// read_webpage 照常读课程网页库，记录、上限和判分都走正式代码。
// 宿主的来源固定是 test：演示里的成绩不算数，也进不了正式的通关记录。
import type { JsonObject, Message } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import { createFetchTransport, type FetchLike } from './fetch-transport';
import { createHost, type IntegrationHost } from './host';
import { createHttpWebpageLibrary, createSnapshotWebpageSource, emptyWebpageLibrary, type WebpageLibrary } from './webpage-library';

/** 脚本能看到的请求：就是这次真正要发给模型的内容。 */
export interface ReplayRequest { messages: Message[]; tools: unknown[]; model: string }
export interface ReplayToolCall { name: string; arguments: JsonObject }
/** 一次回复：一段文字，或者一组工具请求（两者都给时先出文字）。 */
export interface ReplayReply { text?: string; toolCalls?: ReplayToolCall[];
  /** 回答之前的思考，先于文字和工具请求到达。 */
  reasoning?: string;
  /** 开口以前等的时间是平常的几倍，不写就是一倍。照节奏的 firstDelayMs 算，所以不等待的节奏（测试）几倍也还是不等。 */
  slow?: number;
  /** 这次调用用了多少 token。不写就和没返回用量的服务一样。演示里的数是按字数算的，不是真实用量。 */
  usage?: { inputTokens: number; outputTokens: number } }
/** 按请求内容给出这一次调用的回复。返回 undefined 表示脚本里没有这一步。 */
export type ReplayScript = (request: ReplayRequest) => ReplayReply | undefined;
/** 模拟逐字输出的节奏。两个延时都是 0 时不等待，测试和预先准备数据用。 */
export interface ReplayPace { firstDelayMs: number; chunkDelayMs: number; chunkCharacters: number }
export const REPLAY_PACE: ReplayPace = Object.freeze({ firstDelayMs: 450, chunkDelayMs: 28, chunkCharacters: 3 });
export const REPLAY_INSTANT: ReplayPace = Object.freeze({ firstDelayMs: 0, chunkDelayMs: 0, chunkCharacters: 48 });
export const REPLAY_FALLBACK_TEXT = '这一步不在演示脚本里。想接着学，先换回课堂原题再运行。输入框旁有“示例文字”时，点它就能换回。想试自己的问题，请退出演示并连接模型。';

export interface ReplayOptions {
  script: ReplayScript;
  /** 课程网页库所在的目录。和 library 都不给时，网页库是空的。 */
  webpageLibraryUrl?: string; library?: WebpageLibrary;
  pace?: ReplayPace | (() => ReplayPace);
}

const encoder = new TextEncoder();
const frame = (value: unknown) => encoder.encode(`data: ${typeof value === 'string' ? value : JSON.stringify(value)}\n\n`);
const delta = (content: Record<string, unknown>, finish: string | null = null) => ({ choices: [{ index: 0, delta: content, finish_reason: finish }] });
function pieces(text: string, size: number): string[] {
  const characters = [...text], result: string[] = [];
  for (let index = 0; index < characters.length; index += Math.max(1, size)) result.push(characters.slice(index, index + Math.max(1, size)).join(''));
  return result;
}
function sleep(ms: number, signal: AbortSignal | undefined): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal?.reason ?? new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
    if (signal?.aborted) stop(); else signal?.addEventListener('abort', stop, { once: true });
  });
}
function parseRequest(body: unknown): ReplayRequest {
  let value: unknown;
  try { value = typeof body === 'string' ? JSON.parse(body) : {}; } catch { value = {}; }
  const record = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
  return { messages: Array.isArray(record.messages) ? record.messages as Message[] : [], tools: Array.isArray(record.tools) ? record.tools : [], model: typeof record.model === 'string' ? record.model : '' };
}
function frames(reply: ReplayReply, pace: ReplayPace, sequence: number): Uint8Array[] {
  const result: Uint8Array[] = [], calls = reply.toolCalls ?? [];
  for (const piece of pieces(reply.reasoning ?? '', pace.chunkCharacters)) result.push(frame(delta({ reasoning_content: piece })));
  for (const piece of pieces(reply.text ?? '', pace.chunkCharacters)) result.push(frame(delta({ content: piece })));
  calls.forEach((call, index) => {
    // 和真实接口一样：先给出编号和工具名，参数再分几段到达。
    result.push(frame(delta({ tool_calls: [{ index, id: `demo-call-${sequence}-${index + 1}`, type: 'function', function: { name: call.name, arguments: '' } }] })));
    for (const piece of pieces(JSON.stringify(call.arguments), Math.max(pace.chunkCharacters * 4, 12))) result.push(frame(delta({ tool_calls: [{ index, function: { arguments: piece } }] })));
  });
  result.push(frame(delta({}, calls.length ? 'tool_calls' : 'stop')));
  if (reply.usage) result.push(frame({ choices: [], usage: { prompt_tokens: reply.usage.inputTokens, completion_tokens: reply.usage.outputTokens, total_tokens: reply.usage.inputTokens + reply.usage.outputTokens } }));
  result.push(frame('[DONE]'));
  return result;
}

/** 把脚本包装成一个 fetch：收到模型请求就回一段 SSE，按节奏一段一段给。 */
export function createReplayFetch(script: ReplayScript, pace: ReplayPace | (() => ReplayPace) = REPLAY_PACE): FetchLike {
  let sequence = 0;
  return async (_input, init) => {
    const signal = init.signal ?? undefined, current = typeof pace === 'function' ? pace() : pace;
    signal?.throwIfAborted();
    const reply = script(parseRequest(init.body)) ?? { text: REPLAY_FALLBACK_TEXT };
    const queue = frames(reply, current, ++sequence);
    let index = 0;
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          await sleep(index === 0 ? current.firstDelayMs * (reply.slow ?? 1) : current.chunkDelayMs, signal);
          if (index < queue.length) controller.enqueue(queue[index++]!);
          if (index >= queue.length) controller.close();
        } catch (error) { controller.error(error); }
      }
    });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
}

/** 体验模式的宿主。模型请求交给回放脚本，read_webpage 读课程网页库的快照。 */
export function createReplayIntegrations(credentials: TransportCredentials, options: ReplayOptions): IntegrationHost {
  const library = options.library ?? (options.webpageLibraryUrl === undefined ? emptyWebpageLibrary : createHttpWebpageLibrary(options.webpageLibraryUrl));
  return createHost('test', credentials, createFetchTransport(createReplayFetch(options.script, options.pace)), createSnapshotWebpageSource(library));
}
