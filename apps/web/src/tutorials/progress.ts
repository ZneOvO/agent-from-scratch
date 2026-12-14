import { z } from 'zod';
import type { LevelTutorial } from './schema';

export const tutorialScopeSchema = z.object({ workspaceId: z.string().min(1), origin: z.string().min(1), levelId: z.string().min(1), introRevision: z.number().int().positive() }).strict();
export type TutorialScope = z.infer<typeof tutorialScopeSchema>;
export const tutorialProgressSchema = z.object({
  visitedPageIds: z.array(z.string()), currentPageId: z.string(), completedAt: z.string().datetime().nullable(),
  topicPageIds: z.record(z.string(), z.string()),
}).strict();
export type TutorialProgress = z.infer<typeof tutorialProgressSchema>;
export function tutorialScopeKey(scope: TutorialScope): string {
  tutorialScopeSchema.parse(scope);
  return JSON.stringify([scope.workspaceId, scope.origin, scope.levelId, scope.introRevision]);
}
export function assertTutorialScope(scope: TutorialScope, tutorial: LevelTutorial): void {
  tutorialScopeKey(scope);
  if (scope.levelId !== tutorial.levelId || scope.introRevision !== tutorial.introRevision) throw new Error('教程与阅读 scope 不匹配');
}
export function initialTutorialProgress(tutorial: LevelTutorial): TutorialProgress {
  return { visitedPageIds: [], currentPageId: tutorial.intro[0]!.id, completedAt: null, topicPageIds: {} };
}
/** Persisted visits must be a prefix: old course visits and unknown IDs never imply completion. */
export function validateTutorialProgress(tutorial: LevelTutorial, candidate: unknown): TutorialProgress {
  const progress = tutorialProgressSchema.parse(candidate);
  if (progress.visitedPageIds.some((pageId, index) => tutorial.intro[index]?.id !== pageId)) throw new Error('阅读页面必须按顺序实际展示');
  const currentIndex = tutorial.intro.findIndex(page => page.id === progress.currentPageId);
  if (currentIndex < 0 || (!progress.completedAt && currentIndex > progress.visitedPageIds.length)) throw new Error('未知或尚不可达的阅读页面');
  if (progress.completedAt && progress.visitedPageIds.length !== tutorial.intro.length) throw new Error('未展示全部必读页面');
  for (const [topicId, pageId] of Object.entries(progress.topicPageIds)) {
    if (!tutorial.topics.find(topic => topic.id === topicId)?.slides.some(page => page.id === pageId)) throw new Error('未知主题或页面');
  }
  return progress;
}
export function canNavigateIntro(tutorial: LevelTutorial, progress: TutorialProgress, pageId: string, kind: 'step' | 'jump'): boolean {
  const target = tutorial.intro.findIndex(page => page.id === pageId);
  if (target < 0) return false;
  if (progress.completedAt || progress.visitedPageIds.includes(pageId)) return true;
  return kind === 'step' && target === progress.visitedPageIds.length && target === tutorial.intro.findIndex(page => page.id === progress.currentPageId) + 1;
}
export function navigateIntro(tutorial: LevelTutorial, progress: TutorialProgress, pageId: string, kind: 'step' | 'jump'): TutorialProgress {
  return canNavigateIntro(tutorial, progress, pageId, kind) ? { ...progress, currentPageId: pageId } : progress;
}
export function markIntroPageVisible(tutorial: LevelTutorial, progress: TutorialProgress, pageId: string): TutorialProgress {
  if (pageId !== progress.currentPageId || progress.visitedPageIds.includes(pageId)) return progress;
  if (tutorial.intro[progress.visitedPageIds.length]?.id !== pageId) return progress;
  return { ...progress, visitedPageIds: [...progress.visitedPageIds, pageId] };
}
export function canCompleteIntro(tutorial: LevelTutorial, progress: TutorialProgress): boolean {
  return progress.currentPageId === tutorial.intro.at(-1)?.id && tutorial.intro.every(page => progress.visitedPageIds.includes(page.id));
}
export function completeIntro(tutorial: LevelTutorial, progress: TutorialProgress, now = new Date()): TutorialProgress {
  if (progress.completedAt || !canCompleteIntro(tutorial, progress)) return progress;
  return { ...progress, completedAt: now.toISOString() };
}
