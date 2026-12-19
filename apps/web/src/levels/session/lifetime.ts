import { useEffect, useState } from 'react';
import type { WorkspaceServices } from '../../WorkspaceApp';
import type { SessionControl, SessionControlState } from '../../local-backend/session-control';
import { memoryNotes, skillSnapshot } from '@agent-learning/contracts';
import type { ProjectFiles, SandboxTestResult } from '@agent-learning/contracts';
import { PermissionPrompts } from '../../local-backend/permission-prompt';
import { createSandboxClient, currentSandboxOrigin } from '../../local-backend/sandbox-client';
import { createSessionProject } from '../../local-backend/session-project';
import { getSessionLevel } from '../../../../../packages/levels/src/session-levels';
import { IndexedSessionStore } from '../../workspace/session-store';
import { MemoryStore } from '../../workspace/memory-store';
import { ProjectStore } from '../../workspace/project-store';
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
const projectStores = new WeakMap<WorkspaceServices, ProjectStore>();
/** 派件程序存在哪。演示另给一个库名，不碰学习者自己的。 */
export function projectStoreFor(services: WorkspaceServices): ProjectStore {
  const store = services.projectStore ?? projectStores.get(services) ?? new ProjectStore(); projectStores.set(services, store); return store;
}
type RunTests = (files: ProjectFiles) => Promise<SandboxTestResult>;
const sandboxes = new WeakMap<WorkspaceServices, RunTests | null>();
/**
 * 跑测试用的沙箱。第一次要用时才在页面里放 iframe，整个页面只放一个。
 * 这次打开的页面连不上沙箱是 null：项目页不让点“跑测试”，她的 run_tests 拿回“连不上测试沙箱”。
 */
export function projectTestsFor(services: WorkspaceServices): RunTests | null {
  if (services.projectTests !== undefined) return services.projectTests;
  if (sandboxes.has(services)) return sandboxes.get(services)!;
  const origin = currentSandboxOrigin();
  let client: ReturnType<typeof createSandboxClient> | null = null;
  const run: RunTests | null = origin ? files => { client ??= createSandboxClient(origin); return client.runTests(files); } : null;
  sandboxes.set(services, run); return run;
}
const NO_SANDBOX: SandboxTestResult = { status: 'crashed', message: '这次打开的页面连不上测试沙箱。' };
const prompts = new WeakMap<WorkspaceServices, Map<string, PermissionPrompts>>();
/** 一关的确认卡挂在哪。会话控制往里放问题，会话页读出来弹卡。 */
export function permissionPromptsFor(services: WorkspaceServices, levelId: string): PermissionPrompts {
  const byLevel = prompts.get(services) ?? new Map<string, PermissionPrompts>(); prompts.set(services, byLevel);
  const found = byLevel.get(levelId) ?? new PermissionPrompts(); byLevel.set(levelId, found); return found;
}
/** 这一关改不改程序：规则里开放了“权限设置”就改。 */
const usesProject = (levelId: string) => getSessionLevel(levelId)?.level.authoring.rules.availableCapabilities.some(item => item.id === 'tools.permissions') ?? false;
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
    // 改程序的关卡：五个工具读改的派件程序，每次运行前后各存一份；门禁要问站长时，确认卡挂在这一关的那份上。
    const coding = usesProject(levelId), runTests = coding ? projectTestsFor(services) : null;
    const project = coding ? createSessionProject(projectStoreFor(services), workspaceId, runTests ?? (async () => structuredClone(NO_SANDBOX))) : undefined;
    const permissions = coding ? permissionPromptsFor(services, levelId) : undefined;
    const control = await services.sessions!.open({ store, levelId, selectedSession, presence: webLocksPresence(workspaceId), skills, memory, project, permissions });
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
