# n05 handoff · Session kernel editor

Owner complete; awaiting Manager acceptance. Plan v1.1.0. Initial baseline 36363ce288bf9ef0a9a8a87e1327f2c62a8786ae, final input baseline 6917cb2c61d3e64e8215bd3dc6fa598b4e8170cc. Worktree level05-n05, branch codex/level-05-session-control-n05. Implementation/evidence commit: 98139c66b8e749f928bc4d7951ef331dfe7b18ce. This handoff update and whitespace cleanup are included in the final HEAD reported to Manager.

Only added apps/web/src/editor/session and n05 handoff/work-products. No old LoopEditor, store, WorkspaceApp, levels, shared CSS, dependencies or plan state changes. No model/network requests, credentials, delegation, worktree management, merge, push or publishing.

## Exported API and n06 integration

Import SessionKernelEditor, SessionKernelEditorProps, SessionEditorLocation, SessionEditorCommand and applySessionEditorCommand from apps/web/src/editor/session/index.ts.

1. Pass the actual inherited/current solution (DraftSolution accepts SolutionSpec), actual registry definitions and the curriculum's per-round scope. Scope retains LoopScope visibleNodeIds, explicit editablePorts, optional visiblePorts/pendingPorts/references/predicates/labels; no ports are auto-enabled by round. The harness's scopeFor is TEST ONLY and must not become curriculum authority.
2. onCommand receives `{type:'session.edit', base, operations}`. In the controller, applySessionEditorCommand(currentSolution, `{...scope, definitions}`, command, globalReadOnly) then persist through the existing draft flow. It rejects stale commands and locks acquired after interaction. There is no internal solution copy or graph repair. Changes are only input refs, control exits and explicitly supplied predicate options. System/model/tool/config edits belong to existing shared panels and controller commands.
3. Pass readOnly/global active state from n03's workspace lock, including other Session/legacy runs, stop confirmation and continuing phase. `active` and `readOnly` both disable all graph edits. renderSettings receives the effective readOnly, and its native controls are also wrapped in a disabled fieldset; custom keyboard handlers still must honor readOnly in the shared panel/controller. The command reducer is the final edit gate.
4. Pass projection only from authoring compilation of this exact solution; omit when invalid. Diagnostics remain visible and locate the actual node/port context even without code. SourceMap-backed selection opens code and focuses the actual line. Pass controlled location/onLocate and editorState/onEditorStateChange for navigation from Session detail and return context. Persist the presentation state separately from solution. A supplied location focuses the matching graph node on return; user node navigation additionally opens projected code.
5. expandComposite must call the actual registry registration's expand(node.config). The editor renders that returned flow read-only; it does not import fixtures or manufacture a reference graph. Expansion errors are displayed. Supply the actual passed session.control snapshot for rewards.
6. observation takes selected runId, ordered RunEvents, CallRecords and optional SessionRunState. The view filters different run IDs, renders supplied activation/checkpoint/consumption/call facts, and clears completed activations. Supply a recovered authoritative event list rather than a gapped partial list if active-node highlighting is needed. No animation or graph topology predicts execution; checkpoint text includes actual run state, diagnostics show actual save failures. `observation` is inspection only; it does not acquire locks or confirm persistence.

No shared renderer edits are required: LoopEditor and its existing adapter are reused directly. n06 owns the production route, n04 curriculum scope assembly, selection persistence, current-run event recovery and cross-entry panel locks. This node does not define its own Session capability or runtime semantics.

## Independent harness and evidence

```powershell
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5195
# http://127.0.0.1:5195/src/editor/session/harness/
node node_modules/vitest/vitest.mjs run apps/web/src/editor/session
node node_modules/@playwright/test/cli.js test --config apps/web/src/editor/session/e2e/playwright.config.ts
```

Harness imports the n01 actual capability registry, authoring compile and TEST ONLY Session fixtures. It is independent of n04 and requires no backend, credentials or model. The E2E config starts/stops its own isolated headless Edge server; the port must remain unused by other suites.

Passed: 5 Vitest tests; 5 Playwright tests; repository tsc; scoped ESLint; dependency boundary; production build (existing size warning). [Verification](../../../work-products/level-05-session-control/n05/verification.md) records exact commands and R02/R16 evidence. Eight PNGs in that directory were saved and actually visually inspected at 1440/420/390, including keyboard focus, code source-map navigation and read-only actual component expansion.

Limitations: fixture evidence establishes editor interaction, not live fifth-level curriculum acceptance or actual model outcomes. No n04/n03/n02 production integration is claimed. Compilation remains the authority for executable dataflow; local connection type checks alone do not guarantee a legal Run.
