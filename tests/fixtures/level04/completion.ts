import { CompletionSnapshotSchema } from '@agent-learning/contracts';
import type { CompletionSnapshot } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../../packages/capabilities/src';
import { prepareEvaluation } from '../../../packages/evaluation/src';
import { describeChatBinding } from '../../../packages/integrations/src';
import { createCourseRegistration } from '../../../packages/levels/server';
import { buildLoopInput, buildLoopLevel } from '../../../packages/levels/src';
import { solvedBuildLoop, solvedSkeleton } from './solved';

/**
 * 现场生成一份第四关通关快照，给第五关的测试当继承的起点。
 *
 * 它代替原来的 docs/work-products/level-04-build-loop/g01/real/completion-proof.json。
 * 那份文件是一次真实通关留下的，不在仓库里；2026-12-14 项目负责人决定不取回。
 *
 * 评测快照由正式的 prepareEvaluation 生成。它只认起步骨架，所以先拿接好的骨架准备，再把方案换成学习者真正的那一份：
 * 第五关只从快照里拿方案，别的几项只要结构对。模型端点和模型名沿用
 * 原来那份真实快照的值。它没有经过真实运行，passedEvidenceSummary 里写明了这一点。
 */
export function buildLoopCompletion(): CompletionSnapshot {
  const registration = createCourseRegistration(), capabilities = createCapabilityRegistry();
  const solution = solvedSkeleton(), learned = solvedBuildLoop();
  for (const { bindings } of [solution, learned]) for (const model of bindings) if (model.kind === 'model') { model.endpoint = 'https://api.deepseek.com'; model.model = 'deepseek-v4-flash'; model.options = {}; }
  const fixedInput = buildLoopInput(2);
  const profile = registration.resolveProfile(buildLoopLevel, fixedInput, 'evaluation');
  const authoring = registration.resolveAuthoring!(buildLoopLevel, solution, fixedInput);
  if (!profile.ok || !authoring.ok) throw new Error('第四关的执行配置或搭建规则没有解析出来。');
  const prepared = prepareEvaluation({
    solution, baseline: authoring.value.baseline, rules: authoring.value.rules, capabilities, fixedInput, profile: profile.value,
    bindingDescriptions: solution.bindings.flatMap(binding => binding.kind === 'model' ? [describeChatBinding(binding)] : [])
  });
  if (!prepared.ok) throw new Error(`第四关参考方案没有通过评测前的准备：${JSON.stringify(prepared)}`);
  const snapshot = prepared.value.snapshot;
  return CompletionSnapshotSchema.parse({
    snapshotId: 'completion-test-build-loop', evaluationId: 'evaluation-test-build-loop', evaluationSnapshot: { ...snapshot, solution: learned, bindings: learned.bindings },
    levelId: buildLoopLevel.id, levelVersion: buildLoopLevel.version,
    passedEvidenceSummary: '仅供测试：由第四关参考方案现场生成，没有经过真实运行。',
    rewards: buildLoopLevel.rewards, createdAt: snapshot.createdAt
  });
}
