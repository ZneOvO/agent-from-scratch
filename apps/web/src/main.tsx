import { createRoot } from 'react-dom/client';
import { WorkspaceApp, createBrowserWorkspace } from './WorkspaceApp';
import './style.css';
import { initializeCourseDraft } from './levels/course';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
createRoot(root).render(<WorkspaceApp services={createBrowserWorkspace()} initializeDraft={initializeCourseDraft} />);
