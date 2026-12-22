import { ExecutionProfileSchema, LevelManifestSchema } from '@agent-learning/contracts';
import type { CapabilityRegistry, Diagnostic, EnvironmentRegistry, ExecutionProfile, JudgeRegistry, LevelManifest, PublicLevelCatalog, Result, VersionedRef } from '@agent-learning/contracts';

export interface PackageValidationContext { catalog: PublicLevelCatalog; /** 课程里现在开放的每一关，各是哪一版。 */ levels: readonly VersionedRef[]; capabilities: CapabilityRegistry; environments: EnvironmentRegistry; judges: JudgeRegistry; views: readonly VersionedRef[]; tools?: readonly VersionedRef[] }
export function validatePackage(level: LevelManifest, profile: ExecutionProfile, context: PackageValidationContext): Result<null> {
  const diagnostics: Diagnostic[] = [];
  const fail = (code: string, message: string, path: string[] = []) => diagnostics.push({ code, message, path, source: 'configuration', severity: 'error', retryable: false });
  if (!LevelManifestSchema.safeParse(level).success || !ExecutionProfileSchema.safeParse(profile).success) { fail('PACKAGE_SCHEMA', '关卡包或执行绑定版本/结构无效。'); return { ok: false, diagnostics }; }
  if (profile.level.id !== level.id || profile.level.version !== level.version) fail('PACKAGE_VERSION', '关卡包和执行绑定不是同一个版本。');
  if (!context.views.some(view => view.id === level.authoring.view.kind && view.version === level.authoring.view.version)) fail('VIEW_UNREGISTERED', '关卡视图未注册。', ['authoring', 'view']);
  if (!context.catalog.getTeaching(level.teaching.instructions.id, level.teaching.instructions.version)) fail('TEACHING_MISSING', '缺少教学正文。', ['teaching', 'instructions']);
  for (const hint of level.teaching.hints) if (!context.catalog.getHint(hint.id, hint.version)) fail('HINT_MISSING', '缺少提示正文。', ['teaching', 'hints']);
  for (const capability of [...level.authoring.rules.availableCapabilities, ...level.rewards, ...level.starter.imports.flatMap(item => item.capabilityRefs)]) {
    const registration = context.capabilities.getRegistration(capability.id, capability.version);
    if (!registration) fail('CAPABILITY_UNREGISTERED', `能力未注册：${capability.id}`);
    else if (typeof registration.projectNode !== 'function') fail('MISSING_PROJECTION', `能力缺少代码投影：${capability.id}`);
  }
  for (const node of level.starter.template.agents.flatMap(agent => agent.flow.nodes)) if (!level.authoring.rules.availableCapabilities.some(ref => ref.id === node.kind && ref.version === node.version)) fail('STARTER_CAPABILITY', `骨架引用未开放能力：${node.kind}`);
  for (const tool of level.authoring.rules.allowedTools) if (!context.tools?.some(ref => ref.id === tool.id && ref.version === tool.version)) fail('TOOL_UNREGISTERED', `工具未注册：${tool.id}`);
  if (!context.environments.get(profile.scenario.id, profile.scenario.version)) fail('SCENARIO_UNREGISTERED', '任务环境未注册。');
  if (!context.judges.get(profile.evaluator.id, profile.evaluator.version)) fail('JUDGE_UNREGISTERED', '判定未注册。');
  for (const field of ['scenario', 'evaluator', 'evaluation', 'allowedPurposes'] as const) if (JSON.stringify(level[field]) !== JSON.stringify(profile[field])) fail('PROFILE_MISMATCH', `公开规则与后端 ${field} 不一致。`);
  const declared = level.authoring.rules.adjustableModelCalls;
  const publicLimits = declared ? { ...profile.limits, maxModelCalls: declared.maximum } : profile.limits;
  if (JSON.stringify(declared) !== JSON.stringify(profile.adjustableModelCalls) || declared && (profile.limits.maxModelCalls !== declared.default || level.challenge.limits.maxModelCalls !== declared.maximum)) fail('LIMIT_DECLARATION', '可调字段默认/最大声明与 profile 不一致。');
  if (JSON.stringify(level.challenge.limits) !== JSON.stringify(publicLimits) || JSON.stringify(level.authoring.rules.limits) !== JSON.stringify(publicLimits)) fail('LIMIT_MISMATCH', '公开限制和执行限制不一致。');
  if (profile.cases.length !== profile.evaluation.trials || new Set(profile.cases.map(item => item.slotId)).size !== profile.cases.length || new Set(profile.cases.map(item => item.caseId)).size !== profile.cases.length) fail('CASE_PLAN', '案例数量或身份无效。');
  // 每一关各有各的版本，先修关按课程里现在开放的那一版找。
  const published = (id: string) => { const ref = context.levels.find(item => item.id === id); return ref && context.catalog.getLevel(ref.id, ref.version); };
  const visiting = new Set<string>(); const visited = new Set<string>();
  const visit = (item: LevelManifest) => {
    if (visiting.has(item.id)) { fail('PREREQUISITE_CYCLE', '关卡先修关系成环。'); return; }
    if (visited.has(item.id)) return;
    visiting.add(item.id);
    for (const id of item.prerequisites) { const parent = published(id); if (!parent) fail('PREREQUISITE_MISSING', `缺少先修关卡：${id}`); else visit(parent); }
    visiting.delete(item.id); visited.add(item.id);
  }; visit(level);
  for (const rule of level.starter.imports) {
    const source = published(rule.fromLevelId);
    if (!source || !level.prerequisites.includes(rule.fromLevelId)) fail('IMPORT_SOURCE', '导入来源必须是可用先修关卡。');
    if (source && rule.capabilityRefs.some(ref => !source.rewards.some(reward => reward.id === ref.id && reward.version === ref.version))) fail('IMPORT_CAPABILITY', '导入能力不在来源关卡奖励中。');
  }
  return diagnostics.length ? { ok: false, diagnostics } : { ok: true, value: null };
}
