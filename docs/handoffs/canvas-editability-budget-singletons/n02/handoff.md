# n02 — readable components and 80–150% editing

Sole writer: n02, branch `codex/canvas-editability-n02`, worktree `D:/CodexWorktrees/canvas-editability-budget-singletons/n02`. Starting integrated commit `d5c6055e7f8c8837a00fb965027cfcba3ead528e` contains n01. Source, tests and this handoff are delivered in one node commit; the exact SHA is supplied by the Owner's post-commit handoff message. Plan files and frozen legacy assets are unchanged. No merge/push/publish, packaging or full `pnpm check` was performed.

## Interfaces for n03

`editor/sharedcanvas/viewport.ts` is the single presentation policy: `CANVAS_ZOOM` min 0.8/max 1.5, `CANVAS_FIT_OPTIONS`, `editableZoom`, `editableViewport`, and `canvasPointFromScreen`. The main index exports these helpers. `MIN_EDIT_ZOOM` was removed; there is no longer a lower-zoom overview mode. A node `CanvasLocation` uses the same bounded fit options. Native Controls fit, toolbar fit, controlled updates, old saved view, undo/redo and gesture conversion share this boundary. The historical schema remains wide so old documents still parse. Initial presentation preserves the surface client-size center; an explicit screen anchor is available to future callers.

All allowed zooms expose ports, manual points and both reconnect endpoints subject to the original locks. Double-click config/line editing no longer also zooms. The rendered viewport and immediate coordinate conversion use one effective transform, including before XYFlow's next update. Ordinary runtime still allows layout, while teaching/migration suspension pauses the whole editor.

`nodeGeometry` owns width 280, 42px row spacing, reserved title/caption/port/status areas and all routing anchors. `NODE_WIDTH` replaces the old exported zoom threshold. At 80% the screen fonts are 16/14.4/12px (title/port/auxiliary); base sizes are 20/18/15px. Compact preference only changes padding. New placement and explicit arrangement use the same dimensions. A nearest-obstacle stub bound keeps existing narrow corridors routable. Original node positions and manual points are never rewritten on open; dense old layouts show an explicit warning and can be moved or explicitly arranged with undo. No path points are discarded to avoid conflicts.

L5 changes typography only within its existing grid editor (title 18, primary 14, auxiliary 12); responsive measured wiring, readonly expansion and round permissions remain. It has no new zoom. For short clients, the tutorial entry and budget notice use less surrounding space and Canvas/selected-edge commands use horizontal scrolling. This fixes the actual minimum-window surface collapse without hiding task cards or reducing fonts.

## n01 metadata integration

`outputBudgetMigration` remains an outer working-draft field, outside CanvasDocument, graph, history, solution and identity hashes. View normalization calls the parent's existing nonsemantic change transaction; it does not capture or restore an old whole draft. The built UI demonstrates normalization alongside migration, view/arrangement/undo retaining the inverse patch, later display-name edits surviving budget undo, reopen without repeat migration, and explicit passed-version restore retaining the original policy and current choice marker. Continue to merge from current draft state and use normal update/save/persist; do not add migration metadata to the document or overwrite it from an old view snapshot.

## Acceptance evidence

Small root: `docs/work-products/canvas-editability-budget-singletons/n02/`. See `verification.md`, `commands.json`, `failure-ledger.md`, `browser-summary.json`, `tutorial-audit.json`, `source-and-dist.json`, `large-artifact-index.json`.

Large root: `D:/CodexTaskData/canvas-editability-budget-singletons/n02`.

- V04: `browser-01` — 44 real font/geometry groups, all eleven component screenshots, runtime/layer/compact/long-name cases. Owner inspected all eleven 80% pictures; Manager also reviewed the largest/longest samples.
- V05: `browser-07` — 20 complete pointer/keyboard journeys at 80/100/125/150. `views-05` — 18 old-view, every-entry zoom, resize, dense-old-layout, permission and outside-pan journeys. Real preview/drop and screen snap assertions remain strict. Existing routing/arrow/manual-point tests remain intact.
- V06: `session-01` — legacy, actual compiled Canvas import and readonly expansion at three sizes, all fonts and actual SVG/port endpoint measurements, true click wiring and locks. `session-fixture/source.json` contains compilation/import provenance and zero calls.
- Built workbench: `workbench-04/evidence.json` — 46 records at 1440×900, 1366×768, 1008×661, four levels at both bounds, actual configuration, n01 metadata crossings, L5 and minimum-window pointer connection/delete/undo. Final UI comes from build-05. `workbench-05-session/evidence.json` supplements the L5 minimum screenshot with the node heading in view and a constant task card.

Representative final minimum-window files: `workbench-04/minimum-0.8-upgraded-budget-selected-edge.png`, `minimum-1.5-upgraded-budget-selected-edge.png`, `minimum-1.5-pointer-connected.png`, `minimum-1.5-keyboard-configuration.png`; `workbench-05-session/session-1008-actual-node.png` and `session-minimum-configuration.png`.

1008×661 actual client, DPR 1: ordinary L1 surface 560×226.875 CSS px; simultaneous budget-upgrade and selected-edge bar surface 560×186.484375; task card 264×359.640625 and independently scrollable. Large nodes intentionally require panning at this size. The original 560×145.48 failure is preserved at workbench-01. Continuous clamping uses client dimensions; the raw DOMRect/client-size fractional difference is separately recorded, not hidden by loosening hit tests.

Affected checks: 11 files / 69 tests passed; final typecheck, changed-file ESLint, boundaries and production build passed. Build's existing chunk-size warning remains. Earlier fixture races, type/lint errors and the real short-window failure are recorded rather than removed. Tutorial source/catalog change only corrects one obsolete old-budget fallback sentence, and the manifest only updates catalog SHA; no conflicting overview instruction or media change was needed.

## Delivery limits and g01 continuation

All browser work is headless Chromium with isolated fixture stores/profiles, not Windows native or DPI proof. The returning-learner tutorial records are initial fixture data, not a new 83-page reading claim. No personal data or foreground desktop was used. Final fixture counters show model=0, tool=0 and all external request counts=0.

g01 must run the final integrated full engineering check and packaged WebView2/Windows interaction, record OS/DPI/DPR provenance and build/validate the ZIP. n03 still owns singleton guards, old duplicate diagnostics and trusted historical evaluation UI. Large graphs/old dense positions can remain outside the view or need explicit arrangement; this is preserved compatibility rather than automatic deletion/reflow. The helper and geometry interfaces above are ready for n03 location/recovery paths.

5291 is released after verification and before final handoff. All old worktrees, prior task states, original fixture inputs and old packages are preserved. The Owner stops writing after the node commit.
