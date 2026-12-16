import type { DBSchema } from 'idb';
import type { SkillSnapshot } from '@agent-learning/contracts';
import type { AgentSession, ArchivedEvidenceEnvelope, ContextUsage, InputConsumption, JsonObject, RunReport, SaveCheckpoint, SessionBindingRefs, SessionBudgetPolicy, SessionExecutionIdentity, SessionHistory, SessionInput, SessionRunState, SessionSubmissionResponse, SolutionSpec } from '@agent-learning/contracts';

export const SESSION_TABLES = ['workspaceIdentity', 'agentSessions', 'sessionHeads', 'sessionGroups', 'sessionInputs', 'sessionConsumptions', 'sessionEvidence', 'sessionBlobs', 'sessionCheckpoints', 'sessionCommands', 'sessionRuns', 'sessionSubmissions', 'workspaceLeases'] as const;
/** 谁占着工作区。ownerId 是那个页面的标识；lease 是正在进行的那次运行。 */
export interface LeaseRow { workspaceId: string; fence: number; ownerId: string | null; agentSessionId: string | null; commandId: string | null; lease: SessionExecutionIdentity | null }
/** 启动一次运行时固定下来的东西：方案、模型连接、调用次数，和预检算出来的指纹。 */
/** skills：这次运行开始时存下的 Skill 可用列表（第七关起）。由会话控制在启动时填，页面不用给；它不算进方案指纹。 */
export interface StartConfiguration { levelId: string; levelVersion: string; bindingRefs: SessionBindingRefs; solution: SolutionSpec; maxModelCalls: number; budgetPolicy?: SessionBudgetPolicy | undefined; configurationFingerprint: string; skills?: SkillSnapshot | undefined }
export interface StoredRun { runId: string; response: { state: SessionRunState; report: RunReport | null }; request: StartConfiguration | null }
/**
 * 会话的上下文：哪几份压缩生效了、上一次的真实用量。跟着会话头存；压缩记录本身带着整次调用的内容，比较大，存在 sessionBlobs 里。
 * 这一项是后加的，以前存下的会话头没有它，不用升级数据库。
 */
export interface StoredContext { version: number; applied: string[]; compactionIds: string[]; usage: ContextUsage | null }
export interface SessionDB extends DBSchema {
  workspaceIdentity: { key: string; value: { key: string; workspaceId: string } };
  agentSessions: { key: string; value: AgentSession };
  sessionHeads: { key: string; value: Omit<SessionHistory, 'groups' | 'messages'> & { groupIds: string[]; reports?: RunReport[]; context?: StoredContext } };
  sessionGroups: { key: string; value: { messageGroupId: string; agentSessionId: string; digest: string } };
  sessionInputs: { key: string; value: SessionInput };
  sessionConsumptions: { key: string; value: InputConsumption };
  sessionEvidence: { key: string; value: ArchivedEvidenceEnvelope };
  sessionBlobs: { key: string; value: { digest: string; content: unknown } };
  sessionCheckpoints: { key: string; value: { checkpointId: string; checkpoint: SaveCheckpoint; archiveDigest: string } };
  /** 0.5.0 的确认协议用过的表。现在没有代码读写它，留着表是为了不升级学习者的数据库。 */
  sessionCommands: { key: string; value: JsonObject & { commandId: string } };
  sessionRuns: { key: string; value: StoredRun };
  sessionSubmissions: { key: string; value: SessionSubmissionResponse };
  workspaceLeases: { key: string; value: LeaseRow };
}
export function assertIdle(rows: readonly LeaseRow[]): void {
  if (rows.some(row => row.ownerId !== null)) throw new Error('SESSION_WORKSPACE_ACTIVE');
}
