import { DraftSchema, VERSIONS, SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import type { LevelManifest } from '@agent-learning/contracts';
import type { CanvasLastPassedResponse } from '../../../server/src/canvas/protocol';
import { importBuildLoopExecution } from '../../../../packages/levels/src';
import { preserveCanvasForSession } from '../editor/sharedcanvas';
import type { DesktopConnection } from '../desktop/bridge';
import { metadataForMethod, selectionFor } from '../credentials/connection-metadata';
import type { LegacyConnectionMetadata } from '../credentials/connection-metadata';

export function canvasSessionAvailable(saved: CanvasLastPassedResponse, workspace: { workspaceId: string; origin: 'real' | 'test' }) {
  const c = saved.completion;
  return Boolean(saved.execution && c?.workspaceId === workspace.workspaceId && c.levelId === 'build-loop' && c.taskSetVersion === '2.0.0' && c.acceptedCases.length === 2 && ['loop-two-pages', 'loop-three-pages'].every(id => c.acceptedCases.some(a => a.case.caseId === id && a.origin === workspace.origin)));
}
export function canvasSessionDraft(level: LevelManifest, saved: CanvasLastPassedResponse, connections: DesktopConnection[] | LegacyConnectionMetadata) {
  if (!saved.completion || !saved.execution) throw new Error('第四关尚无可信完整通过版。');
  const solution = importBuildLoopExecution(saved.execution.solution);
  if (!solution.bindings.some(b => b.kind === 'model')) throw new Error('通过版缺少模型配置。');
  const source = metadataForMethod(Array.isArray(connections) ? { connectionHistory: connections } : connections, saved.completion.method.methodHash);
  const selections = Object.fromEntries(solution.bindings.filter(b => b.kind === 'model').map(b => [b.bindingId, selectionFor(b, source)]));
  const preserved = preserveCanvasForSession(saved.completion.method.canonicalSolution, saved.completion.editorState, solution, saved.execution.sourceMap, { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { budgetPolicy: SESSION_CURRENT_BUDGET, sessionRound: 1, sessionBudget: 6, canvasConnections: JSON.parse(JSON.stringify(selections)) }, autoHistoryEnabled: false });
  return DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: `draft-canvas-${level.id}-${level.version}`, levelId: level.id, levelVersion: level.version, ...preserved, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString() });
}
