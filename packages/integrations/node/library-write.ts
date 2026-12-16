// 把算好的快照写进网页库目录。两个生成脚本共用：
// 抓网页的脚本只管 live（和早先手写的 placeholder），写虚构资料的脚本只管 original。各清各的，互不删除。
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { WebpageLibraryIndexSchema, WebpageSnapshotSchema, type WebpageSnapshot } from '../src/webpage-library';
import type { BuiltWebpageLibrary } from './library-build';

const INDEX = 'index.json';
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** owns：这次重新生成哪几类快照。目录里别的类别原样保留，一个字节都不动。有任何一处对不上，就在写入之前报错。 */
export async function writeWebpageLibrary(directory: string, built: BuiltWebpageLibrary, owns: readonly WebpageSnapshot['source'][]): Promise<{ kept: string[]; removed: string[] }> {
  for (const [file, snapshot] of built.files) if (!owns.includes(snapshot.source)) throw new Error(`${file} 的类别是 ${snapshot.source}，不归这次生成管。`);
  await mkdir(directory, { recursive: true });
  const present = (await readdir(directory)).filter(name => name.endsWith('.json')).sort();
  const kept: string[] = [], owned: string[] = [];
  for (const name of present) {
    if (name === INDEX) continue;
    let snapshot: WebpageSnapshot;
    // 认不出类别就不能判断该不该删，停下来让人看。
    try { snapshot = WebpageSnapshotSchema.parse(JSON.parse(await readFile(`${directory}/${name}`, 'utf8'))); } catch { throw new Error(`${name} 不是有效的快照，没有改动任何文件。确认不需要它以后，手动删掉再运行。`); }
    (owns.includes(snapshot.source) ? owned : kept).push(name);
  }
  const before = present.includes(INDEX) ? WebpageLibraryIndexSchema.parse(JSON.parse(await readFile(`${directory}/${INDEX}`, 'utf8'))).pages : [];
  const keptPages = before.filter(page => kept.includes(page.file));
  for (const page of built.index.pages) if (kept.includes(page.file) || keptPages.some(other => other.url === page.url)) throw new Error(`${page.file}（${page.url}）和另一类快照重名，没有改动任何文件。`);
  // 索引里先放抓来的网页，再放虚构资料。不管先跑哪个脚本，得到的 index.json 都一样。
  const pages = owns.includes('original') ? [...keptPages, ...built.index.pages] : [...built.index.pages, ...keptPages];
  const index = WebpageLibraryIndexSchema.parse({ snapshotVersion: 1, pages });

  for (const [file, snapshot] of built.files) await writeFile(`${directory}/${file}`, json(snapshot));
  await writeFile(`${directory}/${INDEX}`, json(index));
  // 最后才删：题目里已经去掉的网址，不留着文件。
  const removed = owned.filter(name => !built.files.has(name));
  for (const name of removed) await rm(`${directory}/${name}`);
  return { kept, removed };
}
