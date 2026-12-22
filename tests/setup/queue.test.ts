import { expect, it } from 'vitest';
import { isSmallRun, slotCount, takeSlot } from './queue';

it('号牌发完了就等，还回来一张，等着的那个马上拿到', async () => {
  const said: string[] = [], options = { firstPort: 41_970, pollMs: 20, say: (text: string) => { said.push(text); } };
  const first = await takeSlot(2, options), second = await takeSlot(2, options); let got = false;
  const third = takeSlot(2, options).then(release => { got = true; return release; });
  await new Promise(resolve => { setTimeout(resolve, 100); }); expect(got).toBe(false); expect(said).toHaveLength(1); expect(said[0]).toContain('已经有 2 套测试在跑');
  await first(); const release = await third; expect(said[1]).toContain('轮到了');
  await second(); await release();
});
it('每 4 个核一张号牌，至少一张；TEST_SLOTS 可以改，写错了不算', () => {
  expect([2, 8, 16].map(cores => slotCount(undefined, cores))).toEqual([1, 2, 4]);
  expect(slotCount('0', 8)).toBe(0); expect(slotCount('3', 8)).toBe(3); expect(slotCount('', 8)).toBe(2); expect(slotCount('多', 8)).toBe(2);
});
it('只点名几个文件的不排队，整套、拆开的整套、按目录跑的要排', () => {
  expect(isSmallRun(['run', 'apps/web/tests/demo-page.test.tsx'])).toBe(true); expect(isSmallRun(['test', 'course.spec.ts:32'])).toBe(true);
  for (const args of [['run'], ['run', '--shard=1/3'], ['run', 'packages/levels'], ['run', 'a.test.ts', 'b.test.ts', 'c.test.ts', 'd.test.ts']]) expect(isSmallRun(args)).toBe(false);
});
