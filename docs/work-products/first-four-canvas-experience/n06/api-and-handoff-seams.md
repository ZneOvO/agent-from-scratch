# n06 shared workbench and n07 seams

`apps/web/src/workspace/CanvasWorkbench.tsx` owns first-four graph/layout, current teaching/case input, compile/latest-run identity, run/cancel/evaluate, public task selector, server progress, actual evidence, result dialog, connection controller and current-draft persistence. `WorkspaceApp` no longer calls legacy `openDraft`/starter initialization for the first four levels. Its existing hidden `SessionWorkspace`, session recovery and active-session lock remain mounted as before. The old first-three implementation is retained as `LegacyLevelWorkspace` but has no first-four route or visible source-code entry.

## n07 plugin

Pass `plugin: CanvasTeachingPlugin` for `levelId='build-loop'`:

```ts
interface CanvasTeachingPlugin {
  initialInput: string;
  target(context: CanvasTeachingContext): CanvasTarget;
  hint(context: CanvasTeachingContext): string;
  render(context: CanvasTeachingContext): ReactNode;
  canRun?(context: CanvasTeachingContext): string | undefined;
}
```

Context supplies `draft`, selected `run`, same-run `evidence`, `locked`, and `update(Partial<CanvasLearningDraft>)`. `draft.teachingState` is a persisted non-sensitive JsonObject for L4 sourceRunId and UI step state. `round`, `currentInput`, `history` and `caseId` are already persisted. Derive round-2 target from the verified round-1 Run; n03 remains the authority for accepted source history. Only plugin-owned teaching state/inputs should change between rounds; do not replace/rewire the graph. The L4 run button remains disabled until the plugin is supplied. L4 cases, scoring, copying, snapshots and result UI use the same shared implementation. No loop teaching or L5 import adaptation is implemented by n06. When supplying L4, change the shared “教学完成 · 开始公开验收题” condition to `catalog.teaching.readyForCases` or the final round: the current first-three condition (`finishedRound && (number !== 2 || round === 4)`) would otherwise show it after L4 round 1. The task selector already uses readyForCases and the backend remains authoritative.

`CanvasWorkspaceStore` uses `agent-learning-workbench-v2` IndexedDB. Each workspace/level key stores one full graph+layout+non-sensitive connection/teaching snapshot in a serialized transaction. The parent immediately accepts both controlled graph and layout, then persists. Native `registerFlush` waits a stable queue and all unresolved per-key failures. A later successful B write cannot mask an A failure; only a complete successful A snapshot clears its error. `documentKey` changes on level/explicit clear/restore, not each save/run. `seenCompletion` is only an acknowledgement that the authoritative first-completion dialog has been displayed; it cannot grant scores.

New levels copy previous server `lastPassed.method.canonicalSolution` and `editorState` once, then keep independent records. History/current inputs are independent. Tool UI metadata is recovered from the inherited verified declaration. `connectionHistory` stores only explicit non-sensitive metadata so last-passed restore/first inheritance can preserve an imported native id/provider independently of its graph bindingId. The controller is reused only for the same session and bindingId; changed session disposes/recreates it, changed metadata explicitly configures and invalidates the binding. No key/reference/controller state is serialized.

## L5 and native flush

WorkspaceApp owns the only `createDesktopBridge()` instance. It awaits the canvas store and every function in optional `WorkspaceServices.desktopFlushers: Set<() => Promise<void>>`. n07 should register the L5 queue barrier, including rejection if its current save failed, when adapting its existing session draft UI. Do not create another native bridge. The L5 preflight still uses its existing API and original credentials state; n07 must synchronize current bindings with GET session as documented by n05.

For new L4→L5 use n03 `GET /canvas/levels/build-loop/last-passed` and its verified `execution.solution/program/sourceMap`, then n04 preservation adapter. n07 still must adapt `session-control.ts` to branch.tools/toolRequests/history.read/init-update and preserve 5/4. Canvas v2 graph must not be fed to the old Solution importer directly. The task navigation for the first four uses `tasks.available`, including isolated fixture unlocks; legacy IndexedWorkspace scores cannot authorize them. Final L5 availability wiring remains n07's seam.

## Run identity and UI

`canvas-api.ts` is same-origin/cookie only and uses type-only n03 DTOs. It normalizes latest-run's `result.input` to compile's `inputIdentity`. The canvas cancel route deliberately does **not** use old HttpApiClient cancellation because that transport adds a legacy workspace header; the controlled desktop identity correctly rejects it. Acknowledged run IDs remain locked while evidence retrieval reconnects; model/tool calls are never repeated by evaluation or polling. Late latest-run reads are invalidated by semantic/input edits and explicit run/evaluate actions.

Run and evaluate are distinct. Evaluation checks current server compile identity, durable eligibility and this Run's input; only evidence is evaluated. Current task output is cleared on target/input changes. Layout does not clear scores. Historical completion is separately loaded from server last-passed even for an empty/invalid current graph. Fixture history/result cards explicitly say fixture and never claim `levelCompleted=true`.

The compact workspace keeps its drawing surface within the native viewport. Controls/long readers expand over the surface and close on canvas pointer/focus interaction. Actual output and complete model/tool I/O remain expandable; selected nodes use n04 SourceMap/evidence observations. The result dialog is native HTML dialog with Escape/return focus. The only n04-file change is the Manager-authorized stable `aria-label='系统提示'` on the inspector textarea.

Manager integrated the n04 measurement/focus repair as `1638861e60d30936dddf800af8e37878dac1e14d`. Measurements stay local to React Flow; they do not enter CanvasDocument, method identity or persisted draft. Preserve this fix when adapting L4; the final n06 native visual replay uses it.
