// 进入演示：装上回放用的本地后端，把演示工作区准备好，再打开和学习时一样的页面。
// 和正常学习的区别：模型的回复来自回放脚本；数据另存一份；每一关都开着；成绩记成 test，不算数。
import { useEffect, useState } from 'react';
import { createSessionDeliveryService } from '../../../../packages/evaluation/src/session-delivery';
import { createReplayIntegrations, REPLAY_PACE } from '../../../../packages/integrations/src/replay';
import type { ReplayPace } from '../../../../packages/integrations/src/replay';
import type { WebpageLibrary } from '../../../../packages/integrations/src/webpage-library';
import { WorkspaceApp, createBrowserWorkspace } from '../WorkspaceApp';
import type { WorkspaceAppProps, WorkspaceServices } from '../WorkspaceApp';
import { installLocalBackend } from '../local-backend/install';
import type { InstalledLocalBackend, InstallOptions } from '../local-backend/install';
import { IndexedDBTutorialBackend, TutorialProgressStore } from '../tutorials/progress-store';
import { CanvasWorkspaceStore } from '../workspace/canvas-store';
import type { CanvasLearningDraft } from '../workspace/canvas-store';
import { IndexedSessionStore } from '../workspace/session-store';
import { noteCarry } from './carry';
import { demoOpening, prepareDemo } from './director';
import { DEMO_STORAGE, demoEntry } from './entry';
import { ProjectStore } from '../workspace/project-store';
import { MemoryStore } from '../workspace/memory-store';
import { SkillStore } from '../workspace/skill-store';
import { demoScript } from './script';

export interface DemoOptions {
  /** 页面地址里不带查询的部分，用来拼进出演示的链接。 */
  path: string;
  /** 准备好以后直接打开哪一关。不给就打开上次在演示里看的那一关。 */
  levelId?: string | null;
  /** 以下三项只给测试用：换存储名字、换课程网页库的来源、换回放速度。 */
  storage?: Partial<Record<Exclude<keyof typeof DEMO_STORAGE, 'carry' | 'staff'>, string>>;
  library?: WebpageLibrary;
  pace?: ReplayPace;
  store?: InstallOptions['store'];
}
export interface DemoRuntime {
  services: WorkspaceServices;
  installed: InstalledLocalBackend;
  /** 把演示工作区准备好。重复调用是安全的：已经摆好的不再动。 */
  prepare(): Promise<{ workspaceId: string }>;
}
/** 演示的画布草稿。每次存好都另外记一份，退出时才知道有什么能带走。 */
class DemoDrafts extends CanvasWorkspaceStore {
  override save(workspace: string, level: string, value: CanvasLearningDraft, ...rest: [isCurrent?: () => boolean, expected?: CanvasLearningDraft]) {
    const saved = super.save(workspace, level, value, ...rest);
    void saved.then(() => noteCarry(level, value)).catch(() => undefined);
    return saved;
  }
}

export function createDemoRuntime(options: DemoOptions): DemoRuntime {
  const names = { ...DEMO_STORAGE, ...options.storage };
  const holder: { current?: WorkspaceServices } = {};
  // 先装本地后端，再创建页面服务：页面服务会记住创建那一刻的 fetch。
  const installed = installLocalBackend({
    workspaceId: () => new IndexedSessionStore(holder.current!.store).workspaceId(),
    host: credentials => createReplayIntegrations(credentials, {
      script: demoScript, pace: options.pace ?? REPLAY_PACE,
      ...(options.library ? { library: options.library } : { webpageLibraryUrl: new URL('webpage-library/', document.baseURI).href }),
    }),
    // 第五关的交付检查照常做，只是它认的来源换成 test，和这个工作区一致。
    sessions: { submissionService: createSessionDeliveryService({ requiredOrigin: 'test' }) },
    everyLevelOpen: true,
    bridge: { databaseName: names.connections },
    ...(options.store ? { store: options.store } : {}),
  });
  const canvasStore = new DemoDrafts(names.drafts);
  const tutorialStore = new TutorialProgressStore(new IndexedDBTutorialBackend(names.tutorials));
  const services: WorkspaceServices = { ...createBrowserWorkspace({ databaseName: names.workspace }), bridge: installed.bridge, sessions: installed.backend.sessions, canvasStore, tutorialStore, skillStore: new SkillStore(names.skills), memoryStore: new MemoryStore(names.memory), projectStore: new ProjectStore(names.project), demo: { ...demoEntry(true, options.path), opening: demoOpening } };
  holder.current = services;
  return {
    services, installed,
    async prepare() {
      const result = await prepareDemo({
        transport: (input, init) => installed.backend.fetch(input, init),
        tutorials: tutorialStore,
        // 占位连接只存一次。存过了就不再写，避免覆盖。
        saveConnection: async (connection, secret) => { if (!(await installed.bridge.listConnections()).some(item => item.id === connection.id)) await installed.bridge.saveConnection(connection, secret); },
      });
      if (options.levelId) try { localStorage.setItem(names.selectedLevel, options.levelId); } catch { /* 记不住也能看演示，只是从第一关开始。 */ }
      return result;
    },
  };
}

/** 演示的外壳：准备好以后就是平时的学习页面。 */
export function DemoApp(props: { runtime: DemoRuntime } & Omit<WorkspaceAppProps, 'services'>) {
  const { runtime, ...app } = props;
  const [stage, setStage] = useState<'preparing' | 'ready' | 'failed'>('preparing');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setStage('preparing');
    runtime.prepare().then(() => { if (current) setStage('ready'); }, () => { if (current) setStage('failed'); });
    return () => { current = false; };
  }, [runtime, attempt]);
  if (stage === 'ready') return <WorkspaceApp services={runtime.services} {...app} />;
  const exit = runtime.services.demo!.exit;
  return <main className="app demo-preparing">
    {stage === 'preparing'
      ? <section className="empty" role="status"><h2>正在打开演示…</h2></section>
      : <section className="empty" role="alert"><h2>演示没有准备好</h2><p>可能是浏览器不让这个页面保存数据，或者课程网页库没有读到。你自己的学习进度没有受影响。</p><div className="actions"><button className="primary" onClick={() => setAttempt(value => value + 1)}>再试一次</button><a href={exit}>退出演示</a></div></section>}
  </main>;
}
