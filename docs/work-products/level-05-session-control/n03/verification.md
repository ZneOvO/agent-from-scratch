# n03 verification evidence

The initial sections below record the original isolated n03 delivery. Their protocol-fake results did **not** establish compatibility with n02. The real HTTP repair evidence at the end supersedes acceptance/idempotency and terminal/recovery claims from that fake.

Environment: Windows PowerShell, Node 24.19.0; repository lock unchanged. Initial `.tooling` directory was absent, so the first exact pnpm invocation returned ENOENT without installing anything. After creating the empty ignored tooling directory, `pnpm --dir .tooling dlx pnpm@11.19.0 --dir C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/level05-n03 install --frozen-lockfile` succeeded with all 266 packages reused from the existing store.

## Commands and observed outcomes

- `node node_modules/vitest/vitest.mjs run apps/web/tests/session-control.test.ts`: latest pre-completion-contract run **32 passed**, 1 file, 3.19 seconds. All HTTP calls use deterministic in-process fetch transport; model/tool counts are controlled protocol test counters, not claims of real provider execution.
- `node node_modules/vitest/vitest.mjs run`: first broad run found 3 failures (new expected DB version and a credential-test synchronous transport assumption). Adjusted the old migration expectation from 2 to 3, and restricted workspace-identity initialization waiting to legacy run/evaluation startup so credential bind timing stays unchanged. Follow-up broad run: **47 files, 561 tests passed**, 55.93 seconds. Later added focused cases are recorded separately, not added to this count.
- `node node_modules/typescript/bin/tsc --noEmit`: passed after the controller/storage/API additions.
- `node node_modules/eslint/bin/eslint.js .`: passed.
- `node scripts/check-boundaries.mjs`: passed.
- `git diff --check`: passed; Windows CRLF conversion notices only.
- `node scripts/build.mjs`: passed, 176 modules, existing bundle-size advisory over 500 kB. No runtime production/browser claim follows from that build.

## Local transaction / protocol counterexamples

| Boundary | Deterministic assertion |
| --- | --- |
| R03 independent durable sessions | v1 and v2 populated key retention; stable workspace across concurrent opens; unknown v8 retains data and errors; independent A/B selection |
| R04 complete group | schema rejects partial tool groups; checkpoint CAS verifies canonical digests/scope; complete group/input/evidence/head commits together; duplicate checkpoint produces one group |
| R05 atomic failure | injected QuotaExceededError during physical blob write aborts preceding consumption/evidence writes; head stays revision 0; rewrite of same bundle succeeds |
| R06 acceptance/consumption | lost submit response and lost confirm response resolve using same command; one input; zero model calls before consumption acknowledgement; ineffective consumed input remains ineffective across refresh |
| R07 supplement boundary | late supplement after completed response is rejected and retained as pendingSubmit text; teachingPreset stays ordinary submit; edit losing to consumption retains original edit and current consumed state |
| R08/R09 ownership | two simultaneous reservations have one winner; timestamp cannot steal; old draft writes fail while lease held; broadcast invalidates second tab's edit permission without changing selected session |
| R09 connection fencing | held checkpoint response returned after takeover cannot advance head, acknowledge or interrupt new connection; same payload under stale generation is refused; same Run modelCalls stays 1 after refresh and repeated ack |
| R10 save failure | persistence rejection seals Run; retrySave writes obtained material, leaves phase paused, sends no confirm/start, and modelCalls remains 1/toolCalls 0; input-ledger failure also seals |
| R10 unknown startup | stop before first response sends no model call; unseen start receives a tombstone before lock release; late start produces 0 starts/0 calls; lost start plus backend restart resolves via cancelStart, never replay |
| R14 restoration | browser shutdown retains ownership; reconnect preserves same runId/fence/configuration; follow-up stays paused in local/server ledger; backend restart or terminal long-loss state restores paused data and requires manual new Run; consumed input cannot be selected again |
| R15 immutable delivery | saved submission holds full arithmetic and conditionals histories/evidence; deletion and blob garbage collection do not remove self-contained graded source bytes; immutable submission rewrite refused |
| R17 capacity | >16 MiB archive including 4.2 million non-BMP characters survives bounded UTF-8 chunks, per-chunk and whole canonical digest checks, total byte check and exact round trip |
| Trace independence | explicit clearTrace leaves full saved history/evidence intact; trace tables never participate in checkpoint storage or source deletion |

The fake service is intentionally confined to browser protocol effects. Actual HMAC signing/key-loss verification, complete runtime tool scheduling/ordinary-answer supplement consumption, server grace/ack timeout enforcement and original model-budget enforcement are not reimplemented here. n01/n02 tests cover those execution invariants; n06/g01 must verify the final real HTTP join. Browser state asserts that no reconnect or save retry issues a new start/provider action. UI teaching/layout and real A/B scoring remain downstream.

## Final completion-contract follow-up

Manager integrated the shared completion contract at `31f6e2f9624a43bc23852ae3f59fbe729ea5ada4`. `SessionSubmissionResponse` now retains the backend-issued nullable `evaluationReport`; the browser does not synthesize it. The deterministic completion fixture supplies separate A and B Run identities with complete call records and both authenticated content archives. The test stores the submission, invokes the unchanged `IndexedWorkspace.applyCompletion`, deletes both sessions, collects unreferenced blobs, clears both traces and verifies both Run identities and full source bytes still exist in `CompletionSnapshot.evaluationSnapshot.sessionSubmission`. Reapplying the same report retains exactly one completion snapshot.

Final focused command: `node node_modules/vitest/vitest.mjs run apps/web/tests/session-control.test.ts packages/contracts/tests/session-completion.test.ts` — **2 files / 34 tests passed**, 2.66 seconds. Final full-tree typecheck, eslint and dependency boundary also passed after this shared patch. No test counts are summed across runs. The independently integrated n05 files were not modified by this owner.

Final affected regression command: `node node_modules/vitest/vitest.mjs run apps/web/tests/session-control.test.ts packages/contracts/tests/session-completion.test.ts apps/web/tests/store.test.ts apps/web/tests/client.test.ts apps/web/tests/credentials.test.ts` — **5 files / 65 tests passed**, 3.22 seconds. A final fixture refinement distinguishes lost checkpoint acknowledgement from lost consumption acknowledgement; the checkpoint test now asserts two same-checkpoint confirmations, one stored group, one model dispatch and zero tool dispatches. That final focused rerun was **32/32 passed**, 3.28 seconds. Final `tsc --noEmit`, scoped eslint and shared boundary check passed.


## n03 repair: real n02 HTTP assembly (2026-10-02)

Base: integrated candidate ac2ca67c4534420adeab5ce703cd06a594c23bed. The new apps/web/tests/session-http-join.test.ts runs the actual createApplicationCore routes/coordinator/runtime, HttpSessionApiClient, SessionController and IndexedSessionStore with fake-indexeddb. Model/tool transport is the existing explicitly test-origin deterministic wire dispatcher from tests/fixtures/level05/application.ts; requests counts measure actual runtime adapter dispatches, not browser-fake counters. One case opens the real Fastify server on loopback for SSE and uses the actual streaming client. No external provider, credential file, or paid model is involved.

### Initial red evidence

Command: node node_modules/vitest/vitest.mjs run apps/web/tests/session-http-join.test.ts --reporter=dot. Before repair, all five original cases failed:

1. Submit reused its command ID for a different confirmation body: SESSION_COMMAND_CONFLICT.
2. Terminal archive lacked final signed report evidence; recovery uploaded the incomplete archive.
3. New initial input after completed Run carried its obsolete connection: SESSION_RUN_ENDED.
4. Automatic successor prepare exposed starting-* but the controller queried it as a registered Run and/or released ownership early: SESSION_RUN_ENDED.
5. Local checkpoint rewrite advanced local revision to 1 while server revision stayed 0; the real-HTTP revision equality assertion failed, exposing the subsequent start revision conflict. The repaired case also executes the explicit manual continuation.

The initial independent bug-2–5 setups used the fixture's real submit+confirm routes to bypass bug 1. All repaired setups now submit through the actual controller. Envelope comparisons use envelope IDs or content digests rather than relying on IndexedDB key iteration order.

### Repair boundaries and evidence

- Submit/edit operation and persistence confirmation have separate IDs, durably associated before confirmation. Lost confirmation response resolves the original operation's authoritative current input. An unreceived confirmation reuses its persisted identity and does not resend the original submit body.
- Final archive reconciliation atomically retains actual backend RunReport, authenticated envelopes and exact content blobs; it does not synthesize configuration or reports. Idle refresh reads any completed remote signature before restoring local material. Final-report transaction failure keeps ownership and unsaved state.
- Terminal input/edit requests use null connection. Real reconnect increments generation, preserves Run identity, pauses follow-up, and fences the held old checkpoint response.
- Terminal status alone never releases the lease. WorkspaceStatus selects the actual automatic successor, retains a starting lease while prepare is pending, and requires workspace idle before release. Polling remains active even when old SSE ended on terminal; real loopback SSE drives two actual Runs and captures both report signatures.
- Save retry only writes previously acquired consumption/checkpoint/archive material, waits for true idle/terminal, then restores its signed archive to align server revision. It performs no checkpoint confirmation, consumption confirmation, start, or provider dispatch. Retry leaves execution paused; only an explicit new input and manual continue dispatch again.
- Actual counts: checkpoint failure/rewrite remains one dispatch, manual continuation reaches two; consumption ledger failure/rewrite remains zero, manual continuation reaches one; terminal report rewrite remains one; reconnect stays one; automatic two-task SSE reaches exactly two.
- Old protocol fixture now fingerprints complete command bodies, caches mutation results, queries current input state, requires independent confirmation IDs, clears acknowledged barriers, and models archive replacement. Lost checkpoint acknowledgement causes one server mutation, rather than the old fake's two. Fault injection remains useful for IDB aborts and delayed callbacks, but is not used as the server compatibility oracle.

During the joined test extension, all three heartbeat/stop/reconnect calls against a real automatic successor's starting-* identity failed with SESSION_RUN_ENDED. This was reported to Manager for a serial n02 repair; no n03 backend edits were made. A related terminal-signing handoff stop condition was also reported. Manager integrated the n02 repair as e34f5a73095e0076d481a6f1454aa97e994913df; the client accepted that fixed candidate without modifying backend files. The terminal-signing counterexample delayed only the real authenticator report issue, observed completed while workspace remained active, sent explicit stop, then released signing: before the backend fix actual dispatches were 2 (expected 1); after the fix dispatches remain 1 and the queued task is paused.


### Final repair verification

- node node_modules/vitest/vitest.mjs run apps/web/tests/session-http-join.test.ts --reporter=dot -t 'successor prepare supports|terminal signing' — **4 passed / 13 excluded by name filter**, 10.37 seconds, against e34f5a7.
- node node_modules/vitest/vitest.mjs run apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts packages/contracts/tests/session-completion.test.ts apps/web/tests/store.test.ts apps/web/tests/client.test.ts apps/web/tests/credentials.test.ts --reporter=dot — **6 files / 82 tests passed**, 40.93 seconds. This includes all 17 real HTTP/SSE join cases and all 32 strict protocol/IDB fault-injection cases. Counts are not summed across runs.
- node node_modules/typescript/bin/tsc --noEmit — passed after the final repair.
- node node_modules/eslint/bin/eslint.js apps/web/src/workspace/session-controller.ts apps/web/src/workspace/session-store.ts apps/web/src/workspace/session-db.ts apps/web/src/api/session-client.ts apps/web/tests/session-control.test.ts apps/web/tests/session-protocol-fixture.ts apps/web/tests/session-http-join.test.ts — passed.
- node scripts/check-boundaries.mjs — passed.

No full browser-page, production provider or curriculum certification is claimed. n06/g01 still owns those checks. No dependency versions or lockfiles changed; no worktree/branch merge, backend source change, state/events write, model upgrade, real credential read or external provider call was performed by this owner.

Final narrow rerun after removing the obsolete terminal-only persistence-rejection special case: node node_modules/vitest/vitest.mjs run apps/web/tests/session-http-join.test.ts --reporter=dot -t 'terminal report transaction|retrySave|consumption write failure' — **3 passed / 14 excluded by filter**, 12.96 seconds. git diff --check passed (Windows line-ending notices only).
