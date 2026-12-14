# n03 commands and outcomes

All product commands run in `D:/CodexWorktrees/canvas-editability-budget-singletons/n03`, except baseline generation/install in `.../baseline-n03`. PowerShell; each shell prepended:

```powershell
$env:PATH='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin;C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin;'+$env:PATH
```

Observed Node `v24.19.0`, pnpm `11.19.0`, Python `3.12.14` (absolute Python `C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe`). Log prefix below: `D:/CodexTaskData/canvas-editability-budget-singletons/n03/`. Logs are also copied beside this document. No full `pnpm check`, native renderer, packaging, merge or push.

| Command / environment | Log | Exit / result |
|---|---|---|
| `pnpm install --frozen-lockfile` in n03 | install.log | 0 |
| same in baseline-n03 | baseline-install.log | 0 |
| baseline generation below, v1 | baseline-v1.log | 0, four signed duplicate variants and 4 pending Runs |
| same, v2 messages second output | baseline-v2.log | 1, original L5 reference leaves extra output unreachable; retained |
| same, v3 duplicate tools definition in L4 | baseline-v3.log | 0, frozen source itself proves L5 import + round5 compilation |
| `pnpm exec vitest run apps/web/src/editor/sharedcanvas/teaching-quantity.test.ts tests/integration/teaching-singletons.test.ts apps/web/src/editor/sharedcanvas/TeachingCanvas.test.tsx apps/web/src/workspace/attempt-state.test.ts apps/server/tests/canvas-http.test.ts apps/server/tests/canvas-last-passed.test.ts` with singleton env below (v1) | affected-01.log | 1; 6 files, 49 passed/1 failed; original multi-text-output L5 ambiguity |
| `pnpm exec vitest run apps/web/src/editor/sharedcanvas/teaching-quantity.test.ts tests/integration/teaching-singletons.test.ts apps/web/src/editor/sharedcanvas/TeachingCanvas.test.tsx apps/server/tests/canvas-http.test.ts` with singleton env below (v3) | affected-02.log | 1; 4 files,35 passed/1 failed; HTTP outer code expectation, node diagnostics correct |
| `pnpm exec vitest run apps/server/tests/canvas-http.test.ts` | affected-03.log | 0; 1 file/9 tests; outer VALIDATION_FAILED plus node TEACHING_SINGLETON |
| cross command below | cross-check-01.log | 0; 5 files/27 tests |
| `pnpm exec vitest run apps/web/src/editor/sharedcanvas/teaching-quantity.test.ts` | fanout-01.log | 1; 12 passed/1 failed; harness expected throw where original connect replaces previous input source |
| same with assertion of exactly one replacement source | fanout-02.log | 0; 1 file/13 tests |
| `pnpm typecheck` | typecheck-01.log | 2; catalog helper version argument; fixed by existing directory lookup |
| same | typecheck-02.log | 0 |
| same | typecheck-03.log | 2; fixture helper inferred never[] editor selection; use typed service request |
| same | typecheck-04.log, typecheck-final.log | 0 each |
| `pnpm lint` | lint-01.log | 1; harness globals/unused names only |
| same | lint-02.log, lint-final.log | 0 each, including dependency boundary |
| `pnpm exec vite build` | web-build-01.log, web-build-02.log, web-build-03.log | 0 each; web-build-03 is final product build for lock evidence |
| `node scripts/singleton-browser.mjs` with browser env below | browser-v1.log | 1; pending automatic initial preflight crossed measurement window |
| same after waiting for initial preflight | browser-v2.log | 1; undo reopened visible diagnostic drawer; test failed to collapse before redo |
| same with explicit drawer collapse | browser-v3.log | 1 after 15 completed asserted journeys; final race check wrongly assumed clearing removes old tool binding |
| same with `SINGLETON_BROWSER_MODE=commands` | browser-commands-v1.log | 0; 4 real pointer/keyboard races, seven repeatable copies, independent model bindings |
| `node scripts/singleton-history-locks.mjs` | history-locks-v1.log | 0; held actual run, tutorial, real IndexedDB write contention/flush barrier |
| `node scripts/singleton-evidence-audit.mjs` | original-evidence-audit.log, original-evidence-audit-final.log | 0 each; final after owned server stopped/checkpointed |
| `git diff --check` before staging new evidence files | no output | 0, product differences |
| `git diff HEAD^ HEAD --check` after product/evidence commit | raw CLI logs only | 2; original Vitest EOF blank lines and Vite reporter trailing space preserved, no product-source whitespace findings |

Baseline generation (cwd baseline-n03, no source modifications):

```powershell
$env:SINGLETON_BASELINE_SOURCE='D:/CodexWorktrees/canvas-editability-budget-singletons/baseline-n03'
$env:SINGLETON_BASELINE_OUTPUT='D:/CodexTaskData/canvas-editability-budget-singletons/n03/baseline-v1' # then v2, v3
pnpm exec tsx --tsconfig tsconfig.json D:/CodexWorktrees/canvas-editability-budget-singletons/n03/scripts/singleton-baseline.mjs
```

The generator evolved between attempts. Exact original bytes are archived at data-root `generators/v1.mjs`, `v2.mjs`, `v3.mjs`; v1/v3 SHA matches each original provenance. Reproduce any original variant by invoking its archived script with baseline tsx/tsconfig and a **new** output directory. Current repository script generates the v3 inheritable variant. Never regenerate over an existing evidence directory.

Singleton test env (v1 for first attempt, v3 for corrected suite; root retains v1 as double-output negative import case):

```powershell
$env:SINGLETON_BASELINE_FIXTURE='D:/CodexTaskData/canvas-editability-budget-singletons/n03/baseline-v3'
$env:SINGLETON_EVIDENCE_ROOT='D:/CodexTaskData/canvas-editability-budget-singletons/n03'
```

Cross regression exact invocation:

```powershell
$env:BUDGET_BASELINE_FIXTURE='D:/CodexTaskData/workshop-runtime-guidance-polish/n01/baseline-v2'
$env:BUDGET_COMPAT_EVIDENCE='D:/CodexTaskData/canvas-editability-budget-singletons/n03/old-budget-compatibility.json'
pnpm exec vitest run tests/integration/output-budget-compatibility.test.ts tests/integration/canvas-loop/session-projection.test.ts apps/web/src/workspace/component-details/run-detail-model.test.ts apps/web/src/workspace/component-details/run-detail-reader.test.ts apps/web/src/workspace/output-budget-migration.test.ts
```

Fixture server: copy `baseline-v1/canvas-store` into new `browser-server-v1`; set `CANVAS_UI_PORT=5291`, `CANVAS_UI_DATA=D:/CodexTaskData/canvas-editability-budget-singletons/n03/browser-server-v1`; run `pnpm exec tsx tests/integration/canvas-workbench/server.ts`. Server log `browser-server-v1.log`, headless only. Each browser command uses:

```powershell
$env:SINGLETON_BROWSER_BASELINE='D:/CodexTaskData/canvas-editability-budget-singletons/n03/baseline-v1'
$env:SINGLETON_BROWSER_OUTPUT='D:/CodexTaskData/canvas-editability-budget-singletons/n03/browser-v3' # fresh per attempt
node scripts/singleton-browser.mjs
# Remaining command matrix only:
$env:SINGLETON_BROWSER_MODE='commands'
$env:SINGLETON_BROWSER_OUTPUT='D:/CodexTaskData/canvas-editability-budget-singletons/n03/browser-commands-v1'
node scripts/singleton-browser.mjs
# Actual locks, new context; same fixture server:
$env:SINGLETON_LOCK_OUTPUT='D:/CodexTaskData/canvas-editability-budget-singletons/n03/history-locks-v1'
node scripts/singleton-history-locks.mjs
```

Teardown: verified listener PID39280 command contained n03 tsx loader and `tests/integration/canvas-workbench/server.ts`; `Stop-Process -Id 39280`; verified no 5291 listener. Own browser-server DB checkpointed with Python sqlite3 `PRAGMA wal_checkpoint(TRUNCATE)` → `(0,0,0)`, then final source/signature audit. `port-release.json` records identity/time. No user processes controlled.

Persistent fixtures/profiles/evidence stay at the new n03 data root. Some pre-existing unit-test helpers used their normal isolated OS `mkdtemp` directories and automatic safe cleanup during the early batches; no personal profile/database was read. For replay, set `TEMP`/`TMP` to a newly created subdirectory of the replay data root before tests if every transient file must remain there. Browser contexts are headless ephemeral; no front desktop interaction.
