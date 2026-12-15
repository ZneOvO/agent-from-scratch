import { CourseManifestSchema, LevelManifestSchema, TeachingContentSchema } from '@agent-learning/contracts';
import type { CourseManifest, LevelManifest, PublicLevelCatalog, TeachingContent } from '@agent-learning/contracts';
import { connectModelHints, connectModelLevel, connectModelTeaching } from './connect-model';
import { composeMessagesHints, composeMessagesLevel, composeMessagesTeaching } from './compose-messages';
import { buildLoopHints, buildLoopLevel, buildLoopTeaching } from './build-loop';
import { callToolsHints, callToolsLevel, callToolsTeaching } from './call-tools';
import { sessionControlLevel, sessionControlTeaching, sessionControlHints } from './session-control';
export * from './session-control';
export * from './session-artifact';
export * from './session-level';
export * from './session-levels';
export * from './compose-messages';
export * from './call-tools';
export * from './build-loop';
export * from './canvas-tasks';
export { connectModelLevel, connectModelInput, connectModelInputProblem, DEFAULT_QUESTION, EMPTY_ENDPOINT, EMPTY_MODEL } from './connect-model';

export interface PublicLevelPackage { level: LevelManifest; teaching: TeachingContent[]; hints: TeachingContent[] }
export const publishedPackages: readonly PublicLevelPackage[] = [{ level: connectModelLevel, teaching: [connectModelTeaching], hints: connectModelHints }, { level: composeMessagesLevel, teaching: [composeMessagesTeaching], hints: composeMessagesHints }, { level: callToolsLevel, teaching: [callToolsTeaching], hints: callToolsHints }, { level: buildLoopLevel, teaching: [buildLoopTeaching], hints: buildLoopHints }, { level: sessionControlLevel, teaching: sessionControlTeaching, hints: sessionControlHints }];
export const courseMetadata: Omit<CourseManifest, 'levels'> = { id: 'agent-learning', version: '1.2.0', productVersion: '0.5.0', title: '从零开始的 Agent 学习', futureRoute: [{ title: '已开放 · 前五关', description: '连接模型 → 组装消息 → 调用工具 → 搭建循环 → 会话与运行控制。' }, { title: '第六至十一关 · 尚未开放', description: '上下文管理与压缩 → Skill 与项目资源 → 长期记忆 → 编程工具与权限 → 子 Agent → 综合挑战。' }] };
/** Explicit local injection for new published packages or isolated architecture tests. */
export function createLevelCatalog(packages: readonly PublicLevelPackage[] = publishedPackages, metadata = courseMetadata): PublicLevelCatalog {
  const levels = new Map<string, LevelManifest>(); const teaching = new Map<string, TeachingContent>(); const hints = new Map<string, TeachingContent>();
  const add = <T extends { id: string; version: string }>(map: Map<string, T>, item: T) => { const key = `${item.id}@${item.version}`; if (map.has(key)) throw new Error(`Duplicate content: ${key}`); map.set(key, structuredClone(item)); };
  for (const item of packages) { add(levels, LevelManifestSchema.parse(item.level)); item.teaching.forEach(content => add(teaching, TeachingContentSchema.parse(content))); item.hints.forEach(content => add(hints, TeachingContentSchema.parse(content))); }
  const course = CourseManifestSchema.parse({ ...metadata, levels: packages.map(item => ({ id: item.level.id, version: item.level.version })) });
  const read = <T>(map: Map<string, T>, id: string, version: string): T | undefined => { const value = map.get(`${id}@${version}`); return value === undefined ? undefined : structuredClone(value); };
  return { getCourse: version => version === course.version ? structuredClone(course) : undefined, getLevel: (id, version) => read(levels, id, version), getTeaching: (id, version) => read(teaching, id, version), getHint: (id, version) => read(hints, id, version) };
}
const catalog = createLevelCatalog();
export const getCourse = catalog.getCourse;
export const getLevel = catalog.getLevel;
export const getTeaching = catalog.getTeaching;
export const getHint = catalog.getHint;

export * from './canvas-budget';
