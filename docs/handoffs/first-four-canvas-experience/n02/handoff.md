# n02 handoff — complete

- Branch: `codex/first-four-canvas-n02`
- Fixed base: `47728ddf6e7e5330c580a91e4e1a1fad3f02dadd`
- Implementation/evidence result commit: `b94ff8afb4277c33417df6896c3744a4cf2d99a9`
- This handoff is the next documentation commit on the same branch; integrate both commits in order (or the full base→branch diff).
- Approved plan digest: `d8b669bd9f6e44d558583a07cd9f291e0ff88fc713b613e77e5f3cfdbb6ad1ee`
- Scope: contracts, capabilities, authoring, runtime and tests only. No React/native UI, server/application, levels, root package/lock, original workspace, merge, push or publish changes. No execution state/events files changed.
- Real calls: **0 model / 0 webpage**. Fixtures only, explicit test origin. No credential reads. No model escalation.

## Delivered behavior

Canvas 2.0.0 is a separate strict DTO namespace with freely repeated components, named typed ports, atomic single-input reconnect and separate editor metadata. `compileCanvasForExecution` uses actual graph dependencies/explicit control paths and trusted capability/binding/tool checks, without starter equality/field whitelist. Two identical-config LLMs really run in series; swapping the wire changes requests. Messages consume only connected system/history/current, in role/order. Actual output must be connected.

Tool Use consumes one structured original response/request envelope, including callId/tool_call_id/name/arguments. Runtime rejects fabricated responses, changed requests, duplicate batches and unrelated history return. Visible loop-history projects only init/current/update state plumbing; learner must connect the predicate, Tool Use, history return, repeat and no-tool finish. Actual loop/back-edge traversals and every input's activation origin are retained in complete evidence, independently of the bounded display journal. The old code projection's duplicate-kind/config ambiguity is fixed with runtime nodeId selection.

Method hashing separates task input and editor state from semantic graph/binding/config/dependency/limits. Strict persistent schemas cover method/case/run receipt/accepted case/completion/draft; completion schema rejects mixed identities/duplicate cases, while trusted catalog N/N remains n03's responsibility. Legacy Solution/Program/EvaluationRule and L5 5/4/session/tool.loop semantics are preserved.

## API, ports, examples and evidence

Read [api-and-projection.md](../../../work-products/first-four-canvas-experience/n02/api-and-projection.md) for the complete versioned port table, config schemas, public APIs, SourceMap and projection rules, tool identity and persistence boundaries. Read [verification.md](../../../work-products/first-four-canvas-experience/n02/verification.md) for exact commands, outcomes and witness index.

- New schemas: `packages/contracts/src/canvas.ts` (exported from contracts).
- Visible components/helpers: `packages/capabilities/src/teaching.ts` (exported from capabilities). Use `teachingComponentsForLevel(level)` to create trusted unlock refs, including teaching-only `history.loop` and `output`.
- Compiler/hash APIs: `packages/authoring/src/canvas.ts` (exported from authoring).
- Complete evidence: `MemoryRuntimeService.getExecutionEvidence(runId)` / optional legacy-compatible RuntimeService method.
- Minimal DAG graph and actual I/O: [execution-1.json](../../../work-products/first-four-canvas-experience/n02/witnesses/execution-1.json), rewired counterexample [execution-2.json](../../../work-products/first-four-canvas-experience/n02/witnesses/execution-2.json).
- Explicit loop graph/SourceMap and actual two-back-edge execution: [execution-7.json](../../../work-products/first-four-canvas-experience/n02/witnesses/execution-7.json); generated projection equivalent: execution-8.json.
- Source forgery rejected before tool dispatch: [rejected-forgery.json](../../../work-products/first-four-canvas-experience/n02/witnesses/rejected-forgery.json). Wrong return-history wiring: execution-10.json. Actual runaway loop stopped at model budget: execution-9.json.
- Method samples: [method-hashes.json](../../../work-products/first-four-canvas-experience/n02/witnesses/method-hashes.json). Original/restored `sha256:f969b312e83d1e905ae88d1e573a243914e196ea54eaa51fbe2e34b41dbeb011`; model/topology/tool schema/purpose changes produce different hashes; preset changes alter inputDigest only.

## Verification result

**PASS: 18 test files / 178 tests**, including 10 new real-interpreter/fake-gateway behavior tests and existing projection/loop/session/continuation coverage. Changed-file ESLint, project `tsc --noEmit` and `git diff --check` passed. Node 24.19.0 and explicit `pnpm dlx pnpm@11.19.0` used. No final `pnpm check`, build, real integration, frontend or desktop verification claimed; these remain with their assigned owners/g01.

## Downstream adaptation notes

1. n03 supplies `FixedInput.task.currentInput` and `task.history`; do not silently map unconnected legacy fields into model requests. Populate model v2 config with `tools:[]`; actual declarations come through a visible tools.define edge. Use exploration limits for Run execution; formal one-model constraints and exact case mechanisms are evaluated afterward.
2. n04 edits `CanvasGraph` and `CanvasEditorState` separately. Ports may share a name between input/output (`text`, `messages`); resolve direction explicitly. Save incomplete drafts with schemas; call the compiler only as the run gate. Control mode requires explicit entry and connected exits; ordinary control target is enter, loop reentry is repeat. IDs must not contain slash (reserved projection namespace).
3. n03 must persist complete graph/input/method/CanvasSourceMap/execution evidence/call records atomically before completed acknowledgement and sign/authenticate receipt under the new trusted workspace scope. These DTOs and an evidence digest alone confer no trust. A legacy runtime missing getExecutionEvidence must fail closed for v2 acceptance. Runtime remains memory-backed; durable storage is not implemented by n02.
4. Join actual activation/source/control evidence to SourceMap. Presence of a component is never execution proof. A real loop includes the actually traversed learner repeat edge and projected internal back edge; an unfolded chain has no back-edge traversal. Tool result provenance must include successful actual tool transport evidence, not just model-authored URL/body text. Completed output is the executed output component's selected value; failed-run partial I/O must be labeled partial.
5. `createMethodRevision` receives actual compiled dependency snapshots and trusted sharedConfig/limits; server recomputes it. MethodRevision canonicalSolution is the visible graph, not the projected Solution. Catalog owns exact task IDs/count (2/3/2/2). Existing L5 scoring remains 5/4. For L4→L5, use the verified projected SolutionSpec through the existing session inheritance seam; retain visible graph/editor snapshot separately. Fresh-data UI smoke belongs to n07.

No unresolved n02 blocker remains. Integration, server authenticity/persistence, deterministic mechanism evaluators, UI and final real validation remain explicitly downstream work.

## Follow-up: Canvas history input accounting repair

This additive follow-up starts at `42221f57e1e00168f3661dace0c363064fb5c072`; all original delivery/history above is retained. n03 found that complete 45k tool history stored at `FixedInput.task.history` incorrectly triggered runtime INPUT_LIMIT before round-two continuation. L2 accumulated history and source-run metadata shared that failure.

The minimal runtime change recognizes the validated Canvas v2 executable primitive/input contract and measures only `task.currentInput` as new user input. No client marker grants this behavior. Strict canonical input sources and a known v2 primitive set are required; legacy/mixed/custom-path Programs retain old recursive accounting. History-only exploratory wiring remains runnable. Current input above 2,000 code points still fails before activation; role limits, complete wire context, provenance and all existing limits remain unchanged.

Added real-interpreter/fake-model regression tests prove complete 45k tool history reaches the actual model request unchanged, accumulated L2 history works, history-only exploration works, 2,001 code points make zero calls, wire context above 197,632 fails without truncation, historical user-message limits remain, and legacy/mixed/redirected/extra-input paths cannot bypass their old accounting.

Evidence: [runtime-input-repair/verification.md](../../../work-products/first-four-canvas-experience/n02/runtime-input-repair/verification.md), pre-fix `red.txt` (4 failed / 5 passed), post-fix `green.txt` (10 passed), final `targeted-tests.txt` (**7 files / 104 tests passed**), `lint.txt`, `typecheck.txt`, `diff-check.txt`. Changed-file ESLint, project typecheck and whitespace checks passed. No repeated full 178-test run, frontend/server work, real calls, credentials, escalation, merge/push/publish, or Manager state/events writes. Real calls remain **0 model / 0 webpage**. Manager should integrate this repair commit and deliver it to n03 for its separately owned 45k persisted continuation/three-page service fixture.
