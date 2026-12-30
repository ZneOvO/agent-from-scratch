import { expect, it } from 'vitest';
import { clipBox, placeCoach } from './coach-place';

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
it('内容比面板长、滚走了一截，只对着露出来的那一截；全滚走了就贴着面板的边', () => {
  const panel = { top: 330, bottom: 985 }, long = at(1560, -200, 315, 1000);
  expect(clipBox(long, panel)).toMatchObject({ left: 1560, top: 330, bottom: 800, height: 470 }); expect(placeCoach(clipBox(long, panel), bubble, view)).toEqual({ side: 'left', left: 1222, top: 322, arrow: 182 });
  expect(clipBox(at(1560, 400), panel)).toEqual(at(1560, 400)); expect(clipBox(at(1560, 0), panel)).toMatchObject({ top: 330, height: 0 });
});
it('指着工具条里的一个按钮：先放上面，往左伸，不盖住它前面的几个；上面放不下，照旧', () => {
  expect(placeCoach(at(895, 1025, 62, 36), bubble, view, 'above')).toEqual({ side: 'above', left: 637, top: 807, arrow: 289 }); expect(placeCoach(at(895, 1025, 62, 36), bubble, view)).toMatchObject({ side: 'left' });
  expect(placeCoach(at(895, 100, 62, 36), bubble, view, 'above')).toMatchObject({ side: 'left' });
});
it('记忆来源指向右边的空位。面板窄到右侧不够时，留在面板里面', () => {
  const source = at(62, 260, 660, 40);
  expect(placeCoach(source, bubble, view, 'right')).toEqual({ side: 'right', left: 740, top: 252, arrow: 28 });
  expect(placeCoach(source, bubble, { ...view, width: 1000 }, 'right')).toMatchObject({ side: 'below', top: 318 });
  expect(placeCoach(source, bubble, view)).toMatchObject({ side: 'below' });
});
it('左边放不下就放下面，下面也放不下放上面', () => {
  expect(placeCoach(at(40, 300), bubble, { width: 700, height: 900 })).toEqual({ side: 'below', left: 40, top: 378, arrow: 158 });
  expect(placeCoach(at(40, 800), bubble, { width: 700, height: 900 })).toMatchObject({ side: 'above', left: 40, top: 582 });
});
