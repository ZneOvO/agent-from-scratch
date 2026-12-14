# n07 verification

Owner: gpt-6-astra high, no escalation/delegation. Approved plan v2.0.0 digest `d8b669bd9f6e44d558583a07cd9f291e0ff88fc713b613e77e5f3cfdbb6ad1ee`; fixed base `aa775121ecfd3d0df107e443e6aa850c499ae944`. All work was in `first-four-canvas-n07`, branch `codex/first-four-canvas-n07`. No full `pnpm check`, real credentials file, production profile, real model/webpage/DNS request, push, release ZIP or publication was used.

## Commands and results

All pnpm commands use `pnpm dlx pnpm@11.19.0`; Node 24.19.0. Python is exclusively `C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe`.

- `pnpm dlx pnpm@11.19.0 exec tsc --noEmit`: passed.
- Targeted `eslint` on all changed TS/TSX/JS files and `vitest.config.ts`: passed. `node scripts/check-boundaries.mjs`: passed. `git diff --check`: passed.
- `pnpm dlx pnpm@11.19.0 exec vite build`: passed; existing >500 kB chunk warning, about 1.052 MB JS / 326 kB gzip.
- `pnpm dlx pnpm@11.19.0 exec vitest run apps/web/tests/connection-controller.test.ts apps/web/tests/connection-panel.test.tsx apps/web/tests/session-control.test.ts apps/web/tests/platform-initialization.test.tsx apps/web/tests/session-teaching-presentation.test.tsx packages/levels/tests/session-control.test.ts tests/integration/canvas-loop/session-projection.test.ts tests/integration/level05-session-compilation.test.ts tests/integration/level05-session-server.test.ts tests/integration/level05/frontend.test.ts apps/web/src/editor/sharedcanvas apps/web/src/editor/session`: **14 files / 134 tests passed**, 41.92 s. Includes all five L5 reference/half-built repair compilations, extra legal branch preservation and ambiguous return rejection, exact GET binding generation/origin/session, stale configure/revoke/dispose response rejection, save failure flush rejection and retry, platform recovery locks, session/server and editor regressions.
- After the final compact preference change, `pnpm dlx pnpm@11.19.0 exec vitest run apps/web/src/editor/sharedcanvas/TeachingCanvas.test.tsx`: **3 tests passed**, 2.52 s, including the new per-level remount restore and compact keyboard wiring. Typecheck and targeted ESLint passed again. Existing command output is transcribed in `affected-checks.txt`; no full suite was repeated solely to obtain a log.
- `pnpm dlx pnpm@11.19.0 exec playwright test --config tests/integration/canvas-loop/playwright.config.ts`: **1 passed**, 2.0 min. Full actual UI L1–L3 prerequisite journey, L4 negative return + three rounds + static-chain rejection + two cases, fresh L5 import/wiring/session run/stop/recover. The later wrong-exit negative was additionally verified in the complete native run. Root `tests/e2e` was not used. Root Vitest precisely excludes the n06/n07 Playwright course specs; unit tests remain collected.
- `& $env:CANVAS_PYTHON tests/integration/n06/perf/isolated_desktop.py docs/work-products/first-four-canvas-experience/n07/native-config.json`: **exit 0**, 139.016 s. Complete fresh native fixture journey, including real service restart inherited from n06 helper, then L4/L5 and close/reopen.
- Same isolated helper with `native-resume-config.json` (`native-driver.mjs ... --resume`): **final exit 0, 27.000 s**. Same evidenced test profile, no new Run/model/tool dispatch. Checks immediate L5 budget save/close/reopen, hidden binding revocation refresh, local compact measurement, actual keyboard layout arrangement, fit at both window sizes, close/reopen L4 draft and 2/2. Earlier supplemental passes were 26.734 s before persistent compact preference and 27.407 s with compact persistence; final 27.000 s additionally waits for the real L5 recovery lock to settle before capturing the restored L4 view.

## Native evidence and isolation

`native-verification.json` is the complete original evidence with actual run/evaluation/transition/last-passed/session records. `native-visual-verification.json` references that provenance and records the later UI/recovery checks; it does not manufacture completion. `browser-journey.json` is supplementary development Chromium evidence.

The repaired n01 executable SHA256 is `cba8fd62069fd295410611a05418c31584d158099c1620afc2ea4aff902d079a`. The owned bundle is `release/n07-native-fixture/bundle`; immutable runtime/dependencies are read-only hardlinks to n01, the executable and current app dist are copied. No redundant runtime download or ZIP was made. Test profile is `n07-76cd6d59`, native workspace `31792122-0ce3-49b4-be1c-2866b2eac3b5`.

Both isolation results show input desktop `Default` before/after, execution desktop `codex-real-player-n07-canvas`, `desktop_was_not_switched=true`. No SwitchDesktop, SendInput or foreground activation. Port 3210 is released, with no listening process after the run. Native CapturePreview produced every PNG; screenshots are not browser screenshots. Host reports 96 DPI, WebView DPR1; the monitor was reported by Manager at 150%, so **these are not claimed as system 100%**. Actual system 100/125% gates remain g01's responsibility.

Final `workbench-1440x900.png` and `workbench-1366x768.png` show all 11 learner nodes, true/false tool decision, explicit return→repeat and text finish, plus the 2/2 status and saved output bar. Layout was changed through keyboard node movement only. Compact toggle keeps graph semantics unchanged, measured LLM height 392→242 px; all measured path endpoints align with handle anchors (maximum error 0.000137 px). Its per-level localStorage preference is outside graph/DTO/MethodHash. `native-visual-verification.json` records canvas/footer/control bounds at both actual client sizes and `restoredWithoutManualToggleOrFit=true`. The restart first asserts automatically checked compact plus exact graph and positions equality, without toggling or fitting, then waits for recovery and captures `restarted-draft.png` with retained layout and 2/2.

## Execution facts

| Native L4 operation | Models | Tools | Actual backedges | Result |
| --- | ---: | ---: | ---: | --- |
| Wrong history return | 1 | 1 | 0 | interrupted; TOOL_GROUP_HISTORY at learner append node |
| Teaching r1 | 1 | 1 | 0 | passed; complete raw assistant/tool group |
| Wrong no-tool exit | 0 | 0 | 0 | compile INPUT_NOT_AVAILABLE at learner output node |
| Teaching r2 | 1 | 0 | 0 | passed; server loads persisted r1 sourceRunId/history |
| Static expansion r3 | 2 | 2 | 0 | runs, correct answer still fails LOOP_BACKEDGE_REQUIRED |
| Teaching r3 true loop | 2 | 2 | 1 | passed |
| Two-page case | 2 | 2 | 1 | 1/2, no new last-passed or L5 unlock |
| Three-page case | 3 | 3 | 2 | same method hash, 2/2, L5 opens |

Both r1→r2 and r2→r3 compare the saved graph and complete editorState before/after for exact equality. All later graph differences come from UI add/delete/connect actions. R2 sends empty history plus the durable r1 sourceRunId; the authoritative run contains full raw original history and no repeated webpage dispatch. Evaluations add zero calls. Fixture completion remains `levelCompleted=false` while `methodCompleted/firstCompletion` can be true; controlled fixture last-passed/availability authorizes only that test workspace, never real credit.

Complete native cumulative fixture counts including prerequisites and L5: **model 32, tool 15**. The prerequisite native restart resets dispatcher counters: beforeRestart.model=5, afterRestart.model=0, final process segment model=27/tool=15/aborted=1. The one actual transport abort belongs to the reused n06 prerequisite journey; L5 cancellation occurs in starting/pre-dispatch state and does not add a transport abort. **Actual external model 0, webpage 0, DNS 0.** The global real 48/24 budget remains untouched. Compiler, runtime, server, evaluation, IndexedDB and native persistence are real; only external dispatch/DNS fixture boundaries replace external providers. No graph/solution/score was injected into the UI. L5 help is read-only; the test follows it by ordinary keyboard port connections.

L5 preserves imported model/tool bindings, original explicit loop edges and saved Canvas graph/layout while clearing course input.history. It opens round 1, creates independent A/B sessions, advances to round 2 through the normal UI, manually wires save nodes, runs a controlled webpage task, saves the real history, then starts and stops another task before external dispatch and restores. The hold fixture is armed, but no held external request is entered; L5-specific inflight transport abort is not claimed. The supplemental native run changes budget to 7 and closes immediately: restart reads 7. It binds L5, visits L4 to revoke the shared binding, then returns to the still-mounted L5: panel correctly says unbound, without probing or calling a model.

## Failures found and repairs

- R1 compile required explicit control for history return. Teaching now clearly instructs learner entry/next→enter wiring; r2 adds branch and separate text end, r3 adds history.loop. No automatic graph replacement.
- Full-height LLM overlapping other nodes made coordinate clicks unreliable; fixture wires through real keyboard focus/Enter. n04 measured Map is retained; compact display is local and remeasured.
- Accelerated fixture starts exceeded unchanged production 20/min. Helpers wait a genuine 61 s window after prerequisites; production limits were not loosened.
- Original fixture registration was production-scoped, causing L5 SESSION_SCOPE. Only the test server registers the five packages with test origin/evidence profile; production code and scoring unchanged.
- Wrong return is durably `interrupted`, not `failed`; test expectation corrected. Runtime diagnostics now map through real sourceMap to the learner node, including failed-run I/O.
- First supplemental reader assumed a draft.levelId field; Canvas storage keys carry level identity. Reader now identifies the saved loop graph. Hidden L5 intentionally duplicates node IDs, so visual locators now scope to TeachingCanvas.
- Initial 1366 capture did not refit after resize; final capture does. Endpoint measurement now uses actual right/left handle anchors and waits two rendering frames, rather than confusing centers or pre-measurement geometry. Final error is recorded above.
- Old platform-initialization test assumed removed LLM cards/API. It now mocks canvas service and still asserts that recovery/running/stopping/confirming/saveFailed cannot enable editor/credential controls.
- `sessionRoundReference` used first branch by array order. V2 follows actual request/data/control relationships; a legal earlier additional judgment is retained. Ambiguous return structure explicitly rejects without mutating source. Legacy 5/4 behavior remains unchanged.

Historical failure text/PNG remains labeled `browser-failure-dom.txt`, `failure-dom.txt`, `failure.png`; final success is evidenced by the two native result files and final screenshots. Artifact scan found no dummy key text, Authorization, apiKey/api_key or secret-shaped key strings.

## Remaining gates

No n07 implementation blocker remains. g01 owns full check, real course requests, system 100/125% display validation, final packaged ZIP/extraction/release audit. This fixture run does not prove a remote key/model works or award production completion. V2 ambiguous multiple independent return loops are explicitly rejected for L5 adaptation; no arbitrary branch is silently rewired. No legacy personal-data migration is provided.
