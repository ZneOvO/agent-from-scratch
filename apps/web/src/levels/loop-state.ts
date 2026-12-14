import { SolutionSpecSchema, TOOL_LOOP_BOUNDS, LimitSpecSchema } from '@agent-learning/contracts';
import type { CompletionSnapshot, ConversationRevision, Draft, DraftSolution, LevelManifest, RunReport } from '@agent-learning/contracts';
import { buildLoopInput, buildLoopRewardTemplate, buildLoopRules } from '../../../../packages/levels/src';
import type { BuildLoopRound } from '../../../../packages/levels/src';
import { compile } from '../../../../packages/authoring/src';
import { createCapabilityRegistry } from '../../../../packages/capabilities/src';
import { newConversation } from '../workspace/conversation';
import type { LoopEvidence } from './loop-evidence';

export interface LoopAttempt {
  attemptId: string; draftId: string; createdAt: string;
  before: { draft: Draft; conversation: ConversationRevision };
  runId?: string; evaluationId?: string; report?: RunReport; evidence?: LoopEvidence; error?: string;
}
/** Apply only fields changed by one editor event to the latest queued draft. */
export function mergeLoopChange(before: DraftSolution, after: DraftSolution, current: DraftSolution): DraftSolution {
  const result = structuredClone(current);
  const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  for (const agent of after.agents) {
    const old = before.agents.find(a => a.id === agent.id)!, target = result.agents.find(a => a.id === agent.id)!;
    for (const node of agent.flow.nodes) {
      const previous = old.flow.nodes.find(n => n.id === node.id)!, next = target.flow.nodes.find(n => n.id === node.id)!;
      for (const field of ['inputs', 'config'] as const) {
        for (const key of new Set([...Object.keys(previous[field]), ...Object.keys(node[field])])) {
          if (equal(previous[field][key], node[field][key])) continue;
          if (!equal(next[field][key], previous[field][key]) && !equal(next[field][key], node[field][key])) throw new Error(`连接已变化：${node.id}.${key}，请重新选择并明确更换。`);
          if (!(key in node[field])) delete next[field][key];
          else Object.assign(next[field], { [key]: structuredClone(node[field][key]) });
        }
      }
    }
    const exits = new Set([...old.flow.edges, ...agent.flow.edges].map(e => `${e.from}\0${e.exit}`));
    for (const key of exits) {
      const match = (e: typeof agent.flow.edges[number]) => `${e.from}\0${e.exit}` === key;
      const previous = old.flow.edges.filter(match), next = agent.flow.edges.filter(match);
      if (!equal(previous, next)) {
        const latest = target.flow.edges.filter(match);
        if (!equal(latest, previous) && !equal(latest, next)) throw new Error('控制出口已变化，请重新选择并明确更换。');
        target.flow.edges = [...target.flow.edges.filter(e => !match(e)), ...structuredClone(next)];
      }
    }
  }
  return result;
}
export const loopRound = (conversation: ConversationRevision): BuildLoopRound => conversation.teachingRound === 2 ? 2 : conversation.teachingRound === 3 ? 3 : 1;
export function savedLoopLimits(snapshot: CompletionSnapshot) {
  const profile = snapshot.evaluationSnapshot.dependencies.find(d => d.kind === 'resource' && d.id === 'execution-profile/build-loop')?.content;
  const parsed = LimitSpecSchema.safeParse(profile && typeof profile === 'object' && !Array.isArray(profile) ? profile.limits : undefined);
  return parsed.success ? parsed.data : null;
}
export const loopLimit = (draft: Draft): number => typeof draft.editorState.fieldValues.loopMaxModelCalls === 'number' ? draft.editorState.fieldValues.loopMaxModelCalls : TOOL_LOOP_BOUNDS.defaultModelCalls;
export function loopInput(draft: Draft, conversation: ConversationRevision) {
  const round = loopRound(conversation);
  return buildLoopInput(round, { maxModelCalls: loopLimit(draft), revisionId: conversation.revisionId, generation: conversation.generation,
    ...(round === 2 ? { history: conversation.history, sourceRunId: conversation.sourceRunIds[0]! } : {}) });
}
export function compileLoop(draft: Draft, conversation: ConversationRevision) { return compile(draft.solution, buildLoopRules(loopRound(conversation), loopLimit(draft)), createCapabilityRegistry(), { fixedInput: loopInput(draft, conversation) }); }

/** Explicit opt-in import. The receiver's public rules/limits govern compilation. */
export function importCompletedLoop(snapshot: CompletionSnapshot, target: LevelManifest, draftId = `draft-${target.id}-${target.version}`): { draft: Draft; conversation: ConversationRevision } {
  if (snapshot.levelId !== 'build-loop' || !snapshot.rewards.some(r => r.id === 'tool.loop' && r.version === '1.1.0')) throw new Error('需要第四关实际通关快照');
  const solution = buildLoopRewardTemplate(SolutionSpecSchema.parse(snapshot.evaluationSnapshot.solution));
  const result = compile(solution, target.authoring.rules, createCapabilityRegistry());
  if (!result.ok) throw new Error(result.diagnostics.map(d => `${d.code}: ${d.message}`).join('\n'));
  const draft: Draft = { storageVersion: '1.0.0', draftId, levelId: target.id, levelVersion: target.version, solution, revision: 0, baseSnapshotId: snapshot.snapshotId, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'loop', selectedNodeId: null, positions: {}, collapsedNodeIds: [], fieldValues: {}, autoHistoryEnabled: false } };
  return { draft, conversation: newConversation(draftId) };
}
