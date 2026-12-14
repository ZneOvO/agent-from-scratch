# n05 handoff — complete

- Implementation and evidence commit: `4b80391171dd55aae4e1dc7dc7390caf763c0198`.
- This handoff follows in a separate commit, including final whitespace-only EOF cleanup. Manager should integrate both commits. There are no outstanding node changes after that commit.
- Branch: `codex/first-four-canvas-n05`; original fixed base `8c2170b7ce475a6308ccd0d1e94e17ef54017592`.
- Manager supplied dependency: `f4516a9d072af0521e9bdd6c03976ef72fe4d9d6`, source n01 repair `6b996d049ac6195280d190caf736f52bf3f676e2`. Do not duplicate it during integration; it is already in the task candidate.
- Approved plan digest: `d8b669bd9f6e44d558583a07cd9f291e0ff88fc713b613e77e5f3cfdbb6ad1ee`.
- Model: gpt-6-astra medium throughout; no escalation or child delegation.

## Delivered

`CanvasConnectionController` + `CanvasCredentialPanel` provide explicit bind/remember/revoke/file review/confirmation/export and observable ready/status/configChanged. Default remember is off; host-only DPAPI persistence, restore uses exact metadata selection and private channel, then actual GET session generation. Endpoint/provider changes clear old key/reference, revoke binding and remove persistent copy. Import preserves explicit third-party values, displays options and old/current binding IDs, and does not auto-save. Official correction requires confirmation and reentry, never forwards the old key. Snapshots/events and normal config do not contain key/token material; errors use fixed safe messages.

Default API ID `deepseek-flash` comes from one pure shared source extracted from the existing user baseline. `model.ts` reexports it, leaving official alias and exact CommandCode provider/model/wire parameter rules unchanged. Official primary documentation, retrieval date 2026-11-01 and links are in verification.md. No guessed official v4.1 ID or diagnosis of the unknown old user error.

No WorkspaceApp, L5 shell, backend checks, bridge/native source, dependency lock or original workspace/master was modified. Existing browser CredentialFiles and legacy panel remain available, and their tests pass. The new panel is exported from the existing CredentialPanel module for n06.

## Exact n06 handoff

Read [api.md](../../../work-products/first-four-canvas-experience/n05/api.md) before wiring. Restore the chosen **non-sensitive connection first**, then construct one `CanvasConnectionController(api, canvasConnectionApi(), bridge, bindingId='model', initialConnection)` and await `initialize(sessionId)` once. Inject the workspace's **single bridge**; n06 owns actual flush registration and bridge disposal. Controller initialization never silently selects a different saved service.

Render `CanvasCredentialPanel({controller, disabled: semanticRunLocked})`; consume snapshot via subscribe/useSyncExternalStore. Run requires `ready && !busy` and the returned binding generation. Persist only configChanged.connection for the current selected method/draft. Explicitly configure when a level/method switches to different connection metadata, invalidating previous binding; do not rewrite all independent drafts or reuse prior key. A new backend session needs a new controller. Await controller.dispose on replacement; it releases only its references/listeners, not the bridge. L5 adaptation stays with n07; `api.getSession()` can refresh its separate legacy binding state.

## Verification and limits

- **61 tests / 6 files passed**, including mock HTTP official/CommandCode body regressions, real server HTTP selection/private restore/session join, field-sync, dummy save/forget/endpoint invalidation/import correction and no secret in snapshots/events/errors.
- Typecheck, changed-file ESLint and final diff-check pass. First cached diff-check caught extra EOF blank lines; the final documentation commit removes them with no semantic changes.
- Actual repaired WinForms/WebView2 host, isolated non-input Windows desktop: **7 native checks passed**, final exit 0 in **15.937s**, input desktop Default unchanged. Real system import/export dialogs; DPAPI save/restart/forget; new Node/session restores; CapturePreview evidence reviewed. Initial checkbox uncheck timing defect was fixed; failed attempt retained honestly.
- Controlled application external counts **0 model / 0 tool / 0 course webpage / 0 DNS**; dummy only, true key and global ledger untouched. Evidence scan contains no dummy secret plaintext. No repeated full check or ZIP/runtime build/copy.
- Environment: 1440×900 / 96 DPI, Fixed Runtime 156.0.4314.58, SDK 1.0.4314.35, native exe hash `cba8fd62069fd295410611a05418c31584d158099c1620afc2ea4aff902d079a`.
- This is an independent panel fixture using the real application handlers with test-origin transport, not final workspace integration or proof of a remote key's validity. 1366×768/125% DPI, actual full draft flush, L5 integration, real model/course calls and final ZIP remain n06/n07/g01 responsibilities.

Evidence: [verification.md](../../../work-products/first-four-canvas-experience/n05/verification.md), tests/typecheck/eslint logs, native-verification.json, isolation.result.json and four native PNGs in the same directory. No unresolved n05 mechanism or native blocker remains.
