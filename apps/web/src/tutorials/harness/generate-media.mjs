/* global document, MediaRecorder, Blob, FileReader, requestAnimationFrame, performance */
import { chromium } from '@playwright/test';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { fileURLToPath } from 'node:url';
const output = fileURLToPath(new URL('./assets/', import.meta.url));
await mkdir(output, { recursive: true });
const colors = ['#3d80bc', '#c37d36', '#367e68'];
function svg(kind, step) {
  const labels = kind === 'tool' ? ['工具声明', '模型请求', '执行结果'] : ['本轮消息', '模型调用', '实际输出'];
  const subtitles = kind === 'tool' ? ['用途与参数', '名称 · 参数 · ID', '对应请求 ID'] : ['用户输入', '一次调用', '本次回复'];
  const heading = kind === 'tool' ? '先声明，再请求，最后执行' : '沿连线追踪内容的来源';
  if (kind === 'session') return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><rect width="960" height="540" fill="#f5f4ed"/><g font-family="Segoe UI,Microsoft YaHei,sans-serif"><text x="56" y="64" font-size="30" fill="#253b42">两个会话，各自保存自己的结果</text>${['A', 'B'].map((name, i) => `<rect x="${55 + i * 460}" y="104" width="390" height="350" rx="24" fill="#fffdf8" stroke="${colors[i * 2]}" stroke-width="3"/><text x="${85 + i * 460}" y="150" font-size="25" fill="${colors[i * 2]}">会话 ${name}</text><rect x="${85 + i * 460}" y="185" width="330" height="75" rx="14" fill="#e8eee2"/><text x="${110 + i * 460}" y="231" font-size="23" fill="#253b42">${name} 的历史消息</text><path d="M${250 + i * 460} 270v30" stroke="${colors[i * 2]}" stroke-width="3"/><text x="${85 + i * 460}" y="345" font-size="23" fill="#253b42">${step >= i ? `${name} 的 Run → 独立结果` : '等待本会话的新输入'}</text><text x="${85 + i * 460}" y="408" font-size="18" fill="#647579">${step === 2 ? '保留原会话归属，不互相覆盖' : step === i ? '当前查看此会话' : '切换查看，不代表停止运行'}</text>`).join('')}<text x="56" y="506" font-size="19" fill="#647579">n02 本地因果图解 · 无真实调用</text></g></svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><rect width="960" height="540" fill="#f5f4ed"/><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7" fill="none" stroke="#8a9e94" stroke-width="1.5"/></marker></defs><g font-family="Segoe UI,Microsoft YaHei,sans-serif"><text x="56" y="72" font-size="30" fill="#253b42">${heading}</text>${labels.map((label, i) => `<rect x="${55 + i * 310}" y="175" width="230" height="175" rx="${i === 1 ? 24 : 40}" fill="${i === step ? '#fff0df' : '#fffdf8'}" stroke="${colors[i]}" stroke-width="${i === step ? 4 : 2}"/><circle cx="${86 + i * 310}" cy="208" r="7" fill="${colors[i]}"/><text x="${80 + i * 310}" y="260" font-size="28" fill="#253b42">${label}</text><text x="${80 + i * 310}" y="307" font-size="20" fill="#647579">${subtitles[i]}</text>${i < 2 ? `<path d="M${295 + i * 310} 262h58" stroke="#8a9e94" stroke-width="3" marker-end="url(#arrow)"/>` : ''}`).join('')}<text x="56" y="440" font-size="26" fill="${colors[step]}">${step + 1} / 3 · ${step === 0 ? '先确认输入内容与来源' : step === 1 ? '沿连线把内容送入下一阶段' : '结果回到对应的输出位置'}</text><text x="56" y="502" font-size="19" fill="#647579">n02 本地因果图解 · 无真实调用</text></g></svg>`;
}
for (const kind of ['message', 'tool', 'session']) for (let i = 0; i < 3; i++) await writeFile(`${output}/${kind}-${i}.svg`, svg(kind, i));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 540;
    const ctx = canvas.getContext('2d'); document.body.append(canvas);
    const stream = canvas.captureStream(20), chunks = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm;codecs=vp8';
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 800000 });
    recorder.ondataavailable = event => chunks.push(event.data);
    const stopped = new Promise(resolve => { recorder.onstop = resolve; });
    const start = performance.now();
    function draw(now) {
      const t = Math.min((now - start) / 8000, 1), stage = Math.min(2, Math.floor(t * 3));
      ctx.fillStyle = '#f5f4ed'; ctx.fillRect(0, 0, 960, 540);
      ctx.font = '30px Segoe UI, Microsoft YaHei, sans-serif'; ctx.fillStyle = '#253b42'; ctx.fillText('一条消息，如何到达结果屏幕？', 56, 72);
      const labels = ['本轮消息', '模型调用', '实际输出'], subtitles = ['用户输入', '处理当前输入', '显示本次回复'], colors = ['#3d80bc', '#c37d36', '#367e68'];
      labels.forEach((label, i) => {
        const x = 55 + i * 310; ctx.beginPath(); ctx.roundRect(x, 175, 230, 175, i === 1 ? 24 : 40); ctx.fillStyle = stage === i ? '#fff0df' : '#fffdf8'; ctx.fill(); ctx.strokeStyle = colors[i]; ctx.lineWidth = stage === i ? 4 : 2; ctx.stroke();
        ctx.font = '28px Segoe UI, Microsoft YaHei, sans-serif'; ctx.fillStyle = '#253b42'; ctx.fillText(label, x + 25, 260);
        ctx.font = '20px Segoe UI, Microsoft YaHei, sans-serif'; ctx.fillStyle = '#647579'; ctx.fillText(subtitles[i], x + 25, 307);
        if (i < 2) { ctx.beginPath(); ctx.moveTo(x + 240, 262); ctx.lineTo(x + 295, 262); ctx.strokeStyle = '#8a9e94'; ctx.lineWidth = 3; ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 286, 254); ctx.lineTo(x + 297, 262); ctx.lineTo(x + 286, 270); ctx.stroke(); }
      });
      const travel = (t * 2) % 1, x = 285 + Math.min(1, Math.floor(t * 2)) * 310 + travel * 80;
      ctx.beginPath(); ctx.arc(x, 262, 10, 0, Math.PI * 2); ctx.fillStyle = '#186b58'; ctx.fill();
      ctx.font = '26px Segoe UI, Microsoft YaHei, sans-serif'; ctx.fillStyle = colors[stage]; ctx.fillText(['① 输入从本轮消息出发', '② 模型收到输入，产生回复', '③ 本次回复沿连线进入结果'][stage], 56, 440);
      ctx.fillStyle = '#647579'; ctx.font = '19px Segoe UI, Microsoft YaHei, sans-serif'; ctx.fillText('n02 本地图解视频 · 无真实调用 · 静音循环', 56, 502);
      if (t < 1) requestAnimationFrame(draw); else recorder.stop();
    }
    recorder.start(); requestAnimationFrame(draw); await stopped; stream.getTracks().forEach(track => track.stop());
    const data = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(new Blob(chunks, { type: mimeType })); });
    return { data, mimeType, durationSeconds: 8, width: 960, height: 540, audioTracks: 0 };
  });
  await writeFile(`${output}/message-flow.webm`, Buffer.from(result.data.split(',')[1], 'base64'));
  const manifest = [];
  for (const name of [...['message', 'tool', 'session'].flatMap(kind => [0, 1, 2].map(i => `${kind}-${i}.svg`)), 'message-flow.webm']) {
    const bytes = await readFile(`${output}/${name}`); manifest.push({ path: name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), format: name.endsWith('webm') ? result.mimeType : 'image/svg+xml', width: 960, height: 540, ...(name.endsWith('webm') ? { targetDurationSeconds: 8, durationVerification: 'Read video.duration after serving in harness; see browser-results.json' } : { durationSeconds: 0 }) });
  }
  await writeFile(`${output}/manifest.json`, JSON.stringify({ source: 'Original code-native n02 fixture diagrams, generated by generate-media.mjs; no third-party media; same repository license', purpose: 'Representative player validation, not a production course recording', audioTracks: 0, assets: manifest }, null, 2));
  console.log(JSON.stringify({ generated: manifest.length, video: manifest.at(-1), totalBytes: manifest.reduce((sum, item) => sum + item.bytes, 0) }));
} finally { await browser.close(); }
