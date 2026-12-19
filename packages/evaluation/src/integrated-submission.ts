// 第十一关的交付登记：这一关不交单次运行。正式成绩是交付页跑三套题的评测（anniversary-round.ts），细案第十节。
// 会话关卡框架要求每一关都登记一条交付规则；有人照别的关卡那样交一次运行，这里说明去哪里交。
import { integratedDefinition } from '../../levels/src/integrated-level';
import type { DeliveryRule } from './delivery-check';

export const INTEGRATED_DELIVERY_TEXT = '第十一关不交单次运行。到交付页点“开始评测”，跑三套题，过两套算通过。';
export const integratedRule: DeliveryRule = {
  definition: integratedDefinition,
  texts: {
    missingRuns: INTEGRATED_DELIVERY_TEXT,
    missingRequest: INTEGRATED_DELIVERY_TEXT,
    mixedConfiguration: INTEGRATED_DELIVERY_TEXT,
    passed: INTEGRATED_DELIVERY_TEXT,
    notPassed: INTEGRATED_DELIVERY_TEXT,
  },
  check(inspection) { inspection.incomplete(INTEGRATED_DELIVERY_TEXT); },
};
