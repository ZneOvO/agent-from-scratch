/* global document, Buffer */
// 走查用的浏览器：开着不关，听 act.mjs 的话，一次做一个动作，全程录下来。
// 用法: node scripts/walkthrough/browser.mjs <记录放哪> <网址> [--port 7841] [--headed]
// 记录里有：log.jsonl（心里话和动作）、frames/（录像的画面）、shots/（给初学者看的截图）、tech.jsonl（页面报错，只给协调的人看）、profile/（浏览器的数据）。
// 怎么用见 docs/plans/learner-experience/walkthrough-method.md。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { browserChoice } from './chrome.mjs';

const args = process.argv.slice(2), headed = args.includes('--headed'), portAt = args.indexOf('--port');
const port = portAt < 0 ? 7841 : Number(args[portAt + 1]), [out, url] = args.filter((value, at) => !value.startsWith('--') && (portAt < 0 || at !== portAt + 1));
if (!out || !url) { console.log('用法: node scripts/walkthrough/browser.mjs <记录放哪> <网址> [--port 7841] [--headed]'); process.exit(1); }

// 页面 1920×1080。给初学者看的截图缩到 1536×864，坐标按截图算，这里换回页面坐标。
const W = 1920, H = 1080, K = 0.8, SHOT_W = W * K, SHOT_H = H * K;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
for (const folder of ['frames', 'shots', 'profile']) fs.mkdirSync(path.join(out, folder), { recursive: true });
const append = (file, value) => fs.appendFileSync(path.join(out, file), JSON.stringify({ t: Date.now(), ...value }) + '\n');
const log = value => append('log.jsonl', value), tech = value => append('tech.jsonl', value);

const context = await chromium.launchPersistentContext(path.join(out, 'profile'), {
  headless: !headed, ...browserChoice, viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'zh-CN',
  args: ['--window-size=1950,1180', '--window-position=300,10'],
});
let page = context.pages()[0] ?? await context.newPage();
let notices = [], paused = false, busy = false, pendingSelect = null, position = { x: W / 2, y: H / 2 };
// 接着上次的记录往下编号，回到断开时的那一页：断了重开，还是同一份。
const logFile = path.join(out, 'log.jsonl'), old = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
let step = old.reduce((most, entry) => Math.max(most, entry.step ?? 0), 0), frameNo = fs.readdirSync(path.join(out, 'frames')).length, shotNo = fs.readdirSync(path.join(out, 'shots')).length;
if (old.length) log({ type: 'resume' });

function watch(target) {
  target.on('dialog', async dialog => { notices.push(`浏览器弹出提示：“${dialog.message() || '离开此网站？'}”，已点确定`); log({ type: 'dialog', text: dialog.message(), kind: dialog.type() }); await dialog.accept().catch(() => {}); });
  target.on('console', message => { if (['error', 'warning'].includes(message.type())) tech({ kind: 'console', level: message.type(), text: message.text().slice(0, 500) }); });
  target.on('pageerror', error => tech({ kind: 'pageerror', text: String(error.stack || error).slice(0, 1500) }));
  target.on('requestfailed', request => tech({ kind: 'requestfailed', url: request.url().split('?')[0], text: request.failure()?.errorText }));
  target.on('response', response => { if (response.status() >= 400) tech({ kind: 'http', url: response.url().split('?')[0], status: response.status() }); });
  target.on('close', () => { if (target === page) page = context.pages().at(-1) ?? page; });
}
watch(page);
context.on('page', opened => { watch(opened); page = opened; notices.push('打开了一个新标签页，现在看到的是新标签页'); log({ type: 'newtab' }); });
await page.goto(old.findLast(entry => entry.type === 'action' && entry.url)?.url ?? url);
await sleep(1500);

/** 做一个动作，前后都录着。 */
async function record(perform, tail) {
  const cdp = await context.newCDPSession(page), frames = [];
  cdp.on('Page.screencastFrame', async frame => {
    const file = `frames/${String(++frameNo).padStart(6, '0')}.jpg`;
    frames.push({ t: Date.now(), file }); fs.writeFileSync(path.join(out, file), Buffer.from(frame.data, 'base64'));
    await sleep(55); cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await sleep(150);
  const mouse = [{ t: Date.now(), ...position }], t0 = Date.now(); let error;
  try { await perform(mouse); } catch (reason) { error = String(reason.message || reason).split('\n')[0]; }
  await sleep(tail);
  await cdp.send('Page.stopScreencast').catch(() => {}); await cdp.detach().catch(() => {});
  return { t0, t1: Date.now(), frames, mouse, error };
}
/** 鼠标像人一样滑过去，不是一下跳过去。 */
async function glide(mouse, x, y, pieces = 14) {
  const from = { ...position };
  for (let i = 1; i <= pieces; i++) { const k = i / pieces, eased = k * k * (3 - 2 * k); position = { x: from.x + (x - from.x) * eased, y: from.y + (y - from.y) * eased }; await page.mouse.move(position.x, position.y); mouse.push({ t: Date.now(), ...position }); await sleep(22); }
}
/** 给初学者看的截图，一定是 1536×864。有界面的窗口会跟着系统缩放变大，量出来不对就换个比例再截一次，不然坐标对不上。 */
async function shot() {
  const file = path.join(out, 'shots', `${String(++shotNo).padStart(4, '0')}.png`), cdp = await context.newCDPSession(page);
  const capture = async scale => Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale } })).data, 'base64');
  let image = await capture(K); const width = image.readUInt32BE(16); if (width !== SHOT_W) image = await capture(K * SHOT_W / width);
  await cdp.detach(); fs.writeFileSync(file, image); return path.resolve(file);
}
async function frame() { const file = `frames/${String(++frameNo).padStart(6, '0')}.jpg`; await page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 88, scale: 'css' }); return file; }
const inside = (x, y) => { if (!(x >= 0 && x <= SHOT_W && y >= 0 && y <= SHOT_H)) throw new Error(`坐标超出画面（截图是 ${SHOT_W}×${SHOT_H}）`); };
/** 系统自带的下拉框截不到图：点到它就把选项念出来，用 choose 选。 */
const selectAt = (x, y) => page.evaluateHandle(([left, top]) => { const hit = document.elementFromPoint(left, top), box = hit?.closest('select') ?? hit?.closest('label')?.querySelector('select'); return box && !box.disabled ? box : null; }, [x, y]);

async function perform(action, raw, mouse) {
  if (action === 'shiftclick') { await page.keyboard.down('Shift'); try { return await perform('click', raw, mouse); } finally { await page.keyboard.up('Shift'); } }
  if (['click', 'dblclick', 'rightclick', 'hover', 'scroll', 'drag'].includes(action)) inside(Number(raw[0]), Number(raw[1]));
  if (action === 'drag') inside(Number(raw[2]), Number(raw[3]));
  const at = index => Number(raw[index]) / K, down = () => mouse.push({ t: Date.now(), ...position, down: true });
  switch (action) {
    case 'click': {
      await glide(mouse, at(0), at(1));
      const box = (await selectAt(at(0), at(1))).asElement(); pendingSelect = box; down();
      if (!box) { await page.mouse.down(); await sleep(60); await page.mouse.up(); return; }
      await box.focus();
      const select = await box.evaluate(node => { const r = node.getBoundingClientRect(); return { box: [r.x, r.y, r.width, r.height], options: [...node.options].map(option => ({ label: option.label, disabled: option.disabled, selected: option.selected, group: option.parentElement.tagName === 'OPTGROUP' ? option.parentElement.label : '' })) }; });
      notices.push('这是个下拉框，展开后的选项有：' + select.options.map((option, i) => `${option.group && option.group !== select.options[i - 1]?.group ? `【分组：${option.group}】` : ''}「${option.label}」${option.disabled ? '（灰的）' : ''}${option.selected ? '（现在选的）' : ''}`).join('、') + '。用 choose "选项文字" 来选，或者不选就继续别的动作。');
      return { select };
    }
    case 'choose': if (!pendingSelect) throw new Error('现在没有展开的下拉框，先点一下下拉框'); await pendingSelect.selectOption({ label: raw[0] }, { timeout: 2000 }); pendingSelect = null; return { chose: raw[0] };
    case 'dblclick': await glide(mouse, at(0), at(1)); down(); await page.mouse.dblclick(at(0), at(1)); return;
    case 'rightclick': await glide(mouse, at(0), at(1)); down(); await page.mouse.click(at(0), at(1), { button: 'right' }); return;
    case 'hover': {
      await glide(mouse, at(0), at(1)); await sleep(700);
      const tooltip = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[title]')?.getAttribute('title') || '', [at(0), at(1)]);
      if (!tooltip) return; notices.push(`鼠标停住后浮出小字：“${tooltip}”`); return { tooltip };
    }
    case 'drag': await glide(mouse, at(0), at(1)); down(); await page.mouse.down(); await sleep(120); await glide(mouse, at(2), at(3), 32); await sleep(150); await page.mouse.up(); mouse.push({ t: Date.now(), ...position, up: true }); return;
    case 'type':
      if (await page.evaluate(() => document.activeElement?.type === 'password')) throw new Error('API key 这一格由账号主人亲自填，你不要填。走到这里就停下来报告。');
      if (!await page.evaluate(() => { const box = document.activeElement; return !!box && (box.isContentEditable || /^(INPUT|TEXTAREA)$/.test(box.tagName)); })) notices.push('（打字时光标不在任何输入框里）');
      await page.keyboard.type(raw.join(' '), { delay: 35 }); return;
    case 'key': await page.keyboard.press(raw[0]); return;
    case 'scroll': await glide(mouse, at(0), at(1), 6); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, Number(raw[2]) / 6); await sleep(40); } return;
    case 'wait': await sleep(Math.min(90, Math.max(1, Number(raw[0]))) * 1000); return;
    case 'back': await page.goBack(); return;
    case 'reload': await page.reload(); return;
    case 'closetab': { if (context.pages().length < 2) throw new Error('只有这一个标签页，没有别的可关'); await page.close(); page = context.pages().at(-1); await page.bringToFront(); notices.push('标签页关掉了，回到原来的网页'); return; }
    default: throw new Error('没有这个动作：' + action);
  }
}

const THOUGHTS = ['saw', 'mean', 'plan', 'expect'], LONGEST = 58;
/** 每个动作后面跟几样。多了少了，多半是心里话里的引号把一句话切断了（PowerShell 把中文的“”也当引号）。 */
const TAKES = { click: 2, dblclick: 2, rightclick: 2, shiftclick: 2, hover: 2, drag: 4, scroll: 3, type: 1, key: 1, choose: 1, wait: 1, back: 0, reload: 0, closetab: 0 };
async function handle(ask) {
  if (ask.cmd === 'pause') { paused = true; log({ type: 'pause' }); return '停住不录了'; }
  if (ask.cmd === 'resume') { paused = false; log({ type: 'resume' }); return '接着录'; }
  if (ask.cmd === 'close') { log({ type: 'close' }); setTimeout(async () => { await context.close(); process.exit(0); }, 100); return '关了'; }
  if (paused) return '录像暂停中，请停下来等通知。';
  if (ask.cmd === 'hint') { log({ type: 'hint', text: ask.v.join(' ') }); return '提示记下了'; }
  if (ask.cmd === 'look') return '画面：' + await shot();
  if (ask.cmd === 'zoom') {
    const [left, top, width, height] = ask.v.map(Number); inside(left, top); const file = path.join(out, 'shots', `${String(++shotNo).padStart(4, '0')}-zoom.png`);
    await page.screenshot({ path: file, clip: { x: left / K, y: top / K, width: Math.min(width / K, W - left / K), height: Math.min(height / K, H - top / K) }, scale: 'device' });
    return '放大图（只供看清，坐标仍按原画面）：' + path.resolve(file);
  }
  if (ask.cmd === 'level-end') {
    for (const field of ['level', 'learned', 'confusing', 'goon']) if (!ask[field]) return '没记下，缺少 --' + field;
    log({ type: 'levelend', level: Number(ask.level), learned: ask.learned, confusing: ask.confusing, goon: ask.goon, match: ask.match, frame: await frame() }); return `已记下第 ${ask.level} 关的感想`;
  }
  if (!(ask.cmd in TAKES)) return '没有这个动作：' + ask.cmd;
  if (ask.v.length !== TAKES[ask.cmd]) return `动作没有执行。${ask.cmd} 后面要跟 ${TAKES[ask.cmd]} 样，收到 ${ask.v.length} 样：${ask.v.join(' ｜ ')}。多半是引号把话切断了：每一句外面用单引号 '……'，里面要引用就用“”。`;
  const missing = THOUGHTS.filter(field => !ask[field]); if (step > 0 && !ask.match) missing.push('match');
  if (missing.length) return '动作没有执行。还缺：' + missing.map(field => '--' + field).join('、');
  const long = [...THOUGHTS, 'match'].filter(field => (ask[field] ?? '').length > LONGEST);
  if (long.length) return `动作没有执行。这几句超过 ${LONGEST} 个字，说短一点：` + long.map(field => `--${field}（${ask[field].length}）`).join('、');
  step++; notices = [];
  log({ type: 'thought', step, saw: ask.saw, mean: ask.mean, plan: ask.plan, expect: ask.expect, match: ask.match, frame: await frame(), pos: { ...position } });
  let extra; const done = await record(async mouse => { extra = await perform(ask.cmd, ask.v, mouse); }, ask.cmd === 'wait' ? 300 : 1300);
  log({ type: 'action', step, action: ask.cmd, v: ask.v, extra, ...done, url: page.url() });
  return [done.error && '动作没成功：' + done.error, ...notices, `第 ${step} 步做完了。现在的画面：${await shot()}`].filter(Boolean).join('\n');
}

http.createServer((request, response) => {
  let body = ''; request.setEncoding('utf8'); request.on('data', piece => { body += piece; });
  request.on('end', async () => {
    while (busy) await sleep(50);
    busy = true; let text; try { text = await handle(JSON.parse(body)); } catch (error) { text = '出错：' + String(error.message).split('\n')[0]; } busy = false;
    response.setHeader('content-type', 'application/json; charset=utf-8'); response.end(JSON.stringify({ text }));
  });
}).listen(port, '127.0.0.1', () => { log({ type: 'start', url }); console.log(`开好了，端口 ${port}`); });
context.on('close', () => { log({ type: 'browser-closed' }); process.exit(0); });
