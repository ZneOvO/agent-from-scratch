// 这些结构已经挪到 contracts（packages/contracts/src/canvas-protocol.ts）。
// 服务端里原有的导入路径先不动，这个文件只做转出；阶段 5 随 apps/server 一起删除。
export { CanvasAttemptScopeSchema, CanvasCompileRequestSchema, CanvasEvaluateRequestSchema, CanvasFault, CanvasLatestAttemptRequestSchema, CanvasStartRequestSchema, CanvasTargetSchema } from '@agent-learning/contracts';
export type { CanvasAttemptScope, CanvasCompileRequest, CanvasEligibility, CanvasEvaluateRequest, CanvasEvaluationResponse, CanvasEvidenceView, CanvasJudgment, CanvasLastPassedResponse, CanvasLatestAttemptRequest, CanvasProgress, CanvasRunView, CanvasStartRequest, CanvasTarget, CanvasTeachingProgress } from '@agent-learning/contracts';
