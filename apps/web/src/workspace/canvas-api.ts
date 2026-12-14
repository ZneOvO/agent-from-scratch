import type { ContentRef, Diagnostic, JsonValue, MethodRevision, RunReceipt } from '@agent-learning/contracts';
type RunInputIdentity = RunReceipt['input'];
import type { CanvasCompileRequest, CanvasEvidenceView, CanvasEvaluationResponse, CanvasLastPassedResponse, CanvasLatestAttemptRequest, CanvasProgress, CanvasRunView, CanvasTeachingProgress } from '../../../server/src/canvas/protocol';
import type { CanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import { ApiFailure } from '../api/client';

export interface CanvasCatalog { taskSet: CanvasTaskSet; available: boolean; lockedReason: string | null; teaching: CanvasTeachingProgress }
export interface CanvasCompilation { ok: boolean; diagnostics: Diagnostic[]; method?: MethodRevision; inputIdentity?: RunInputIdentity | undefined }
export async function canvasRequest<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/v1${path}`, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const value = await response.json();
  if (!response.ok) throw new ApiFailure(value.error?.code ?? 'PROTOCOL_ERROR', value.error?.diagnostics?.map((d: Diagnostic) => d.message).join('\n') || '本地服务未完成请求。', value.error?.diagnostics ?? []);
  return value as T;
}
export const canvasApi = {
  workspace: () => canvasRequest<{ workspaceId: string; origin: 'real' | 'test' }>('/canvas/workspace'),
  catalog: (level: string) => canvasRequest<CanvasCatalog>(`/canvas/levels/${encodeURIComponent(level)}/tasks`),
  compile: (request: CanvasCompileRequest) => canvasRequest<CanvasCompilation>('/canvas/compile', request),
  latest: async (request: CanvasCompileRequest) => { const response = await canvasRequest<{ result: CanvasCompilation & { input?: RunInputIdentity }; run: CanvasRunView | null }>('/canvas/latest-run', request); return { ...response, result: { ...response.result, inputIdentity: response.result.inputIdentity ?? response.result.input } }; },
  latestAttempt: (request: CanvasLatestAttemptRequest) => canvasRequest<{ run: CanvasRunView | null }>('/canvas/latest-attempt', request),
  evidence: (id: string) => canvasRequest<CanvasEvidenceView>(`/runs/${encodeURIComponent(id)}/evidence`),
  content: async (runId: string, contentId: string) => {
    const value = await canvasRequest<{ runId: string; contentRef: ContentRef; content: JsonValue }>(`/content/${encodeURIComponent(contentId)}?runId=${encodeURIComponent(runId)}`);
    if (value.runId !== runId || value.contentRef.contentId !== contentId) throw new ApiFailure('PROTOCOL_ERROR', '内容不属于所选运行或引用。');
    return value;
  },
  progress: (workspace: string, level: string, method: string) => canvasRequest<CanvasProgress>(`/canvas/levels/${encodeURIComponent(level)}/progress?workspaceId=${workspace}&methodHash=${encodeURIComponent(method)}`),
  lastPassed: (level: string) => canvasRequest<CanvasLastPassedResponse>(`/canvas/levels/${encodeURIComponent(level)}/last-passed`),
};
export type { CanvasAttemptScope, CanvasLatestAttemptRequest, CanvasEvidenceView } from '../../../server/src/canvas/protocol';
export type { CanvasCompileRequest, CanvasRunView, CanvasProgress, CanvasEvaluationResponse };
