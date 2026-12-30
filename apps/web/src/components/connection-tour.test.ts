import { expect, it, vi } from 'vitest';
import { API_DOCS_ENTRY, SHORT_LETTER_TOKENS, lookupEntries } from '../levels/canvas/lookup';
import { helpText } from '../ui/help-text';
import { connectionStops } from './connection-tour';

it('“模型名称”的气泡说要照 API 文档填，底下就是那一条的链接；别的几栏没有链接', () => {
  for (const demo of [false, true]) {
    const open = vi.fn(), stops = connectionStops(demo, open), { lines, more } = stops.find(stop => stop.key === 'model')!;
    expect(lines.join('')).toContain('自动填好的型号可以直接用');
    expect(lines.join('')).toContain('照服务商 API 文档里的名称填');
    expect(more!.label).toBe('API 文档在哪看'); more!.open(); expect(open).toHaveBeenCalledOnce();
    expect(stops.filter(stop => stop.more).map(stop => stop.key)).toEqual(['model']);
  }
});

it('气泡和问号里的说明不叫人去翻“随手查”：那时引导多半收成一条，看不到它；链接点开的两条，随手查里也有', () => {
  const tips = [...Object.values(helpText).flatMap(entry => entry.lines), ...connectionStops(false, () => {}).flatMap(stop => stop.lines)];
  expect(tips.filter(line => line.includes('随手查'))).toEqual([]);
  expect(helpText.tokenUsage.lines[0]).toMatch(/^token 是模型计算长度的单位/); expect(helpText.tokenUsage.lines.length).toBeLessThanOrEqual(3);
  const titles = lookupEntries('DeepSeek').map(entry => entry.title); expect(titles).toContain(API_DOCS_ENTRY.title); expect(titles).toContain(SHORT_LETTER_TOKENS.title);
});

it('随手查里灰色组件的说法和画布上一样，都是“还没接通”', () => {
  const words = lookupEntries('DeepSeek').map(entry => entry.text).join(''); expect(words).toContain('还没接通的显示成灰的'); expect(words).not.toContain('没人用');
});
it('最后一栏先说清楚点下去会怎样：第一关任务 1 会打一次招呼、花一点点话费；别的时候只保存', () => {
  const last = (demo: boolean, greets?: boolean) => connectionStops(demo, () => {}, greets).at(-1)!.lines.join('');
  expect(last(false, true)).toContain('你好，听得到吗？'); expect(last(false, true)).toContain('会花一点点话费'); expect(last(false, true)).not.toContain('不花钱');
  expect(last(false)).toContain('只保存，不发消息，不花钱'); expect(last(false)).toContain('下次点“运行”才知道'); expect(last(false)).not.toContain('打一次招呼');
  expect(last(true, true)).toContain('回复是预设好的'); for (const greets of [true, false]) expect(last(true, greets)).toContain('演示里不调用真模型，不花钱');
});
