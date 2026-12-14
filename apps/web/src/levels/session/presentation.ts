import { ModelResponseSchema, ModelRequestSchema, SolutionSpecSchema, SessionBudgetPolicySchema, SESSION_LEGACY_BUDGET } from '@agent-learning/contracts';
import type { Draft, SessionArchive } from '@agent-learning/contracts';
import { compile, evidenceConfiguration } from '../../../../../packages/authoring/src';
import { createCapabilityRegistry } from '../../../../../packages/capabilities/src';
import { parseSessionArtifact, sessionControlRules, sessionFixedInput } from '../../../../../packages/levels/src';
import type { SessionRound } from '../../../../../packages/levels/src';
import { sessionInputState } from '../../workspace/session-input-state';
import type { StoredCommand } from '../../workspace/session-db';
export const sessionRound = (draft: Draft): SessionRound => { const value = draft.editorState.fieldValues.sessionRound; return value === 2 || value === 3 || value === 4 || value === 5 ? value : 1; };
export const sessionBudget = (draft: Draft) => Number(draft.editorState.fieldValues.sessionBudget ?? 6);
export const sessionBudgetPolicy = (draft: Draft) => SessionBudgetPolicySchema.parse(draft.editorState.fieldValues.budgetPolicy ?? SESSION_LEGACY_BUDGET);
export function compileSessionDraft(draft: Draft) { return compile(draft.solution, sessionControlRules(sessionRound(draft), sessionBudget(draft), exactSolution(draft), sessionBudgetPolicy(draft)), createCapabilityRegistry(), { fixedInput: sessionFixedInput('arithmetic', '检查当前方案', sessionBudget(draft)) }); }
export function actualArtifacts(archive: SessionArchive) {
  return [...archive.reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).flatMap(report => {
    const call = [...report.calls].reverse().find(call => call.kind === 'model' && call.status === 'completed');
    const proof = call && archive.evidence.find(item => item.envelope.payload.kind === 'call' && item.envelope.payload.callId === call.callId);
    const parsed = ModelResponseSchema.safeParse(proof?.content.response);
    if (!parsed.success || !parsed.data.message.content) return [];
    const raw = parsed.data.message.content, artifact = parseSessionArtifact(raw);
    const input = archive.inputs.find(input => input.consumedByRunId === report.runId);
    const context: { session?: SessionArchive['session'] } = { session: archive.session };
    return [{ ...context, runId: report.runId, callId: call!.callId, raw, artifact, kind: artifact.ok ? artifact.value.kind : input?.kind === 'followUp' ? 'self-test' as const : 'exercise' as const, fingerprint: proof!.envelope.payload.configurationFingerprint, origin: proof!.envelope.payload.origin, report, configuration: evidenceConfiguration(archive, proof!) }];
  });
}
/** Reads captured evidence only; current draft/system prompt is intentionally not an input. */
export function capturedRequestMessages(content: SessionArchive['evidence'][number]['content']) {
  const captured = ModelRequestSchema.safeParse(content.request);
  return captured.success ? captured.data.messages : null;
}
/** “A · 2026/11/23 14:05:00”. The source and configuration hash are developer details. */
export function artifactVersionLabel(value: ReturnType<typeof actualArtifacts>[number]) {
  const time = value.report.createdAt ? new Date(value.report.createdAt).toLocaleString() : '时间未知';
  return `${value.session?.name ?? '会话'} · ${time}`;
}
export function artifactSourceLabel(value: ReturnType<typeof actualArtifacts>[number]) {
  return `${value.origin === 'test' ? '测试来源' : '真实来源'} · 配置 ${value.fingerprint.slice(0, 12)}`;
}
export function exactSolution(draft: Draft) { return SolutionSpecSchema.parse(draft.solution); }
export function inputStatus(input: SessionArchive['inputs'][number], commands: readonly StoredCommand[] = []): string { return sessionInputState(input, commands).label; }
