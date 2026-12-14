// 阶段 0 技术验证的自检：把验证页面用的检查打成浏览器包，再放到一个没有 Node 专有全局对象的环境里运行。
// 用法：corepack pnpm phase0:verify
// 它不能代替真实浏览器。它能确认的是：浏览器包里不再依赖 Node 模块，引擎在只有 Web 标准接口时能走完整条路。
import { readFile } from 'node:fs/promises';
import { build } from 'vite';
import { patchedFiles, phase0Alias, phase0Plugins } from '../vite.phase0.config';
import type * as Checks from '../apps/web/phase0/checks';

const problems: string[] = [];
const report = (name: string, passed: boolean, detail: string) => { console.log(`${passed ? '通过' : '未通过'}  ${name}：${detail}`); if (!passed) problems.push(name); };

const output = await build({ configFile: false, root: '.', logLevel: 'warn', plugins: phase0Plugins(), resolve: { alias: phase0Alias },
  build: { write: false, minify: false, target: 'es2023', lib: { entry: 'apps/web/phase0/checks.ts', formats: ['iife'], name: '__phase0' } } });
const chunks = (Array.isArray(output) ? output : [output]).flatMap(item => 'output' in item ? item.output : []);
const code = chunks.flatMap(chunk => chunk.type === 'chunk' ? [chunk.code] : []).join('\n');
const external = chunks.flatMap(chunk => chunk.type === 'chunk' ? chunk.imports : []);
const leftovers = ['node:', '__vite-browser-external', 'require('].filter(marker => code.includes(marker));
report('浏览器包不依赖 Node 模块', external.length === 0 && leftovers.length === 0, `包大小 ${Math.round(code.length / 1024)} KB，外部依赖 ${external.length} 个${leftovers.length ? `，残留标记 ${leftovers.join('、')}` : ''}`);
console.log(`      构建时改写的源文件（阶段 1 要正式改）：${[...patchedFiles].sort().join('、')}`);

// 计时器在浏览器里返回数字，没有 .unref()。这里照浏览器的样子包一层。
const timers = new Map<number, NodeJS.Timeout>(); let nextTimer = 1;
const browserSetTimeout = (handler: () => void, ms?: number) => { const id = nextTimer++; timers.set(id, setTimeout(() => { timers.delete(id); handler(); }, ms)); return id; };
const browserClearTimeout = (id?: number) => { if (id === undefined) return; clearTimeout(timers.get(id)); timers.delete(id); };
// Buffer、process、require、module、setImmediate 传入 undefined：包里只要用到其中任何一个就会报错。
const load = new Function('Buffer', 'process', 'require', 'module', 'setImmediate', 'setTimeout', 'clearTimeout', `${code}\nreturn __phase0;`);
const checks = load(undefined, undefined, undefined, undefined, undefined, browserSetTimeout, browserClearTimeout) as typeof Checks;

const sha = await checks.checkSha256();
report('检查 2：同步 SHA-256 对照 WebCrypto', sha.passed, `${sha.comparisons} 组对照，${sha.mismatches.length} 组不一致，2 MiB 用时 ${sha.largeInputMs} 毫秒`);

const directory = 'apps/web/phase0/public/webpage-library';
const index = JSON.parse(await readFile(`${directory}/index.json`, 'utf8')) as { pages: { url: string; file: string }[] };
const fromDisk: Checks.WebpageLibrary = async url => { const page = index.pages.find(item => checks.snapshotKey(item.url) === url); return page ? JSON.parse(await readFile(`${directory}/${page.file}`, 'utf8')) : undefined; };
checks.configureWebpageLibrary(fromDisk);
for (const caseId of ['tool-introduction', 'tool-floatingpoint'] as const) {
  const result = await checks.checkLevelThreeScripted(caseId);
  report(`检查 3：第三关参考方案（脚本模型，${caseId}）`, result.passed, `阶段 ${result.run.stage}，运行 ${result.run.report?.status ?? '无'}，判分 ${result.run.grade?.outcome ?? '无'}，读到《${result.outputTitle ?? '无'}》${result.outputTextCharacters ?? 0} 字，调用 ${result.run.calls.map(call => `${call.kind}:${call.status}`).join('、')}${result.passed ? '' : `；${JSON.stringify(result.run.grade?.diagnostics ?? result.run.diagnostics)}`}`);
}

checks.configureWebpageLibrary(async () => undefined);
const missing = await checks.checkLevelThreeScripted();
// 工具出错时现有判分器给出"无法判定"，和现在后端读网页遇到 HTTP 错误时一样。
report('没有快照的网址：运行不中断，也不会判为通过', missing.run.report?.status === 'completed' && !!missing.run.grade && missing.run.grade.outcome !== 'success', `运行 ${missing.run.report?.status ?? '无'}，判分 ${missing.run.grade?.outcome ?? '无'}（${missing.run.grade?.diagnostics.map(item => item.code).join('、') ?? ''}）`);
checks.configureWebpageLibrary(fromDisk);

const one = await checks.checkLevelOneScripted();
report('第一关最小画布（脚本模型，检查 4b 要走的路）', one.passed && one.output === '脚本模型的回复：一二三，😀 完。', `运行 ${one.run.report?.status ?? '无'}，判分 ${one.run.grade?.outcome ?? '无'}，输出 ${JSON.stringify(one.output)}`);

// fetch 传输层：用假的 fetch 返回一个真正的 Response 流。确认请求的样子、流式读取，以及结果里没有泄露密钥。
const fakeSecret = 'sk-phase0-not-a-real-key-0123456789';
const seen: { url: string; authorization: string | null; redirect: string | undefined; credentials: string | undefined }[] = [];
const scripted = checks.createScriptedModelTransport();
const fakeFetch = async (url: string, init: RequestInit) => {
  seen.push({ url, authorization: new Headers(init.headers).get('authorization'), redirect: init.redirect, credentials: init.credentials });
  const inner = await scripted.open({ url, method: 'POST', body: String(init.body), signal: init.signal!, maxDownloadBytes: 1e9, maxDecodedBytes: 1e9, maxRedirects: 0, onSent() {} });
  const iterator = inner.body[Symbol.asyncIterator]();
  return new Response(new ReadableStream<Uint8Array>({ async pull(controller) { const item = await iterator.next(); if (item.done) controller.close(); else controller.enqueue(item.value); } }), { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
};
const viaFetch = await checks.checkLevelThreeReal(fakeSecret, checks.DEEPSEEK, () => false, 'tool-introduction', fakeFetch);
const request = seen[0];
report('fetch 传输层（假的 fetch + 真的 Response 流）', viaFetch.passed && seen.length === 1 && request?.url === 'https://api.deepseek.com/chat/completions' && request.authorization === `Bearer ${fakeSecret}` && request.redirect === 'error' && request.credentials === 'omit',
  `判分 ${viaFetch.run.grade?.outcome ?? '无'}，请求 ${seen.length} 次，地址 ${request?.url ?? '无'}，禁止跳转 ${request?.redirect === 'error'}，收到 ${viaFetch.stream.chunks} 个分片`);
report('结果里没有密钥', !JSON.stringify(viaFetch).includes(fakeSecret), '在整份结果里搜索测试用的假密钥');

console.log(problems.length ? `\n有 ${problems.length} 项未通过。` : '\n自检全部通过。真实浏览器里的四项检查仍需在验证页面上完成。');
// 引擎留有半小时的保留计时器。浏览器里没有影响，这里直接结束进程。
process.exit(problems.length ? 1 : 0);
