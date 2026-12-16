// 把课程自己写的虚构资料（Markdown）变成网页库的快照。不联网，同样的原文每次得到同样的快照。
// 这里只算出内容，不写文件。写文件由 ./library-write.ts 做。
import type { WebpageResult } from '@agent-learning/contracts';
import { blocksToText } from '../src/blocks';
import { WebpageLibraryIndexSchema, WebpageSnapshotSchema, snapshotKey } from '../src/webpage-library';
import { webpageDigest } from '../src/webpage';
import { snapshotFileName, type BuiltWebpageLibrary } from './library-build';

type Blocks = WebpageResult['blocks'];
// 快照里只有纯文字。加粗、行内代码、链接、引用、表格和 HTML 会原样露出符号，所以不许写。
const UNSUPPORTED = /\*\*|__|`|!?\[[^\]]*\]\(|^\s*>|^\s*\||^\s*(?:\*|\+)\s|^\s+\S|<\/?[a-z!]/i;

/** 只认五种写法：标题、段落（一段一行）、`-` 列表、`1.` 列表、代码围栏。别的写法直接报错，并指出第几行。 */
export function parseMaterial(markdown: string): { title: string; textContent: string; blocks: Blocks } {
  const lines = (markdown.charCodeAt(0) === 0xfeff ? markdown.slice(1) : markdown).replace(/\r\n?/g, '\n').split('\n');
  const fail = (index: number, reason: string): never => { throw new Error(`第 ${index + 1} 行：${reason}`); };
  const blocks: Blocks = [];
  let title: string | undefined, paragraphEndedAt = -1;
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at]!;
    if (!line.trim()) continue;
    const fence = /^```([\w+-]*)$/.exec(line);
    if (fence) {
      const end = lines.indexOf('```', at + 1);
      if (end < 0) fail(at, '代码围栏没有结束。');
      blocks.push({ kind: 'code', text: lines.slice(at + 1, end).join('\n'), ...(fence[1] ? { language: fence[1] } : {}) });
      at = end; continue;
    }
    if (UNSUPPORTED.test(line)) fail(at, `资料里不能用这种写法：${line.slice(0, 30)}`);
    const heading = /^(#{1,6}) (.+)$/.exec(line);
    if (heading) {
      const level = heading[1]!.length, text = heading[2]!.trim();
      if (level === 1) { if (title !== undefined) fail(at, '一份资料只能有一个一级标题。'); title = text; } else blocks.push({ kind: 'heading', level, text });
      if (title === undefined) fail(at, '第一行要写一级标题，它会成为网页的标题。');
      continue;
    }
    if (title === undefined) fail(at, '第一行要写一级标题，它会成为网页的标题。');
    const marker = [/^- (.+)$/, /^\d+\. (.+)$/].find(pattern => pattern.test(line));
    if (marker) {
      const items: string[] = [];
      for (let item = marker.exec(line); item; item = marker.exec(lines[at] ?? '')) {
        if (UNSUPPORTED.test(item[0])) fail(at, `资料里不能用这种写法：${item[0].slice(0, 30)}`);
        items.push(item[1]!.trim()); at++;
      }
      at--; // 停在列表的最后一行
      blocks.push({ kind: 'list', ordered: !line.startsWith('- '), items });
      continue;
    }
    if (paragraphEndedAt === at - 1) fail(at, '一段要写在一行里，段和段之间空一行。');
    blocks.push({ kind: 'paragraph', text: line.trim() });
    paragraphEndedAt = at;
  }
  const textContent = blocksToText(blocks);
  if (title === undefined || !textContent) throw new Error('资料是空的。');
  return { title, textContent, blocks };
}

export interface OriginalMaterial { url: string; markdown: string; /** 写成的日期，存进快照的 capturedAt。 */ writtenOn: string }

export function buildOriginalLibrary(materials: readonly OriginalMaterial[]): BuiltWebpageLibrary {
  const files: BuiltWebpageLibrary['files'] = new Map(), pages: BuiltWebpageLibrary['index']['pages'] = [];
  for (const material of materials) {
    const url = snapshotKey(material.url), file = snapshotFileName(url);
    if (files.has(file)) throw new Error(`两个网址得到了同一个快照文件名：${file}`);
    const page = parseMaterial(material.markdown);
    files.set(file, WebpageSnapshotSchema.parse({ snapshotVersion: 1, source: 'original', url, finalUrl: url, redirectChain: [], ...page, contentDigest: webpageDigest(page), capturedAt: material.writtenOn }));
    pages.push({ url, file });
  }
  return { index: WebpageLibraryIndexSchema.parse({ snapshotVersion: 1, pages }), files };
}
