import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { StoryDialog } from './StoryDialog';
import { createStorySeen, useScene } from './seen';
import type { SceneKey } from './lines';

interface Props {
  opening: SceneKey; closing: SceneKey;
  /** 当前连接的模型名称。没连接传 null。 */
  model: string | null;
  /** 教学页这类弹窗都关掉了，才放剧情。 */
  ready: boolean;
  /** 这一关通过了。 */
  passed: boolean;
  /** 每加一，重看一次开场。 */
  replays: number;
  /** 演示传它自己的存储名字，和学习者的记录分开。 */
  storageKey?: string | undefined;
}

/** 一关的开场和收尾。开场等教学页关掉再放；收尾在通过以后放一次。`open` 说现在有没有剧情开着，页面可以让别的弹窗等一等。 */
export function useLevelScenes({ opening, closing, model, ready, passed, replays, storageKey }: Props): { open: boolean; dialog: ReactNode } {
  const [seen] = useState(() => createStorySeen(storageKey)), first = useScene(opening, { model, seen, ready }), last = useScene(closing, { model, seen, ready: ready && passed });
  useEffect(() => { if (replays > 0) first.replay(); }, [replays]);
  const scene = !ready ? null : first.open ? { key: opening, close: first.close } : last.open ? { key: closing, close: last.close } : null;
  return { open: scene !== null, dialog: scene && <StoryDialog key={scene.key} scene={scene.key} model={model} onClose={scene.close} /> };
}
export function LevelScenes(props: Props) { return useLevelScenes(props).dialog; }
