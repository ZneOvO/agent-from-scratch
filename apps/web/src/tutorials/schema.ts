import { z } from 'zod';

const text = z.string().trim().min(1);
const id = text.regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/);
// Media must ship with the app. No CDN, data URL, protocol-relative URL or traversal.
const localAsset = text.refine(value => !/^[a-z][a-z0-9+.-]*:/i.test(value) && !value.startsWith('//') && !value.includes('\\') && !value.split('/').includes('..'), '媒体必须为随包本地路径');
const commonMedia = { alt: text, fallbackSteps: z.array(text).min(1), source: text };
export const tutorialMediaSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('illustration'), ...commonMedia, src: localAsset }).strict(),
  z.object({ kind: z.literal('video'), ...commonMedia, src: localAsset, poster: localAsset, mimeType: z.enum(['video/webm', 'video/mp4']) }).strict(),
  z.object({ kind: z.literal('motion'), ...commonMedia, poster: localAsset, frames: z.array(z.object({ src: localAsset, alt: text, caption: text, durationMs: z.number().int().min(500).max(20000) }).strict()).min(2) }).strict(),
]);
export const tutorialSlideSchema = z.object({ id, title: text, body: z.array(text).min(1).max(3), media: tutorialMediaSchema, layout: z.enum(['split', 'recording']).optional(), notice: text.optional() }).strict();
export const tutorialTopicSchema = z.object({ id, title: text, slides: z.array(tutorialSlideSchema).min(1) }).strict();
export const levelTutorialSchema = z.object({
  levelId: id, title: text, contentVersion: text, introRevision: z.number().int().positive(),
  intro: z.array(tutorialSlideSchema).min(1), topics: z.array(tutorialTopicSchema).min(1),
}).strict().superRefine((tutorial, context) => {
  const pages = [...tutorial.intro, ...tutorial.topics.flatMap(topic => topic.slides)];
  for (const [kind, ids] of [['页面', pages.map(page => page.id)], ['主题', tutorial.topics.map(topic => topic.id)]] as const) {
    if (new Set(ids).size !== ids.length) context.addIssue({ code: 'custom', message: `${kind} ID 必须在本关唯一` });
  }
});
export type TutorialMedia = z.infer<typeof tutorialMediaSchema>;
export type TutorialSlide = z.infer<typeof tutorialSlideSchema>;
export type TutorialTopic = z.infer<typeof tutorialTopicSchema>;
export type LevelTutorial = z.infer<typeof levelTutorialSchema>;
export type TutorialLocation = { mode: 'intro'; pageId: string } | { mode: 'more'; topicId: string; pageId: string };

export function defineTutorial(value: LevelTutorial): LevelTutorial { return levelTutorialSchema.parse(value); }
/** Catalog owners call this once, outside render. Array order is the teaching order. */
export function createTutorialRegistry(tutorials: readonly LevelTutorial[]): ReadonlyMap<string, LevelTutorial> {
  const registry = new Map<string, LevelTutorial>();
  for (const candidate of tutorials) {
    const tutorial = defineTutorial(candidate);
    if (registry.has(tutorial.levelId)) throw new Error(`重复关卡：${tutorial.levelId}`);
    registry.set(tutorial.levelId, tutorial);
  }
  return registry;
}
export function assertTutorialLocation(tutorial: LevelTutorial, location: TutorialLocation): void {
  const pages = location.mode === 'intro' ? tutorial.intro : tutorial.topics.find(topic => topic.id === location.topicId)?.slides;
  if (!pages?.some(page => page.id === location.pageId)) throw new Error(`未知教学页面：${location.pageId}`);
}
