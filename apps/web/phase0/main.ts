// 阶段 0 技术验证页面。只负责界面，检查本身在 checks.ts。
import { checkBackgroundLocal, checkBackgroundReal, checkLevelThreeReal, checkLevelThreeScripted, checkSha256, configureWebpageLibrary, snapshotKey, DEEPSEEK } from './checks';

type State = 'idle' | 'busy' | 'pass' | 'fail';
const results: Record<string, unknown> = {};
const app = document.querySelector<HTMLDivElement>('#app')!;
const isHidden = () => document.visibilityState === 'hidden';
const labels: Record<State, string> = { idle: '还没运行', busy: '运行中', pass: '通过', fail: '未通过' };

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag); node.textContent = text; if (className) node.className = className; return node;
}
function card(id: string, title: string, description: string) {
  const section = element('section'), heading = element('h2', title), badge = element('span', labels.idle, 'badge'), summary = element('p'), detail = element('pre');
  heading.append(badge); detail.hidden = true;
  const controls = element('div');
  section.append(heading, element('p', description, 'hint'), controls, summary, detail); app.append(section);
  return { controls, set(state: State, text: string, data?: unknown) {
    badge.textContent = labels[state]; badge.className = `badge ${state}`; summary.textContent = text;
    if (data !== undefined) { detail.hidden = false; detail.textContent = JSON.stringify(data, null, 2); results[id] = { passed: state === 'pass', summary: text, data }; }
  } };
}
const message = (error: unknown) => error instanceof Error ? `${error.name}: ${error.message}` : String(error);

// 课程网页库：同站静态文件。
let index: Promise<{ pages: { url: string; file: string }[] }> | undefined;
configureWebpageLibrary(async (url, signal) => {
  index ??= fetch('./webpage-library/index.json', { cache: 'no-store' }).then(response => response.json());
  const page = (await index).pages.find(item => snapshotKey(item.url) === url);
  if (!page) return undefined;
  const response = await fetch(`./webpage-library/${page.file}`, { signal, cache: 'no-store' });
  return response.ok ? response.json() : undefined;
});

// ---------- 检查 2 ----------
const sha = card('check2', '检查 2：自带的同步 SHA-256 和 WebCrypto 结果一致', '自动运行。对 0 到 300 字节的每一种长度、几个大输入和几个中文字符串，分别用两种实现计算并比较。');
async function runSha() {
  sha.set('busy', '正在比较…');
  try { const result = await checkSha256(); sha.set(result.passed ? 'pass' : 'fail', `${result.comparisons} 组对照，${result.mismatches.length} 组不一致。2 MiB 输入用时 ${result.largeInputMs} 毫秒。`, result); }
  catch (error) { sha.set('fail', `运行出错：${message(error)}`, { error: message(error) }); }
}

// ---------- 检查 3 ----------
const scripted = card('check3', '检查 3：第三关参考方案在浏览器里编译、运行、读网页库快照并判分', '自动运行。模型用不联网的脚本代替，其余都是原来的引擎：编译器、运行时、对话接口适配器的流式解析、证据记录和判分器。网页快照目前是占位内容。');
async function runScripted() {
  scripted.set('busy', '正在运行…');
  try {
    const result = await checkLevelThreeScripted();
    scripted.set(result.passed ? 'pass' : 'fail', `运行状态 ${result.run.report?.status ?? '无'}，判分 ${result.run.grade?.outcome ?? '无'}。读到《${result.outputTitle ?? '无'}》，正文 ${result.outputTextCharacters ?? 0} 字。`, result);
  } catch (error) { scripted.set('fail', `运行出错：${message(error)}`, { error: message(error) }); }
}

// ---------- key 输入 ----------
const keySection = element('section');
keySection.append(element('h2', '真实模型的连接（检查 1 和检查 4b 用）'), element('p', 'key 只留在这个页面的内存里：不写入浏览器存储，不出现在下面的结果里，刷新或关掉页面就没了。它只会发往下面填写的服务地址。', 'hint'));
const endpoint = element('input'), model = element('input'), secret = element('input');
endpoint.value = DEEPSEEK.endpoint; model.value = DEEPSEEK.model; secret.type = 'password'; secret.autocomplete = 'off'; secret.placeholder = '在这里粘贴你的 API key';
for (const [text, input] of [['服务地址 ', endpoint], ['型号 ', model], ['API key ', secret]] as const) { const label = element('label', text); label.append(input); keySection.append(label); }
app.append(keySection);
const connection = () => ({ secret: secret.value.trim(), target: { endpoint: endpoint.value.trim(), model: model.value.trim() } });
const scrub = (value: unknown, key: string): unknown => JSON.parse(JSON.stringify(value).split(key).join('[已隐去]'));

// ---------- 检查 1 ----------
const real = card('check1', '检查 1：在真实浏览器里用 fetch 流式调用模型，并完成一次工具调用', '需要 key。用第三关参考方案的画布跑正式题"读取 Python 入门页"：真实模型流式返回一条读网页的请求，程序读网页库快照，判分器判分。');
const realButton = element('button', '运行检查 1'); real.controls.append(realButton);
realButton.onclick = async () => {
  const { secret: key, target } = connection();
  if (!key) { real.set('fail', '请先在上面填 API key。'); return; }
  realButton.disabled = true; real.set('busy', '正在调用模型…');
  try {
    const result = await checkLevelThreeReal(key, target, isHidden);
    const first = result.run.diagnostics[0] ?? result.run.grade?.diagnostics[0];
    const network = [first, ...result.run.diagnostics].some(item => item?.code === 'NETWORK_INTERRUPTED');
    real.set(result.passed ? 'pass' : 'fail', result.passed
      ? `模型流式返回了 ${result.stream.chunks} 个分片（HTTP ${result.stream.status}），完成一次工具调用，判分 ${result.run.grade?.outcome}。`
      : `没有通过：${first ? `${first.code} ${first.message}` : `判分 ${result.run.grade?.outcome ?? '无'}`}${network ? ' 如果是浏览器拦截了跨域请求，按 F12 打开开发者工具，Console 里会有一条 CORS 报错，请把那一行一起发给我。' : ''}`, scrub(result, key));
  } catch (error) { real.set('fail', `运行出错：${message(error).split(key).join('[已隐去]')}`, { error: message(error).split(key).join('[已隐去]') }); }
  finally { realButton.disabled = false; }
};

// ---------- 检查 4 ----------
const how = '点开始后，请立刻切到别的标签页（或把浏览器最小化），等这个标签页的标题变成"完成"再回来。';
const local = card('check4a', '检查 4a：后台标签页里流式读取不中断（不用 key）', `读本机开发服务器提供的一条慢速流，约 40 秒。${how}`);
const localButton = element('button', '开始检查 4a'); local.controls.append(localButton);
const background = card('check4b', '检查 4b：后台标签页里真实模型的流式输出不中断', `需要 key。让模型从 1 数到 400，走完整的引擎。${how}`);
const backgroundButton = element('button', '开始检查 4b'); background.controls.append(backgroundButton);
const title = document.title;
async function runBackground(target: ReturnType<typeof card>, button: HTMLButtonElement, run: () => ReturnType<typeof checkBackgroundLocal>, key = '') {
  button.disabled = true; target.set('busy', '正在接收…现在请切到别的标签页。'); document.title = '⏳ 接收中…';
  try {
    const result = await run(), stream = result.stream;
    target.set(result.passed ? 'pass' : 'fail', `${result.reason} 共 ${stream.chunks} 个分片、${Math.round(stream.durationMs / 1000)} 秒；其中后台期间 ${stream.hiddenChunks} 个分片、约 ${Math.round(stream.hiddenMs / 1000)} 秒，后台期间最长停顿 ${stream.longestHiddenGapMs} 毫秒。`, key ? scrub(result, key) : result);
  } catch (error) { const text = key ? message(error).split(key).join('[已隐去]') : message(error); target.set('fail', `运行出错：${text}`, { error: text }); }
  finally { button.disabled = false; document.title = '✅ 完成，请回来看结果'; window.addEventListener('focus', () => { document.title = title; }, { once: true }); }
}
localButton.onclick = () => runBackground(local, localButton, () => checkBackgroundLocal('./slow-stream', isHidden, new AbortController().signal));
backgroundButton.onclick = () => {
  const { secret: key, target } = connection();
  if (!key) { background.set('fail', '请先在上面填 API key。'); return; }
  void runBackground(background, backgroundButton, () => checkBackgroundReal(key, target, isHidden), key);
};

// ---------- 结果汇总 ----------
const exportSection = element('section');
const copy = element('button', '复制全部结果', 'plain'), copied = element('span', '', 'hint');
exportSection.append(element('h2', '把结果发回去'), element('p', '四项都跑完后点这个按钮，把复制到的文字贴回对话里。里面有浏览器版本和各项检查的结果，没有 key。', 'hint'), copy, copied);
app.append(exportSection);
copy.onclick = async () => {
  const key = secret.value.trim();
  let text = JSON.stringify({ page: '阶段 0 技术验证', at: new Date().toISOString(), userAgent: navigator.userAgent, results }, null, 2);
  if (key) text = text.split(key).join('[已隐去]');
  try { await navigator.clipboard.writeText(text); copied.textContent = '已复制。'; }
  catch { const area = element('pre', text); exportSection.append(area); copied.textContent = '浏览器不允许自动复制，请手动复制下面的文字。'; }
};

void runSha().then(runScripted);
