import { createContext, useLayoutEffect, useMemo, useState } from 'react';
import { advancePlayback, playbackView, seenPlayback } from '../../workspace/runtime-projection';
import type { RuntimeProjection } from '../../workspace/runtime-projection';

/** 结果已经出来，画布还在逐步展示这轮是怎么跑的。只换卡片上的文字，不改运行状态。 */
export const ReplayingRun = createContext(false);

/**
 * 画布照着画的运行情况：做事的组件一个一个轮着亮，每个至少 0.3 秒（experience-interview.md 第十节第 17 条）。
 * 只慢画面。锁定、结果、报错都照真正的运行，不经过这里。acts 是这张图里做事的组件。
 */
export function useRuntimePlayback(runtime: RuntimeProjection | undefined, acts: ReadonlySet<string>): RuntimeProjection | undefined {
  const [playback, setPlayback] = useState(() => seenPlayback(runtime, acts)), [tick, setTick] = useState(0);
  // 在浏览器画出来之前就定好：刚收到的一批事不会先闪一下全部做完的样子。
  useLayoutEffect(() => {
    const step = advancePlayback(playback, runtime, acts, performance.now());
    if (step.playback !== playback) { setPlayback(step.playback); return; }
    if (step.wait === null) return;
    const timer = setTimeout(() => setTick(value => value + 1), Math.ceil(step.wait));
    return () => clearTimeout(timer);
  }, [playback, runtime, acts, tick]);
  return useMemo(() => runtime && playbackView(playback, runtime, acts), [playback, runtime, acts]);
}
