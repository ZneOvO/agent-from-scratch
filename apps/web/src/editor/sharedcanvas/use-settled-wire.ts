import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { tokenMs } from '../../ui/motion';
import { flatten, polyline, resample } from './curves';
import type { Curve } from './curves';
import type { CanvasPoint } from './geometry';

/** 取样点数；超过多远才算走法变了；一次挪多远以内才算“拖着走”（整理布局那样的大挪动不滑）。 */
const SAMPLES = 40, JUMP = 26, FOLLOW = 80;
const apart = (a: CanvasPoint, b: CanvasPoint) => ({ x: a.x - b.x, y: a.y - b.y });
/**
 * 拖动组件时，线每一帧都跟着走，一点不拖。只有走法突然变了（比如中间多了一张卡，要绕开），
 * 才用一小段时间从原来的样子滑过去，不然线会“啪”地跳一下。返回滑动中要画的路径；没有在滑就是 null。
 */
export function useSettledWire(curve: Curve): string | null {
  const last = useRef<{ goal: CanvasPoint[]; drawn: CanvasPoint[] } | null>(null), slide = useRef<{ offsets: CanvasPoint[]; since: number } | null>(null);
  const [, redraw] = useState(0);
  const goal = curve.length ? resample(flatten(curve), SAMPLES) : null, before = last.current, duration = tokenMs('--dur');
  if (goal && before && duration) {
    const head = apart(goal[0]!, before.goal[0]!), tail = apart(goal.at(-1)!, before.goal.at(-1)!);
    // 两头各挪了多少，中间本来就该按比例跟着挪。多出来的才算“走法变了”。
    const carried = (points: CanvasPoint[]) => points.map((p, i) => { const t = i / (SAMPLES - 1); return { x: p.x + head.x * (1 - t) + tail.x * t, y: p.y + head.y * (1 - t) + tail.y * t }; });
    const near = Math.max(Math.hypot(head.x, head.y), Math.hypot(tail.x, tail.y)) < FOLLOW;
    if (near && carried(before.goal).some((p, i) => { const d = apart(p, goal[i]!); return Math.hypot(d.x, d.y) > JUMP; })) slide.current = { offsets: carried(before.drawn).map((p, i) => apart(p, goal[i]!)), since: performance.now() };
  }
  const rest = slide.current && duration ? Math.max(0, 1 - (performance.now() - slide.current.since) / duration) : 0, left = rest * rest * (3 - 2 * rest);
  if (!left) slide.current = null;
  const offsets = slide.current?.offsets, drawn = goal && offsets ? goal.map((p, i) => ({ x: p.x + offsets[i]!.x * left, y: p.y + offsets[i]!.y * left })) : goal;
  useLayoutEffect(() => { last.current = goal && drawn ? { goal, drawn } : null; });
  const sliding = Boolean(offsets);
  useEffect(() => {
    if (!sliding) return;
    const id = requestAnimationFrame(() => redraw(value => value + 1));
    return () => cancelAnimationFrame(id);
  });
  return sliding && drawn ? polyline(drawn) : null;
}
