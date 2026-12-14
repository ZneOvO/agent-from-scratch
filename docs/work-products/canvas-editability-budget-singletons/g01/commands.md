# Reproducible command and environment index

Working directory: `D:/CodexWorktrees/canvas-editability-budget-singletons/g01`. Evidence root (`$task`): `D:/CodexTaskData/canvas-editability-budget-singletons/g01`. Every native attempt has its exact config, result, `.mjs` snapshot and runner snapshot indexed in artifact-index.json. Command exits/timing are in commands.json and native-command-results.json.

Pinned executables:

```powershell
$node='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'
$python='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
$env:PATH='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin;C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin;'+$env:PATH
$task='D:/CodexTaskData/canvas-editability-budget-singletons/g01'
$env:TEMP="$task/scratch"; $env:TMP=$env:TEMP
```

Node 24.19.0, pnpm 11.19.0, Python 3.12.14. Scratch was precreated before helpers using mkdtemp. Initial `pnpm.cmd install --offline --frozen-lockfile` passed. Corrected persistence regression command: `pnpm.cmd exec vitest run tests/integration/canvas-visual-n02/persistence.test.ts` (1 file / 1 test, exit 0).

Final complete check uses the preserved `scripts/check-03.ps1`. It sets SINGLETON_BASELINE_FIXTURE to read-only n03/baseline-v3, BUDGET_BASELINE_FIXTURE to read-only workshop-runtime-guidance-polish/n01/baseline-v2, SINGLETON_EVIDENCE_ROOT to the fresh g01/full-check-03-evidence, and BUDGET_COMPAT_EVIDENCE to its old-budget-compatibility-final.json. It copies the original n03/baseline-v1 into this evidence directory for the old multi-output negative, then runs `pnpm.cmd check`. Both older check logs are retained.

Final packaging uses `scripts/package-02.ps1` → `pnpm.cmd package:windows` after check-03 success. Hash-locked WebView2 SDK/runtime caches were already available locally; no download or external DNS request. `scripts/audit-02.mjs <final bundle>` checks source HEAD, complete product dist hashes, package manifest/ZIP, absence of fixture/profile/default-debug files/routes, locked runtime and licenses; it cleanly extracts and hashes all archive files. `scripts/fixture-audit-02.py` compares the independently extracted fixture copy with the same manifest and allows exactly the substituted server entry point. Neither audit reads personal credential files.

Fixture preparation command (same for each separately recorded archive):

```powershell
$env:WORKSHOP_G01_ROOT=$task; $env:CANVAS_PYTHON=$python
& $node tests/integration/canvas-onboarding-native/prepare-workshop-fixture.mjs <archive.zip> tests/integration/canvas-workbench/server.ts <editability-or-editability02>
```

Native runs invoke `scripts/run-native.ps1 -Label <unique label> -Bundle <audited bundle> -Mode clean|canvas|session`. It calls the existing `tests/integration/n06/perf/isolated_desktop.py`, with CANVAS_UI_NATIVE=1, the pinned executables and original fixture sources. `-Probe` selects the retained before-fix counterexample. Every run's config states its exact package path. No foreground keyboard/mouse or desktop switch; no display-setting mutation. CDP pointer/keyboard events drive the shipped WebView2. Initial synthetic test fixture/IndexedDB setup is identified separately from real user interaction.

After native runs, `scripts/history-audit-02.py` uses read-only original SQLite/provenance/generator checks and compares signed rows in task-owned profile copies. The final port audit inspects 3210 and 5291 ownership without killing an unrelated process. Final artifact indexing hashes small evidence, logs, scripts and screenshots; runtime extraction duplicates, browser cache and owned credential/profile internals are retained on disk but not copied into repository evidence.
