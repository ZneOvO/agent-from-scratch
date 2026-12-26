import { isHelperAgent, ModelResponseSchema, ModelRequestSchema, SolutionSpecSchema, SessionBudgetPolicySchema, SESSION_LEGACY_BUDGET } from '@agent-learning/contracts';
import type { Draft, RunReport, SessionArchive } from '@agent-learning/contracts';
import { compile, withoutSpares } from '../../../../../packages/authoring/src';
import { createCapabilityRegistry } from '../../../../../packages/capabilities/src';
import { lastRound } from '../../../../../packages/levels/src/session-level';
import { withoutReasoning } from '../../context/context-usage';
import type { ContextCall } from '../../context/ContextView';
import { stoppedByWindow, stoppedRequest, stoppedUsage } from './run-steps';
import type { SessionLevelDefinition } from '../../../../../packages/levels/src/session-level';

/** 草稿做到第几轮、每次运行最多调用模型几次，存在草稿的界面字段里。 */
export const draftRound = (definition: SessionLevelDefinition, draft: Draft): number => { const value = draft.editorState.fieldValues.sessionRound; return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= lastRound(definition) ? value : 1; };
export const sessionBudget = (definition: SessionLevelDefinition, draft: Draft) => Number(draft.editorState.fieldValues.sessionBudget ?? definition.modelCalls.default);
export const sessionBudgetPolicy = (draft: Draft) => SessionBudgetPolicySchema.parse(draft.editorState.fieldValues.budgetPolicy ?? SESSION_LEGACY_BUDGET);
export function exactSolution(draft: Draft) { return SolutionSpecSchema.parse(draft.solution); }
/** 真的拿去检查、运行的那一份：学习者拿出来一根线都没接的卡，当没放（SessionLevelDefinition.spares）。 */
export const runnableSolution = (definition: SessionLevelDefinition, draft: Pick<Draft, 'solution'>) => withoutSpares(SolutionSpecSchema.parse(draft.solution), definition.spares ?? []);
export function compileSessionDraft(definition: SessionLevelDefinition, draft: Draft) {
  const budget = sessionBudget(definition, draft), solution = runnableSolution(definition, draft);
  return compile(solution, definition.rules(draftRound(definition, draft), budget, solution, sessionBudgetPolicy(draft)), createCapabilityRegistry(), { fixedInput: definition.fixedInput(definition.topics[0]!.id, '检查当前方案', budget) });
}
/** 一次运行最后的回答，和它的来处。 */
export interface SessionOutput { session: SessionArchive['session']; runId: string; callId: string; raw: string; fingerprint: string; origin: 'real' | 'test'; report: RunReport }
/** 存档里每次运行的最后回答，按时间排。只读已经存下的记录。 */
export function sessionOutputs(archive: SessionArchive): SessionOutput[] {
  return [...archive.reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).flatMap(report => {
    // 帮手的电话不算：最后的回答是她自己说的那一句。
    const call = [...report.calls].reverse().find(item => item.kind === 'model' && item.status === 'completed' && !isHelperAgent(item.agentId));
    const proof = call && archive.evidence.find(item => item.envelope.payload.kind === 'call' && item.envelope.payload.callId === call.callId), response = ModelResponseSchema.safeParse(proof?.content.response);
    if (!response.success || !response.data.message.content) return [];
    return [{ session: archive.session, runId: report.runId, callId: call!.callId, raw: response.data.message.content, fingerprint: proof!.envelope.payload.configurationFingerprint, origin: proof!.envelope.payload.origin, report }];
  });
}
/** Reads captured evidence only; current draft/system prompt is intentionally not an input. */
export function capturedRequestMessages(content: SessionArchive['evidence'][number]['content']) {
  const captured = ModelRequestSchema.safeParse(content.request);
  return captured.success ? captured.data.messages : null;
}
const recordAgent = (record: unknown) => { const id = record && typeof record === 'object' && !Array.isArray(record) ? Reflect.get(record, 'agentId') : null; return typeof id === 'string' ? id : null; };
/** 这个会话里每次调用模型时的上下文，按发送先后排，跨多次运行。翻到哪一次才读哪一次的内容。 */
export function sessionContextCalls(archive: SessionArchive): ContextCall[] {
  // 第十关：帮手的电话有自己的消息和工作台，不算在她的上下文里（会话页的“帮手”那一块单独看）。
  const requests = archive.evidence.filter(item => item.envelope.payload.kind === 'request' && item.envelope.payload.callId !== null && !isHelperAgent(recordAgent(item.content.record)));
  const requestOf = (item: SessionArchive['evidence'][number]) => { const parsed = ModelRequestSchema.safeParse(item.content.request); return parsed.success ? parsed.data : null; };
  const calls = requests.map(item => {
    const { runId, callId } = item.envelope.payload;
    return { id: callId!, runId, read() {
      const request = requestOf(item), first = requestOf(requests.find(other => other.envelope.payload.runId === runId)!);
      const response = ModelResponseSchema.safeParse(archive.evidence.find(other => other.envelope.payload.kind === 'call' && other.envelope.payload.callId === callId)?.content.response);
      return request && { request, firstRequest: first ?? request, usage: response.success ? response.data.usage : null };
    } };
  }) as (Omit<ContextCall, 'run'> & { readonly runId: string })[];
  // 放不下、停掉的那一次没存请求，照记录拼回来，排在那次运行的最后。
  const order = new Map(archive.reports.map((report, index) => [report.runId, index]));
  for (const { runId } of archive.reports.filter(stoppedByWindow)) {
    const stopped = stoppedUsage(archive, runId); if (!stopped) continue;
    const at = calls.findLastIndex(call => call.runId === runId || (order.get(call.runId) ?? Infinity) < order.get(runId)!);
    calls.splice(at + 1, 0, { id: stopped.callId, runId, stopped: true, read() {
      const request = stoppedRequest(archive, runId), own = requests.find(other => other.envelope.payload.runId === runId), first = own ? requestOf(own) : null;
      // 停掉的那次用了多少，存下来时就去掉了思考：消息里的思考也去掉，不能再减一遍。
      return request && { ...withoutReasoning({ request, firstRequest: first ?? request, usage: null }), usage: stopped.estimated ? null : { inputTokens: stopped.tokens, outputTokens: null, totalTokens: null } };
    } });
  }
  // 第几次运行照他跑过的数：有的那次什么都没存下，这里没有它的调用，也占一次。还没跑完的，接在最后。
  const extra = [...new Set(calls.map(call => call.runId))].filter(runId => !order.has(runId));
  return calls.map(({ runId, ...call }) => ({ ...call, run: (order.get(runId) ?? order.size + extra.indexOf(runId)) + 1 }));
}
/** “A · 2026/11/23 14:05:00”。来源和配置指纹属于开发信息。 */
export const outputVersionLabel = (value: SessionOutput) => `${value.session.name} · ${value.report.createdAt ? new Date(value.report.createdAt).toLocaleString() : '时间未知'}`;
export const outputSourceLabel = (value: SessionOutput) => `${value.origin === 'test' ? '测试来源' : '真实来源'} · 配置 ${value.fingerprint.slice(0, 12)}`;
