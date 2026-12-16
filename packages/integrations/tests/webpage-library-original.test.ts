import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildWebpageLibrary } from '../node/library-build';
import { buildOriginalLibrary, parseMaterial } from '../node/library-original';
import { writeWebpageLibrary } from '../node/library-write';
import { createFetchTransport } from '../src/fetch-transport';
import { webpageDigest } from '../src/webpage';
import { WebpageLibraryIndexSchema, WebpageSnapshotSchema } from '../src/webpage-library';
import { wireFetch } from '../testing';
import { ARTICLE_HTML, wire } from './fixtures';

const MATERIAL = ['# 测试资料', '', '第一段。', '', '## 小标题', '', '- 甲', '- 乙', '', '1. 先', '2. 后', '', '```', '时刻  读数', '雨前    96', '```', '', '最后一段。', ''].join('\n');
const original = (url: string, markdown = MATERIAL) => buildOriginalLibrary([{ url, markdown, writtenOn: '2026-12-15' }]);
const live = (...urls: string[]) => buildWebpageLibrary(urls, createFetchTransport(wireFetch(async () => wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } }))));

describe('original materials', () => {
  it('turns the supported Markdown into a title, text blocks and the same plain text a live page would have', () => {
    const page = parseMaterial(MATERIAL);
    expect(page.title).toBe('测试资料');
    expect(page.blocks).toEqual([
      { kind: 'paragraph', text: '第一段。' }, { kind: 'heading', level: 2, text: '小标题' },
      { kind: 'list', ordered: false, items: ['甲', '乙'] }, { kind: 'list', ordered: true, items: ['先', '后'] },
      { kind: 'code', text: '时刻  读数\n雨前    96' }, { kind: 'paragraph', text: '最后一段。' }
    ]);
    expect(page.textContent).toBe('第一段。\n\n小标题\n\n甲\n乙\n\n先\n后\n\n时刻  读数\n雨前    96\n\n最后一段。');
    // Windows 检出的文件是 CRLF，结果要一样。
    expect(parseMaterial(MATERIAL.replaceAll('\n', '\r\n'))).toEqual(page);
  });
  it('rejects anything that would reach the model as stray markup, and names the line', () => {
    for (const line of ['这是**重点**。', '看`这里`。', '[链接](https://example.com)', '> 引用', '| 甲 | 乙 |', '* 星号列表', '  - 缩进列表', '<b>粗</b>']) expect(() => parseMaterial(`# 标题\n\n${line}\n`), line).toThrow('第 3 行');
    expect(() => parseMaterial('# 标题\n\n- 甲\n- **乙**\n')).toThrow('第 4 行');
    expect(() => parseMaterial('# 标题\n\n第一行\n第二行\n')).toThrow('第 4 行');
    expect(() => parseMaterial('没有标题\n')).toThrow('第 1 行');
    expect(() => parseMaterial('# 一\n\n# 二\n')).toThrow('第 3 行');
    expect(() => parseMaterial('# 标题\n\n```\n没有结束\n')).toThrow('第 3 行');
    expect(() => parseMaterial('# 只有标题\n')).toThrow('空');
  });
  it('builds a snapshot marked original, with a matching digest and nothing that depends on the clock', () => {
    const built = original('https://yizhan.example/rain-night/log'), snapshot = built.files.get('rain-night-log.json')!;
    expect(built.index.pages).toEqual([{ url: 'https://yizhan.example/rain-night/log', file: 'rain-night-log.json' }]);
    expect(snapshot).toMatchObject({ source: 'original', url: 'https://yizhan.example/rain-night/log', finalUrl: 'https://yizhan.example/rain-night/log', redirectChain: [], title: '测试资料', capturedAt: '2026-12-15' });
    expect(webpageDigest(snapshot)).toBe(snapshot.contentDigest);
    expect(original('https://yizhan.example/rain-night/log')).toEqual(built);
  });
});

describe('writing the webpage library', () => {
  let directory: string;
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'webpage-library-')); });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });
  const read = (name: string) => readFile(join(directory, name), 'utf8');
  const contents = async () => Object.fromEntries(await Promise.all((await readdir(directory)).sort().map(async name => [name, await read(name)] as const)));
  const pages = async () => WebpageLibraryIndexSchema.parse(JSON.parse(await read('index.json'))).pages.map(page => page.file);
  const A = 'https://docs.example.org/3/tutorial/a.html', B = 'https://docs.example.org/3/tutorial/b.html';
  const writeLive = async (...urls: string[]) => writeWebpageLibrary(directory, await live(...urls), ['live', 'placeholder']);
  const writeOriginal = (...urls: string[]) => writeWebpageLibrary(directory, buildOriginalLibrary(urls.map(url => ({ url, markdown: MATERIAL, writtenOn: '2026-12-15' }))), ['original']);

  it('keeps the other kind byte for byte, whichever script runs', async () => {
    await writeLive(A, B);
    const before = await contents();
    expect(await writeOriginal('https://yizhan.example/rain-night/log')).toEqual({ kept: ['tutorial-a.json', 'tutorial-b.json'], removed: [] });
    const both = await contents();
    for (const name of ['tutorial-a.json', 'tutorial-b.json']) expect(both[name]).toBe(before[name]);
    expect(await pages()).toEqual(['tutorial-a.json', 'tutorial-b.json', 'rain-night-log.json']);

    // 重新抓网页，去掉了 B：B 的文件删掉，虚构资料不动，索引的顺序也不变。
    expect(await writeLive(A)).toEqual({ kept: ['rain-night-log.json'], removed: ['tutorial-b.json'] });
    expect(await read('rain-night-log.json')).toBe(both['rain-night-log.json']);
    expect(await pages()).toEqual(['tutorial-a.json', 'rain-night-log.json']);
  });
  it('gives the same index in either order, and removes materials that are no longer listed', async () => {
    await writeOriginal('https://yizhan.example/rain-night/log', 'https://yizhan.example/rain-night/old');
    await writeLive(A);
    expect(await pages()).toEqual(['tutorial-a.json', 'rain-night-log.json', 'rain-night-old.json']);
    expect((await writeOriginal('https://yizhan.example/rain-night/log')).removed).toEqual(['rain-night-old.json']);
    expect(await pages()).toEqual(['tutorial-a.json', 'rain-night-log.json']);
    expect((await readdir(directory)).sort()).toEqual(['index.json', 'rain-night-log.json', 'tutorial-a.json']);
  });
  it('changes nothing when a file cannot be recognised, names collide or a snapshot is of the wrong kind', async () => {
    await writeLive(A);
    const before = await contents();
    await expect(writeOriginal('https://yizhan.example/3/tutorial/a.html')).rejects.toThrow('重名');
    await expect(writeWebpageLibrary(directory, original('https://yizhan.example/rain-night/log'), ['live'])).rejects.toThrow('不归这次生成管');
    expect(await contents()).toEqual(before);
    await writeFile(join(directory, 'stray.json'), '{}');
    await expect(writeOriginal('https://yizhan.example/rain-night/log')).rejects.toThrow('stray.json');
    expect(await contents()).toEqual({ ...before, 'stray.json': '{}' });
  });
  it('leaves every snapshot already in the shipped library unchanged when the materials are rebuilt', async () => {
    const shipped = 'apps/web/public/webpage-library', names = (await readdir(shipped)).filter(name => name.endsWith('.json'));
    for (const name of names) await writeFile(join(directory, name), await readFile(join(shipped, name)));
    const kinds = new Map(await Promise.all(names.filter(name => name !== 'index.json').map(async name => [name, WebpageSnapshotSchema.parse(JSON.parse(await read(name))).source] as const)));
    const livePages = [...kinds].filter(([, kind]) => kind === 'live').map(([name]) => name);
    // 课程现在不读真实网页，随包的网页库里没有 live 快照。以后加回来，下面几行会守住它们不被改动。
    expect(livePages).toHaveLength(0);
    await writeOriginal('https://yizhan.example/something/else');
    for (const name of livePages) expect(Buffer.compare(await readFile(join(directory, name)), await readFile(join(shipped, name))), name).toBe(0);
    expect((await pages()).filter(name => livePages.includes(name)).sort()).toEqual([...livePages].sort());
  });
});
