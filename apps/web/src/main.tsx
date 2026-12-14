import { createRoot } from 'react-dom/client';
import { WorkspaceApp, createBrowserWorkspace } from './WorkspaceApp';
import type { WorkspaceServices } from './WorkspaceApp';
import './style.css';
import { initializeCourseDraft } from './levels/course';
import { installLocalBackend } from './local-backend/install';
import { IndexedSessionStore } from './workspace/session-store';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

// 纯网页版（`pnpm dev:web`，也就是 Vite 的 web 模式）不需要课程服务：/api/v1 的请求由页面里的本地后端处理。
// 其他启动方式照旧走课程服务：`pnpm dev`、桌面版、各个测试服务。第五关还没有搬进本地后端，所以默认不变。
function createServices(): WorkspaceServices {
  if (import.meta.env.VITE_AGENT_BACKEND !== 'local') return createBrowserWorkspace();
  // 先装本地后端，再创建页面服务：页面服务会记住创建那一刻的 fetch。
  const services: { current?: WorkspaceServices } = {};
  const local = installLocalBackend({ workspaceId: () => new IndexedSessionStore(services.current!.store).workspaceId() });
  services.current = { ...createBrowserWorkspace(), bridge: local.bridge };
  return services.current;
}
createRoot(root).render(<WorkspaceApp services={createServices()} initializeDraft={initializeCourseDraft} />);
