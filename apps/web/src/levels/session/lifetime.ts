import { useEffect, useState } from 'react';
import type { WorkspaceServices } from '../../WorkspaceApp';
import { HttpSessionApiClient } from '../../api/session-client';
import { IndexedSessionStore } from '../../workspace/session-store';
import { SessionController } from '../../workspace/session-controller';
import { webLocksPresence } from '../../workspace/session-presence';
import type { SessionControllerState } from '../../workspace/session-controller';
const controllers = new WeakMap<WorkspaceServices, Promise<SessionController>>();
/** Workspace lifetime, independent of route/component lifetime. */
export function sessionControllerFor(services: WorkspaceServices): Promise<SessionController> {
  let controller = controllers.get(services);
  if (!controller) {
    // 纯网页版：后端在页面里，要靠 Web Locks 才知道别的标签页还开不开着。桌面版问服务端就行，不传。
    const store = new IndexedSessionStore(services.store);
    const opening = import.meta.env.VITE_AGENT_BACKEND === 'local'
      ? store.workspaceId().then(workspaceId => SessionController.open(store, new HttpSessionApiClient(services.store.secrets), 'session-control', undefined, { presence: webLocksPresence(workspaceId) }))
      : SessionController.open(store, new HttpSessionApiClient(services.store.secrets), 'session-control');
    controller = opening.then(async control => {
      const key = `agent-session-selection:${control.workspaceId}`, saved = localStorage.getItem(key);
      if (saved && control.getSnapshot().sessions.some(session => session.agentSessionId === saved)) await control.select(saved);
      control.subscribe(() => { const selected = control.getSnapshot().selectedSession; if (selected) localStorage.setItem(key, selected); else localStorage.removeItem(key); });
      return control;
    });
    controllers.set(services, controller);
  }
  return controller;
}
export function useSessionState(controller: SessionController | undefined): SessionControllerState | undefined {
  const [state, setState] = useState(controller?.getSnapshot());
  useEffect(() => { setState(controller?.getSnapshot()); return controller?.subscribe(() => setState(controller.getSnapshot())); }, [controller]);
  return state ?? controller?.getSnapshot();
}
