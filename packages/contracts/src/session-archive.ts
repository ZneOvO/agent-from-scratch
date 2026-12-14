// 第五关存档里每条记录的内容结构，以及交付检查服务的接口。
// 原来在 apps/server/src/agent-sessions/ 下，阶段 1 挪到这里：判分（packages/evaluation）要用它们，不能反过来依赖服务端。
import { z } from 'zod';
import type { EvaluationReport } from './evaluation';
import { CallRecordSchema, ModelRequestSchema } from './model';
import { RunReportSchema } from './runtime';
import { SessionConfigurationSnapshotSchema, SessionMessageGroupSchema } from './session';
import type { SubmissionReport, SubmissionSnapshot } from './session';

const configuration = SessionConfigurationSnapshotSchema;
export const AuthenticatedSessionScopeSchema = z.strictObject({ workspaceId: z.string(), agentSessionId: z.string(), levelId: z.string(), topic: z.enum(['arithmetic', 'conditionals']) });
const session = AuthenticatedSessionScopeSchema;
/** Signed contents are server-owned, and include original authoring configuration for restart. */
export const ArchivedCallSchema = z.strictObject({ record: CallRecordSchema, request: z.unknown(), response: z.unknown().nullable(), configuration, session });
export const ArchivedGroupSchema = z.strictObject({ group: SessionMessageGroupSchema, configuration, session });
export const ArchivedRequestSchema = z.strictObject({ record: CallRecordSchema, request: ModelRequestSchema, inputIds: z.array(z.string()), groupIds: z.array(z.string()), configuration, session });
export const ArchivedReportSchema = z.strictObject({ report: RunReportSchema, configuration, session });

/** n04 injects a pure check over fixed, server-authenticated works. No runtime/evaluation handle. */
export interface SessionSubmissionCheck { report: SubmissionReport; evaluationReport: EvaluationReport | null }
export interface SessionSubmissionService { check(snapshot: Readonly<SubmissionSnapshot>): SessionSubmissionCheck | Promise<SessionSubmissionCheck> }
