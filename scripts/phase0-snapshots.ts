// 阶段 0 技术验证：生成课程网页库的占位快照。
// 用法：corepack pnpm exec tsx scripts/phase0-snapshots.ts
// 正文是手写的占位内容，不是 docs.python.org 的真实页面。提取步骤用的是现有的 extractWebpage（jsdom + Readability），
// 所以快照的结构和内容摘要算法与现在后端读网页的结果一致。真实页面的快照由 scripts/build-webpage-library.ts 生成，放在 apps/web/public/webpage-library。
import { mkdir, writeFile } from 'node:fs/promises';
import { extractWebpage } from '../packages/integrations/node/webpage';

const directory = 'apps/web/phase0/public/webpage-library';
const pages = [
  { file: 'tutorial-introduction.json', url: 'https://docs.python.org/3/tutorial/introduction.html', heading: 'An Informal Introduction to Python', code: '>>> 17 // 3\n5\n>>> 17 % 3\n2' },
  { file: 'tutorial-floatingpoint.json', url: 'https://docs.python.org/3/tutorial/floatingpoint.html', heading: 'Floating-Point Arithmetic: Issues and Limitations', code: '>>> 0.1 + 0.1 + 0.1 == 0.3\nFalse\n>>> math.isclose(0.1 + 0.1 + 0.1, 0.3)\nTrue' }
];
const filler = '这一段是阶段 0 技术验证用的占位正文，用来确认"构建时提取、运行时读取快照、判分时复核摘要"这条路在浏览器里走得通。它不是 Python 官方文档的内容，不能用来回答任何关于 Python 的问题。';

await mkdir(directory, { recursive: true });
const index: { url: string; file: string }[] = [];
for (const page of pages) {
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>【占位】${page.heading}</title></head><body><article><h1>【占位】${page.heading}</h1>${Array.from({ length: 6 }, (_, i) => `<p>第 ${i + 1} 段。${filler}</p>`).join('')}<h2>示例</h2><pre>${page.code.replaceAll('>', '&gt;')}</pre><ul><li>占位条目一</li><li>占位条目二</li></ul></article></body></html>`;
  const result = extractWebpage(new TextEncoder().encode(html), 'text/html; charset=utf-8', { requestedUrl: page.url, finalUrl: page.url, redirectChain: [], callId: 'phase0-snapshot' });
  const snapshot = { snapshotVersion: 1, source: 'placeholder', url: page.url, finalUrl: result.finalUrl, redirectChain: result.redirectChain, title: result.title, textContent: result.textContent, blocks: result.blocks, contentDigest: result.contentDigest, capturedAt: result.fetchedAt };
  await writeFile(`${directory}/${page.file}`, `${JSON.stringify(snapshot, null, 2)}\n`);
  index.push({ url: page.url, file: page.file });
  console.log(`${page.file}: ${result.title}，正文 ${result.textContent.length} 字，${result.blocks.length} 个内容块，摘要 ${result.contentDigest.slice(0, 12)}…`);
}
await writeFile(`${directory}/index.json`, `${JSON.stringify({ snapshotVersion: 1, pages: index }, null, 2)}\n`);
