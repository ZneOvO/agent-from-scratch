/* global document, window, Image, Buffer */
// 把一关的记录合成录像：上面是当时的画面和鼠标，下面一条是心里话。
// 用法: node scripts/walkthrough/video.mjs <记录放哪> <第几关> <输出.webm> [模式名，默认“演示”]
// 旁边多出一个同名的 .index.json：第几步在录像的几分几秒，写清单时用。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { browserChoice } from './chrome.mjs';

const [out, levelText, target, mode = '演示'] = process.argv.slice(2), level = Number(levelText), FPS = 10, W = 1920, H = 1080, STRIP = 290;
const all = fs.readFileSync(path.join(out, 'log.jsonl'), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
// 切出这一关：上一关的感想之后，到这一关的感想。最后一关后面还有的（毕业页），也算进来。
const ends = all.flatMap((entry, at) => entry.type === 'levelend' ? [{ level: entry.level, at }] : []), start = ends.findLast(end => end.level < level)?.at ?? -1, end = ends.find(entry => entry.level === level)?.at, more = ends.some(entry => entry.level > level);
const events = all.slice(start + 1, end === undefined || !more ? undefined : end + 1);
if (!events.some(entry => entry.type === 'thought')) { console.log(`第 ${level} 关没有记录`); process.exit(1); }

const browser = await chromium.launch(browserChoice), page = await browser.newPage();
await page.setContent(`<canvas id=c width=${W} height=${H + STRIP}></canvas>`);
await page.evaluate(({ W, H, STRIP }) => {
  const canvas = document.getElementById('c'), g = canvas.getContext('2d'), FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'; let picture = null;
  const write = (text, x, y, color, font, most) => { g.fillStyle = color; g.font = `${font} ${FONT}`; g.fillText(text, x, y, most); };
  const wrap = (text, width) => { const lines = []; let line = ''; for (const letter of text) { if (g.measureText(line + letter).width > width) { lines.push(line); line = letter; } else line += letter; } if (line) lines.push(line); return lines; };
  window.load = async source => { const image = new Image(); image.src = source; await image.decode(); picture = image; };
  window.draw = s => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); if (picture) g.drawImage(picture, 0, 0, W, H);
    // 系统自带的下拉框录不到，照当时的选项画一个。
    if (s.select) {
      const [x, y, w, h] = s.select.box, row = 28, items = s.select.options.flatMap((option, i) => option.group && option.group !== s.select.options[i - 1]?.group ? [{ title: option.group }, option] : [option]), top = Math.min(y + h + 2, H - items.length * row - 4), wide = Math.max(w, 180);
      g.fillStyle = '#fff'; g.strokeStyle = '#888'; g.lineWidth = 1; g.fillRect(x, top, wide, items.length * row); g.strokeRect(x, top, wide, items.length * row);
      items.forEach((item, i) => { if (item.title) return write(item.title, x + 8, top + i * row + 19, '#555', 'bold 14px'); if (item.selected) { g.fillStyle = '#dbe7ff'; g.fillRect(x + 1, top + i * row + 1, wide - 2, row - 2); } write(item.label, x + (item.group ? 20 : 10), top + i * row + 19, item.disabled ? '#aaa' : '#222', '15px'); });
    }
    if (s.tip) { g.font = `15px ${FONT}`; const w = Math.min(520, g.measureText(s.tip).width + 16), x = Math.min(s.mx + 12, W - w - 4), y = Math.min(s.my + 20, H - 34); g.fillStyle = '#ffffe8'; g.strokeStyle = '#777'; g.lineWidth = 1; g.fillRect(x, y, w, 28); g.strokeRect(x, y, w, 28); write(s.tip, x + 8, y + 19, '#222', '15px', w - 16); }
    if (s.down) { g.strokeStyle = 'rgba(230,60,30,.95)'; g.lineWidth = 4; g.beginPath(); g.arc(s.mx, s.my, 20, 0, 7); g.stroke(); }
    if (s.mx != null) { g.save(); g.translate(s.mx, s.my); g.scale(1.5, 1.5); g.beginPath(); [[0, 0], [0, 17], [4, 13], [7, 19.5], [9.7, 18.3], [6.8, 12], [12, 12]].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = '#111'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.3; g.stroke(); g.restore(); }
    if (s.card) { g.fillStyle = 'rgba(15,20,30,.86)'; g.fillRect(0, 0, W, H); write(s.card.title, 130, 150, '#ffd27a', 'bold 40px'); let y = 230; for (const [question, answer] of s.card.rows) { write(question, 130, y, '#8fc4ff', 'bold 27px'); y += 44; g.font = `27px ${FONT}`; for (const line of wrap(answer, W - 270)) { write(line, 130, y, '#fff', '27px'); y += 40; } y += 26; } }
    g.fillStyle = s.hint ? '#5a2a00' : '#141a24'; g.fillRect(0, H, W, STRIP); write(s.head, 28, H + 36, '#ffd27a', 'bold 23px');
    g.textAlign = 'right'; write(s.clock, W - 28, H + 36, '#9fb0c5', '21px'); g.textAlign = 'left';
    let y = H + 82; for (const [name, text, on] of s.lines) { write(name, 28, y, on ? '#ffd27a' : '#8fc4ff', 'bold 26px'); g.font = `26px ${FONT}`; for (const line of wrap(text, W - 170).slice(0, s.hint ? 4 : 1)) { write(line, 120, y, on === false ? '#8693a5' : '#fff', '26px'); y += 43; } }
    return canvas.toDataURL('image/jpeg', 0.86).slice(23);
  };
}, { W, H, STRIP });

// 用 Playwright 自带的 ffmpeg，它只会写 webm。
const tools = path.resolve(chromium.executablePath(), '../../..'), folder = fs.readdirSync(tools).filter(name => name.startsWith('ffmpeg-')).at(-1);
if (!folder) { console.log('没有 ffmpeg，先跑 corepack pnpm exec playwright install ffmpeg'); process.exit(1); }
const ffmpeg = path.join(tools, folder, fs.readdirSync(path.join(tools, folder)).find(name => /^ffmpeg-\w+(\.exe)?$/.test(name)));
fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
const encoder = spawn(ffmpeg, ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0', '-an', '-c:v', 'vp8', '-qmin', '4', '-qmax', '40', '-crf', '12', '-b:v', '3500k', '-deadline', 'realtime', '-cpu-used', '6', '-threads', '3', '-r', String(FPS), path.resolve(target)], { stdio: ['pipe', 'inherit', 'inherit'] });
let finished = false; encoder.stdin.on('error', () => {}); encoder.on('close', code => { if (!finished) { console.log('编码器提前退出', code); process.exit(1); } });

let count = 0, loaded = '';
const time = () => { const seconds = Math.round(count / FPS); return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; };
const load = async file => { const full = path.join(out, file); if (full === loaded || !fs.existsSync(full)) return; loaded = full; await page.evaluate(source => window.load(source), 'data:image/jpeg;base64,' + fs.readFileSync(full).toString('base64')); };
const put = async (state, times = 1) => { const picture = Buffer.from(await page.evaluate(value => window.draw(value), state), 'base64'); for (let i = 0; i < times; i++) { count++; if (!encoder.stdin.write(picture)) await new Promise(resolve => encoder.stdin.once('drain', resolve)); } };
const NAMES = { click: '点击', dblclick: '双击', rightclick: '右键', shiftclick: '按住 Shift 点', hover: '停住鼠标看看', drag: '拖动', type: '打字', key: '按键', scroll: '滚动', wait: '等着看', choose: '选择', back: '后退', reload: '刷新页面', closetab: '关掉这个标签页' };

// 心里话底下放的画面，是他写这句话之前真看到的那一帧（上一个动作的最后一帧），不是提交时的。
const before = all.slice(0, start + 1).findLast(entry => ['action', 'levelend', 'resume'].includes(entry.type));
let seen = before?.type === 'levelend' ? before.frame : before?.type === 'action' ? before.frames.at(-1)?.file ?? null : null, last = null, openSelect = null, number = 0;
const index = [];
for (const entry of events) {
  const head = doing => `${mode} · 第 ${level} 关 · 第 ${number} 步 · ${doing}`, clock = () => `视频 ${time()}`;
  if (entry.type === 'thought') {
    number++; last = entry; await load(seen ?? entry.frame); index.push({ step: entry.step, k: number, video: time(), saw: entry.saw, mean: entry.mean, plan: entry.plan, expect: entry.expect, match: entry.match });
    const lines = [entry.match && ['刚才', entry.match, false], ['看到', entry.saw], ['以为', entry.mean], ['打算', entry.plan], ['预期', entry.expect]].filter(Boolean), letters = lines.reduce((sum, line) => sum + line[1].length, 0);
    await put({ head: head('在想'), clock: clock(), lines, mx: entry.pos.x, my: entry.pos.y, select: openSelect }, Math.round(Math.min(15, Math.max(3.5, letters / 9)) * FPS));
  } else if (entry.type === 'action') {
    const detail = entry.action === 'type' ? `：“${entry.v.join(' ')}”` : ['choose', 'key'].includes(entry.action) ? `：${entry.v.join(' ')}` : entry.action === 'wait' ? `：${entry.v[0]} 秒` : '', doing = (NAMES[entry.action] ?? entry.action) + detail;
    const select = entry.extra?.select; openSelect = null; Object.assign(index.at(-1), { action: doing, at: entry.v, ...entry.error ? { error: entry.error } : {} });
    for (let t = entry.t0; t <= entry.t1; t += 1000 / FPS) {
      const now = entry.frames.filter(item => item.t <= t).at(-1) ?? entry.frames[0]; if (now) await load(now.file);
      const mouse = entry.mouse.filter(item => item.t <= t).at(-1) ?? entry.mouse[0], pressed = entry.mouse.some(item => item.down && t >= item.t && t < item.t + 450), clicked = entry.mouse.some(item => item.down && item.t <= t);
      await put({ head: head('在做'), clock: clock(), lines: [['动作', doing, true], ['打算', last.plan], ['预期', last.expect]], mx: mouse.x, my: mouse.y, down: pressed || entry.action === 'drag' && clicked && !entry.mouse.some(item => item.up && item.t <= t), select: clicked ? select : null, tip: t > entry.t0 + 900 ? entry.extra?.tooltip : null });
    }
    if (select) openSelect = select; seen = entry.frames.at(-1)?.file ?? null;
  } else if (entry.type === 'hint') { index.push({ hint: entry.text, video: time() }); await put({ hint: true, head: head('卡住了，此处靠外部提示'), clock: clock(), lines: [['提示', entry.text, true]], mx: last?.pos.x, my: last?.pos.y }, 60); }
  else if (entry.type === 'pause') await put({ hint: true, head: head('录像暂停'), clock: clock(), lines: [['说明', 'API key 由账号主人亲自粘贴，这一段不录。', true]] }, 40);
  else if (entry.type === 'resume') seen = null;
  else if (entry.type === 'levelend') {
    await load(entry.frame); const rows = [['这一关学了什么？', entry.learned], ['哪里最糊涂？', entry.confusing], ['还想继续吗？', entry.goon]]; index.push({ levelend: true, video: time(), learned: entry.learned, confusing: entry.confusing, goon: entry.goon });
    await put({ head: head('这一关走完，聊聊感想'), clock: clock(), lines: entry.match ? [['刚才', entry.match, false]] : [], card: { title: `第 ${level} 关走完后的感想`, rows } }, Math.round(Math.min(40, Math.max(8, rows.flat().join('').length / 8)) * FPS)); seen = entry.frame;
  }
}
finished = true; encoder.stdin.end(); await new Promise(resolve => encoder.on('close', resolve)); await browser.close();
fs.writeFileSync(path.resolve(target).replace(/\.webm$/, '.index.json'), JSON.stringify(index, null, 1));
console.log(`${target} ${time()}，${(fs.statSync(target).size / 1e6).toFixed(1)} MB，${number} 步`);
