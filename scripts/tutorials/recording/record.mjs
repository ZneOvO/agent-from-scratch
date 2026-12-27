/* global window, document, indexedDB, localStorage, Buffer, Image */
// 录教学录像：对着真实界面，用真实的指针和键盘事件操作，截取 Chromium 实际产生的帧，按量出来的区域裁剪后编码。
// 画面上只多一个跟着真实指针走的标记，不替换任何控件或内容。模型请求由这里拦截，用演示的回放脚本回答，不联网。
//
//   node --import tsx scripts/tutorials/recording/record.mjs [片段,片段…]
//
// 先用 corepack pnpm dev 启动页面。环境变量见 ../README.md。
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { spawnSync, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readTutorial } from '../../../tests/e2e/read-tutorial.mjs';
import { passLevels } from '../../../tests/e2e/pass-levels.ts';
import { demoScript } from '../../../apps/web/src/demo/script.ts';
import { encodeRecording, ffmpeg } from '../encode-recording.mjs';

const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
// 录像要说明自己拍的是哪次提交的界面，所以界面源码必须正好是那次提交。
if (execFileSync('git', ['status', '--porcelain', '--', 'apps/web/src', 'packages'], { encoding: 'utf8' }).trim()) throw Error('界面源码有没提交的改动，先提交再录。');
const root = process.env.TUTORIAL_RECORD_ROOT;
if (!root) throw Error('先设 TUTORIAL_RECORD_ROOT（录制输出目录）。');
const origin = process.env.TUTORIAL_BASE_URL ?? 'http://127.0.0.1:5173';
/** 示例连接，key 是无效的。地址用验证过的服务，画面上不会出现"信任这个地址"那一步。 */
const saved = [
  { connection: { id: 'alpha', provider: 'deepseek', endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: { thinking: 'disabled' } }, secret: 'dummy-fixture-alpha' },
];
const browser = await chromium.launch({ headless: true, ...(process.env.TUTORIAL_BROWSER_CHANNEL ? { channel: process.env.TUTORIAL_BROWSER_CHANNEL } : {}) });
await mkdir(root, { recursive: true });
const button = (p, name) => p.getByRole('button', { name, exact: true });

async function open(level) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), errors = [], external = [], requests = [];
  await context.route(url => url.origin !== origin, async route => {
    const request = route.request(), url = new URL(request.url());
    if (!saved.some(item => new URL(item.connection.endpoint).origin === url.origin) || !url.pathname.endsWith('/chat/completions')) { external.push(url.href); return route.abort(); }
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = request.postDataJSON(); requests.push({ endpoint: url.origin, model: body.model });
    const reply = demoScript({ messages: body.messages, tools: body.tools ?? [], model: body.model }) ?? { text: '好的。' };
    const calls = reply.toolCalls?.map((call, index) => ({ index, id: `recording-${requests.length}-${index}`, type: 'function', function: { name: call.name, arguments: JSON.stringify(call.arguments) } }));
    const frames = [{ delta: calls ? { content: null, tool_calls: calls } : { content: reply.text }, finish_reason: null }, { delta: {}, finish_reason: calls ? 'tool_calls' : 'stop' }];
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: `${frames.map(frame => `data: ${JSON.stringify({ choices: [{ index: 0, ...frame }] })}\n\n`).join('')}data: [DONE]\n\n` });
  });
  page.on('pageerror', e => errors.push(e.message)); await page.goto(new URL('/?learn', origin).href); await readTutorial(page, 'connect-model');
  const api = async (path, body) => page.evaluate(async ({ path, body }) => { const answer = await window.fetch('/api/v1' + path, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) }); if (!answer.ok) throw Error(path + ' ' + answer.status + ' ' + await answer.text()); return answer.json(); }, { path, body });
  // 第一关从头开始录；后面的关卡先把前面的题真的做完，这段不录。
  const { workspaceId } = level === 'connect-model' ? await api('/canvas/workspace') : await passLevels(api, { secret: saved[0].secret });
  // 草稿用演示的参考方案，由页面自己的代码生成。
  const drafts = await page.evaluate(async workspaceId => { const { demoDraft } = await import('/src/demo/director.ts'); /* 演示草稿认一个存好的占位连接，录像里没有存，去掉它。 */ return Object.fromEntries(['connect-model', 'compose-messages', 'call-tools', 'build-loop'].map(id => { const { connectionSelections: _placeholder, ...draft } = demoDraft(workspaceId, id); delete draft.editorState.groups; /* 合好的组收着就看不到里面的组件，录像要一个个点。 */ return [id, draft]; })); }, workspaceId);
  await page.evaluate(async ({ drafts, workspaceId, level, saved }) => {
    const put = (name, store, rows, keyPath) => new Promise((resolve, reject) => { const r = indexedDB.open(name); r.onupgradeneeded = () => r.result.createObjectStore(store, keyPath ? { keyPath } : undefined); r.onerror = () => reject(r.error); r.onsuccess = () => { const db = r.result, tx = db.transaction(store, 'readwrite'); for (const [key, value] of rows) tx.objectStore(store).put(value, ...(keyPath ? [] : [key])); tx.oncomplete = () => { db.close(); resolve(); }; }; });
    await put('agent-learning-workbench-v2', 'drafts', Object.entries(drafts).map(([id, draft]) => [workspaceId + '/' + id, draft]));
    await put('agent-learning-connections-v1', 'connections', saved.map(item => [item.connection.id, { id: item.connection.id, ...item }]), 'id');
    localStorage.setItem('agent-learning-selected-level', level);
    // 录像只录操作，第 1–5 关的开场和收尾先记成看过。
    localStorage.setItem('agent-learning-story-seen', JSON.stringify([1, 2, 3, 4, 5].flatMap(n => ['level-0' + n + '/opening', 'level-0' + n + '/closing'])));
  }, { drafts, workspaceId, level, saved });
  await page.reload(); await readTutorial(page, level); await expect(button(page, '打开目录')).toBeEnabled();
  await expect(page.locator('.canvas-node[data-node-id]')).toHaveCount(drafts[level].graph.nodes.length);
  await installPointer(page);
  return { context, page, errors, external, requests, pointer: { x: 720, y: 450 } };
}
async function installPointer(page) { await page.evaluate(() => { const p = document.createElement('div'); p.id = 'recording-pointer'; p.setAttribute('aria-hidden', 'true'); p.style.cssText = 'position:fixed;left:0;top:0;width:23px;height:30px;z-index:2147483647;pointer-events:none;display:none;filter:drop-shadow(0 1px 2px #0006)'; p.innerHTML = '<svg width="23" height="30" viewBox="0 0 30 36"><path d="M3 2v28l8-8 6 12 6-3-6-12h11Z" fill="#111827" stroke="white" stroke-width="2"/></svg>'; document.body.append(p); document.addEventListener('pointermove', e => { const host = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body; if (p.parentElement !== host) host.append(p); p.style.display = 'block'; p.style.left = e.clientX + 'px'; p.style.top = e.clientY + 'px'; }, true); }); }
async function center(locator) { await locator.scrollIntoViewIfNeeded(); const b = await locator.boundingBox(); if (!b) throw Error('Missing action target'); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
async function move(state, to) { const from = { ...state.pointer }; for (let i = 1; i <= 14; i++) { const p = { x: from.x + (to.x - from.x) * i / 14, y: from.y + (to.y - from.y) * i / 14 }; await state.page.mouse.move(p.x, p.y); await state.page.waitForTimeout(22); } state.pointer = to; }
async function tap(state, locator, double = false) { await move(state, await center(locator)); await state.page.waitForTimeout(180); if (double) await state.page.mouse.dblclick(state.pointer.x, state.pointer.y, { delay: 130 }); else await state.page.mouse.click(state.pointer.x, state.pointer.y, { delay: 100 }); if (state.cameraAfterTap) await state.cameraAfterTap(); await state.page.waitForTimeout(350); }

/** 把每一帧按当时的镜头裁出来，缩放到成片大小。裁剪在 Chromium 的画布里做，不重画界面。 */
async function focusFrames(frames, [width, height], directory) {
  await mkdir(directory, { recursive: true });
  const page = await browser.newPage(), rows = [];
  for (const [index, frame] of frames.entries()) {
    if (frame.cameraTransition) continue;
    const data = await page.evaluate(async ({ source, camera, width, height }) => {
      const image = new Image(); image.src = 'data:image/jpeg;base64,' + source; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d'); context.imageSmoothingQuality = 'high'; context.drawImage(image, camera.x, camera.y, camera.width, camera.height, 0, 0, width, height);
      return canvas.toDataURL('image/jpeg', .97).split(',')[1];
    }, { source: (await readFile(frame.file)).toString('base64'), camera: frame.camera, width, height });
    const file = join(directory, `frame-${String(index).padStart(5, '0')}.jpg`); await writeFile(file, Buffer.from(data, 'base64')); rows.push({ ...frame, file });
  }
  await page.close(); return rows;
}

async function record(id, state, size, initialTarget, posterPhase, action) {
  const dir = join(root, id); await mkdir(dir, { recursive: true }); const { page } = state, viewport = page.viewportSize(), frames = [], pending = [], phases = [], regions = []; let camera, recording = false, cameraTransition = false;
  /** Points the camera at what the selectors measure, at the clip's aspect ratio, never beyond the viewport. */
  async function frameRegion(selectors, label, padding = 10, align = 'center', textOnly = false) {
    const boxes = await page.locator(selectors).evaluateAll((nodes, textOnly) => nodes.filter(n => n.getClientRects().length).flatMap(n => { if (!textOnly) return [n.getBoundingClientRect().toJSON()]; const walker = document.createTreeWalker(n, 4), rects = []; let text; while ((text = walker.nextNode())) { if (!text.textContent.trim()) continue; const range = document.createRange(); range.selectNodeContents(text); for (const rect of range.getClientRects()) if (rect.width && rect.height) rects.push(rect.toJSON()); } return rects; }), textOnly);
    if (!boxes.length) throw Error('No camera target ' + selectors);
    const left = Math.min(...boxes.map(b => b.x)), top = Math.min(...boxes.map(b => b.y)), right = Math.max(...boxes.map(b => b.right)), bottom = Math.max(...boxes.map(b => b.bottom)), ratio = size[0] / size[1];
    let width = Math.max(600, right - left + padding * 2), height = bottom - top + padding * 2;
    if (width / height < ratio) width = height * ratio; else height = width / ratio;
    if (width > viewport.width) { width = viewport.width; height = width / ratio; }
    if (height > viewport.height) { height = viewport.height; width = height * ratio; }
    camera = { x: Math.round(Math.max(0, Math.min(viewport.width - width, (left + right - width) / 2))), y: Math.round(Math.max(0, Math.min(viewport.height - height, align === 'bottom' ? bottom + padding - height : align === 'top' ? top - padding : (top + bottom - height) / 2))), width: Math.floor(width), height: Math.floor(height) };
    regions.push({ label, selectors, camera: { ...camera }, targets: boxes, atFrame: frames.length });
    if (recording) { await page.mouse.move(state.pointer.x + 1, state.pointer.y); await page.waitForTimeout(100); }
    return camera;
  }
  const form = () => frameRegion('.component-details .detail-heading,.component-details .detail-tabs,.component-details .detail-intro,.connection-title,.connection-fields,.connection-message', 'component identity and connection form');
  await frameRegion(initialTarget, 'entry context');
  // After each tap the camera follows whatever now holds the interaction: the component details, a dialog, or the entry view again.
  let followed = false; state.cameraAfterTap = async () => {
    const connection = page.locator('.component-details .component-connection'), settings = page.locator('dialog.task-settings-dialog[open]'), verdict = page.locator('dialog.workbench-result[open]');
    if (state.manualCamera) return;
    if (await verdict.count()) { followed = true; await frameRegion('dialog.workbench-result', 'evaluation verdict', 40); }
    else if (await settings.count()) { followed = true; await frameRegion('dialog.task-settings-dialog', 'shared settings dialog', 16); }
    else if (await connection.count()) { followed = true; await form(); }
    else if (followed) { followed = false; await frameRegion(initialTarget, 'return to entry context'); }
  };
  async function transition(action) { cameraTransition = true; try { await action(); } finally { cameraTransition = false; await page.mouse.move(state.pointer.x + 1, state.pointer.y); await page.waitForTimeout(100); } }
  const cdp = await state.context.newCDPSession(page);
  cdp.on('Page.screencastFrame', event => { void cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }); if (!recording) return; const file = join(dir, `frame-${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ file, t: event.metadata.timestamp, camera: { ...camera }, cameraTransition }); pending.push(writeFile(file, Buffer.from(event.data, 'base64'))); });
  async function mark(name) { await page.waitForTimeout(1300); phases.push({ name, frame: frames.length - 1, seconds: frames.length ? frames.at(-1).t - frames[0].t : 0, camera: { ...camera } }); await page.screenshot({ path: join(dir, 'raw-' + name + '.png') }); }
  recording = true; await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: viewport.width, maxHeight: viewport.height, everyNthFrame: 1 });
  try { await mark('start'); await action({ page, mark, form, frameRegion, transition }); await mark('result'); }
  catch (e) { await page.screenshot({ path: join(dir, 'failure.png') }); await writeFile(join(dir, 'failure.json'), JSON.stringify({ error: e.message, phases, regions, errors: state.errors, body: (await page.locator('body').innerText()).slice(0, 18000) }, null, 2)); throw e; }
  finally { recording = false; await cdp.send('Page.stopScreencast'); await Promise.all(pending); await writeFile(join(dir, 'capture.json'), JSON.stringify({ id, sourceCommit, frames, phases, regions, rawSize: [viewport.width, viewport.height], encodedSize: size, surface: 'headless Chromium, production page from source with its own local backend; model replies come from the demo script', annotation: 'Only a pointer marker is added; it follows the actual pointer events. No controls or content are replaced.' }, null, 2)); }
  await writeFile(join(dir, 'focused.json'), JSON.stringify(await focusFrames(frames, size, join(dir, 'focused'))));
  const output = join(dir, id + '.webm'); const encoded = await encodeRecording({ frames: JSON.parse(await readFile(join(dir, 'focused.json'), 'utf8')), output, log: join(dir, 'encoder.log') });
  const phase = phases.find(p => p.name === posterPhase); if (!phase) throw Error('Unknown poster phase ' + posterPhase);
  const poster = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(Math.min(encoded.duration - .2, phase.seconds + .3)), '-i', output, '-frames:v', '1', join(dir, id + '-poster.png')], { encoding: 'utf8' }); if (poster.status !== 0) throw Error(poster.stderr);
  expect(state.errors).toEqual([]); expect(state.external).toEqual([]);
  await writeFile(join(dir, 'recording.json'), JSON.stringify({ id, sourceCommit, output, encoded, posterPhase, phases, regions, requests: state.requests, errors: state.errors, external: state.external }, null, 2)); await state.context.close(); console.log(JSON.stringify({ id, frames: frames.length, duration: encoded.duration, output }));
}

// 现在哪一关都没有教学录像，所以没有片段。要录新片段，就在 jobs 里加一项：open 打开关卡，tap 点控件，record 录下来。
const jobs = {};
export { open, record, tap };
try { const chosen = process.argv[2]?.split(',') ?? Object.keys(jobs); for (const id of chosen) { if (!jobs[id]) throw Error('Unknown clip ' + id); await jobs[id](); } } finally { await browser.close(); }
