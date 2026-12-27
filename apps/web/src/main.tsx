import { createRoot } from 'react-dom/client';
import { WorkspaceApp, createBrowserWorkspace } from './WorkspaceApp';
import type { WorkspaceServices } from './WorkspaceApp';
import './style.css';
import { initializeCourseDraft } from './levels/course';
import { applyConnectPolicy } from './local-backend/endpoint-policy';
import { installLocalBackend } from './local-backend/install';
import { IndexedSessionStore } from './workspace/session-store';
import { demoEntry, demoRequest } from './demo/entry';
import { DemoApp, createDemoRuntime } from './demo/start';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

// 地址带 ?demo 就进演示：模型回复来自回放脚本，数据另存一份，不碰学习者的进度。
const demo = demoRequest(location.search);

/** /api/v1 的请求由页面里的本地后端回答，不出网。 */
function createServices(): WorkspaceServices {
  // 先装本地后端，再创建页面服务：页面服务会记住创建那一刻的 fetch。
  const services: { current?: WorkspaceServices } = {};
  const installed = installLocalBackend({ workspaceId: () => new IndexedSessionStore(services.current!.store).workspaceId() });
  services.current = { ...createBrowserWorkspace(), bridge: installed.bridge, sessions: installed.backend.sessions, demo: demoEntry(false, location.pathname) };
  return services.current;
}
// 下载卡住时入口会再要一份（open-course.ts），两份可能都到。先到的启动，后到的什么也不做。
if (!root.hasAttribute('data-started')) {
  root.setAttribute('data-started', '');
  // 先限制页面能连哪些地址，再做别的。
  applyConnectPolicy({ models: !demo });
  createRoot(root).render(demo
    ? <DemoApp runtime={createDemoRuntime({ path: location.pathname, levelId: demo.levelId })} initializeDraft={initializeCourseDraft} />
    : <WorkspaceApp services={createServices()} initializeDraft={initializeCourseDraft} />);
}
