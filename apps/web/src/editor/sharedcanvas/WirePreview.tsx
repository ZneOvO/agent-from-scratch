import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { tokenMs } from '../../ui/motion';
import { cable, curvePath, flatten, joined, polyline, resample, straight } from './curves';
import type { Curve } from './curves';
import type { CanvasPoint } from './geometry';
import { visibleCurve, WIRE_LEAD } from './routing';

/** 手里这根线现在要画成什么样。手势只改这一份，不重画整张画布。 */
export interface WireAim {
  /** 固定的那一头，和跟着指针的那一头。 */
  fixed: CanvasPoint; tip: CanvasPoint;
  /** 吸上端口以后，松手会得到的那条线。 */
  snapped: { key: string; curve: Curve } | null;
  invalid: boolean;
  /** 没接成：缩回固定的那一头，缩完就没了。 */
  retract?: boolean;
}
const SAMPLES = 40;
/** 两头都平着进出，和接好以后的样子一样，松手时不会变形。 */
export function pulledCurve(from: CanvasPoint, to: CanvasPoint): Curve {
  const lead = Math.min(WIRE_LEAD, Math.hypot(to.x - from.x, to.y - from.y) / 5);
  const out = { x: from.x + lead, y: from.y }, into = { x: to.x - lead, y: to.y };
  return joined(straight(from, out), cable(out, into), straight(into, to));
}

export function WirePreview({ aim, moving, control, zoom, markerId, onGone }: { aim: RefObject<WireAim | null>; moving: 'input' | 'output'; control: boolean; zoom: number; markerId: string; onGone(): void }) {
  const group = useRef<SVGGElement>(null), path = useRef<SVGPathElement>(null), plug = useRef<SVGCircleElement>(null);
  const latest = useRef({ zoom, onGone }); latest.current = { zoom, onGone };
  useLayoutEffect(() => {
    let frame = 0, state = '', since = 0, shown: CanvasPoint[] | null = null, offsets: CanvasPoint[] | null = null;
    const draw = (now: number) => {
      const value = aim.current;
      if (!value || !path.current || !plug.current || !group.current) return;
      const { fixed, tip, snapped } = value;
      const whole = value.retract ? straight(fixed, fixed) : snapped?.curve ?? (moving === 'input' ? pulledCurve(fixed, tip) : pulledCurve(tip, fixed));
      const curve = value.retract ? whole : visibleCurve(whole, latest.current.zoom, moving === 'input' || Boolean(snapped), moving === 'output' || Boolean(snapped)).curve;
      const points = curve.length ? resample(flatten(curve), SAMPLES) : Array.from({ length: SAMPLES }, () => fixed);
      // 跟着指针时一点不拖；只有吸上、松开、缩回这几下，从原来的样子滑过去。
      const next = value.retract ? 'retract' : snapped?.key ?? 'free';
      if (next !== state) { offsets = shown && shown.map((p, i) => ({ x: p.x - points[i]!.x, y: p.y - points[i]!.y })); since = now; state = next; }
      const duration = tokenMs('--dur-fast'), left = offsets && duration ? Math.max(0, 1 - (now - since) / duration) ** 3 : 0;
      shown = left ? points.map((p, i) => ({ x: p.x + offsets![i]!.x * left, y: p.y + offsets![i]!.y * left })) : points;
      if (!left) { offsets = null; if (value.retract) { latest.current.onGone(); return; } }
      path.current.setAttribute('d', left ? polyline(shown) : curvePath(curve));
      const end = moving === 'input' ? shown.at(-1)! : shown[0]!;
      plug.current.setAttribute('cx', String(end.x)); plug.current.setAttribute('cy', String(end.y));
      group.current.dataset.state = value.retract ? 'retract' : snapped ? 'snapped' : value.invalid ? 'invalid' : 'free';
      frame = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [aim, moving]);
  return <svg className="canvas-wire-preview"><g ref={group} data-control={control} data-moving={moving}><defs><marker id={markerId} markerWidth="12" markerHeight="10" viewBox="-10 -5 12 10" orient="auto" markerUnits="userSpaceOnUse"><path className="canvas-preview-arrow" d="M -8,-3 L 0,0 L -8,3" /></marker></defs>
    <path ref={path} className="canvas-preview-path" markerEnd={`url(#${markerId})`} /><circle ref={plug} className="canvas-preview-plug" r={6} /></g></svg>;
}
