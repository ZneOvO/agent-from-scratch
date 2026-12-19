// 会话关卡的交付检查登记表：按关卡找规则。加一关，写一份 DeliveryRule，在这里加一条。
import type { SessionSubmissionService } from '@agent-learning/contracts';
import { createDeliveryCheck } from './delivery-check';
import type { DeliveryCheckOptions, DeliveryRule } from './delivery-check';
import { codingRule } from './coding-submission';
import { contextManagementRule } from './context-submission';
import { integratedRule } from './integrated-submission';
import { memoryRule } from './memory-submission';
import { skillsRule } from './skills-submission';
import { sessionControlRule } from './session-submission';
import { subagentsRule } from './subagents-submission';

export const DELIVERY_RULES: readonly DeliveryRule[] = [sessionControlRule, contextManagementRule, skillsRule, memoryRule, codingRule, subagentsRule, integratedRule];
/** 正式的检查只认真实来源；演示用 requiredOrigin: 'test'，成绩不算数。rules 只给测试用：加上测试自己的关卡。 */
export function createSessionDeliveryService(options: DeliveryCheckOptions = {}, rules: readonly DeliveryRule[] = DELIVERY_RULES): SessionSubmissionService {
  return { check(snapshot) {
    const rule = rules.find(item => item.definition.level.id === snapshot.levelId);
    if (!rule) throw new Error(`SESSION_SCOPE：${snapshot.levelId} 没有登记交付检查`);
    return createDeliveryCheck(rule, options).check(snapshot);
  } };
}
