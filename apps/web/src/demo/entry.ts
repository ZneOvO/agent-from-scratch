// 演示模式的入口：地址怎么写、数据存在哪、页面怎么知道自己在演示里。
// 演示和学习者的数据完全分开：工作区、画布草稿、教学进度、保存的连接、Skill 可用列表、记忆、派件程序、记住的关卡、选的员工、说过没有的一次性提示都另起一套名字。
import { createContext, useContext } from 'react';
import type { CanvasLearningDraft } from '../workspace/canvas-store';

export const DEMO_STORAGE = {
  // v2：演示改成从头自己搭，以前摆好参考方案的那份不再打开。
  workspace: 'agent-learning-demo-workspace-v2',
  drafts: 'agent-learning-demo-workbench-v2',
  tutorials: 'agent-learning-demo-tutorial-progress-v1',
  connections: 'agent-learning-demo-connections-v1',
  skills: 'agent-learning-demo-skills-v1',
  memory: 'agent-learning-demo-memory-v1',
  project: 'agent-learning-demo-project-v1',
  selectedLevel: 'agent-learning-demo-selected-level',
  staff: 'agent-learning-demo-staff',
  /** 演示里说过“第四关重新设计了”没有。 */
  redesign: 'agent-learning-demo-redesign-notice',
  /** 演示里搭好的方案，等着带回学习页面。 */
  carry: 'agent-learning-demo-carry',
} as const;
/** 学习者自己上次打开的关卡记在这里。演示不碰它。 */
export const LEARNER_SELECTED_LEVEL = 'agent-learning-selected-level';

/** 打开第 1–4 关的一关时用哪张画布：`saved` 是这一关存着的，`passed` 是上一关做完了没有，`staff` 是员工现在的名字。返回 undefined 就和正式模式一样，把上一关自己搭的画布带过来。 */
export type DemoOpening = (level: { workspaceId: string; levelId: string; saved: CanvasLearningDraft | undefined; passed: boolean; staff: string }) => CanvasLearningDraft | undefined;

export interface DemoEntry {
  /** 现在是不是在演示里。 */
  active: boolean;
  /** 进演示的地址。给了关卡就直接打开那一关。 */
  enter(levelId?: string): string;
  /** 退出演示、回到自己学习进度的地址。 */
  exit: string;
  /** 演示里打开一关时用哪张画布。只有真的在演示里才给。 */
  opening?: DemoOpening;
  /** 进出演示先问一句再走。页面外壳给；没给就是普通链接。 */
  go?(href: string): void;
}
/** 演示用的占位密钥：现场随机生成，不是任何服务的 key。回放宿主不会把它发出去。 */
export const demoSecret = () => `demo-${crypto.randomUUID()}`;
/** 地址里带 `?demo` 就是演示；`?demo=关卡编号` 表示直接打开那一关。 */
export function demoRequest(search: string): { levelId: string | null } | null {
  const params = new URLSearchParams(search);
  if (!params.has('demo')) return null;
  const value = params.get('demo') ?? '';
  return { levelId: /^[a-z][a-z-]{0,63}$/.test(value) ? value : null };
}
export function demoEntry(active: boolean, path: string): DemoEntry {
  return { active, enter: levelId => `${path}?demo${levelId ? `=${encodeURIComponent(levelId)}` : ''}`, exit: `${path}?learn` };
}
/** 页面各处通过它知道现在是不是演示。只有单独渲染组件的测试里是 undefined。 */
export const DemoContext = createContext<DemoEntry | undefined>(undefined);
export const useDemo = () => useContext(DemoContext);
