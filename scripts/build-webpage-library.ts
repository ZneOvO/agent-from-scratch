// 生成课程网页库的快照文件。
// 用法：corepack pnpm webpage-library:build
// 它会联网读取 packages/levels/src/course-webpages.ts 里 COURSE_WEBPAGES 列出的每个真实网页，所以要在能访问那些站点的机器上运行。
// 前五关换成驿站主线以后，这个列表是空的：现在的课程只读自己写的虚构资料。以后再加真实网页时才用得上它。
// 全部读取成功才写文件；有一个失败就什么都不写，并以非零状态退出。
// 课程自己写的虚构资料不归它管，原样保留。那一类用 scripts/build-original-webpages.ts 生成。
import { COURSE_WEBPAGES } from '../packages/levels/src/course-webpages';
import { IntegrationFault } from '../packages/integrations/src/errors';
import { buildWebpageLibrary } from '../packages/integrations/node/library-build';
import { writeWebpageLibrary } from '../packages/integrations/node/library-write';
import { createFetchTransport } from '../packages/integrations/src/fetch-transport';

const directory = 'apps/web/public/webpage-library';
try {
  const built = await buildWebpageLibrary(COURSE_WEBPAGES, createFetchTransport());
  const { kept, removed } = await writeWebpageLibrary(directory, built, ['live', 'placeholder']);
  for (const [file, snapshot] of built.files) {
    console.log(`${file}: ${snapshot.title}，正文 ${snapshot.textContent.length} 字，${snapshot.blocks.length} 个内容块，摘要 ${snapshot.contentDigest.slice(0, 12)}…`);
  }
  console.log(`已写入 ${built.files.size} 份快照和 index.json：${directory}。保留虚构资料 ${kept.length} 份，删掉过时的 ${removed.length} 份。`);
} catch (error) {
  const reason = error instanceof IntegrationFault ? `${error.diagnostic.code}：${error.diagnostic.message}` : error instanceof Error ? error.message : String(error);
  console.error(`生成失败，没有写入任何文件。原因：${reason}`);
  process.exitCode = 1;
}
