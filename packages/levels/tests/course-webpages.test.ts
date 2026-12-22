import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WebpageLibraryIndexSchema, WebpageSnapshotSchema, snapshotKey } from '../../integrations/src';
import { webpageDigest } from '../../integrations/src/webpage';
import { BUILD_LOOP_URLS } from '../src/build-loop';
import { TOOL_TASK_URL } from '../src/call-tools';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../src/canvas-tasks';
import { COURSE_WEBPAGES, ORIGINAL_WEBPAGES } from '../src/course-webpages';
import { FORWARDING_CHAIN } from '../src/forwarding-chain';

const LIBRARY = 'apps/web/public/webpage-library';
const urlsIn = (text: string) => text.match(/https:\/\/[A-Za-z0-9.-]+\/[A-Za-z0-9/._-]+/g) ?? [];

describe('course webpage list', () => {
  it('has a snapshot source for every page that the course tasks ask the model to read', () => {
    const used = new Set<string>([TOOL_TASK_URL, ...Object.values(BUILD_LOOP_URLS), ...FORWARDING_CHAIN.map(material => material.url)]);
    // 题目输入整体转成文字再找网址：本轮消息和之前的对话都算在内。
    for (const levelId of CANVAS_LEVEL_IDS) for (const task of getCanvasTaskSet(levelId)!.cases) for (const url of urlsIn(JSON.stringify(task.input))) used.add(url);
    const listed = new Set([...COURSE_WEBPAGES, ...ORIGINAL_WEBPAGES.map(page => page.url)]);
    expect([...used].filter(url => !listed.has(url))).toEqual([]);
    // 第 1–5 关换成驿站主线以后，题目只读课程自己写的资料，不读真实网页。
    expect(COURSE_WEBPAGES).toEqual([]);
    expect([...used].every(url => new URL(url).hostname.endsWith('.example'))).toBe(true);
    expect([...listed].map(snapshotKey)).toEqual([...listed]);
  });
  it.runIf(existsSync(`${LIBRARY}/index.json`))('ships one intact snapshot of the right kind for every listed page and nothing else', () => {
    const index = WebpageLibraryIndexSchema.parse(JSON.parse(readFileSync(`${LIBRARY}/index.json`, 'utf8')));
    const originals = new Set(ORIGINAL_WEBPAGES.map(page => page.url));
    expect(index.pages.map(page => page.url).sort()).toEqual([...COURSE_WEBPAGES, ...originals].sort());
    expect(readdirSync(LIBRARY).filter(name => name.endsWith('.json')).sort()).toEqual(['index.json', ...index.pages.map(page => page.file)].sort());
    for (const page of index.pages) {
      const snapshot = WebpageSnapshotSchema.parse(JSON.parse(readFileSync(`${LIBRARY}/${page.file}`, 'utf8')));
      expect(snapshot.source).toBe(originals.has(page.url) ? 'original' : 'live');
      expect(snapshot.url).toBe(page.url);
      expect(webpageDigest(snapshot)).toBe(snapshot.contentDigest);
    }
  });
});
