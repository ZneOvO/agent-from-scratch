import { expect, it } from 'vitest';
import { distanceToWire, wireLabelSpot, wireMiddle, wiresNear } from './wire-pick';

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
it('线的中点按长度算，提示的字不压着卡片', () => {
  const bent = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 300 }];
  expect(wireMiddle(bent)).toEqual({ x: 100, y: 100 }); expect(distanceToWire({ x: 110, y: 50 }, bent)).toBe(10); expect(wireMiddle([])).toEqual({ x: 0, y: 0 });
  const size = { width: 190, height: 32 }, left = { id: 'l', x: 0, y: 0, width: 264, height: 200 }, right = { id: 'r', x: 336, y: 0, width: 264, height: 160 }, short = [{ x: 264, y: 100 }, { x: 336, y: 100 }];
  // 空的地方就在线下面；两张卡中间太窄，让到卡片下面；下面也有卡，再让到上面。
  expect(wireLabelSpot(short, [], [], size)).toEqual({ x: 300, y: 130 }); expect(wireLabelSpot(short, [left, right], [left, right], size)).toEqual({ x: 300, y: 230 });
  expect(wireLabelSpot(short, [left, right], [left, right, { id: 'below', x: 200, y: 210, width: 264, height: 160 }], size)).toEqual({ x: 300, y: -30 });
});
