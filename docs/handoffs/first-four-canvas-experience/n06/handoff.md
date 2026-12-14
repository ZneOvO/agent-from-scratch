# n06 handoff — complete

## g01-directed output limit repair

Repair base `b3f603b78a1ecb5d9599187f14c79b037582dc43` includes n07 and n03 fixes; the original n06 base below remains unchanged. Replacement Owner: Astra high, no escalation or child delegation.

The workbench now obtains output limits from the same published level manifest used by `CanvasService.compile`: L1 512, L2 1024, L3 512, L4 2048. This drives common input max and newly added LLM defaults. Inherited/persisted values remain unchanged; every invalid LLM is listed near the field, and Run's visible reason directs the learner to common settings. Mixed values are clearly represented; only explicit learner edits update graph configuration and clear the gate. No backend, DTO, scoring, projection, inheritance, n07 plugin or compact-view changes.

[Repair evidence](../../../work-products/first-four-canvas-experience/n06/output-limit-repair/verification.md): red reproduction followed by 4 affected files / 12 passing tests, typecheck, targeted ESLint and Vite build. Zero real model/webpage calls, no listener/port 3210 use, no credentials/task-ledger access. g01 retains final native/ZIP acceptance ownership. Integrate only this repair commit onto the current full candidate; do not replay earlier n06 history.

- Implementation / initial evidence: `f5964ca7c94c7b553faa412e82f7ddcad8e3b79c`.
- Manager-supplied n04 focus repair: `1638861e60d30936dddf800af8e37878dac1e14d` (source `b236f9a`, Manager candidate `39823c3`). It is already in this branch; do not duplicate it when integrating n06 into the candidate.
- Final visual evidence and this handoff follow in a separate commit. Integrate the n06 implementation plus final follow-up; preserve the Manager's already-integrated focus repair.
- Branch `codex/first-four-canvas-n06`; fixed original base `ee41a85aacde23d37c73e8fdbd150150138b0f4f`.
- Approved manifest digest `d8b669bd9f6e44d558583a07cd9f291e0ff88fc713b613e77e5f3cfdbb6ad1ee`.
- Actual Owner model: gpt-6-astra high. No escalation, no child delegation, no long-task-manager use, no push/publication/master or original-workspace writes.

## Delivered

WorkspaceApp routes the first four levels through one controlled canvas workbench and a separate IndexedDB namespace. L1 has no initial nodes; L2/L3 first copy prior server last-passed graph and layout once, then remain independent. All new components are added by the learner. The old source view is no longer routed for the first four; internal SourceMap remains available for real node I/O.

L1 has one executable teaching round plus two public cases; L2 has four real rounds with explicit system/history/current and manual append of actual messages, then three cases with labeled read-only preset histories. L3 retains tool purpose, string type, required flag, parameter description, confirmation and toolCalls setup, then one executable teaching round and two cases. Requirements are public. Run, cancel and evaluate are separate; legal two-LLM exploration really runs and only evaluation explains its mechanism failure. Durable Run identity and complete actual evidence determine evaluation availability. Input/method edits require rerun, task changes clear another task's output, layout preserves scores, and active runs lock semantics/configuration/task switching while allowing layout and cancel.

The UI separates current task, method N/N and historical completion. Only first full completion opens the central result card; partial cases update counts. Fixture status is explicit and server availability controls navigation. Full output/model/tool I/O is expandable; diagnostics expose node/field paths and node location. The compact workbench uses scrollable/expandable readers while the canvas and zoom controls fit both tested native sizes. Dialog Escape returns focus; status is announced through aria-live.

Canvas autosave immediately accepts graph+layout, serializes full snapshots and awaits a stable transaction barrier at native close. Per-key failures survive another key's success. Clearing keeps bindings/unlocks/history completion; restore uses verified last-passed graph and layout. Imported non-sensitive connection id/provider is preserved independently of graph bindingId. A new backend session disposes/recreates its controller; latest-run input normalization allows zero-call evaluation after actual service/window restart.

The n06-authored change to the n04 file is only the Manager-authorized `aria-label="系统提示"`. The later measured-dimension focus fix was authored by n04 and supplied by Manager, not independently patched by n06.

## Validation and evidence

[Verification record](../../../work-products/first-four-canvas-experience/n06/verification.md) gives commands, failure repairs and evidence boundaries. n06 relevant tests: 3 files / 5 passed; typecheck and targeted ESLint pass; Vite production build passes with the existing large-chunk warning. The explicit browser E2E passes a full real-UI teaching + 7-case journey, including two-model exploration, partial progress, independent inheritance, clear/restore and cancellation. Root missing tests/e2e was not used; no full pnpm check was run.

Actual isolated WinForms/WebView2 full trajectory: 16 non-cancelled Run/evaluation pairs plus one cancelled Run. Evaluations add zero calls. The native backend genuinely restarts before an ungraded L1 Run is evaluated; model/tool counts remain 0/0 in the new process during evaluation. A later upstream completion does not rewrite L2. All external model/page/DNS counts are 0. Only dispatch is fixture; compiler, runtime, storage, scoring and UI are real. Evidence is in native-verification.json, browser-journey.json, native.log and the 01–08 native captures.

The focused n04 red→green regression validates the measured-dimension repair, including persistent edge focus across polling, exact +10 graph-unit keyboard movement and reload, plus edge Delete/undo. Original n06 focus failures remain in the evidence directory. The final integrated n06 visual-only run reuses the completed private profile, performs no model/tool dispatch, checks both real client-area sizes, waits for 2/2, and closes/relaunches with eight nodes and 2/2 restored. It passes in 15.422s with input desktop Default unchanged. [Native visual metadata](../../../work-products/first-four-canvas-experience/n06/native-visual-verification.json), [isolation result](../../../work-products/first-four-canvas-experience/n06/isolation-visual.result.json), [1440×900](../../../work-products/first-four-canvas-experience/n06/workbench-1440x900.png), [1366×768](../../../work-products/first-four-canvas-experience/n06/workbench-1366x768.png). These are native CapturePreview, not browser screenshots. Actual DPI is 96 / dpr1; 125% is not claimed.

The repaired launcher SHA-256 is `cba8fd62069fd295410611a05418c31584d158099c1620afc2ea4aff902d079a`; fixed runtime 156.0.4314.58 and SDK 1.0.4314.35. Immutable n01 runtime/dependencies were hard-linked into owned fixture bundles. This is not a final release ZIP. Secret/artifact scan found no dummy key plaintext, Authorization, API key or credential reference.

## n07 exact next steps

Read [API and handoff seams](../../../work-products/first-four-canvas-experience/n06/api-and-handoff-seams.md).

1. Supply `CanvasTeachingPlugin` for build-loop with initialInput, target, hint, render and optional canRun. Context provides persisted draft/teachingState, same-run evidence, run, locked and update. Own L4's three teaching rounds, verified sourceRunId/history transitions and dynamic hints without replacing/rewiring the graph. The shared task/progress/evidence/result machinery remains authoritative.
2. Gate the common teaching-complete button by `catalog.teaching.readyForCases` or the final L4 round. The existing first-three condition would show it after L4 round 1; the selector already has the correct server gate. L4 Run remains disabled until its plugin is supplied.
3. Adapt new L4 last-passed compiled execution/projection into L5 (`branch.tools`, toolRequests, history.read/init/update), retain 5/4, and wire L5 availability. Do not feed Canvas v2 directly to the old importer. Use server last-passed execution solution/program/sourceMap and n04 preservation adapter.
4. Register the L5 actual draft/debounce/transaction barrier in `WorkspaceServices.desktopFlushers`; the parent already owns the single bridge and awaits that set plus the canvas store. Reject unresolved L5 save errors; never acknowledge an empty flush. Keep hidden L5 session lifecycle/active lock.
5. Refresh existing model bindings with GET session for L5, using the actual inherited bindingId and exact selected native connection metadata. Do not make another bridge or silently rewrite independent drafts.

## Remaining gates

No unresolved n06 implementation blocker remains. n07 integration above and g01 full checks, final ZIP/license/secret review, 125% display validation and the only real model/webpage course calls remain. Fixture completion does not grant production course credit or prove a remote key/model works. No real key or global request ledger was touched.
