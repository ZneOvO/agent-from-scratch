// 第五关：看跑出来的结果。任务完成看它；规则没想到的接法，跑出来有效果，接线的步骤也跟着打勾。
// 细案见 docs/plans/learner-experience/session-canvas-spec.md 第六节、附录三“任务完成看结果”。
import type { FlowSpec, RunReport, SessionArchive, SessionMessageGroup, SolutionSpec } from '@agent-learning/contracts';
import { isDataOnlyKind } from '../../capabilities/src';
import { withoutSpares } from '../../authoring/src';
import { runSolution } from './session-level';
import { CONTEXT_CARDS, SESSION_CARDS, SESSION_STEPS, sessionSteps, SYSTEM_CARDS } from './session-roles';
import type { SessionStep } from './session-roles';

/** 一次正常跑完的运行，留下了什么。 */
interface RunFacts {
  readonly runId: string; readonly fingerprint: string; readonly solution: SolutionSpec;
  /** 她说的每一段都在登记簿里。 */
  readonly saved: boolean;
  /** 发给她的消息里带着以前存的对话。以前一段都没存过，没有东西可带，是 null。 */
  readonly loaded: boolean | null;
  /** 这次运行里，有补充真的到了她手上。 */
  readonly heard: boolean;
  /** 做完以后，排着的下一件自己接着跑完了，也都记下了。 */
  readonly continued: boolean;
  /** 结果说得清的几步：要用到的岔路都真的走过一遍，才算数。碰巧没走到坏的那条路，不算。 */
  readonly proven: ReadonlySet<SessionStep>;
}
const configured = new WeakMap<RunReport, { fingerprint: string; chain: string; solution: SolutionSpec } | null>();
/** 那次运行用的方案。读一次要对一遍格式，页面又问得勤，记下来。 */
function configurationOf(archive: SessionArchive, report: RunReport) {
  const known = configured.get(report); if (known !== undefined) return known;
  const payload = archive.evidence.find(item => item.envelope.payload.kind === 'report' && item.envelope.payload.runId === report.runId)?.envelope.payload, solution = runSolution(archive, report);
  const found = payload && solution ? { fingerprint: payload.configurationFingerprint, chain: payload.runChainId, solution } : null;
  configured.set(report, found); return found;
}
const groupsOf = (archive: SessionArchive, runId: string): SessionMessageGroup[] => archive.history.groups.filter(group => group.runId === runId);
/** 她在这次运行里说完的每一段，都存进去了没有。一段都没说，不算。 */
function savedAll(archive: SessionArchive, report: RunReport): boolean {
  const said = report.calls.filter(call => call.kind === 'model' && call.status === 'completed'), kept = new Set(groupsOf(archive, report.runId).map(group => group.callId));
  return said.length > 0 && said.every(call => kept.has(call.callId));
}
function factsOf(archive: SessionArchive, report: RunReport): RunFacts | null {
  const configuration = report.status === 'completed' ? configurationOf(archive, report) : null; if (!configuration) return null;
  const { solution, fingerprint, chain } = configuration, groups = groupsOf(archive, report.runId), saved = savedAll(archive, report);
  const first = archive.history.groups.findIndex(group => group.runId === report.runId), earlier = new Set((first < 0 ? archive.history.groups : archive.history.groups.slice(0, first)).map(group => group.messageGroupId));
  const loaded = earlier.size ? groups.some(group => group.parentGroupIds.some(id => earlier.has(id))) : null;
  const effective = (inputId: string) => archive.inputs.some(input => input.inputId === inputId && input.effectiveCallId !== null);
  /** 在这种话说完以后看到过补充，而且真的递给了她。 */
  const heardAfter = (kind: SessionMessageGroup['kind']) => archive.consumptions.some(item => item.runId === report.runId && item.inputs.length > 0 && item.inputs.every(input => effective(input.inputId)) && groups.some(group => group.kind === kind && item.boundaryId === `boundary-${group.callId}`));
  const heard = archive.inputs.some(input => input.kind === 'supplement' && input.consumedByRunId === report.runId && input.effectiveCallId !== null);
  // 自动接着做的那次，和这次是同一串；自己点“查看并继续运行”开的，是新的一串。
  const continued = archive.reports.some(next => next.status === 'completed' && next.createdAt > report.createdAt && configurationOf(archive, next)?.chain === chain && archive.inputs.some(input => input.kind === 'followUp' && input.consumedByRunId === next.runId) && savedAll(archive, next));
  const readers = solution.agents[0]!.flow.nodes.some(node => node.kind === 'session.readSupplements'), did = (kind: SessionMessageGroup['kind']) => groups.some(group => group.kind === kind) && (!readers || heardAfter(kind));
  const shown: Record<SessionStep, boolean> = {
    'save-tool': saved && did('toolBatch'), 'save-answer': saved && did('answer'), load: loaded === true,
    'take-tool': heardAfter('toolBatch'), 'take-answer': heardAfter('answer'), next: continued && heardAfter('answer'),
  };
  return { runId: report.runId, fingerprint, solution, saved, loaded, heard, continued, proven: new Set(SESSION_STEPS.filter(step => shown[step])) };
}
const allFacts = (archives: readonly SessionArchive[]): RunFacts[] => archives.flatMap(archive => archive.reports.flatMap(report => factsOf(archive, report) ?? []));

/**
 * 这个会话把这一轮做成过没有：一次正常跑完的运行，效果出来了；用的方案，到这一轮为止该接的几步也都接出来了。
 * 一步看规则认不认，规则认不出的，看用同一个方案跑出来的结果（哪个会话跑的都算）。
 */
export function practisedByResult(round: 2 | 3 | 4 | 5, steps: readonly SessionStep[], archive: SessionArchive, archives: readonly SessionArchive[]): boolean {
  return archive.reports.some(report => {
    const run = factsOf(archive, report);
    if (!run?.saved || round === 3 && run.loaded === false || round === 4 && !run.heard || round === 5 && !run.continued) return false;
    const wired = sessionSteps(run.solution.agents[0]!.flow), missing = steps.filter(step => !wired[step]);
    if (!missing.length) return true;
    const proven = new Set(allFacts(archives).filter(item => item.fingerprint === run.fingerprint).flatMap(item => [...item.proven]));
    return missing.every(step => proven.has(step));
  });
}

/** 接线的样子：做事的几块怎么连、收什么。模型连接、系统提示这些不算。 */
const shape = (flow: FlowSpec) => JSON.stringify([flow.nodes.filter(node => !isDataOnlyKind(node.kind)).map(node => [node.id, node.kind, Object.entries(node.inputs).sort(([a], [b]) => a < b ? -1 : 1)]).sort(([a], [b]) => a! < b! ? -1 : 1), flow.edges.map(edge => `${edge.from} ${edge.exit} ${edge.to}`).sort()]);
const history = (flow: FlowSpec) => JSON.stringify(flow.nodes.filter(node => node.kind === 'messages.build').map(node => node.inputs.history ?? null));
/** 拿出来没接的不算在接线里。 */
const wiredFlow = (solution: SolutionSpec) => withoutSpares(solution, [...SESSION_CARDS, ...CONTEXT_CARDS, ...SYSTEM_CARDS]).agents[0]!.flow;
/** 现在这样接，以前正常跑完过的几次。 */
export function runsWiredLike(solution: SolutionSpec, archives: readonly SessionArchive[]): { archive: SessionArchive; report: RunReport }[] {
  const now = shape(wiredFlow(solution));
  return archives.flatMap(archive => archive.reports.flatMap(report => { const used = report.status === 'completed' ? configurationOf(archive, report) : null; return used && shape(used.solution.agents[0]!.flow) === now ? [{ archive, report }] : []; }));
}
/** 现在这样接，以前真的跑出过效果的几步。规则认不出的接法，靠它打勾。 */
export function provenSteps(solution: SolutionSpec, archives: readonly SessionArchive[]): ReadonlySet<SessionStep> {
  const flow = wiredFlow(solution), now = shape(flow), past = history(flow);
  return new Set(allFacts(archives).flatMap(run => { const used = run.solution.agents[0]!.flow, same = shape(used) === now; return [...run.proven].filter(step => step === 'load' ? history(used) === past : same); }));
}
