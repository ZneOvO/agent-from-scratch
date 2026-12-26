import { expect, it } from 'vitest';
import { clearOf } from './curves';
import { distanceToWire, placeCutTag, wireMiddle, wiresNear } from './wire-pick';

const line = (y: number) => ({ points: [{ x: 0, y }, { x: 100, y }] });
const routes = new Map([['far', line(9)], ['near', line(0)], ['away', line(60)]]);
it('点线选离鼠标最近的，不看谁画在上面；够不着的不算', () => {
  expect(wiresNear(routes, { x: 50, y: 2 }, 1)).toEqual(['near', 'far']); expect(wiresNear(routes, { x: 50, y: 7 }, 1)).toEqual(['far', 'near']);
  expect(wiresNear(routes, { x: 50, y: 30 }, 1)).toEqual([]);
  // 远近按屏幕像素算：画布缩小一半，画布坐标里就能差两倍远。
  expect(wiresNear(routes, { x: 50, y: 30 }, 0.5)).toEqual(['far']); expect(wiresNear(routes, { x: 50, y: 2 }, 2)).toEqual(['near']);
});
it('该删的那根够得着就排第一，离得也可以远一点', () => {
  expect(wiresNear(routes, { x: 50, y: 0 }, 1, 'far')).toEqual(['far', 'near']); expect(wiresNear(routes, { x: 50, y: 36 }, 1, 'away')).toEqual(['away']);
  expect(wiresNear(routes, { x: 50, y: 31 }, 1, 'away')).toEqual([]);
});
it('该删的那根线的牌子：放在线旁边，不压着线；两张卡中间只有一小截线，也不盖住卡片；看不见的那边不放', () => {
  const box = ({ x, y }: { x: number; y: number }, scale = 1) => ({ x: x - 98 * scale, y: y - 15 * scale, width: 196 * scale, height: 30 * scale }), apart = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
  const long = [{ x: 0, y: 0 }, { x: 600, y: 0 }], open = placeCutTag(long, [], [], 1); expect(clearOf(long, [box(open.at)])).toBe(true); expect(distanceToWire(open.at, long)).toBeLessThan(40); expect(open.on).toEqual({ x: 300, y: 0 });
  // 第三关那根：左右两张卡只隔 73。
  const short = [{ x: 264, y: 140 }, { x: 337, y: 100 }], cards = [{ x: 0, y: 0, width: 264, height: 234 }, { x: 337, y: 0, width: 264, height: 196 }];
  for (const scale of [1, 1.6]) { const { at, on } = placeCutTag(short, cards, [], scale); expect(clearOf(short, [box(at, scale)])).toBe(true); expect(distanceToWire(on, short)).toBeLessThan(0.01); for (const card of cards) expect(apart(box(at, scale), card)).toBe(true); }
  // 上面出了画面，就放下面。
  const seen = { x: -400, y: -10, width: 1400, height: 900 }, low = placeCutTag(short, cards, [], 1, seen); expect(low.at.y).toBeGreaterThan(0); expect(apart(box(low.at), cards[0]!)).toBe(true);
});
it('线的中点按长度算', () => {
  const bent = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 300 }];
  expect(wireMiddle(bent)).toEqual({ x: 100, y: 100 }); expect(distanceToWire({ x: 110, y: 50 }, bent)).toBe(10); expect(wireMiddle([])).toEqual({ x: 0, y: 0 });
});
