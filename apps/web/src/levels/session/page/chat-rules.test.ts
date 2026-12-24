// 每一关的示例文字拆成“话”和“格式要求”两半，和第七关那张告示。拆错了，框里会冒出写给她看的格式，或者发出去少一截。
import { describe, expect, it } from 'vitest';
import { demoScript } from '../../../demo/script';
import { levelFivePage } from '../level-05/page';
import { levelSixPage } from '../level-06/page';
import { readNoticeCard } from '../level-07/Faq';
import { SESSION_PAGES } from '../pages';

describe('话和格式要求分开', () => {
  const split = levelFivePage.chat!.formatOf!, inputs = levelFivePage.definition.inputs;
  it('第五关：两半接起来就是原来那一整段，话里没有写给她看的格式', () => {
    for (const topic of ['mailing', 'timetable']) for (const round of [4, 5]) for (const kind of ['initial', 'followUp'] as const) {
      const text = inputs(round, topic)[kind], [words, format] = split(text);
      expect(words + format).toBe(text);
      expect(words).not.toMatch(/kind=|knowledgePoints|JSON/);
      expect(words.length).toBeGreaterThan(20); expect(format).toContain('输出完整纯 JSON 对象');
    }
  });
  it('没有格式要求的话原样不动', () => {
    const text = inputs(2, 'mailing').initial;
    expect(split(text)).toEqual([text, '']);
    expect(split(inputs(4, 'mailing').supplement)[1]).toBe('');
  });
  it('第六关：公告的格式从“只输出一个 JSON 对象”起', () => {
    const text = levelSixPage.definition.inputs(5, 'rain-night').initial, [words, format] = levelSixPage.chat!.formatOf!(text);
    expect(words + format).toBe(text); expect(words).not.toContain('JSON'); expect(format.startsWith('只输出一个 JSON 对象')).toBe(true);
  });
  it('格式挪到后半截，演示照样认得出是哪一件', () => {
    for (const topic of ['mailing', 'timetable']) {
      const sample = inputs(5, topic);
      for (const text of [sample.initial, sample.followUp]) {
        const reply = demoScript({ messages: [{ role: 'user', content: text }], tools: [] } as never);
        expect(reply, text.slice(0, 40)).toBeDefined();
      }
    }
  });
});
it('有作品卡的关，标题和认作品的规则都在', () => {
  for (const page of SESSION_PAGES) if (page.chat?.work) expect(page.chat.card).toBeDefined();
});
describe('第七关的告示', () => {
  const notice = { kind: 'notice', title: '取包裹怎么收费', items: [{ point: '七天以内不收钱', explain: '从到站那天算', example: '周一到，下周一以前取', source: 'S1' }] };
  it('一条一条读出来：结论、解释、例子、依据', () => { expect(readNoticeCard(JSON.stringify(notice))).toEqual({ title: '取包裹怎么收费', items: notice.items }); });
  it('不是告示、少了结论、不是 JSON，都不当告示画', () => {
    expect(readNoticeCard('七天以内不收钱')).toBeNull();
    expect(readNoticeCard(JSON.stringify({ ...notice, kind: 'faq' }))).toBeNull();
    expect(readNoticeCard(JSON.stringify({ ...notice, items: [{ explain: '没有结论' }] }))).toBeNull();
  });
});
