import { expect, it } from 'vitest';
import { placeCoach } from './coach-place';

const view = { width: 1920, height: 1080 }, bubble = { width: 320, height: 200 };
const at = (left: number, top: number, width = 315, height = 60) => ({ left, top, width, height, bottom: top + height });

it('先放左边，尖角对着那一栏的中间', () => {
  expect(placeCoach(at(1560, 300), bubble, view)).toEqual({ side: 'left', left: 1222, top: 292, arrow: 38 });
});
it('靠着窗口上下边时往里收，尖角跟着挪，但不跑到圆角上', () => {
  expect(placeCoach(at(1560, 1000), bubble, view)).toEqual({ side: 'left', left: 1222, top: 872, arrow: 158 });
  expect(placeCoach(at(1560, 1050, 315, 24), bubble, view).arrow).toBe(182);
  expect(placeCoach(at(1560, 0, 315, 10), bubble, view)).toMatchObject({ top: 8, arrow: 18 });
});
it('左边放不下就放下面，下面也放不下放上面', () => {
  expect(placeCoach(at(40, 300), bubble, { width: 700, height: 900 })).toEqual({ side: 'below', left: 40, top: 378, arrow: 158 });
  expect(placeCoach(at(40, 800), bubble, { width: 700, height: 900 })).toMatchObject({ side: 'above', left: 40, top: 582 });
});
