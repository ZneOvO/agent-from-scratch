import { createRoot } from 'react-dom/client';
import { WorkspaceApp, createBrowserWorkspace } from './WorkspaceApp';
import type { WorkspaceServices } from './WorkspaceApp';
import './style.css';
import { initializeCourseDraft } from './levels/course';
import { installLocalBackend } from './local-backend/install';
import { IndexedSessionStore } from './workspace/session-store';
import { demoEntry, demoRequest } from './demo/entry';
import { DemoApp, createDemoRuntime } from './demo/start';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

// 纯网页版（`pnpm dev:web`，也就是 Vite 的 web 模式）不需要课程服务：/api/v1 的请求由页面里的本地后端处理。
// 其他启动方式照旧走课程服务：`pnpm dev`、桌面版、各个测试服务。
const local = import.meta.env.VITE_AGENT_BACKEND === 'local';
function createServices(): WorkspaceServices {
  if (!local) return createBrowserWorkspace();
  // 先装本地后端，再创建页面服务：页面服务会记住创建那一刻的 fetch。
  const services: { current?: WorkspaceServices } = {};
  const installed = installLocalBackend({ workspaceId: () => new IndexedSessionStore(services.current!.store).workspaceId() });
  services.current = { ...createBrowserWorkspace(), bridge: installed.bridge, demo: demoEntry(false, location.pathname) };
  return services.current;
}
// 地址带 ?demo 就进演示（只有纯网页版有）：模型回复来自回放脚本，数据另存一份，不碰学习者的进度。
const demo = local ? demoRequest(location.search) : null;
createRoot(root).render(demo
  ? <DemoApp runtime={createDemoRuntime({ path: location.pathname, levelId: demo.levelId })} initializeDraft={initializeCourseDraft} />
  : <WorkspaceApp services={createServices()} initializeDraft={initializeCourseDraft} />);
