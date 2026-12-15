// 生成课程网页库的快照文件。
// 用法：corepack pnpm webpage-library:build
// 它会联网读取 packages/levels/src/course-webpages.ts 里列出的每个网页（docs.python.org），所以要在能访问该站点的机器上运行。
// 全部读取成功才写文件；有一个失败就什么都不写，并以非零状态退出。
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { COURSE_WEBPAGES } from '../packages/levels/src/course-webpages';
import { IntegrationFault } from '../packages/integrations/src/errors';
import { buildWebpageLibrary } from '../packages/integrations/node/library-build';
import { createFetchTransport } from '../packages/integrations/src/fetch-transport';

const directory = 'apps/web/public/webpage-library';
try {
  const { index, files } = await buildWebpageLibrary(COURSE_WEBPAGES, createFetchTransport());
  await mkdir(directory, { recursive: true });
  // 先清掉旧快照，免得题目里已经去掉的网址还留着文件。
  for (const name of await readdir(directory)) if (name.endsWith('.json')) await rm(`${directory}/${name}`);
  for (const [file, snapshot] of files) {
    await writeFile(`${directory}/${file}`, `${JSON.stringify(snapshot, null, 2)}\n`);
    console.log(`${file}: ${snapshot.title}，正文 ${snapshot.textContent.length} 字，${snapshot.blocks.length} 个内容块，摘要 ${snapshot.contentDigest.slice(0, 12)}…`);
  }
  await writeFile(`${directory}/index.json`, `${JSON.stringify(index, null, 2)}\n`);
  console.log(`已写入 ${files.size} 份快照和 index.json：${directory}`);
} catch (error) {
  const reason = error instanceof IntegrationFault ? `${error.diagnostic.code}：${error.diagnostic.message}` : error instanceof Error ? error.message : String(error);
  console.error(`生成失败，没有写入任何文件。原因：${reason}`);
  process.exitCode = 1;
}
