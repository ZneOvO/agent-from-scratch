import { CourseManifestSchema, LevelManifestSchema, TeachingContentSchema } from '@agent-learning/contracts';
import type { CourseManifest, LevelManifest, PublicLevelCatalog, TeachingContent } from '@agent-learning/contracts';
import { connectModelHints, connectModelLevel, connectModelTeaching } from './connect-model';
import { composeMessagesHints, composeMessagesLevel, composeMessagesTeaching } from './compose-messages';
import { buildLoopHints, buildLoopLevel, buildLoopTeaching } from './build-loop';
import { callToolsHints, callToolsLevel, callToolsTeaching } from './call-tools';
import { sessionControlLevel, sessionControlTeaching, sessionControlHints } from './session-control';
import { contextManagementHints, contextManagementLevel, contextManagementTeaching } from './context-management';
import { skillsHints, skillsLevel, skillsTeaching } from './skills-level';
import { memoryHints, memoryLevel, memoryTeaching } from './memory-level';
import { codingHints, codingLevel, codingTeaching } from './coding-level';
import { subagentsHints, subagentsLevel, subagentsTeaching } from './subagents-level';
import { integratedHints, integratedLevel, integratedTeaching } from './integrated-level';
export * from './session-control';
export * from './session-roles';
export * from './context-roles';
export * from './system-chain';
export { COMPACTION_INSTRUCTIONS } from './compaction-instructions';
export { practisedByResult, provenSteps } from './session-results';
export { provenContextSteps } from './context-results';
export * from './session-artifact';
export * from './rain-night';
export * from './rain-notice';
export * from './station-cabinet';
export * from './forwarding-chain';
export * from './example-skills';
export * from './context-management';
export * from './skills-level';
export * from './memory-level';
export * from './memory-letter';
export * from './dispatch-program';
export * from './anniversary-sets';
export * from './anniversary-run';
export * from './overfit-replay';
export * from './unattended-group';
export * from './permission-settings';
export * from './project-run';
export * from './coding-level';
export * from './year-end';
export * from './roster-settings';
export * from './subagents-level';
export * from './integrated-level';
export * from './parcels-faq';
export * from './session-level';
export * from './session-levels';
export * from './compose-messages';
export * from './call-tools';
export * from './build-loop';
export * from './canvas-tasks';
export { connectModelLevel, connectModelInput, connectModelInputProblem, DEFAULT_QUESTION, EMPTY_ENDPOINT, EMPTY_MODEL } from './connect-model';

export interface PublicLevelPackage { level: LevelManifest; teaching: TeachingContent[]; hints: TeachingContent[] }
export const publishedPackages: readonly PublicLevelPackage[] = [{ level: connectModelLevel, teaching: [connectModelTeaching], hints: connectModelHints }, { level: composeMessagesLevel, teaching: [composeMessagesTeaching], hints: composeMessagesHints }, { level: callToolsLevel, teaching: [callToolsTeaching], hints: callToolsHints }, { level: buildLoopLevel, teaching: [buildLoopTeaching], hints: buildLoopHints }, { level: sessionControlLevel, teaching: sessionControlTeaching, hints: sessionControlHints }, { level: contextManagementLevel, teaching: contextManagementTeaching, hints: contextManagementHints }, { level: skillsLevel, teaching: skillsTeaching, hints: skillsHints }, { level: memoryLevel, teaching: memoryTeaching, hints: memoryHints }, { level: codingLevel, teaching: codingTeaching, hints: codingHints }, { level: subagentsLevel, teaching: subagentsTeaching, hints: subagentsHints }, { level: integratedLevel, teaching: integratedTeaching, hints: integratedHints }];
/** 还没开放的关卡，按课程顺序。一关做好以后，从这里删掉，登记到 publishedPackages。名字和 docs/curriculum.md 一致。 */
export const UPCOMING_LEVELS: CourseManifest['futureRoute'] = [];
export const courseMetadata: Omit<CourseManifest, 'levels'> = { id: 'agent-learning', version: '1.3.0', productVersion: '0.11.0', title: '从零开始的 Agent 学习', futureRoute: UPCOMING_LEVELS };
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
export * from './overfit-check';
