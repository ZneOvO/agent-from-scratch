# n04 handoff — five real workspace tutorial gates

Status: complete — implementation, final media, all node-scoped checks and the protected-byte seal passed. Ready for Manager integration and g01.

Base: 071f4918dbf987745d405a3b3d12c33291729c7b. Product commits: 245dbf691023fa0ef7fab14778846e95bb569a33 (entry integration), e69622d514955f37601713cc92f624ddf1b28fd5 (fullscreen error strip and final media), eedab3613b3a99636a424d4a29fbae747b0e0712 (bounded reward compatibility). Implementation / actual video UI source: 245dbf691023fa0ef7fab14778846e95bb569a33. Later product changes are a reading-write-error strip when L5 is fullscreen and the internal reward expansion compatibility fix; neither changes any of the six recorded ordinary-workspace paths. No plan bytes, published capability definitions, course protocol/limits/evaluation rules, or n01–n03 archival evidence were changed. A separately reviewed internal reward validator compatibility repair is documented below.

## Entry and action guards

```mermaid
flowchart TD
  A[Directory / next level / startup restore] --> B{Original course unlock verified}
  B -->|no| X[Keep current level]
  B -->|yes| C[Select workspace + origin + level + introRevision scope]
  C --> D{Reading load complete}
  D -->|no| L[Inputs closed; show loading]
  D -->|yes| E{Completed by actual pages + Start}
  E -->|yes| F[Normal work; More / Review always available]
  E -->|no| G{L5 initial recovery settled and truly idle}
  G -->|no, L5| H[Existing state / Stop / recovery visible; new work locked]
  G -->|yes or L1-4| I[Three-page mandatory player]
  I -->|Esc| J[Directory; keep position; still unread]
  I -->|Start on last, all visited| F
  F -->|More / Review| K[Modal; cancel gestures; guard edits; Run continues]
  K -->|close| F
```

- WorkspaceApp owns a stable TutorialProgressStore. It explicitly picks workspaceId/origin from canvas workspace identity; server response extras never enter the strict scope. Loading cannot reuse the previous scope's completion. Old grades, seenCompletion, visit and sessionFamiliar remain unrelated to introRevision 1.
- `openLevel` independently verifies catalog availability/current L4 completion. Canvas business locks still protect navigation, with one explicit exception: returning from a read-only earlier level to the L5 controller that currently owns the workspace, so its status and Stop remain reachable. The exception does not unlock edits or Start.
- CanvasWorkbench keeps its documentKey and TeachingCanvas mounted. Suspended actions return before semantic mutation, while move-cancel/curve-cancel are accepted as nonsemantic gesture rollback. The n01 gesture/RAF cancellation and inert seam remain intact.
- Accepted Run POSTs are always adopted/observed while scope is current, even when More opens before the response returns. Suspension is checked before dispatch, separately from scope freshness after acceptance. Stop remains the original Run action, with no restart or configuration rewrite.
- Restore's read-only lookup rechecks suspension before mutation. Once configure begins, More and Review are disabled at both button and action entry until configure plus local graph/method commit finishes; accepted configuration is not abandoned halfway.
- L5 retains the services/controller WeakMap identity, hidden mounted SessionWorkspace, observer, heartbeat, accepted preset intent and original successor/queue policy. The mandatory tutorial waits for initialization/recovery settlement, phase idle/paused, canEdit, no activeSession/recoveryStage/unsaved results. Starting, unknown, confirming and saveFailed are not idle. Tutorial code never invokes cancel/resume/nextTask.
- L5 edits, new sessions/renames/deletes, inputs/templates, continue and delivery confirm are guarded. Preflight rechecks after await and before actual submit/start/continue. Existing Stop/recover/retry-save/original-command query and read-only selection stay available in the required recovery exception. The old LoopEditor cancels pending source/replace presentation without writing its solution or unmounting.
- Optional modal uses the n02 genuine dialog/focus trap. Directory focus only reacts to actual directory opening, preserving the optional opener on Esc. Current-hint buttons select registered topics. Fullscreen L5 has its own More trigger; an outer save error remains visibly retryable after closing the modal.

## Store / flush integration API

- `WorkspaceServices.tutorialStore?`: optional injected TutorialProgressStore; production creates one stable instance above all workspaces. No changes to canvas/session store schemas.
- `useWorkspaceTutorial(store, identity, levelId, entry, deferRequired, onRequiredExit, optionalBlocked?)` returns required/modalOpen/suspended, persistence snapshot and openMore/openIntro/save/retry/exit operations. `entry` increments on a real permitted level entry to reopen an interrupted mandatory intro at its stored page.
- `TutorialGate({gate,directoryRef})` owns the toolbar, outer persistence status and player. It has no Run/configure capability.
- `CanvasWorkbench.interactionSuspended`, `.onTutorial(topicId?)`, `.onTutorialTransaction(active)`: interaction guard, current-hint entry and the accepted restore transaction barrier.
- `SessionWorkspace.tutorialRequired`, `.interactionSuspended`, `.onTutorial`, existing `.active`: distinct unread/recovery locks and optional modal suspension. `SessionKernelEditor` forwards interactionSuspended to LoopEditor.
- The existing single DesktopBridge.registerFlush remains the only native registration: await initialization flight → sessionController.flush even if L5 never mounted → canvasStore.flush → existing desktop flushers (including SessionWorkspace queue/operations/controller flush) → tutorialStore.flush. A failed reading flush throws so native flush.ack is false, never a false saved/close success.
- Reading store waits loads and real IDB transactions. Write failure keeps genuinely completed in-memory reading editable and exposes Retry outside the modal; retry success establishes durable state. Fullscreen error-only strip sits below the top status/Stop area and beneath the dialog top layer.

## Verification and retained evidence

All paths below are relative to docs/work-products/canvas-onboarding-refinement/n04. Commands, exact exit codes and test counts are in commands.json; failed attempts and their diagnoses are retained in verification-attempts.md and attempts/.

| Evidence | Directly observed coverage |
| --- | --- |
| entry/2026-11-02T07-28-30.519Z/result.json | Five startup scopes; actual visible pages/Start; Esc/resume; seen-last without Start remains locked; old nine-case methods/drafts preserved; programmatic Add and keyboard cannot bypass; More topics/return focus; no dispatch |
| entry/.../connect-model-intro-1440.png and -1366.png | Actual cold startup first video; no click/window gesture before currentTime 0.402643, paused false, muted/defaultMuted true, volume 0; footer visible |
| entry/.../{compose-messages,call-tools,build-loop,session-control}-intro-{1440,1366}.png | Actual remaining four mandatory entry surfaces |
| inflight/1793603593884/result.json | Delayed accepted Run kept/Stop same Run; delayed restore lookup cancelled; accepted configure blocks both tutorial entries and finishes canonical graph/method; L5 source→More/Esc→old target does not connect, newly selected source works; directory-expanded focus returns |
| canvas-workbench/browser-journey.json | Empty canvas, seven original public cases, durable replay and restore; real reading and 1440/1366 canvas geometry |
| canvas-loop/browser-journey.json | Original nine public cases, three L4 rounds, L5 inherited first two rounds + run/stop/recover, all driven by actual reading events |
| workshop/attempt-01/verification.json | 11 original workshop regressions: frozen evidence, methods, graph/route/name undo, preflight failure, actual I/O activation identity, stopped/failed/latest/cross-scope reader behavior, real profile reopen; no reading calls |
| workshop/attempt-01/reads-verification.json | L1 actual output, L3 declaration/result details, L4 related lines; four read checks and zero calls |
| level05/observations.json and full-journey.log | Full original five-round journey exit 0 (1 test, 9.0m / 9.3m total): A/B pass, invalid A rejection, repaired A pass, reward expansion, both printable papers, changed-config rejection, captured request/kernel location, fullscreen focus and immutable completion after deleting B |
| level05/recovery.json | Fresh-service recovery test: active A/select B/More same Run, read-only L1 return, unread upgrade deferred until idle, new-task lock, same Run reload, save-only retry, paused queue, stop, two tabs and server/new-signer restart |
| fullscreen-save/1793605307762/result.json | Actual IndexedDB writer failure while fullscreen More; Esc leaves visible outer retry, durable retry succeeds without leaving fullscreen |
| apps/web/tests/platform-initialization.test.tsx | Real page events plus native-bridge mock: initial recovery prevents early close acknowledgement even without L5 mounted; failed reading ack=false; successful retry ack=true |

Full L5 and recovery ran separately against fresh independent services: each command passed one test. Full L5 used 22 local fixture model calls; recovery used 4; external model/webpage calls were zero. Gates 1–6 in level05/fixture-release-1793606302399.json each released exactly once. All owned fixture ports were verified closed afterward.

The main focused test group passed 4 files / 50 tests. The additional affected editor/input/teaching/flush group passed 5 files / 37 tests (groups overlap; do not sum as unique). Typecheck, affected ESLint, dependency-boundary check and web production build passed. The final affected ESLint command and all 34 source paths are fully expanded in affected-eslint.json and commands.json. Full pnpm check, Windows packaging, native WebView2/DPI and final ZIP gates are reserved for g01.

## Bounded V10 reward compatibility repair

The full current-canvas L5 journey exposed an existing reward expansion gap after successful A/B evaluation: SessionControlConfig still rejected six v2 primitives already permitted by sessionControlRules. Manager approved the narrow repair within V10. Its internal superRefine now accepts only input.current, input.history, system.prompt, tools.define, history.read and branch.tools at CANVAS_VERSION 2.0.0 in addition to the untouched legacy list. No registry definition, public schema, version, runtime, availableCapabilities, scoring, budget or identity algorithm changed.

The focused regression constructs the real current canvas loop, imports it, advances all five rounds, then compiles and expands the reward with identical flow and bindings. It also rejects unknown kind, wrong versions of each added kind, wrong result/finish, and missing each of the four required session primitives. Before/after files in reward-compatibility/ compare the old published definition, full compiled result, reward and expansion by SHA256; all four are identical. The two-file regression group passed 25 tests. The complete browser journey retains reward expansion and every later print/history/configuration rejection/completion immutability assertion. Failed browser evidence remains in attempts/level05-08; it is not counted as a passed run.

## Final media

Catalog remains contentVersion 1.0.0 / introRevision 1: 15 mandatory + 49 detail pages, 22 ordered topics, 31 motion pages, 26 illustrations, 7 placements / 6 independent videos. The original catalog SHA256 remains 6052a3ff54e385ac3d28638b564148007c9d1fb21d3ef92ac43721363f0cf150. Page mapping is unchanged from n03/page-media-map.json; media-manifest.json resolves every page to final bytes and fallback.

All six recordings were refreshed after the real entry/bar layout froze. Videos are real product frames from a new deterministic local service; annotation is an actual-event pointer, not fabricated UI. Diagrams retain their n03 source. Raw frames and new profiles remain under D:/CodexTaskData/canvas-onboarding-refinement/n04. L5's rejected pointer-following attempts are retained, with final stable sidebar/input regions and complete creation dialog described in video-process/l5-sessions.json.

| Clip | Size | Seconds | Bytes | SHA256 |
| --- | --- | --- | --- | --- |
| l1-connect.webm | 1120×450 | 15.24 | 530264 | bd7780fd3a28f0b01c70a93b730711152d523031ae16a276545da6a1171effb9 |
| l1-connection.webm | 640×360 | 15.92 | 303752 | f0aa20ec06c5c99825c06419ce444744c50281b73b760b4111e45c5acce424be |
| l2-history.webm | 640×360 | 10.56 | 265766 | 3f57fb428312278d7c1e3f291b6481554c9104ed9d1ebc2dd5d21fc8794ee4f5 |
| l3-results.webm | 640×360 | 16.16 | 481558 | 6df26c6921800cc802b9800020cf3d8f589b238c6035a87d67a0217101277cfa |
| l4-layers.webm | 800×360 | 10.32 | 188693 | b4eff4169cda50de8f7549958ef1e8cbc06c1208973a46cff34cf2df3cfcef09 |
| l5-sessions.webm | 640×360 | 19.36 | 330095 | 66187b7117c29307532a02b06f272e0aa82e72e14f746e158df6a4da90e1c2b6 |

Final media totals: 163 files / 3,418,334 bytes, manifest 179,793 bytes; media-only ZIP estimate 2,959,591 bytes. Source/dist/manifest byte identity is in dist-integrity.json. This is not the formal Windows package size. All clips use VP8 WebM, 25fps, no audio; six fresh contexts observed natural full loops, actual changing currentTime, then old element paused with src removed on real page change. Broken-codec fallback remained readable. Six 1366×768 player checks kept footer visible; minimum video scale 0.8669. Owner and Manager reviewed the final contact sheets, including L3 request URL/identity and L5 full A→B create/topic/input→A path. No need to rerender unchanged diagram content.

Reproduce via tests/integration/canvas-onboarding-gate/README.md. Ports: actual app 5184 + fresh recording fixture 3194, workshop 3199, full L5 30905/30906; services/data/limiter budgets are independent. Node 24.19.0 / approved pnpm 11.19.0; independent D node_modules with cached C package store only. TEMP/TMP and browser/recording data are process-local D paths. jsdom preload was used only for test processes. No global configuration, user profile, personal key, login, real model/webpage tool request, push or publication.

## g01 handoff boundaries

- Run the formal full checks and production WebView2/Windows ZIP gates; this node claims headless Chromium/Edge and a native bridge mock only.
- Keep the single native close flush chain. Test a persisted L5 active/unknown workspace with unread intro revision before entering idle; do not inject completed=true.
- Use read-tutorial.mjs or equivalent real media-ready page events; old visits/grades/familiarity must not stand in for reading.
- Existing GET rate limit remains 240/min; accelerated five-round test intentionally waits three actual 61-second idle windows and uses a 660-second total test budget. Only the fixture's idempotent release control can retry a connection reset once; no production POST gained retries. fixture-release-*.json shows each held gate's actual release.
- The exact UI recording source is 245dbf6, not the final evidence-only commit. Later error-only fullscreen CSS and internal reward validation leave all recorded ordinary paths unchanged. Final video SHA and catalog SHA, not timestamps or earlier attempts, define the delivered media.
- Approved plan files may remain marked M because original LF bytes were restored after Windows checkout; they are not staged or modified by this node.

## Final byte seal and commit relationship

Evidence commit: 243df81df820e2a7b9c3042576ab21ce5a3d8ad6. Sealing-tool buffer fix / sealed source commit: efec0b62b992e27dd2300b90d44398501abc1a41. Final command `TUTORIAL_EVIDENCE_NODE=n04 node scripts/tutorials/verify-git-bytes.mjs` exited **0** and compared **482 files** across worktree bytes, Git blobs and a fresh `git checkout-index` export at `D:/CodexTaskData/canvas-onboarding-refinement/n04/checkout-lbxyN7`. Scope includes every tracked tutorial asset/catalog/maker-source file and all n04 evidence (including retained large failure traces); it is not a claim that every repository source file was byte-tested. Catalog SHA remains `6052a3ff54e385ac3d28638b564148007c9d1fb21d3ef92ac43721363f0cf150` and matches the final manifest. Detailed per-file SHA results are in `docs/work-products/canvas-onboarding-refinement/n04/git-byte-verification.json`.

The following seal commit adds only that generated verification result and this final handoff text; no product, media, earlier checked evidence, or plan bytes change. The result necessarily names the preceding sealed source commit rather than its own future commit. The earlier 182-file media/source preflight is retained separately and is not substituted for this 482-file final pass. All owned service ports are closed. Native WebView2, Windows packaging and full pnpm check remain explicitly assigned to g01.
