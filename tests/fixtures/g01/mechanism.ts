import { INITIAL_LEVEL_LIMITS, NonSensitiveJsonSchema, VERSIONS } from '@agent-learning/contracts';
import type { CourseManifest, ExecutionProfile, FixedInput, Judge, LevelManifest } from '@agent-learning/contracts';
import { connectModelFixture } from '../../../packages/authoring/fixtures';
import { DEEPSEEK_SAMPLE } from '../../../packages/integrations/src';
import { createEnvironmentRegistry, createModelInputEnvironment } from '../../../packages/environments/src';
import { createJudgeRegistry } from '../../../packages/evaluation/src';
import type { ApplicationRegistration } from '../../../apps/server/src/registration';

export const FAKE_KEY = 'g01-explicit-fixture-key-493827-not-a-real-key';
export const mechanismId = 'g01-mechanism';
export function mechanismRegistration(origin: 'production' | 'test' = 'test'): ApplicationRegistration {
  const id = origin === 'test' ? mechanismId : 'connect-model';
  const template = connectModelFixture();
  Object.assign(template.bindings[0]!, DEEPSEEK_SAMPLE);
  const level: LevelManifest = { id, version: VERSIONS.level, contractVersion: '1.0.0', title: 'G01 临时机制关', prerequisites: [],
    teaching: { objective: '验证一次点击与一次模型请求的完整链路', instructions: { id: 'g01-instructions', version: '1.0.0' }, hints: [{ id: 'g01-hint', version: '1.0.0' }], firstVisitPrompt: '仅用于隔离应用验收，非发布课程。' },
    starter: { template, imports: [] },
    authoring: { view: { kind: 'solution', version: '1.0.0' }, rules: {
      availableCapabilities: ['messages.build', 'llm.call', 'finish'].map(id => ({ id, version: '1.0.0' })),
      editableSlots: [{ slotId: 'model-name', path: ['bindings', '0', 'model'], label: '模型名称', control: 'text' }],
      limits: { ...INITIAL_LEVEL_LIMITS['connect-model'] }, allowedBindingKinds: ['model'], allowedTools: [], maxAgents: 1,
    } },
    challenge: { goal: '一次完整非空文本响应', restrictions: ['每次点击最多一个模型请求'], limits: { ...INITIAL_LEVEL_LIMITS['connect-model'] } },
    scenario: { id: 'model-input', version: '1.0.0' }, evaluator: { id: 'g01-complete-text', version: '1.0.0' }, evaluation: { trials: 1, requiredSuccesses: 1 }, rewards: [], allowedPurposes: ['teaching', 'evaluation'],
  };
  const course: CourseManifest = { id: 'g01-course', version: VERSIONS.course, productVersion: VERSIONS.product, title: 'G01 隔离验收', levels: [{ id, version: '1.0.0' }], futureRoute: [] };
  const judge: Judge = { ...level.evaluator, judge(report, evidence) {
    const response = evidence.modelResponses[0];
    const completed = report.status === 'completed' && evidence.calls.length === 1 && evidence.calls[0]!.status === 'completed' && response?.completion === 'complete';
    return { outcome: !completed ? 'inconclusive' : response.message.content?.trim() ? 'success' : 'failure', summary: completed ? '固定同次响应已完成；非空文本检查。' : '本次调用没有完整结束。', diagnostics: [], evidenceRefs: evidence.artifacts };
  } };
  return {
    catalog: { getCourse: version => version === VERSIONS.course ? structuredClone(course) : undefined, getLevel: (levelId, version) => levelId === id && version === '1.0.0' ? structuredClone(level) : undefined,
      getTeaching: (contentId, version) => contentId === 'g01-instructions' && version === '1.0.0' ? { id: contentId, version, title: '应用链路检查', markdown: '# 一次点击一次请求\n编辑当前输入，检查只读代码，再试运行。\n\n停止后不接受迟到内容。', images: [] } : undefined,
      getHint: (contentId, version) => contentId === 'g01-hint' && version === '1.0.0' ? { id: contentId, version, title: '提示', markdown: '输入会成为 messages.build 的固定任务数据。', images: [] } : undefined,
    },
    environments: createEnvironmentRegistry([createModelInputEnvironment()]), judges: createJudgeRegistry([judge]),
    resolveProfile(manifest, input: FixedInput, purpose) {
      if (!manifest.allowedPurposes.includes(purpose)) return { ok: false, diagnostics: [] };
      const profile: ExecutionProfile = { level: { id, version: '1.0.0' }, origin, scenario: manifest.scenario, evaluator: manifest.evaluator, scenarioConfig: {}, evaluatorConfig: {},
        cases: [{ caseId: 'text', slotId: 'text', seed: 'fixed', input, scenarioConfig: {} }], evaluation: manifest.evaluation, limits: manifest.challenge.limits, allowedPurposes: manifest.allowedPurposes, requiredEvidenceOrigin: origin === 'production' ? 'real' : 'test',
        dependencies: [
          { kind: 'course', id: course.id, version: course.version, digest: 'g01-course', content: NonSensitiveJsonSchema.parse(course) },
          { kind: 'level', id, version: '1.0.0', digest: 'g01-level', content: NonSensitiveJsonSchema.parse(manifest) },
          { kind: 'scenario', ...manifest.scenario, digest: 'g01-input-v1', content: { kind: 'fixed-model-input', version: '1.0.0' } },
          { kind: 'evaluator', ...manifest.evaluator, digest: 'g01-judge-v1', content: { rule: 'One complete nonempty model text response.', version: '1.0.0' } },
        ] };
      return { ok: true, value: profile };
    },
  };
}
