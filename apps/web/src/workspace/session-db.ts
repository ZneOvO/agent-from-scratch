import type { DBSchema } from 'idb';
import type { AgentSession, ArchivedEvidenceEnvelope, ConfirmSessionInputRequest, InputConsumption, JsonObject, RunReport, SaveCheckpoint, SessionCommandResult, SessionHistory, SessionInput, SessionRunResponse, SessionSubmissionResponse, StartSessionRunRequest, WorkspaceRunLease } from '@agent-learning/contracts';

export const SESSION_TABLES = ['workspaceIdentity', 'agentSessions', 'sessionHeads', 'sessionGroups', 'sessionInputs', 'sessionConsumptions', 'sessionEvidence', 'sessionBlobs', 'sessionCheckpoints', 'sessionCommands', 'sessionRuns', 'sessionSubmissions', 'workspaceLeases'] as const;
export interface LeaseRow { workspaceId: string; fence: number; ownerId: string | null; agentSessionId: string | null; commandId: string | null; lease: WorkspaceRunLease | null; startRequest?: StartSessionRunRequest }
export interface StoredCommand { commandId: string; workspaceId: string; agentSessionId: string; operation: 'submitInput' | 'editInput' | 'withdrawInput'; request: JsonObject; result: SessionCommandResult | null; originalText: string; confirmation?: ConfirmSessionInputRequest; dispatch?: 'unsent' | 'sent'; removed?: boolean }
export interface SessionDB extends DBSchema {
  workspaceIdentity: { key: string; value: { key: string; workspaceId: string } };
  agentSessions: { key: string; value: AgentSession };
  sessionHeads: { key: string; value: Omit<SessionHistory, 'groups' | 'messages'> & { groupIds: string[]; reports?: RunReport[] } };
  sessionGroups: { key: string; value: { messageGroupId: string; agentSessionId: string; digest: string } };
  sessionInputs: { key: string; value: SessionInput };
  sessionConsumptions: { key: string; value: InputConsumption };
  sessionEvidence: { key: string; value: ArchivedEvidenceEnvelope };
  sessionBlobs: { key: string; value: { digest: string; content: unknown } };
  sessionCheckpoints: { key: string; value: { checkpointId: string; checkpoint: SaveCheckpoint; archiveDigest: string } };
  sessionCommands: { key: string; value: StoredCommand };
  sessionRuns: { key: string; value: { runId: string; response: SessionRunResponse; request: StartSessionRunRequest | null } };
  sessionSubmissions: { key: string; value: SessionSubmissionResponse };
  workspaceLeases: { key: string; value: LeaseRow };
}
export function assertIdle(rows: readonly LeaseRow[]): void {
  if (rows.some(row => row.ownerId !== null)) throw new Error('SESSION_WORKSPACE_ACTIVE');
}
