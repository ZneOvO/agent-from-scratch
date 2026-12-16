import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WebpageLibraryIndexSchema, WebpageSnapshotSchema, snapshotKey } from '../../integrations/src';
import { webpageDigest } from '../../integrations/src/webpage';
import { BUILD_LOOP_URLS } from '../src/build-loop';
import { TOOL_TASK_URL } from '../src/call-tools';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../src/canvas-tasks';
import { COURSE_WEBPAGES, ORIGINAL_WEBPAGES } from '../src/course-webpages';

const LIBRARY = 'apps/web/public/webpage-library';
const urlsIn = (text: string) => text.match(/https:\/\/docs\.python\.org\/[A-Za-z0-9/._-]+\.html/g) ?? [];

describe('course webpage list', () => {
  it('lists exactly the pages that the course tasks ask the model to read', () => {
    const used = new Set<string>([TOOL_TASK_URL, ...Object.values(BUILD_LOOP_URLS)]);
    // 题目输入整体转成文字再找网址：本轮消息和之前的对话都算在内。
    for (const levelId of CANVAS_LEVEL_IDS) for (const task of getCanvasTaskSet(levelId)!.cases) for (const url of urlsIn(JSON.stringify(task.input))) used.add(url);
    expect([...used].sort()).toEqual([...COURSE_WEBPAGES].sort());
    expect(COURSE_WEBPAGES.map(snapshotKey)).toEqual([...COURSE_WEBPAGES]);
  });
  // 正式快照要在能访问 docs.python.org 的机器上生成。目录还不存在时这条不运行；一旦存在，就必须完整、真实、摘要对得上。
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
