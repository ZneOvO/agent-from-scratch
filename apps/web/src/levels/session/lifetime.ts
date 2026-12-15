import { useEffect, useState } from 'react';
import type { WorkspaceServices } from '../../WorkspaceApp';
import type { SessionControl, SessionControlState } from '../../local-backend/session-control';
import { IndexedSessionStore } from '../../workspace/session-store';
import { webLocksPresence } from '../../workspace/session-presence';

const opened = new WeakMap<WorkspaceServices, Map<string, Promise<SessionControl>>>(), stores = new WeakMap<WorkspaceServices, IndexedSessionStore>();
/** 一关的会话控制。整个页面存活期间只有一份，切换关卡不会影响正在进行的运行。 */
export function sessionControlFor(services: WorkspaceServices, levelId: string): Promise<SessionControl> {
  const controls = opened.get(services) ?? new Map<string, Promise<SessionControl>>(); opened.set(services, controls);
  const existing = controls.get(levelId); if (existing) return existing;
  const opening = (async () => {
    const store = stores.get(services) ?? new IndexedSessionStore(services.store); stores.set(services, store);
    const workspaceId = await store.workspaceId(), key = `agent-session-selection:${workspaceId}${levelId === 'session-control' ? '' : `:${levelId}`}`, selectedSession = localStorage.getItem(key) ?? undefined;
    // 后端在页面里，要靠 Web Locks 才知道别的标签页还开不开着。
    const control = await services.sessions!.open({ store, levelId, selectedSession, presence: webLocksPresence(workspaceId) });
    control.subscribe(() => { const { phase, selectedSession } = control.getSnapshot(); if (phase === 'loading' || phase === 'unknown') return; if (selectedSession) localStorage.setItem(key, selectedSession); else localStorage.removeItem(key); });
    return control;
  })();
  controls.set(levelId, opening); void opening.catch(() => controls.delete(levelId)); return opening;
}
export function useSessionState(control: SessionControl): SessionControlState {
  const [state, setState] = useState(control.getSnapshot());
  useEffect(() => { setState(control.getSnapshot()); return control.subscribe(() => setState(control.getSnapshot())); }, [control]);
  return state;
}
/** 每一关会话控制的当前状态。 */
export function useSessionStates(controls: ReadonlyMap<string, SessionControl>): ReadonlyMap<string, SessionControlState> {
  const [, changed] = useState(0);
  useEffect(() => {
    const stops = [...controls.values()].map(control => control.subscribe(() => changed(value => value + 1)));
    changed(value => value + 1); return () => { for (const stop of stops) stop(); };
  }, [controls]);
  return new Map([...controls].map(([levelId, control]) => [levelId, control.getSnapshot()]));
}
