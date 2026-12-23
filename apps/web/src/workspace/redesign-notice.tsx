// 第四关重新设计以后，第四关和后面几关要重做。第一次打开其中一关时，如果这台电脑上有以前的方案或会话，说一次。细案第十六节。
// 说的只是 2026-12-22 那一次。以后再升版照样作废旧的，不弹窗（session-canvas-spec.md 第八节），所以这里的版本写死，不跟着现在的走。
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { SESSION_LEVELS } from '../../../../packages/levels/src';
import { DEMO_STORAGE } from '../demo/entry';
import { Door } from '../demo/door';
import { canvasApi } from './canvas-api';
import type { CanvasWorkspaceStore } from './canvas-store';
import type { IndexedWorkspace } from './store';

/** 说过没有记在这里。演示另记一份：两边的数据是分开的。 */
export const REDESIGN_NOTICE = 'agent-learning-redesign-notice';
const REDESIGNED = 'build-loop', EDITION = 2, AFTER = SESSION_LEVELS.map(({ level }) => ({ id: level.id, version: '2.0.0' }));

export interface RedesignNoticeOptions { demo: boolean; store: IndexedWorkspace; canvasStore: CanvasWorkspaceStore; workspaceId?(): Promise<string> }
export function useRedesignNotice({ demo, store, canvasStore, workspaceId = async () => (await canvasApi.workspace()).workspaceId }: RedesignNoticeOptions): { opened(levelId: string): Promise<void>; dialog: ReactNode } {
  const [telling, setTelling] = useState(false), told = useRef(false), key = demo ? DEMO_STORAGE.redesign : REDESIGN_NOTICE;
  /** 打开了一关。前三关不受影响，不用说。 */
  const opened = async (levelId: string) => {
    if (levelId !== REDESIGNED && !AFTER.some(level => level.id === levelId) || told.current || localStorage.getItem(key)) return;
    if (await canvasStore.hasEarlier(await workspaceId(), REDESIGNED, EDITION) || await store.hasEarlier(AFTER)) setTelling(true);
  };
  const close = () => { told.current = true; setTelling(false); localStorage.setItem(key, 'told'); };
  return { opened, dialog: telling && <Door title="第四关重新设计了" close="关闭" onClose={close} actions={<button type="button" className="primary" onClick={close}>知道了</button>}>
    <p>第四关和后面几关要重做。以前搭的方案和对话接不上了。</p>
    <p>模型连接还在，不用重填。</p>
  </Door> };
}
