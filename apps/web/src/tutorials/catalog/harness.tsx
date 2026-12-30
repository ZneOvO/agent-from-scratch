import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TutorialPlayer } from '../TutorialPlayer';
import type { TutorialMediaEvent } from '../TutorialMedia';
import type { LevelTutorial } from '../schema';
import { Icon } from '../../ui/Icon';
import { initialTutorialProgress } from '../progress';
import { productionTutorials } from './index';
const params = new URLSearchParams(location.search);
const course = structuredClone(productionTutorials.find(t => t.levelId === params.get('level')) ?? productionTutorials[0]);
const requested = params.get('page');
const topic = course?.topics.find(t => t.slides.some(s => s.id === requested));
const mode = topic ? 'more' : 'intro';
// Read-only camera-fit check. The isolated test runner supplies this actual n03 screenshot.
if (params.has('formTrial') && topic) { const slide = topic.slides.find(s => s.id === requested)!; slide.layout = 'recording'; slide.media = { kind: 'illustration', src: '/n04-evidence-form.png', alt: 'n03 当前真实完整表单 · 仅验证媒体显示尺寸', source: 'isolated renderer evidence', fallbackSteps: slide.media.fallbackSteps }; }
// Isolated preview of an encoded candidate before the production registry is marked verified.
const videoTrial = params.get('videoTrial');
if (topic && videoTrial && /^\/tutorials\/video\/v[23]\/[a-z0-9-]+\.webm$/.test(videoTrial)) { const slide = topic.slides.find(s => s.id === requested)!; slide.media = { kind: 'video', src: videoTrial, poster: videoTrial.replace('.webm', '-poster.png'), mimeType: 'video/webm', alt: '当前产品实录 · 编码候选取景检查', source: 'isolated candidate media check', fallbackSteps: slide.media.fallbackSteps }; }
const events: (TutorialMediaEvent & { pageId: string })[] = [];
declare global { interface Window { contentHarness: { events: typeof events; setVisible(value: boolean): void } } }
function Harness({ tutorial }: { tutorial: LevelTutorial }) {
 const [progress, setProgress] = useState(() => ({ ...initialTutorialProgress(tutorial), visitedPageIds: params.has('cold') ? [] : tutorial.intro.map(p => p.id), currentPageId: !topic && requested ? requested : tutorial.intro[0]!.id, completedAt: params.has('cold') ? null : '2026-11-02T00:00:00.000Z', topicPageIds: topic && requested ? { [topic.id]: requested } : {} }));
 const [visible, setVisible] = useState(true);
 // Layout previews keep their exact-page URL while production review starts at page one.
 useEffect(() => {
  if (mode === 'intro' && requested && !params.has('cold')) {
   const index = tutorial.intro.findIndex(page => page.id === requested);
   document.querySelectorAll<HTMLButtonElement>('.tutorial-dots button')[index]?.click();
  }
 }, []);
 window.contentHarness = { events, setVisible };
 return <TutorialPlayer tutorial={tutorial} mode={mode} progress={progress} onProgressChange={setProgress} onComplete={() => undefined} onExit={() => undefined} visible={visible} {...(topic ? { target: { topicId: topic.id, pageId: requested!, requestId: requested! } } : {})} onMediaEvent={event => events.push(event)}/>;
}
createRoot(document.getElementById('root')!).render(
  <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--bg-canvas)', fontFamily: 'var(--font-ui)' }}>
    {course ? <Harness tutorial={course} /> : <div className="ui-empty">
      <span className="station-symbol"><Icon name="book" size={21} /></span>
      <strong>当前没有可预览的教学页</strong>
      <a href="/">返回首页</a>
    </div>}
  </main>
);
