# n02 verification — B2/B3, V04–V06

Source worktree: `D:/CodexWorktrees/canvas-editability-budget-singletons/n02`, branch `codex/canvas-editability-n02`, integrated n01 base `d5c6055e7f8c8837a00fb965027cfcba3ead528e`. The approved plan is unchanged. This node does not implement n03 singleton/history behavior and does not run the final `pnpm check` or package Windows.

Large evidence root: `D:/CodexTaskData/canvas-editability-budget-singletons/n02`. All browser contexts and stores are task fixtures. Headless Chromium uses real browser layout, SVG, pointer and keyboard dispatch at DPR 1; these results do not claim native WebView2 or OS DPI/compositor verification. No personal profile, credentials, business database or foreground desktop was used. External model/webpage requests are zero. The built workbench fixture also records zero local model/tool calls.

## V04 — readable components

`browser-01/summary.json` and `font-and-target-measurements.json` contain 44 measurements: every shared component at 0.8, 1, 1.25 and 1.5. At 80%, computed font × actual viewport transform is title 16px, ports 14.4px, caption/status 12px. Every actionable port target is at least 24 screen px. Default title/port overflow, header/caption/port/status overlap, and adjacent targets within a card are asserted. Original compact preference only changes padding. Runtime idle/running/completed/failed fixtures and all/data/control layers preserve dimensions and anchors. Long custom names wrap to two title lines and remain fully available through actual keyboard configuration (`workbench-04/long-name-keyboard-configuration.png`).

The Owner inspected the eleven 80% component screenshots at native screenshot scale: append, branch, compose, definitions, history, llm, memory, output, system, tool, user. Default labels, the longest “是否有工具请求”, maximum input/output rows and status separation are readable; arrows terminate before sockets. The Manager also inspected branch/llm/compose and long-name examples. These images show large graphs partly outside the viewport; panning is intentional and is not evidence of hidden or removed nodes.

Geometry now reserves 280px width, 42px row pitch, first port at 108px, 30px status area. Routing and arrangement use the same bounds. All original positions and authored points stay unchanged on open. Existing routing tests retain exact 11-node/20-edge obstacle checks, independent input non-merging, 30/60 arrangement, 128/512 bounded work, manual constraints and socket/arrow gap assertions. A narrow historical corridor required limiting fan-out stubs before the path search; no old points were cleared to make tests pass.

## V05 — every zoom is editable

`browser-07/summary.json` records 20 complete journeys (five at each of four scales). Actual gestures cover shelf threshold and first-frame preview, exact preview/drop coordinates, pointer and keyboard movement, click ports, compatible 19-screen-px snapping, incompatible target refusal, both endpoint reconnects, manual point drag, double-click line insertion, keyboard point deletion/movement, double-click configuration, component/edge deletion and undo. Double-click editing does not zoom. Drop and snap measurements retain real coordinate assertions.

`views-05/summary.json` records 18 view/permission journeys:

- Five stored old zooms 0.2/0.5/0.75/2/8 clamp on presentation, persist/reopen, locate and still connect/undo/redo. Positions, graph and authored points remain.
- Actual Controls buttons, disabled boundary clicks, wheel, CDP touch pinch, Ctrl-wheel, Controls fit, toolbar fit, location and resize remain within 80–150%. The rendered transform matches persisted effective view. Unit properties cover 800 continuous incoming zoom values and explicit anchors; the historical schema still accepts old values.
- The center anchor uses the surface's actual `clientWidth/clientHeight`, consistent with the fit policy. One renderer case is client height 715 versus DOMRect height 715.21875. Both are recorded; the small difference from using the fractional rect center is an explained coordinate convention, not a relaxed drag/snap assertion.
- Legacy 280px spacing produces a visible warning. Explicit arrangement is undoable and retains authored curves; keyboard selection/movement repairs near-touching targets. The current graph is never automatically rearranged.
- Actual edge auto-pan stops outside the surface, and dragging back toward the shelf does not delete.

Shared `viewport.ts` owns min/max, fit options, effective presentation clamp and screen-to-world conversion. Controlled props, persisted restoration, normal viewport updates and history emission normalize at this boundary. Gesture conversion immediately consumes that same effective viewport. Overview-only disabled ports/reconnect/point branches and the old overview action are removed.

## V06 — five levels and original permissions

`session-01/summary.json` measures legacy and actual Canvas-imported Session nodes at 1440×900, 1366×768 and 1008×661. `session-fixture/source.json` records the real CanvasService compilation → `importBuildLoopExecution` → round-5 reference construction, with zero calls. The production SessionKernelEditor retains its original responsive grid and DOM wire measurement; every SVG endpoint is compared to the measured port center after resize. Actual source→target click wiring succeeds for both sources. Readonly composite expansion uses actual nodes, with disabled ports and measured title ≥18px, primary ≥14px, auxiliary/status ≥12px. It adds no zoom control. Runtime/readonly/tutorial locks and original round restrictions are checked.

`workbench-04/evidence.json` is the final **built WorkspaceApp** result, not a harness-only claim. It records four levels × three sizes × 80%/150%, visible independent task cards, actual keyboard component configuration, old viewport normalization alongside n01 migration, explicit arrangement/undo preserving current metadata, later custom name retention across budget undo, reopen without repeated migration, and explicit passed-version restore preserving original policy. L5 is inherited through the original workspace path and uses actual internal scrolling and model configuration. Initial completed tutorial records are explicitly a new returning-learner fixture, not evidence of rereading all pages. The copied signed old fixture is only test data and was never mutated at its source.

The first built minimum-window attempt exposed a real 560×145.48px surface when multiple headers and wrapped commands were present (`workbench-01/failure.png`). Short clients now use smaller surrounding padding and horizontally scrollable command rows, including selected-edge actions; no component font shrank and no task card or budget action was hidden. Final evidence contains the actual rects, 1008×661 full screenshots, keyboard focus reaching the toolbar tail, budget-upgrade + selected-edge state, and 80%/150% actual pan→port click→connect, delete/undo and configuration. Large components may require panning. The preview remains a body portal rather than a child of the scrolling toolbar.

## Tutorial audit

No production tutorial instruction requires overview-only editing, “return to editing”, or zoom below 80%. The old test-only 50% disabled-port expectation and obsolete overview button references were replaced. The only conflicting tutorial text was `l1-connection-preset` fallback wording saying all old instances keep their value. Source generator and catalog now describe first-edit one-time working-draft migration, undo and later manual choice. Only the catalog SHA in the media manifest changed. Catalog IDs, intro revisions, provenance, frozen legacy assets and every media asset remain unchanged. `tutorial-audit.json` records exact source/catalog/manifest hashes and the asset diff check. No unrelated 83-page re-record was performed.

## Engineering checks and limits

The affected 11 test files / 69 tests passed, including routing, geometry, gestures, Canvas history/editor, Session editor, n01 budget helpers and tutorial catalog. Final typecheck, changed-file ESLint, dependency boundaries and production build pass; the build retains its existing >500kB chunk warning. `commands.json` lists commands, environments and exits. `failure-ledger.md` preserves failed attempts and separates harness races from the real short-window defect. `large-artifact-index.json` indexes raw evidence by length/SHA256 and `source-and-dist.json` identifies the tested files/build.

g01 must run the final integrated full check and packaged native Windows journeys, record actual OS scale/DPI/DPR, and create/validate the ZIP. Headless evidence is not a substitute. This node neither changes the execution protocol nor claims n03 singleton/history acceptance.
