// 第七、八、十关给学习者看的字（docs/plans/learner-experience/modules-tasks.md 第五节）：接线那一步先说进哪个模块；说组件的时候不再用“合成一组”“收进这一组”“展开”“折叠”这些老说法，也不说“拆开”：模块不能拆。
import { expect, it } from 'vitest';
import { levelEightGuide } from './level-08/tasks';
import { levelSevenGuide } from './level-07/tasks';
import { levelTenGuide } from './level-10/tasks';
import { getSessionPage } from './pages';

const texts = (value: unknown): string[] => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(texts) : value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
const GUIDES = [levelSevenGuide, levelEightGuide, levelTenGuide];

it.each(GUIDES)('$levelId：引导、任务说明、随手查里没有合组的老说法', guide => {
  const page = getSessionPage(guide.levelId)!, words = texts([guide, page.rounds, page.lookup, page.generalHelp, page.format]); expect(words.length).toBeGreaterThan(60);
  for (const word of words) expect(word).not.toMatch(/合成一组|合组|这一组|叠好的消息|展开|折叠|拆开/);
});
it('第七、八关各只有一步接线，提示和关掉引导以后的说明都先进“上下文组装”；第十关不接线', () => {
  const wires = GUIDES.map(guide => guide.tasks.flatMap(task => task.steps.filter(step => step.connect)));
  expect(wires.map(steps => steps.map(step => step.hint))).toEqual([['进到“上下文组装”里，找到系统提示和消息组装。拿一张“Skill 清单”，放在空的地方，接在它俩中间。'], ['进到“上下文组装”里改。'], []]);
  for (const step of wires.flat()) expect(step.trouble).toContain('“上下文组装”里');
  for (const [guide, round] of [[levelSevenGuide, 1], [levelEightGuide, 3]] as const) expect(getSessionPage(guide.levelId)!.rounds[round]!.steps.filter(step => step.includes('接线')).join()).toContain('进到“上下文组装”里');
});
