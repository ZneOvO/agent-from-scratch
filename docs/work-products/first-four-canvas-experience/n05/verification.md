# n05 verification

Date: 2026-11-01. Node 24.19.0, explicit pnpm 11.19.0; Windows 11 / native WinForms WebView2 Fixed Runtime. This node used dummy credentials only. No real key files or global real-call ledger were read. Model/tool/course-page/DNS application calls: **0**.

## Official primary documentation

Retrieved 2026-11-01:

- [DeepSeek Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/): current `model` includes `deepseek-flash`; non-thinking requests use `thinking: {type: 'disabled'}`. The transport still emits the existing official request body.
- [DeepSeek first API call / integrations](https://api-docs.deepseek.com/quick_start/agent_integrations/): `deepseek-flash` serves the current Flash model; legacy `deepseek-v4-flash` remains accepted. The UI separates the readable Flash name from the API ID and does not label that alias invalid.
- [DeepSeek release announcement](https://api-docs.deepseek.com/news/news260910/): product naming differs from the API selector. No guessed official `deepseek-v4.1-flash` ID was introduced.

The initial pricing-page fetch timed out; the accessible official API and quick-start documentation establish the required facts. CommandCode's exact URL/model and wire parameters are preserved from the approved user baseline; this node makes no new claim about that provider. No unknown historical user error was reproduced or diagnosed.

## Automated checks

- `pnpm dlx pnpm@11.19.0 exec vitest run apps/web/tests/connection-controller.test.ts apps/web/tests/connection-panel.test.tsx apps/web/tests/connection-http.test.ts apps/web/tests/credentials.test.ts packages/integrations/tests/model.test.ts packages/integrations/tests/commandcode-model.test.ts`: **6 files / 61 tests passed** (`tests.log`). Includes real application HTTP handlers plus private restore callback, independent mock HTTP captures for official and CommandCode request bodies, UI confirmation, config invalidation, cancel remember, status generations, same-origin-only restore, duplicate-click serialization and safe errors. Existing explicit browser credential-file tests remain passing.
- `pnpm dlx pnpm@11.19.0 exec tsc --noEmit`: passed (`typecheck.log`). Early typecheck correctly identified the not-yet-delivered bridge types and then test fixture literal/type mismatches; resolved before final check.
- Changed-file ESLint: passed (`eslint.log`); the native driver initially needed its explicit Node global declarations, corrected.
- `git diff --check`: passed after removing extra final blank lines. No full `pnpm check`, general build or new ZIP was run; g01 owns the final whole-product gate.

## Actual native host

`isolation.json` records the exact Python-wrapper command/cwd. Invocation:

```powershell
& 'C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -X utf8 tests/integration/n06/perf/isolated_desktop.py docs/work-products/first-four-canvas-experience/n05/isolation.json
```

The fixture lives under this worktree's ignored `release/n05-native-*`. Immutable dependency/runtime files are hardlinked from n01's existing bundle; no shared file is edited. The repaired n01 native executable is copied unchanged (SHA256 recorded in native-verification.json); n05 bundles its own renderer and test server only. Server uses the actual `createApplicationCore`, credential vault, HTTP session/selection/revoke and production desktop restore assembly with a test-origin integration whose every DNS/dispatch path throws. This is stronger than a fake restore callback, but remains dummy/test-origin evidence, not real model availability.

The process runs on `codex-real-player-n05-connection`, distinct from input `Default` before and after. No SwitchDesktop, SendInput or foreground input was used. CDP attaches to the shipped native WebView2. Real OpenFileDialog and SaveFileDialog use the existing test-native-file hook scoped by PID/owner; screenshots come from host CapturePreview. Window is 1440×900, 96 DPI; 1366×768/125% and final integrated shell remain g01 coverage.

Seven native checks pass (`native.log`, `native-verification.json`):

1. Remember defaults off; explicit selection writes DPAPI ciphertext, not a plaintext key.
2. Closing and launching a new owned Node/session restores exact metadata and bound generation without any external request.
3. Unchecking remember deletes the persistent DPAPI copy, keeping the current in-memory session usable.
4. Endpoint change revokes binding and clears key, requiring reentry.
5. Real native legacy credential-file picker stages metadata; confirmation preserves endpoint/model/options and displays old/target binding IDs; no automatic save.
6. Explicit native SaveFileDialog exports an unremembered imported connection via its opaque native reference.
7. Official preset change requires a second deliberate confirmation and clears/revokes credentials; external count stays zero.

`native-bound.png`, `native-restored.png`, `native-import-review.png`, `native-corrected.png` are actual native captures. Controlled screenshot text, native event output, snapshot/events and test logs contain no dummy secret. Explicit dummy input/output files live only in the isolated test profile and are not copied into evidence or Git.

First native attempt passed remember/restart, then exposed a controlled-checkbox response delay during uncheck. UI now changes immediately and reconciles with the actual native result; failure record retained as `native-attempt1.log` and `isolation-attempt1.result.json`. The fixed journey passed, then was repeated only to capture the import-review section scrolled into view. Final exit/isolation evidence is `isolation.result.json`.

The independent native fixture registers an empty flush only because it has no drafts. n06 must register the real awaited draft/layout transaction flush on the one shared bridge. No production flush, workspace-shell wiring, fifth-level integration, real model response or final ZIP is falsely claimed here.
