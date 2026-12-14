# Native focus follow-up

This is a narrow follow-up to accepted n04 HEAD `ef67ec6f7d85d610d5187d85a6eb498348634082`, on the original fixed base `359576e3e1ace1e6aa66b497d24ae291615a806f`. The replacement Owner used the same GPT-6-astra/high tier. No escalation was consumed.

## Finding and repair

`TeachingCanvas` rebuilt controlled React Flow nodes on every parent render, omitted their `measured` dimensions, and ignored dimension changes. In installed React Flow 12.10.2 / system 0.0.76, `adoptUserNodes` consequently resets measurements/handle bounds. The node wrapper becomes `visibility:hidden` until remeasurement, and edges without handle bounds are removed. This happens during ordinary host save and 500 ms Run evidence polling.

The native regression focuses an edge, waits for one actual `/runs/:id/evidence` response and two animation frames, then checks the original DOM identity and focus. Before repair the original edge is disconnected, the active element is BODY, and `document.hasFocus()` is still true. The assertion fails. See `edge-poll-red.log` and `edge-poll-red.result.json` (exit 1, 18.093 seconds). No focus retry or timeout sleep is used to conceal the failure.

`node-hidden-evidence.log` independently captures the node's visible→hidden→visible mutation on a real poll. Its focus happened to survive that short probe. The downstream n06 `native-node-focus-failure.log` remains the evidence for its earlier full-journey inactive-node failure; this follow-up does not claim to have reproduced that exact eight-node history. The downstream `native-edge-key-target-evidence.log` showed Enter targeting BODY before selection, not deletion of an already-selected wrong edge. Those original observations must remain in n06's record.

The repair retains dimension events in a canvas-local ref map and returns them as the controlled nodes' `measured` property. Dimensions do not emit `onChange`, enter CanvasGraph/CanvasEditorState, alter MethodHash, or get saved. Changing `documentKey` remounts the existing provider boundary and clears the map. React Flow still measures actual resized nodes and ports normally. The existing keyboard edge-selection transfer to the delete action is retained.

No host `closeReaders` or native-window focus change was needed. The n06 minimum-height override was present in both the red and green runs; their CSS asset was the identical `index-BwGj70BY.css`. It therefore does not explain the differential. This patch does not replace n06's independent system-prompt aria-label change.

## Verification

Final `native.log`, `native-verification.json`, and `isolation.result.json`: exit 0, 14.828 seconds, using the actual revised WinForms/WebView2 executable (SHA256 `cba8fd62069fd295410611a05418c31584d158099c1620afc2ea4aff902d079a`), 1440×900 / 96 DPI. The test runs under `isolated_desktop.py`; input desktop remained Default, no SwitchDesktop/SendInput/foreground activation. Fixed port 3210 was released and checked without a listener afterward.

The narrow regression manually adds/wires three L1 nodes, starts a held fixture Run, and checks:

- Focused edge retains its original DOM identity and focus across an actual poll.
- A genuine mouse drag moves the output node while semantic controls remain locked.
- One node focus survives the next actual poll without hidden/style mutations; a real ArrowRight targets that wrapper and moves it by exactly 10 graph units.
- Saved graph is unchanged, saved coordinates change by exactly +10/+0, no `measured` property enters the saved draft, and reload restores the moved position.
- After cancellation, edge Enter selects only the edge and focuses the persistent delete button; real Delete removes it and undo restores the original graph.

An intermediate persistence assertion compared the full-precision saved coordinates with CSS's rounded transform string and failed for precision alone. It was corrected to compare saved coordinates before/after the keyboard move exactly. The final regression still separately checks the rendered transform. That harness correction is not a product fix.

`checks.json`: affected sharedcanvas tests **2 files / 7 tests passed**, TypeScript no-emit passed, sharedcanvas ESLint passed. No full check, full three-level teaching rerun, new ZIP, 125% DPI or real gateway claim. External model/page/DNS calls: **0/0/0**. One held synthetic model dispatch is cancelled in the fixture.

## Reproduce

From the n04 worktree (the same fixture can run from an integrated checkout once n06 exists there):

```powershell
$env:N06_SOURCE_ROOT='C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/first-four-canvas-n06'
$env:CANVAS_REPAIR='1'
$env:CANVAS_PYTHON='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
& $env:CANVAS_PYTHON tests/integration/n06/perf/isolated_desktop.py docs/work-products/first-four-canvas-experience/n04/focus-followup/isolation.json
```

The harness reads the n06 workbench/server only. It builds an owned bundle under this worktree's ignored `release/`, aliasing only `./TeachingCanvas` to the n04 repaired component. Runtime/dependency hard links are read-only; executable and all fixture dist files are private copies. With CANVAS_REPAIR unset it instead copies the source checkout's existing dist/web; the recorded red used n06's then-unrepaired build. Future integrated builds require an explicit pre-repair bundle to reproduce that red. `focus-result.png` is a native WebView2 capture.

The harness was adapted from n06's native driver, reduced to this regression. The retained focus/mutation probes are regression observations, not product instrumentation or store mutations. No source workspace, n06 file, Manager state, shared Runtime, or dependency file was edited. Manager owns integration; downstream full-workbench verification remains separate.
