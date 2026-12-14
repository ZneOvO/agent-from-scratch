# n01 execution review

Status: independent implementation and committed evidence reviewed. Implementation commit `75df9079ca1ab57e9f637a0c5558bf671515bf9b`; final node handoff commit `beea4f62f0de35d02c085edc166812f6691e7c55`. n01 is not accepted or integrated because the approved real-page capacity gate is unmet. Owner has stopped writing; the node worktree and index are clean.

- Baseline: `9c01ee054b3c6f2acb30453cbddc5d0e2fe1d2aa`; initial `pnpm check` passed 31 files / 364 tests, lint, typecheck and build.
- Owner reports full `pnpm check` passed 35 files / 403 tests, lint, typecheck and production build. Subsequent sizing fixes passed targeted checks; final five-module regression passed 19 files / 223 tests. These counts overlap and must not be added.
- Final shared-limit factory and capacity checks passed 2 files / 5 tests, followed by final typecheck and lint. Committed `docs/work-products/level-04-build-loop/n01/verification.json` records test timing and scope; final `docs/handoffs/level-04-build-loop/n01/handoff.md` records interfaces and recovery commands.
- Manager compared the full definitions of all nine legacy `@1.0.0` capabilities against the preserved baseline: all SHA-256 hashes match. See `legacy-definition-check.json`.
- Manager inspected controlled batch registration/counting, original response identity checks, ordered result association, append deduplication, shared wire serialization, composite expansion and their targeted tests.
- Manager identified and returned two sizing-script issues to the Owner: lost HTTP/timeout classification and understated worst-case page repetition/batch overhead. The current source retains structured failure diagnostics and enumerates 56 legal four-request paths with separate byte maxima; targeted regression coverage was added.
- Required real extraction remains unavailable: both Python pages returned `OUTBOUND_ADDRESS_BLOCKED` before HTTP dispatch. System DNS and explicit DNS lookups returned reserved address `198.18.0.44`. Existing public-address validation remains intact.
- R07 real-page extraction, measured public context capacity and transfer compatibility remain pending. No invented capacity constant or test fixture is accepted as real measurement evidence.
- No model requests were dispatched. The credential-source question remains unanswered.
- The primary master checkout remains at `2ba9215409583a71cb51c1b9a1ef6c2e7947649e`; all 55 baseline file hashes match and its index remains unstaged.

Resume by establishing a network that resolves and reaches the target pages through the unchanged controlled transport, then run the node measurement command, finalize the measured public capacity, review the resulting evidence and integrate n01 before dispatching n02/n03. Do not change the approved plan digest, network policy, request budget or final-merge authorization.

## Resumed acceptance, 2026-09-30

The historical blocker above is resolved. The unchanged controlled extraction script succeeded for both specified pages at 17:30:47Z. Manager reviewed final node 0cb2467c07d601203ad7b0be8ccfb1425174fa08, the saved complete page evidence, recomputed digests/code blocks, capacity replay, public limit diff, and targeted test coverage. Capacity is fixed at 197632 code points with 37171 margin; API/trace estimates fit existing limits. The node is clean and Owner has stopped writing. The final 13 targeted tests, typecheck and changed-file lint pass; no repeat full suite is needed for this bounded capacity freeze. n01 is accepted for integration. Downstream nodes still require their own acceptance and final g01.

User explicitly authorized api_key_fortest.txt; no credential has been read and zero model requests have been made. User also authorized the exact api.deepseek.com DNS exception. Active merge/runtime files were backed up, validated by Mihomo and reloaded with HTTP 204. Public DNS now returns 27.21.228.118 and 119.96.17.175; mode/port/TUN and the application public-address guard remain unchanged. See model-network-repair-2026-09-30T17-44-28-302Z/repair-summary.json.

## n03 acceptance

Reviewed final node 77f7b3a7bc290c3bd6af06194df2f96d6f7eb393 against base 50b4fa797ff5e90cca3a45f2854d8ba957935635. Only the scoped loop editor/harness and node documentation/assets changed. The branch is clean and Owner stopped. Manager inspected pure connect/disconnect/predicate adapters, controlled solution updates, presentation isolation, runtime lock, diagnostics/code projection, responsive CSS, browser assertions, desktop and narrow-container screenshots.

Initial 5 adapter and 6 Playwright tests, typecheck, scoped lint and diff check passed. Manager returned one interface gap: local-only layout/selection could not participate in required editorState restoration. The same Owner added optional controlled serializable presentation state plus an independent callback and 2 focused restoration tests, with typecheck/scoped lint/diff check passing. The new tests cover remount, supplied restore state, stale scope selection and no solution mutation from presentation changes. No escalation was used. Evidence is sufficient without repeating unchanged broad checks.

n03 accepted within its scope. It is a detailed editing panel with >=320px recommended container width; n04 must use controlled presentation props and functional/atomic patches, and validate the real workspace docked/fullscreen layouts. Standalone test harness does not prove production rounds, persistence, real requests or completion.

## Reopened n01 R11 continuation case

n02's deterministic integration work found an untested composition boundary after its first 52 new checks passed: wrapping the completed third-round flow in tool.loop@1.1.0, then wiring done/result to an outer finish, expands an outgoing edge from the inner finish and fails EXIT_COVERAGE. A standalone terminal composite is insufficient proof of continuation composition. n01 is reopened for an ordinary scoped repair by the existing backend Owner after the independent n02 checkpoint. No escalation has been consumed; no frontend or application-layer bypass is accepted. n04 dispatch remains gated on the repaired upstream dependency and n02 acceptance. Existing R07 real measurement evidence is unaffected.

## n02 independent implementation review

Reviewed clean result `ecf9108db1555251e9d36960cc88c38b052d23ce` against its fixed base. Scope is limited to course/backend registration, budget resolution, authenticated evidence, course/version documents and deterministic fixtures/tests. The plan, lockfile, legacy capability versions and frontend were not changed. Manager inspected the three visible round skeletons and migration, explicit missing learner connections, selected-budget resolution, same-session first-round retention authentication, same-run final-response/page/card judgement, and import/reward helpers.

Evidence records the required 17-file / 221-test suite plus final targeted 2-file / 56-test verification, typecheck and scoped lint. Counts overlap. Actual request observations are carried in the existing evidence observations and reauthenticated from the trusted source; they do not establish an independent client evidence channel. Static `/compile` remains default-four because the frozen request has no input; n04 must use selected rules for its execution preview and server preparation fixes the same selected limits. Teaching helpers control progression only; the server authenticates the saved first-round source again.

No n02 implementation defect remains in this review. Acceptance/integration is held until the original n01 Owner fixes the recorded R11 continuation failure, followed by a targeted replay of the saved n02 repro on the combined candidate. The historical failing evidence will be retained. No real model requests or credential reads have occurred.

## n01 R11 repair acceptance

Accepted clean, stopped Owner result `0c35517b6eb9ec0fbe9a5870d75207d215bf3350`. Manager inspected the complete two-source-file change and tests: only specific control edges created by registered composite exit mappings receive compilation-local continuation authority; original/internal finish edges and duplicate destinations still fail. Nested expansion and a composite successor preserve the edge authority. No public schema, capability definition, runtime or network semantics changed.

The new direct/projected execution tests consume the actual component result, compare original request IDs/messages/state/budgets, and replay the saved n02 topology against its unwrapped version. The required affected-module regression passed 21 files / 241 tests; targeted compiler/runtime/projection checks passed 3 files / 20 tests, with typecheck/lint/diff check passing. These test counts overlap. Existing capacity evidence remains valid. Integration will be followed by the original n02 saved repro on the combined candidate; n04 remains queued until that succeeds.


## Combined dependency candidate

The original n02 saved repro passed on integrated candidate `6424212170ea05b02e082bc9e309efd5decb4930` with exit 0 and result.ok true. See `integrated-composite-replay.json`; the original pnpm banner/stdout is retained as `.raw.log`. Both n01 and n02 are accepted and integrated alongside n03; historical failure evidence remains untouched. This unlocks n04.

## n04 acceptance

Reviewed fixed result `0c30b0294f56a5ad86ee48b1a61723244e35753a` against `e68da1f6751b23a07b46f0615913c47ce71eb04b`; Owner is stopped and node worktree clean. Scope is the official frontend integration, store, loop editor corrections, deterministic acceptance assets and node documentation. Historical release assertions and evidence bytes are preserved. Old workspace fixture version literals now use shared VERSIONS, resolving drift against the approved course/product bump without deleting behavioral assertions.

Manager inspected controller/store/evidence/merge code during implementation, final state/stop barriers and reward source, targeted counterexample tests, real React browser assertions, 1440px wiring and 390px cards screenshots. Returned preparation/restore/late-response/rapid-edit/single-flight-stop and live-activity findings are resolved and covered. Reward limits now come from the actual frozen execution-profile dependency. Full required frontend suite passed 84 tests in 6 files; final 13-test rerun overlaps that count. Official level04 browser passed 1 complete three-round case; n09 passed 3; workspace passed 10 with 1 pre-existing OPFS skip. Typecheck, scoped lint and build passed. Evidence is sufficient without repeating these checks before the explicitly required final gate.

The OPFS skip retains its historical headless-handle failure explanation; this node did not re-verify that environment limitation. Vite chunk size warning remains. No key was read and all model evidence here is deterministic test origin. Real supplier validation and the complete fixed-candidate gate remain mandatory in g01. n04 is accepted for integration, not final release acceptance.

## g01 input-control finding and bounded n04 repair review

The first enabled real runner was blocked by its pre-dispatch budget guard: UI selected six but the start input still carried four. No model request or reservation occurred; the authorized credential was read once. The initial failure and ledger remain preserved under g01 real/pre-dispatch-limit-failure. Independent headless React reproduction confirms the configuration defect rather than a network failure.

Manager returned the issue to the same n04 Owner without escalation. Reviewed the bounded frontend change: handlers capture value/checked synchronously before queued writes; text inputs maintain immediate local keystrokes until durable writes settle. This also closes the related consecutive-character loss case. No runtime limit, external transport or judgement was loosened. Owner reports both final browser cases passing: selected2/6 persisted across tabs/reloads and sent in actual start input; character-by-character endpoint/model entry; checkbox/config agreement; complete three-round evaluation with fixedInput and frozen execution-profile both six. Typecheck, scoped lint and build passed. Acceptance awaits fixed clean repair commit, then the gate will replay only affected paths.

Independent g01 checks before this repair passed pnpm check (42 files, 498 tests), all five browser configs (23 passed, one existing OPFS skip), production four-level scope/default-binding zero-start smoke, and actual old-export preservation/migration. Manager reviewed production smoke source and screenshot, legacy migration source and output. The legacy output checks all exported rows in 12 tables; schema creation includes 13 old stores, without claiming a historical credential-handle row was exported.

Accepted clean stopped repair `8b5c40db4c6ff49f6142ea84fec9507dc0a5e206` after verifying its scope and final handoff/evidence. Only loop.tsx and its browser test changed in product/test source; all new evidence is in config-repair and historical artifacts are intact. No new reasoning escalation was used.

## Real runner report-read failure and remaining-budget recovery

After repaired candidate `279b1d13390414608921a4a9e0e9fcbd78d416b5`, the production run start succeeded and reserved one teaching request. The acceptance script's Node GET omitted Origin, received a local 403, then closed the nonpersistent browser/application before saving reports. Process/port are gone; only the submitted solution, failure screenshot and ledger survive. The screenshot's budget count does not prove actual dispatch. Actual sent/usage remain unknown and the original reservation remains permanently charged at its upper bound one. This is an acceptance-script defect, not supplier/network evidence.

Manager rechecked the approved manifest's explicit limits: maximum14 total model requests, maximum2 final attempts, maximum2048 output/request, stop on success and no automatic runtime retry. An explicit repaired-runner recovery can remain within those limits by preserving the old one-request uncertainty and reserving teaching1 + teaching1 + final<=6, with any second final capped at the remaining<=5. This changes no user spending ceiling, model, task or production retry behavior. The runner must first pass an isolated no-fee full-path rehearsal and Manager review; no real restart is authorized before those conditions. The single recovery decision is recorded in g01-inputs and events, without rewriting the approved plan or resetting accounting.

## Real three-round acceptance review

Real supplier/browser acceptance passed once on fixed candidate `d6739aacc7952d4bd8bb6671226ca00faa4178ca`, using the exact historical third-level snapshot and its deepseek-v4-flash/options={} binding. Teaching rounds each sent one model request; the fresh final two-page task sent two model requests and two successful webpage calls, ended normally with the correct two JSON cards, and passed same-run evaluation `a2bba8db-bc25-422c-a5d1-a50abc809135`. The actual completion snapshot is saved.

Manager independently recomputed all14 saved request/result content digests and byte lengths and matched their real-origin call refs/run IDs. Verified the same completion/evaluation identity, successful ledger lock, and frozen limits (selected6, output2048, context197632). Inspected actual desktop1440 and narrow390 card screenshots. Actual pages contain16039/35642 code points; the three-field tool projection, exact teaching history and actual reward/test-only inheritance proofs are preserved. This review issued no new model or webpage requests.

Confirmed real model calls total4, known usage input20423/output687/total21110. The original unrecoverable call remains actual/usage unknown with one permanently consumed upper-bound reservation; actual total is therefore4–5. Total conservative reservation is9 of14, formal final attempts1 of2. Success locks further calls. Remaining work is final documentation, handoff review and integration, not additional supplier sampling.

## g01 final acceptance

Accepted stopped, clean gate result `50c06cf803c88bc07eec84c19f322d6247f64875`. Final release notes, node handoff and R01–R14 index now identify concrete passing evidence and accurately describe both prior failures, known/unknown request accounting, retained skip and chunk warning. Manager verified no product/source/dependency changes beyond the separately accepted n04 repair; all four current dist file hashes match the recorded build; all local links in the three delivery documents resolve. The built runnable artifact remains in level04-g01, with explicit pinned-runtime start instructions.

All required nodes and R01–R14 are satisfied, including the original two-page real sizing and real first-to-second teaching history plus final two-page same-run pass. Original primary HEAD/index and all55 baseline file fingerprints remain unchanged. No final master merge is authorized. Merge this gate result into the isolated task candidate, then set ready_for_user_merge_decision and preserve all worktrees/evidence for review.
