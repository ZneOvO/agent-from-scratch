// 生成分享链接时用的预览图 apps/web/public/share.jpg（1200×630）。
// 用法：corepack pnpm exec tsx scripts/build-share-image.ts
// 标题或者人物换了才要重做。用 Playwright 的 Chromium，没装就用本机的 Edge；不联网。
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const whale = readFileSync('apps/web/public/characters/whale/whale-happy-1.webp').toString('base64');
const page = `<!doctype html><meta charset="utf-8"><style>
  * { margin: 0; box-sizing: border-box; }
  body { position: relative; width: 1200px; height: 630px; overflow: hidden; padding: 74px 80px; color: #162443; background: radial-gradient(circle at 80% 52%, #e3ebff, #fafbff 62%); font-family: "Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", sans-serif; }
  .brand { display: flex; align-items: center; gap: 16px; font-size: 34px; font-weight: 750; letter-spacing: -1px; }
  .brand svg { width: 54px; }
  h1 { margin-top: 74px; font-size: 88px; line-height: 1.22; letter-spacing: -4px; }
  h1 em { font-style: normal; color: #3451d1; }
  p { margin-top: 30px; font-size: 32px; line-height: 1.6; color: #52607a; }
  .art { position: absolute; right: 34px; bottom: 26px; width: 520px; }
  img { position: absolute; right: 48px; bottom: 44px; width: 490px; }
</style>
<div class="brand"><svg viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#3451d1"/><path d="m8 19 23-10-8 23-4-10-11-3Z" fill="#fff"/><path d="m18 22 13-13-10.6 16.4-4.1 3.9Z" fill="#acc3ff"/></svg>AgentStep</div>
<h1>动手搭出你的<br><em>第一个 Agent</em></h1>
<p>打开网页就能开始，不写代码</p>
<svg class="art" viewBox="0 0 500 500" fill="none"><circle cx="250" cy="250" r="214" fill="#dde7ff"/><circle cx="250" cy="250" r="230" stroke="#b9cbf8" stroke-width="2.4" stroke-dasharray="2 10" stroke-linecap="round"/><ellipse cx="250" cy="466" rx="140" ry="13" fill="#cbd8f8"/><path d="M52 92q3 24 22 26-19 2-22 26-3-24-22-26 19-2 22-26" fill="#f7ae39"/><path d="M462 74q2 18 17 20-15 2-17 20-2-18-17-20 15-2 17-20" fill="#7393e9"/></svg>
<img alt="" src="data:image/webp;base64,${whale}">`;
const browser = await chromium.launch(existsSync(chromium.executablePath()) ? {} : { channel: 'msedge' });
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await tab.setContent(page, { waitUntil: 'load' });
await tab.screenshot({ path: 'apps/web/public/share.jpg', type: 'jpeg', quality: 88 });
await browser.close();
console.log('已写入 apps/web/public/share.jpg');
