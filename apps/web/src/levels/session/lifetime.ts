import { useEffect, useState } from 'react';
import type { WorkspaceServices } from '../../WorkspaceApp';
import type { SessionControl, SessionControlState } from '../../local-backend/session-control';
import { memoryNotes, skillSnapshot } from '@agent-learning/contracts';
import { getSessionLevel } from '../../../../../packages/levels/src/session-levels';
import { IndexedSessionStore } from '../../workspace/session-store';
import { MemoryStore } from '../../workspace/memory-store';
import { SkillStore } from '../../workspace/skill-store';
import { webLocksPresence } from '../../workspace/session-presence';

const skillStores = new WeakMap<WorkspaceServices, SkillStore>();
/** 可用列表存在哪。演示另给一个库名，不碰学习者自己的。 */
export function skillStoreFor(services: WorkspaceServices): SkillStore {
  const store = services.skillStore ?? skillStores.get(services) ?? new SkillStore(); skillStores.set(services, store); return store;
}
const memoryStores = new WeakMap<WorkspaceServices, MemoryStore>();
/** 记忆存在哪。演示另给一个库名，不碰学习者自己的。 */
export function memoryStoreFor(services: WorkspaceServices): MemoryStore {
  const store = services.memoryStore ?? memoryStores.get(services) ?? new MemoryStore(); memoryStores.set(services, store); return store;
}
/** 这一关用不用记忆：规则里开放了“记忆”组件就用。 */
const usesMemory = (levelId: string) => getSessionLevel(levelId)?.level.authoring.rules.availableCapabilities.some(item => item.id === 'memory.notes') ?? false;
/** 这一关用不用 Skill：规则里开放了“Skill 清单”就用。 */
const usesSkills = (levelId: string) => getSessionLevel(levelId)?.level.authoring.rules.availableCapabilities.some(item => item.id === 'skills.list') ?? false;
const opened = new WeakMap<WorkspaceServices, Map<string, Promise<SessionControl>>>(), stores = new WeakMap<WorkspaceServices, IndexedSessionStore>();
/** 一关的会话控制。整个页面存活期间只有一份，切换关卡不会影响正在进行的运行。 */
export function sessionControlFor(services: WorkspaceServices, levelId: string): Promise<SessionControl> {
  const controls = opened.get(services) ?? new Map<string, Promise<SessionControl>>(); opened.set(services, controls);
  const existing = controls.get(levelId); if (existing) return existing;
  const opening = (async () => {
    const store = stores.get(services) ?? new IndexedSessionStore(services.store); stores.set(services, store);
    const workspaceId = await store.workspaceId(), key = `agent-session-selection:${workspaceId}${levelId === 'session-control' ? '' : `:${levelId}`}`, selectedSession = localStorage.getItem(key) ?? undefined;
    // 后端在页面里，要靠 Web Locks 才知道别的标签页还开不开着。
    // 用 Skill 的关卡：每次运行开始时读一遍可用列表，存进这次运行。
    const skills = usesSkills(levelId) ? async () => skillSnapshot(await skillStoreFor(services).list(workspaceId)) : undefined;
    // 用记忆的关卡：“记忆”组件走到时读一遍，三个工具改的也是这一份。
    const memoryStore = usesMemory(levelId) ? memoryStoreFor(services) : null;
    const memory = memoryStore ? { notes: async () => memoryNotes(await memoryStore.read(workspaceId)), access: (message: string) => memoryStore.forRun(workspaceId, message), book: () => memoryStore.read(workspaceId) } : undefined;
    const control = await services.sessions!.open({ store, levelId, selectedSession, presence: webLocksPresence(workspaceId), skills, memory });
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
