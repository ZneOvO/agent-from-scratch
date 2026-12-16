import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { artwork } from './employees';
import type { Employee, EmployeeState } from './employees';
import './story.css';

/** 动态帧每帧停多久。 */
const FRAME_MS = 260;

/** 系统设置了减少动效就是 true。`override` 给页面自己的开关用。 */
export function useStill(override?: boolean): boolean {
  const query = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const [system, setSystem] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const media = query(), update = () => setSystem(media?.matches ?? false);
    media?.addEventListener('change', update);
    return () => media?.removeEventListener('change', update);
  }, []);
  return override ?? system;
}

function Silhouette() {
  return <svg className="employee-silhouette" viewBox="0 0 560 560" aria-hidden="true" focusable="false">
    <path d="M282 64c-32-20-22-58 36-50-24 10-28 26-16 50z" />
    <ellipse cx="280" cy="208" rx="158" ry="152" />
    <path d="M122 205c0 85-10 135-36 183 38 10 72 2 104-22h180c32 24 66 32 104 22-26-48-36-98-36-183z" />
    <path d="M238 350h84l76 136c-68 22-168 22-236 0z" />
    <path d="M214 396l-62 44M346 396l62 44" stroke="currentColor" strokeWidth="36" strokeLinecap="round" />
    <path d="M226 490h42v46c0 10-6 16-16 16h-28c-12 0-16-12-10-22zM334 490h-42v46c0 10 6 16 16 16h28c12 0 16-12 10-22z" />
  </svg>;
}

/** 员工的样子：有帧就循环播放，缺图或加载失败就退回待机图，再没有就画剪影。纯装饰，名字由旁边的文字给出。 */
export function EmployeePortrait({ employee, state, still }: { employee: Employee; state: EmployeeState; still: boolean }) {
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const [tick, setTick] = useState(0);
  const art = artwork(employee, state, broken);
  const frames = still ? art?.frames.slice(0, 1) ?? [] : art?.frames ?? [];
  const moving = frames.length > 1;
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => setTick(value => value + 1), FRAME_MS);
    return () => clearInterval(timer);
  }, [moving]);
  const { x, y, size } = employee.face;
  return <span className="employee-portrait" data-state={state} data-art={art?.state ?? 'silhouette'} data-motion={still ? 'none' : moving ? 'frames' : 'drift'}
    style={{ '--face-size': 1 / size, '--face-x': -x / size, '--face-y': -y / size } as CSSProperties}>
    {art ? frames.map((src, index) => <img key={src} src={src} alt="" draggable={false} data-current={index === tick % frames.length} onError={() => setBroken(old => new Set(old).add(src))} />) : <Silhouette />}
  </span>;
}
