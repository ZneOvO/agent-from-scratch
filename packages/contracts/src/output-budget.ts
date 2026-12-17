import { z } from 'zod';

/** Public requests carry only a scoped policy id; complete limits remain server owned. */
/**
 * 单次回复上限的默认值。思考也算在回复里，用多少要看型号和强度：OpenAI 建议至少留 25,000。
 * 这些上限是防失控用的，不是按某个型号量出来的。依据见 docs/research/thinking-mode.md。
 */
export const NEW_MODEL_OUTPUT_TOKENS = 32_768;
/** 学习者最多能把单次回复上限调到多少。 */
export const MAX_MODEL_OUTPUT_TOKENS = 131_072;
/** 模型多久没有动静就算超时。收到一点新内容就重新计时，所以它不限制一次回复总共写多久。 */
export const MODEL_TIMEOUT_MS = 300_000;
/** 一次运行最多多久。 */
export const CANVAS_DURATION_MS = 3_600_000;
export const SESSION_DURATION_MS = 3_600_000;
/** 一次模型请求的请求体最大多少字节。思考要原样传回去，长对话会很大。 */
export const MODEL_REQUEST_BYTES = 8 * 1024 * 1024;
// 下面几个标识已经存进学习者的草稿，名字里的 8192 是当年的默认值，不能跟着改。
export const CANVAS_LEGACY_BUDGET = 'canvas-legacy-v1' as const;
export const CANVAS_CURRENT_BUDGET = 'canvas-output-8192-v1' as const;
export const SESSION_LEGACY_BUDGET = 'session-legacy-v1' as const;
export const SESSION_CURRENT_BUDGET = 'session-output-8192-v1' as const;
export const CanvasBudgetPolicySchema = z.enum([CANVAS_LEGACY_BUDGET, CANVAS_CURRENT_BUDGET]);
export const SessionBudgetPolicySchema = z.enum([SESSION_LEGACY_BUDGET, SESSION_CURRENT_BUDGET]);
export type CanvasBudgetPolicy = z.infer<typeof CanvasBudgetPolicySchema>;
export type SessionBudgetPolicy = z.infer<typeof SessionBudgetPolicySchema>;
/** Working-draft metadata only. Never part of an execution snapshot or identity. */
export const OutputBudgetMigrationSchema = z.strictObject({
  /** 草稿按哪一版的默认值检查过。 */
  version: z.enum(['working-output-8192-v1', 'working-output-32768-v1']),
  identity: z.string().min(1),
  state: z.enum(['checked', 'upgraded', 'undone', 'chosen', 'invalidated']),
  changes: z.array(z.strictObject({ nodeId: z.string(), tokens: z.number().int().min(1).max(NEW_MODEL_OUTPUT_TOKENS) })),
  previousPolicy: z.union([CanvasBudgetPolicySchema, SessionBudgetPolicySchema]).nullable(),
  expectedSemantic: z.string(),
});
export type OutputBudgetMigration = z.infer<typeof OutputBudgetMigrationSchema>;
export const LEGACY_CANVAS_OUTPUT_TOKENS = Object.freeze({ 'connect-model': 512, 'compose-messages': 1024, 'call-tools': 512, 'build-loop': 2048 });
export function canvasOutputBudget(levelId: string, policy: CanvasBudgetPolicy = CANVAS_LEGACY_BUDGET): number {
  const checked = CanvasBudgetPolicySchema.parse(policy);
  if (!Object.hasOwn(LEGACY_CANVAS_OUTPUT_TOKENS, levelId)) throw new Error('Unknown canvas budget scope');
  return checked === CANVAS_CURRENT_BUDGET ? MAX_MODEL_OUTPUT_TOKENS : LEGACY_CANVAS_OUTPUT_TOKENS[levelId as keyof typeof LEGACY_CANVAS_OUTPUT_TOKENS];
}
