# n04 verification and repair notes

Environment: Windows 11 10.0.26200; Node 24.19.0; explicit pnpm 11.19.0; WebView2 Fixed Runtime 156.0.4314.58; SDK 1.0.4314.35. Native client sizes 1440×900 and 1366×768, 96 DPI / renderer DPR 1. 125% DPI and other Windows versions remain g01 coverage; they are not claimed here.

Formal host source is the n01 ZIP (SHA256 `56e0361339a7d34cb97cadae6f446882495eae0b08d8407ab17c65b9739993b3`). The harness extracts a private copy in `%TEMP%/n04-native-fixture-v2`, keeps the native executable, DLLs, Fixed Runtime and Node unchanged, and replaces only fixture server/web assets. It never edits n01's ZIP or the original workspace. A short extraction path avoids .NET Framework MAX_PATH limits. Fake model/runtime server code stays in `harness/` and is not imported by production canvas exports.

Native invocation (PowerShell, from the n04 worktree):

```powershell
$env:CANVAS_PYTHON='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
& $env:CANVAS_PYTHON tests/integration/n06/perf/isolated_desktop.py docs/work-products/first-four-canvas-experience/n04/isolation.json
```

The checked-in isolation config gives the exact Node/driver/ZIP paths and working directory; another checkout should generate those same fields with its own paths. The driver asserts native `hello.test`, uses an ephemeral `--test-cdp` port and random test profile, then connects Playwright over CDP to the shipped WebView2 target. It does not launch a substitute Chromium browser. `isolated_desktop.py` checks before and after that the dedicated desktop differs from input desktop. The host independently refuses testmode on input desktop. No SwitchDesktop, global SendInput, key reads or real gateway calls occur. The native window runs only on that isolated desktop; resize enumerates the exact owner PID/WinForms title/class and calls SetWindowPos with NOACTIVATE/NOZORDER/NOMOVE. Screenshots are host `test.capture` / WebView2 CapturePreview PNGs.

Evidence:

- `isolation.result.json`: process exit and unchanged Default input desktop.
- `native.log`: named checks and final awaited host flush/close result.
- `pointer-trajectory.json`: mouse coordinates/steps and read-only state snapshots after each user operation. No injected application JSON or store dispatch is used to implement the journey.
- `valid-port-snap.png`, `canvas-1440x900.png`, `canvas-1366x768.png`: actual native captures.
- `saved-before.json` / `saved-after.json`: graph, positions, curve, selection and viewport equality across reload.
- `actual-run-io.json`: actual n02 compiler + runtime execution against synthetic gateway, two model activations; second request receives first response. No external API calls or evaluation authority.
- `native-metadata.json`: test identity, runtime/native ready events, actual renderer client size/DPR.
- `edge-keyboard-debug.json`: read-only focus/selection proof for SVG edge→stable delete action, edge deletion and undo path. `delete-debug.json`: preserved graph/layout across node deletion/undo/redo.

The native journey checks shelf click, repeated LLMs, true HTML drag from shelf, arbitrary 2D movement, green valid-port snap within radius, mismatched type rejection, same-type connection, target reconnect replacing an occupied input atomically, source reconnect, empty cancellation, Escape cancellation even over a valid target, full bend drag through final release (within 3 screen pixels of the requested endpoint), keyboard port wiring, keyboard node movement/deletion and undo/redo, keyboard edge selection/deletion and undo, viewport/curve save and refresh, actual selected Run I/O, and semantic run lock with layout still editable. All pointer operations use Playwright mouse/dragTo/keyboard on the native CDP target; snapshots are observations only.

Repair history retained in this report rather than mislabeled as final failures:

1. Initial long extraction path hit .NET MAX_PATH; switched the private fixture copy to a short Temp path. Browser fixture compilation initially imported Node-only runtime; the actual runtime was moved to the explicit test server, while compiler/draft UI remains browser code.
2. A trajectory placed nodes over a source port and read coordinates before fit/layout settled. The driver now places non-overlapping nodes and waits for the observed UI layout before pointer/focus actions.
3. Selected custom-edge portal replacement could lose pointer capture after the first move and leave an undo gesture open. Canvas-owned capture listeners now follow every move through final pointer release; atomic edits close outstanding layout gestures. The native assertion checks full displacement, not just existence of a bend point.
4. Selected SVG replacement can lose keyboard focus. Keyboard edge selection explicitly focuses the persistent delete action. Node movement and toolbar deletion are separately exercised using real keyboard keys.
5. Default model config now requests 512 tokens, within the fixture's published output limit; the host may supply actual common config via createConfig. No compiler or runtime limit was weakened.

No model escalation was used. All substantive failures were ordinary implementation/harness fixes; no unresolved pointer/save/reconnect race is claimed as passed.

## Final checks

- `pnpm dlx pnpm@11.19.0 exec vitest run apps/web/src/editor/sharedcanvas apps/web/src/editor/loop apps/web/src/editor/session`: **6 files / 21 tests passed**, exit 0. Includes 7 new state/controlled-component/persistence/adapter tests and 14 existing loop/session editor tests. See `editor-tests.log`.
- `pnpm dlx pnpm@11.19.0 exec tsc --noEmit`: exit 0, `typecheck.log`.
- `pnpm dlx pnpm@11.19.0 exec eslint apps/web/src/editor/sharedcanvas`: exit 0, `eslint.log`.
- `git diff --cached --check`: exit 0.
- Formal WebView2: **17/17 named journey steps**, native resize to second size and awaited close all passed; final isolated process exit 0 in **15.875 seconds**. Input desktop remained Default before/after.

The old loop/session files were not edited. The new L4→existing course importer incompatibilities are explicitly listed in `api-and-adapters.md` for n07. No full `pnpm check`, production workspace integration, real model/course webpage, final ZIP repackage, or 125% DPI claim is made by n04. No true key was read. Real budget consumed: **0 model / 0 webpage**. The two synthetic model activations in `actual-run-io.json` are explicitly test-origin runtime evidence.

## Native focus follow-up after n06 integration

See [diagnosis and reproduction](focus-followup/diagnosis.md). Controlled-node measurement loss was reproduced through a real evidence poll: the focused edge was unmounted while the document retained focus. Keeping measurements only in canvas-local state fixes that red-capable native regression, prevents node hidden mutations, and preserves exact +10 keyboard movement, graph identity, saved/reloaded layout, and edge keyboard delete/undo. Final isolated native exit 0 (14.828 seconds); sharedcanvas 2 files / 7 tests, typecheck, affected ESLint passed. Original full n06 failure evidence is retained; the narrow repair does not claim a full teaching rerun. No escalation or real external calls were consumed.
