// 把课程自己写的虚构资料生成网页库快照。
// 用法：corepack pnpm exec tsx scripts/build-original-webpages.ts
// 原文在 packages/levels/materials/，清单是 packages/levels/src/course-webpages.ts 的 ORIGINAL_WEBPAGES。
// 一份原文可以出好几个网页：第六关的三份原文照 rain-night.ts 的切法出十三个。
// 不联网。只动 original 这一类快照，从真实网页抓来的快照原样保留。
import { readFile } from 'node:fs/promises';
import { buildOriginalLibrary } from '../packages/integrations/node/library-original';
import { writeWebpageLibrary } from '../packages/integrations/node/library-write';
import { ORIGINAL_WEBPAGES, originalMarkdown } from '../packages/levels/src/course-webpages';

const directory = 'apps/web/public/webpage-library';
try {
  const built = buildOriginalLibrary(await Promise.all(ORIGINAL_WEBPAGES.map(async page => ({ url: page.url, writtenOn: page.writtenOn, markdown: originalMarkdown(page, await readFile(`packages/levels/materials/${page.material}`, 'utf8')) }))));
  const { kept, removed } = await writeWebpageLibrary(directory, built, ['original']);
  for (const [file, snapshot] of built.files) console.log(`${file}: ${snapshot.title}，正文 ${snapshot.textContent.length} 字，${snapshot.blocks.length} 个内容块，摘要 ${snapshot.contentDigest.slice(0, 12)}…`);
  console.log(`已写入 ${built.files.size} 份虚构资料和 index.json：${directory}。保留别的快照 ${kept.length} 份，删掉过时的 ${removed.length} 份。`);
} catch (error) {
  console.error(`生成失败。原因：${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
