/** 气泡摆在哪。只算数，不碰页面。 */
export interface CoachPlace {
  readonly side: 'left' | 'right' | 'below' | 'above';
  readonly left: number; readonly top: number;
  /** 小尖角离气泡这条边开头多远：在左右时从上往下数，在上下时从左往右数。 */
  readonly arrow: number;
}
interface Box { readonly left: number; readonly top: number; readonly bottom: number; readonly width: number; readonly height: number }
interface Size { readonly width: number; readonly height: number }
/** 离被指的那一栏多远；离窗口边至少多远；尖角离气泡的角至少多远。 */
const GAP = 18, EDGE = 8, CORNER = 18;
const between = (value: number, low: number, high: number) => Math.round(Math.max(low, Math.min(value, high)));

/** 只算露在外面的那一截：内容比面板长、滚走了一部分，气泡还贴着看得见的地方，不跑到面板外面去。 */
export function clipBox(target: Box, outer: Pick<Box, 'top' | 'bottom'>): Box {
  const inside = (value: number) => Math.max(outer.top, Math.min(value, outer.bottom)), top = inside(target.top), bottom = inside(target.bottom);
  return { left: target.left, width: target.width, top, bottom, height: bottom - top };
}
/** 先放左边，那里是画布，不挡要填的东西。左边放不下就放下面，下面也放不下放上面。
 * right：指着列表中的一条，右边够宽时避开接下来的几条。
 * above：指着画布工具条里的一个按钮，放左边会盖住它前面的几个，所以先放上面，往左伸：刚接的卡多半在画布正中偏右，少盖一点。上面放不下，照旧。 */
export function placeCoach(target: Box, bubble: Size, view: Size, prefer?: 'above' | 'right'): CoachPlace {
  const middle = target.top + target.height / 2, over = prefer === 'above' && target.top - GAP - bubble.height >= EDGE;
  const right = prefer === 'right' && target.left + target.width + GAP + bubble.width <= view.width - EDGE;
  if (right || (!over && target.left - GAP - bubble.width >= EDGE)) {
    const top = between(target.top - 8, EDGE, view.height - bubble.height - EDGE);
    const left = right ? target.left + target.width + GAP : target.left - GAP - bubble.width;
    return { side: right ? 'right' : 'left', left: Math.round(left), top, arrow: between(middle - top, CORNER, bubble.height - CORNER) };
  }
  const left = between(over ? target.left + target.width - bubble.width : target.left, EDGE, view.width - bubble.width - EDGE), arrow = between(target.left + target.width / 2 - left, CORNER, bubble.width - CORNER);
  const below = !over && target.bottom + GAP + bubble.height <= view.height - EDGE;
  return { side: below ? 'below' : 'above', left, top: below ? Math.round(target.bottom + GAP) : between(target.top - GAP - bubble.height, EDGE, view.height), arrow };
}
