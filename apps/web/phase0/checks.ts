// 阶段 0 技术验证的四项检查。这个文件不碰 DOM，页面和 Node 里的自检脚本都能调用。
import type { CanvasEdge, CanvasGraph, CanvasNode, JsonObject } from '@agent-learning/contracts';
import { sha256Hex } from '../../../packages/contracts/src/sha256';
import { createFetchTransport, type FetchLike } from '../../../packages/integrations/src/fetch-transport';
import type { PublicRequest, PublicResponse, PublicTransport } from '../../../packages/integrations/src/transport';
import { READ_WEBPAGE_DECLARATION } from '../../../packages/integrations/src/webpage';
import { createHttpWebpageLibrary, emptyWebpageLibrary, snapshotKey, type WebpageLibrary } from '../../../packages/integrations/src/webpage-library';
import { canvasFixedInput, getCanvasTask } from '../../../packages/levels/src/canvas-tasks';
import { runCanvas, type CanvasRunResult } from './engine';

export { createHttpWebpageLibrary, snapshotKey };
export type { WebpageLibrary, CanvasRunResult };

// 验证页面和自检脚本各自决定网页库从哪读（页面读同站文件，自检读磁盘），在这里登记一次，下面的检查都用它。
let library: WebpageLibrary = emptyWebpageLibrary;
export function configureWebpageLibrary(next: WebpageLibrary): void { library = next; }
const webpages: WebpageLibrary = (url, signal) => library(url, signal);

// ---------- 检查 2：同步 SHA-256 对照 WebCrypto ----------

export interface Sha256CheckResult { passed: boolean; comparisons: number; mismatches: string[]; largeInputMs: number }
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
export async function checkSha256(): Promise<Sha256CheckResult> {
  const encoder = new TextEncoder(), mismatches: string[] = []; let comparisons = 0;
  const compareBytes = async (label: string, bytes: Uint8Array<ArrayBuffer>) => {
    comparisons++;
    if (sha256Hex(bytes) !== hex(await crypto.subtle.digest('SHA-256', bytes))) mismatches.push(label);
  };
  // 0 到 300 字节：覆盖填充规则的每一种边界（55、56、63、64、119、120 等）。
  for (let length = 0; length <= 300; length++) await compareBytes(`长度 ${length}`, Uint8Array.from({ length }, (_, index) => (index * 31 + length) & 0xff));
  for (const length of [1023, 1024, 4096, 65_537, 1_000_000]) { const bytes = new Uint8Array(length); for (let i = 0; i < length; i++) bytes[i] = (i * 2_654_435_761) >>> 24; await compareBytes(`长度 ${length}`, bytes); }
  // 字符串按 UTF-8 编码后再算：和调用证据摘要的算法一致。
  for (const text of ['', 'abc', '从零开始的 Agent 学习', '表情 😀 和组合字符 é', JSON.stringify({ title: 'An Informal Introduction to Python', blocks: [{ kind: 'code', text: '>>> 17 // 3\n5' }] })]) {
    comparisons++;
    if (sha256Hex(text) !== hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)))) mismatches.push(`字符串 ${JSON.stringify(text.slice(0, 20))}`);
  }
  const large = new Uint8Array(2 * 1024 * 1024).fill(7), startedAt = performance.now();
  sha256Hex(large);
  return { passed: mismatches.length === 0, comparisons, mismatches, largeInputMs: Math.round(performance.now() - startedAt) };
}

// ---------- 画布 ----------

const node = (id: string, kind: string, config: JsonObject = {}): CanvasNode => ({ id, kind, config, version: '2.0.0' });
const edge = (id: string, from: string, out: string, to: string, port: string): CanvasEdge => ({ id, kind: 'data', from: { nodeId: from, port: out }, to: { nodeId: to, port } });
export interface ModelTarget { endpoint: string; model: string }
export const DEEPSEEK: ModelTarget = { endpoint: 'https://api.deepseek.com', model: 'deepseek-flash' };
const modelBinding = (target: ModelTarget) => ({ bindingId: 'model', kind: 'model' as const, endpoint: target.endpoint, model: target.model, options: { thinking: 'disabled' as const } });
const parameters = READ_WEBPAGE_DECLARATION.function.parameters;

/** 第三关参考方案。和 tests/fixtures/canvas.ts 里 fixtureCanvas('call-tools') 是同一张图。 */
export function levelThreeReferenceGraph(target: ModelTarget = DEEPSEEK): CanvasGraph {
  return { version: '2.0.0', entryNodeId: null,
    nodes: [
      node('current', 'input.current'), node('past', 'input.history'),
      node('system', 'system.prompt', { text: '读取用户所给全部网页。基于真实结果按用户要求输出纯 JSON 知识卡片；无需重复读取。' }),
      node('compose', 'messages.build'),
      node('call', 'llm.call', { bindingId: 'model', maxOutputTokens: 512, tools: [], requiredCapabilities: ['streaming', 'toolCalls'] }),
      node('output', 'output'),
      node('definitions', 'tools.define', { tools: JSON.parse(JSON.stringify([READ_WEBPAGE_DECLARATION])) as JsonObject[] }),
      node('tool', 'tools.execute', { bindings: [{ name: 'read_webpage', bindingId: 'web', parameters: JSON.parse(JSON.stringify(parameters)) as JsonObject }], maxRequests: 2 })
    ],
    edges: [
      edge('current-compose', 'current', 'text', 'compose', 'currentInput'), edge('history-compose', 'past', 'messages', 'compose', 'history'), edge('system-compose', 'system', 'text', 'compose', 'system'),
      edge('compose-call', 'compose', 'messages', 'call', 'messages'), edge('definitions-call', 'definitions', 'tools', 'call', 'tools'),
      edge('call-tool', 'call', 'toolRequests', 'tool', 'toolRequests'), edge('tool-output', 'tool', 'results', 'output', 'toolResults')
    ],
    bindings: [modelBinding(target), { bindingId: 'web', kind: 'tool', tool: 'read_webpage', version: '1.0.0', schema: parameters }] };
}
/** 第一关的最小画布：本轮用户消息 → LLM Call → 实际输出。后台标签页检查用它拿一段长回复。 */
export function levelOneGraph(target: ModelTarget = DEEPSEEK, maxOutputTokens = 2048): CanvasGraph {
  return { version: '2.0.0', entryNodeId: null,
    nodes: [node('current', 'input.current'), node('call', 'llm.call', { bindingId: 'model', maxOutputTokens, tools: [], requiredCapabilities: ['streaming'] }), node('output', 'output')],
    edges: [edge('input', 'current', 'text', 'call', 'text'), edge('answer', 'call', 'text', 'output', 'text')],
    bindings: [modelBinding(target)] };
}

// ---------- 传输层：脚本模型、记录分片 ----------

/** 不联网的脚本模型，按 Chat Completions 的流式格式回复：请求里带工具时回一条 read_webpage 工具请求，否则回一段文字。 */
export function createScriptedModelTransport(): PublicTransport & { requests: number } {
  const encoder = new TextEncoder();
  const chunk = (delta: object, finish: string | null = null) => `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
  const transport = { requests: 0, async open(input: PublicRequest): Promise<PublicResponse> {
    transport.requests++; input.onSent();
    const body = JSON.parse(input.body ?? '{}') as { messages?: { role: string; content: unknown }[]; tools?: unknown[] };
    const text = (body.messages ?? []).filter(message => message.role === 'user').map(message => String(message.content)).join('\n');
    const events = [chunk({ role: 'assistant', content: '' })];
    if (body.tools?.length) {
      const url = /https:\/\/docs\.python\.org\/[a-zA-Z0-9/._-]+/.exec(text)?.[0] ?? 'https://docs.python.org/3/';
      const args = JSON.stringify({ url }), middle = Math.floor(args.length / 2);
      events.push(
        chunk({ tool_calls: [{ index: 0, id: 'phase0-tool-1', type: 'function', function: { name: 'read_webpage', arguments: '' } }] }),
        chunk({ tool_calls: [{ index: 0, function: { arguments: args.slice(0, middle) } }] }),
        chunk({ tool_calls: [{ index: 0, function: { arguments: args.slice(middle) } }] }),
        chunk({}, 'tool_calls'));
    } else {
      for (const part of ['脚本模型的回复：', '一二三，', '😀 完。']) events.push(chunk({ content: part }));
      events.push(chunk({}, 'stop'));
    }
    events.push(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 120, completion_tokens: 24, total_tokens: 144 } })}\n\n`, 'data: [DONE]\n\n');
    // 故意切成不整齐的小块：分片边界会落在一条事件的中间，也会落在一个多字节字符的中间。
    const bytes = encoder.encode(events.join('')), pieces: Uint8Array[] = [];
    for (let offset = 0; offset < bytes.length; offset += 37) pieces.push(bytes.slice(offset, offset + 37));
    return { requestedUrl: input.url, finalUrl: input.url, redirectChain: [], status: 200, headers: { 'content-type': 'text/event-stream' },
      body: { async *[Symbol.asyncIterator]() { for (const piece of pieces) { await Promise.resolve(); yield piece; } } }, close: async () => {} };
  } };
  return transport;
}

export interface ChunkTiming { atMs: number; bytes: number; hidden: boolean }
export interface StreamTimings { status: number | null; chunks: number; bytes: number; durationMs: number; hiddenChunks: number; hiddenMs: number; longestGapMs: number; longestHiddenGapMs: number }
export type Visibility = () => boolean;
/** 包一层传输，记下每个分片到达的时间，以及当时标签页是不是在后台。 */
export function recordChunks(inner: PublicTransport, isHidden: Visibility, sink: (timing: ChunkTiming, status: number) => void): PublicTransport {
  return { async open(input) {
    const response = await inner.open(input), startedAt = performance.now();
    async function* body(): AsyncGenerator<Uint8Array> { for await (const chunk of response.body) { sink({ atMs: performance.now() - startedAt, bytes: chunk.byteLength, hidden: isHidden() }, response.status); yield chunk; } }
    return { ...response, body: body() };
  } };
}
export function summarizeChunks(timings: ChunkTiming[], status: number | null): StreamTimings {
  let longestGapMs = 0, longestHiddenGapMs = 0, hiddenMs = 0;
  timings.forEach((timing, index) => {
    const gap = timing.atMs - (index ? timings[index - 1]!.atMs : 0);
    longestGapMs = Math.max(longestGapMs, gap);
    if (timing.hidden) { hiddenMs += gap; longestHiddenGapMs = Math.max(longestHiddenGapMs, gap); }
  });
  return { status, chunks: timings.length, bytes: timings.reduce((total, timing) => total + timing.bytes, 0), durationMs: Math.round(timings.at(-1)?.atMs ?? 0), hiddenChunks: timings.filter(timing => timing.hidden).length, hiddenMs: Math.round(hiddenMs), longestGapMs: Math.round(longestGapMs), longestHiddenGapMs: Math.round(longestHiddenGapMs) };
}

// ---------- 检查 3 和检查 1：第三关参考方案 ----------

export type LevelThreeCase = 'tool-introduction' | 'tool-floatingpoint';
export interface LevelThreeResult { passed: boolean; run: CanvasRunResult; outputTitle: string | null; outputUrl: string | null; outputTextCharacters: number | null }
function summarizeLevelThree(run: CanvasRunResult): LevelThreeResult {
  const first = Array.isArray(run.report?.outputs.result) ? run.report.outputs.result[0] : null;
  const value = first && typeof first === 'object' && !Array.isArray(first) && first.status === 'success' && first.value && typeof first.value === 'object' && !Array.isArray(first.value) ? first.value : null;
  return { passed: run.stage === 'graded' && run.grade?.outcome === 'success', run,
    outputTitle: typeof value?.title === 'string' ? value.title : null, outputUrl: typeof value?.requestedUrl === 'string' ? value.requestedUrl : null,
    outputTextCharacters: typeof value?.textContent === 'string' ? value.textContent.length : null };
}
/** 检查 3：脚本模型（不联网、不用 key）+ 网页库快照 + 原判分器。 */
export async function checkLevelThreeScripted(caseId: LevelThreeCase = 'tool-introduction'): Promise<LevelThreeResult> {
  const task = getCanvasTask('call-tools', caseId)!;
  return summarizeLevelThree(await runCanvas({ levelId: 'call-tools', graph: levelThreeReferenceGraph(), input: task.input, caseId, origin: 'test', transport: createScriptedModelTransport(), webpages, secret: 'phase0-scripted-placeholder' }));
}
/** 自检用：第一关最小画布 + 脚本模型。确认后台标签页检查（4b）要走的那条路在浏览器构建里能跑通。 */
export async function checkLevelOneScripted(): Promise<{ passed: boolean; run: CanvasRunResult; output: string | null }> {
  const run = await runCanvas({ levelId: 'connect-model', graph: levelOneGraph(), input: canvasFixedInput(LONG_REPLY_PROMPT), caseId: null, origin: 'test', transport: createScriptedModelTransport(), webpages, secret: 'phase0-scripted-placeholder' });
  const output = run.report?.outputs.result;
  return { passed: run.stage === 'graded' && run.grade?.outcome === 'success', run, output: typeof output === 'string' ? output : null };
}
/** 检查 1：真实模型。key 只经过内存里的凭据对象，结果里的内容已由引擎脱敏。 */
export async function checkLevelThreeReal(secret: string, target: ModelTarget, isHidden: Visibility, caseId: LevelThreeCase = 'tool-introduction', fetchImpl?: FetchLike): Promise<LevelThreeResult & { stream: StreamTimings }> {
  const task = getCanvasTask('call-tools', caseId)!, timings: ChunkTiming[] = []; let status: number | null = null;
  const transport = recordChunks(createFetchTransport(fetchImpl), isHidden, (timing, code) => { timings.push(timing); status = code; });
  const run = await runCanvas({ levelId: 'call-tools', graph: levelThreeReferenceGraph(target), input: task.input, caseId, origin: 'real', transport, webpages, secret });
  return { ...summarizeLevelThree(run), stream: summarizeChunks(timings, status) };
}

// ---------- 检查 4：后台标签页里流式输出不中断 ----------

export interface BackgroundResult { passed: boolean; completed: boolean; reason: string; stream: StreamTimings; run: CanvasRunResult | null; outputCharacters: number | null }
/** 判定规则：流正常结束，后台期间至少收到 5 个分片且累计 5 秒以上，后台期间没有超过 10 秒的停顿。 */
export function judgeBackground(stream: StreamTimings, completed: boolean): { passed: boolean; reason: string } {
  if (!completed) return { passed: false, reason: '流没有正常结束。' };
  if (stream.hiddenChunks < 5 || stream.hiddenMs < 5000) return { passed: false, reason: '后台期间收到的分片太少，无法判断。请点开始后立刻切到别的标签页，等标题变成"完成"再回来。' };
  if (stream.longestHiddenGapMs > 10_000) return { passed: false, reason: `后台期间出现了 ${stream.longestHiddenGapMs} 毫秒的停顿。` };
  return { passed: true, reason: '后台期间分片持续到达，流正常结束。' };
}
/** 4a：不用 key。读开发服务器提供的一条慢速流（约 40 秒）。只验证"fetch 流式读取在后台不中断"。 */
export async function checkBackgroundLocal(url: string, isHidden: Visibility, signal: AbortSignal): Promise<BackgroundResult> {
  const timings: ChunkTiming[] = [], startedAt = performance.now(); let completed = false, status: number | null = null;
  try {
    const response = await fetch(url, { signal, cache: 'no-store' }); status = response.status;
    const reader = response.body!.getReader(), decoder = new TextDecoder(); let text = '';
    for (;;) { const item = await reader.read(); if (item.done) break; timings.push({ atMs: performance.now() - startedAt, bytes: item.value.byteLength, hidden: isHidden() }); text += decoder.decode(item.value, { stream: true }); }
    completed = response.ok && text.includes('data: [DONE]');
  } catch { /* 读取中断：completed 保持 false。 */ }
  const stream = summarizeChunks(timings, status);
  return { ...judgeBackground(stream, completed), completed, stream, run: null, outputCharacters: null };
}
// 回复要长到能在后台待够 5 秒。2026-12-14 实测：数到 400 只用了 1.7 秒（799 个 token、230 KB），所以改成数到 2000，实测约 9 秒（5000 个 token、1.44 MB）。
// 也不能再长很多：一次运行最多接收 2 MiB，按每个 token 约 287 字节算，大约 7300 个 token 就到顶。
export const LONG_REPLY_PROMPT = '请从 1 数到 2000，每行只写一个数字，不要写任何别的内容，也不要省略。';
/** 4b：真实模型。走完整引擎，让模型输出一段长回复。 */
export async function checkBackgroundReal(secret: string, target: ModelTarget, isHidden: Visibility): Promise<BackgroundResult> {
  const timings: ChunkTiming[] = []; let status: number | null = null;
  const transport = recordChunks(createFetchTransport(), isHidden, (timing, code) => { timings.push(timing); status = code; });
  const run = await runCanvas({ levelId: 'connect-model', graph: levelOneGraph(target, 8192), input: canvasFixedInput(LONG_REPLY_PROMPT), caseId: null, origin: 'real', transport, webpages, secret });
  const stream = summarizeChunks(timings, status), completed = run.report?.status === 'completed';
  const output = run.report?.outputs.result;
  return { ...judgeBackground(stream, completed), completed, stream, run, outputCharacters: typeof output === 'string' ? output.length : null };
}
