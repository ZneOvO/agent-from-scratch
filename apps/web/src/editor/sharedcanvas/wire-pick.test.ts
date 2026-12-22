import { expect, it } from 'vitest';
import { distanceToWire, wireMiddle, wiresNear } from './wire-pick';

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
it('线的中点按长度算', () => {
  const bent = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 300 }];
  expect(wireMiddle(bent)).toEqual({ x: 100, y: 100 }); expect(distanceToWire({ x: 110, y: 50 }, bent)).toBe(10); expect(wireMiddle([])).toEqual({ x: 0, y: 0 });
});
