import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TutorialPlayer, TutorialProgressStore, IndexedDBTutorialBackend, useTutorialProgress } from '../index';
import type { TutorialMediaEvent, TutorialProgress } from '../index';
import { fixtureTutorial } from './fixture';

const parameters = new URLSearchParams(location.search), workspaceId = parameters.get('workspace') ?? 'n02-isolated';
const backend = new IndexedDBTutorialBackend('n02-tutorial-browser-fixture');
let failWrites = parameters.has('failWrites');
const store = new TutorialProgressStore({ read: key => backend.read(key), write: (key, progress) => failWrites ? Promise.reject(new Error('fixture write failure')) : backend.write(key, progress) });
const scope = { workspaceId, origin: parameters.get('origin') ?? 'fixture', levelId: fixtureTutorial.levelId, introRevision: fixtureTutorial.introRevision };
const tutorial = structuredClone(fixtureTutorial);
if (parameters.has('missing')) tutorial.intro[1]!.media = { ...fixtureTutorial.intro[1]!.media, kind: 'video', src: '/src/tutorials/harness/assets/not-found.webm', poster: '/src/tutorials/harness/assets/message-2.svg', mimeType: 'video/webm' };
const events: (TutorialMediaEvent & { pageId: string })[] = [];
declare global { interface Window { tutorialHarness: { store: TutorialProgressStore; events: typeof events; setWritesFail(value: boolean): void; setVisible(value: boolean): void; locate(topicId: string, pageId: string): void; progress(): TutorialProgress | undefined } } }
function Harness() {
  const reading = useTutorialProgress(store, scope, tutorial), [mode, setMode] = useState<'intro' | 'more' | null>(parameters.has('auto') ? 'intro' : null);
  const [visible, setVisible] = useState(!parameters.has('hidden')), [polls, setPolls] = useState(0), [completions, setCompletions] = useState(0), [lastExit, setLastExit] = useState('');
  const [target, setTarget] = useState<{ topicId: string; pageId: string; requestId: number }>();
  const directory = useRef<HTMLButtonElement>(null);
  useEffect(() => { const timer = setInterval(() => setPolls(value => value + 1), 250); return () => clearInterval(timer); }, []);
  window.tutorialHarness = { store, events, setWritesFail: value => { failWrites = value; }, setVisible, locate: (topicId, pageId) => { setTarget({ topicId, pageId, requestId: Date.now() }); setMode('more'); }, progress: () => store.getSnapshot(scope)?.progress };
  const snapshot = reading.snapshot;
  return <main style={{ fontFamily: 'Segoe UI, Microsoft YaHei, sans-serif', background: '#f5f4ed', minHeight: '100vh', padding: 32 }}>
    <h1>n02 播放器验收 · 独立 fixture</h1><p>只读教学；无模型、网页、配置或图编辑操作。</p>
    <button ref={directory} onClick={() => setMode('intro')}>进入入门</button> <button onClick={() => setMode('more')}>更多教学</button>
    <button onClick={() => { throw new Error('背景操作不应被 modal 触达'); }}>背景操作</button>
    <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} data-testid="harness-state">{JSON.stringify({ polls, completions, lastExit, progress: snapshot?.progress, persistence: snapshot?.persistence })}</pre>
    {snapshot?.persistence === 'error' && !mode && <p role="status">{snapshot.message}<button onClick={reading.retry}>重试保存</button></p>}
    {snapshot && mode && <TutorialPlayer tutorial={tutorial} mode={mode} progress={snapshot.progress} persistence={snapshot.persistence} persistenceMessage={snapshot.message} onProgressChange={reading.onProgressChange} onRetrySave={reading.retry} onComplete={() => { setCompletions(value => value + 1); setMode(null); }} onExit={reason => { setLastExit(reason); setMode(null); }} visible={visible} {...(target ? { target } : {})} {...(mode === 'intro' ? { returnFocusRef: directory } : {})} onMediaEvent={event => { events.push(event); if (events.length > 600) events.shift(); }} />}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
