// 第十关的三本意见簿：原文、Markdown、网页快照三边一致；条数、字数、三件提得最多的事的次数照细案第五节。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WebpageLibraryIndexSchema, WebpageSnapshotSchema } from '../../integrations/src';
import { ORIGINAL_WEBPAGES } from '../src/course-webpages';
import { YEAR_END_BOOKS, YEAR_END_MATERIALS, YEAR_END_SLUGS, yearEndMarkdown, yearEndProblems } from '../src/year-end';

const LIBRARY = 'apps/web/public/webpage-library';
const json = (file: string): unknown => JSON.parse(readFileSync(`${LIBRARY}/${file}`, 'utf8'));
const index = WebpageLibraryIndexSchema.parse(json('index.json'));
const snapshot = (url: string) => WebpageSnapshotSchema.parse(json(index.pages.find(page => page.url === url)!.file));

describe('第十关的三本意见簿', () => {
  it.each(YEAR_END_SLUGS)('%s：materials 里的 Markdown 是原文生成的，一字不差', slug => {
    // 失败说明改了原文没有重新生成：corepack pnpm exec tsx packages/levels/scripts/generate-year-end.ts
    expect(readFileSync(`packages/levels/materials/year-end/${slug}.md`, 'utf8')).toBe(yearEndMarkdown(slug));
  });

  it.each(YEAR_END_SLUGS)('%s：登记成课程网页，有快照，标题是书名', slug => {
    const material = YEAR_END_MATERIALS[slug];
    expect(ORIGINAL_WEBPAGES).toContainEqual(expect.objectContaining({ url: material.url, material: `year-end/${slug}.md` }));
    expect(material.url).toBe(`https://yizhan.example/year-end/${slug}`);
    expect(snapshot(material.url).title).toBe(material.name);
  });

  // 一本约 6,800 token：两本摆得下 20,000 的窗口，三本摆不下（细案第四节）。字数按模型收到的正文数。
  it.each(YEAR_END_SLUGS)('%s：合规矩（条数、每条字数、三件事的次数、别的事不超过 3 次、正文 9,000 字上下）', slug => {
    expect(yearEndProblems(slug, [...snapshot(YEAR_END_MATERIALS[slug].url).textContent].length)).toEqual([]);
  });

  it('三件事次数各不相同，每本的第四多不超过 3 次', () => {
    for (const slug of YEAR_END_SLUGS) {
      const counts = new Map<string, number>();
      for (const entry of YEAR_END_BOOKS[slug].entries) counts.set(entry.topic, (counts.get(entry.topic) ?? 0) + 1);
      const sorted = [...counts.values()].sort((a, b) => b - a);
      expect(sorted.slice(0, 3)).toEqual(YEAR_END_MATERIALS[slug].topics.map(item => item.count));
      expect(new Set(sorted.slice(0, 3)).size).toBe(3);
      expect(sorted[3]).toBeLessThanOrEqual(3);
    }
  });

  it('一本只说自己那条线：别的书提得最多的三件事不写进来', () => {
    const tops = YEAR_END_SLUGS.flatMap(slug => YEAR_END_MATERIALS[slug].topics.map(item => ({ slug, topic: item.topic })));
    for (const slug of YEAR_END_SLUGS) {
      const own = new Set(YEAR_END_BOOKS[slug].entries.map(entry => entry.topic));
      for (const other of tops.filter(item => item.slug !== slug)) expect(own.has(other.topic), `${slug} 里有 ${other.topic}`).toBe(false);
    }
  });

  it('开头写明虚构资料，正文里不出现钟点', () => {
    for (const slug of YEAR_END_SLUGS) {
      const text = snapshot(YEAR_END_MATERIALS[slug].url).textContent;
      expect(text.startsWith('虚构资料，仅供课程练习。')).toBe(true);
      expect(text).not.toMatch(/\d{1,2}[:：]\d{2}/);
    }
  });
});
