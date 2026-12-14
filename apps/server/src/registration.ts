import type { ApplicationRegistration } from '@agent-learning/contracts';
import { VERSIONS } from '@agent-learning/contracts';
import { createEnvironmentRegistry, createModelInputEnvironment, createReadonlyWebpageEnvironment } from '../../../packages/environments/src';
import { createJudgeRegistry } from '../../../packages/evaluation/src';

// 登记接口的类型已经挪到 contracts（packages/contracts/src/registration.ts），这里转出，原有的导入路径不用改。
export type { ApplicationRegistration, AuthoringBoundary, RetainedAttempt } from '@agent-learning/contracts';

/** N07 replaces this catalog provider with the three-level course registration. */
export function pendingCourseRegistration(): ApplicationRegistration {
  return {
    catalog: {
      getCourse: version => version === VERSIONS.course ? { id: 'agent-learning', version: VERSIONS.course, productVersion: VERSIONS.product, title: '从零开始的 Agent 学习', levels: [], futureRoute: [{ title: '课程正在装配', description: '本地服务已连接；正式关卡须在应用门禁通过后发布。' }] } : undefined,
      getLevel: () => undefined, getTeaching: () => undefined, getHint: () => undefined,
    },
    environments: createEnvironmentRegistry([createModelInputEnvironment(), createReadonlyWebpageEnvironment()]),
    judges: createJudgeRegistry([]),
    resolveProfile: () => ({ ok: false, diagnostics: [{ code: 'LEVEL_UNREGISTERED', message: '该关卡尚未注册。', source: 'configuration', severity: 'error', path: [], retryable: false }] }),
  };
}
