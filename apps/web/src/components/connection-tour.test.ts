import { expect, it } from 'vitest';
import { lookupEntries } from '../levels/canvas/lookup';
import { helpText } from '../ui/help-text';
import { connectionStops } from './connection-tour';

it('“模型名称”的气泡说得出去哪看：翻“随手查”，那里真有这一条', () => {
  for (const demo of [false, true]) expect(connectionStops(demo).find(stop => stop.key === 'model')!.lines[1]).toBe('要照那家 API 文档里的写法填，不是网页上看到的产品名。不知道去哪看，就翻“随手查”。');
  expect(lookupEntries('DeepSeek').map(entry => entry.title)).toContain('API 文档在哪看');
});

it('“token 用量”的问号：先说定义，再指到随手查里那一条，不超过三行', () => {
  const { lines } = helpText.tokenUsage;
  expect(lines[0]).toMatch(/^token 是模型计算长度的单位/); expect(lines.length).toBeLessThanOrEqual(3);
  const title = /“随手查”里的“(.+?)”/.exec(lines.at(-1)!)![1];
  expect(lookupEntries('DeepSeek').map(entry => entry.title)).toContain(title);
});
