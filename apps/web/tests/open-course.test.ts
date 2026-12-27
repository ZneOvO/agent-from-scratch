// 打开课程：卡住了再要一份，断线隔一会儿再要，全失败才说没下载下来。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AGAIN_MS, OFFER_MS, openCourse } from '../src/open-course';

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); });
const screen = () => ({ again: vi.fn(), offer: vi.fn(), failed: vi.fn() });
const never = () => new Promise<never>(() => {}), broken = async () => { throw new TypeError('Failed to fetch'); };

it('第一份就到了：不再要，也不多说', async () => {
  const opening = screen(), again = vi.fn(never); openCourse(opening, { first: async () => {}, again });
  await vi.advanceTimersByTimeAsync(OFFER_MS * 2); expect(again).not.toHaveBeenCalled();
  for (const said of [opening.again, opening.offer, opening.failed]) expect(said).not.toHaveBeenCalled();
});
it('卡住了：到点再要一份，哪份先到都算；到了就停', async () => {
  const opening = screen(), again = vi.fn(async (number: number) => { if (number === 1) await never(); }); openCourse(opening, { first: never, again });
  await vi.advanceTimersByTimeAsync(AGAIN_MS[0] - 1); expect(again).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1); expect(again).toHaveBeenLastCalledWith(1); expect(opening.again).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(AGAIN_MS[1] - AGAIN_MS[0]); expect(again).toHaveBeenLastCalledWith(2);
  await vi.advanceTimersByTimeAsync(OFFER_MS); expect(again).toHaveBeenCalledTimes(2); expect(opening.offer).not.toHaveBeenCalled(); expect(opening.failed).not.toHaveBeenCalled();
});
it('一直卡着：请学习者自己决定，不说失败', async () => {
  const opening = screen(); openCourse(opening, { first: never, again: never });
  await vi.advanceTimersByTimeAsync(OFFER_MS); expect(opening.offer).toHaveBeenCalledTimes(1); expect(opening.failed).not.toHaveBeenCalled();
});
it('断线：隔 1 秒再要，三份都失败才说没下载下来；开发时没有打包好的文件，只试一次', async () => {
  const opening = screen(), again = vi.fn(broken); openCourse(opening, { first: broken, again });
  await vi.advanceTimersByTimeAsync(1_999); expect(opening.failed).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1); expect(again).toHaveBeenCalledTimes(2); expect(opening.failed).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(OFFER_MS); expect(opening.offer).not.toHaveBeenCalled(); expect(opening.failed).toHaveBeenCalledTimes(1);
  const dev = screen(); openCourse(dev, { first: broken }); await vi.advanceTimersByTimeAsync(0); expect(dev.failed).toHaveBeenCalledTimes(1);
});
