# g01-state-harness support handoff

Base `7cdde6779a425adc782302145890a5f4e696fbd6`; branch `codex/canvas-teaching-g01-state-harness`. This support changes only `session.mjs`, `persistence.mjs` and its own documentation/static checker. No common/server/product/plan/media changes. Fixed Astra/xhigh; no delegation.

## Delivered assertions

- **V07 / V10 persistence:** load the genuine nine-case fixture baseline, derive IDs from `snapshot.run.run.runId`, then freeze each actual `/api/v1/runs/:id/evidence` response. Assert the original successful grade, durable Run, receipt, report and evidence exist; deep-compare these and all last-passed completions after reading each level, clear, restore and native restart. `lastPassed.execution` is correctly treated as solution/program/sourceMap, never a Run. Original graph and reading rows are also checked. No new Run/evaluation is requested by this journey.
- **V08 Session:** derive the nonempty LLM set from `prepared.solution`, assert the complete current-node entry set and exact dialog identity, and never silently skip a missing entry. The generic server currently supplies one `call`; it does not supply `review`. Both A and B first complete real UI fixture Runs, producing nonempty persisted groups, actual blob contents, authenticated provenance and completed reports. The held A Run is separate; its owner, request, fingerprint and consumed model/tool budget are preserved while B is selected and More/current-model/course navigation is used.
- **Queue / recovery:** require exactly one follow-up row with `data-acceptance="accepted"` and a matching persisted nonempty accepted input. Reconnect explicitly pauses follow-ups (`coordinator.reconnect` calls `pause(false)`); assertions allow only this pending-to-paused transition, preserving the same ID, owner, text, acceptance time and unconsumed state. Stable execution identity omits only `connectionGeneration`; original start request stays exact. Manual reconnect must actually advance its generation before assertions. Completed reports and prior A/B history/provenance remain unchanged.
- **Startup / Stop / crash:** wait on actual `.session-status`, absence of the root `会话恢复：` stage and persisted lease ownership. Normal restart additionally requires enabled new-session UI after recovery. Faulted recovery waits for the actual unknown UI and server-recorded failed read; retry waits for another recorded failure. No `networkidle` or 400/600/900 ms recovery guesses. After fault removal, actual recovery must settle before required reading; paused queue is never automatically consumed.
- **Counters / pass ordering:** persistence uses common's per-service-generation baseline and requires model/tool/external counts to be zero. Session records its own generation ledger: only the four explicit UI Runs may increment model count; tools remain zero for these no-URL inputs, and each restart starts a new zero baseline. Reading, configuration, navigation and recovery cannot increment counts. Both journeys assert errors/external requests, close successfully, assert again, then write `status: pass`.

## Runtime inputs and integration

Use the existing g01 native environment and dedicated generic fixture bundle; no new service or common API is required. Commands remain `node tests/integration/canvas-onboarding-native/session.mjs <fixture-bundle>` and the corresponding `persistence.mjs` command. Run serially in g01's native window. Each Session explicit Run has a genuine 61 s cooldown (30 + 31 s with progress output); rate limits are unchanged. The warm histories add two actual fixture model calls to this journey. Held calls count once each; only after actual Stop/recovery are they considered settled.

Keep g01's current common startup/HTTP diagnostics, selectLevel cooldown and other in-flight files. Both supplied files already include the requested safe fatal-body read via `s.evaluate(() => document.body?.innerText).catch(() => null)`; no locator wait is reintroduced.

Expected native output is under common's `g01/native/{session,persistence}/attempt-*`: steps/result/fatal, `fixture-count-generations.json`, `baseline-old-run-evidence.json` (persistence), `nonempty-history-before.json`, `active-before.json`, `stopped-after-reading.json` (Session), and named native screenshots. These outputs are generated only when g01 runs the journeys; none were generated or claimed here.

## Evidence boundary

`clearReading` is deliberately named an **unread-state fault**, not revision migration. Actual dynamic-page reading uses the current shared reading helper. Revision 1-to-2 migration and detailed reading/persistence-failure semantics reuse the accepted n04 tests and handoff. Complete L4 multi-binding A/C provenance and old shared split/delete/undo/key-only checks remain in the separately accepted connections journey and n03 evidence. This generic Session fixture does not establish those scenarios or semantic correctness of submitted L5 works.

Business Session workspace identity is read from its actual IndexedDB identity and must differ from desktop/canvas connection identity. No ID substitution masks this distinction. All data read/written during a future run belongs to common's fresh isolated profile; neither harness reads credential files or private bootstrap/control payloads.

**Native not executed in this support. No tests, services, ports, browser/model/webpage calls, personal files, DPAPI or exported credentials were accessed.** Static checks do not establish V07/V08/V10 native passage. g01 must integrate and run these journeys, retaining any real failures rather than weakening product boundaries.

## Static validation

Pinned Node 24.19.0 ran `docs/work-products/canvas-teaching-content-refinement/g01-state-harness/static-check.mjs`, exit **0**. Its five commands all exit **0**: Node `--check` for both journeys and the checker itself; ESLint for those three files using read-only g01 dependencies/config; `git -c core.longpaths=true diff --check`. Git emitted only LF-to-CRLF checkout warnings. No install/full check/unit/native execution.

External report: `D:/CodexTaskData/canvas-teaching-content-refinement/g01-state-harness/static-evidence.json`, SHA-256 `065b709ae6343e6754c1253d0fdf31d75112e8c0fabd8636efdad0724283644e`. Source hashes and exact command arguments/stdout/stderr are indexed in the accompanying work-product README. Final commit SHA and clean state are delivered to Manager/g01; this tree then freezes.
