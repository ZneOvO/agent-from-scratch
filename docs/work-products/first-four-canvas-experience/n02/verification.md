# n02 verification

Environment: Windows workspace worktree `first-four-canvas-n02`; Node 24.19.0; all pnpm commands explicitly used `pnpm dlx pnpm@11.19.0`. No production credentials, real model/web calls, browser UI or desktop input. Fake/test origin only; global real-call budget consumed: 0 model / 0 webpage. No model escalation requested.

Commands (all with workdir at this worktree):

1. `pnpm dlx pnpm@11.19.0 install --frozen-lockfile` — PASS, no package/lock changes.
2. `$env:CANVAS_EVIDENCE_DIR='docs/work-products/first-four-canvas-experience/n02/witnesses'; pnpm dlx pnpm@11.19.0 exec vitest run packages/authoring packages/capabilities packages/contracts packages/runtime --reporter=default --reporter=json --outputFile.json=docs/work-products/first-four-canvas-experience/n02/affected-tests.json` — PASS: 18 files / 178 tests; 10 new canvas behavior tests. JSON reporter is committed.
3. `pnpm dlx pnpm@11.19.0 exec eslint packages/contracts/src/canvas.ts packages/contracts/src/capability.ts packages/contracts/src/index.ts packages/authoring/src/canvas.ts packages/authoring/src/compiler.ts packages/authoring/src/index.ts packages/authoring/src/projection.ts packages/authoring/tests/canvas-execution.test.ts packages/capabilities/src/teaching.ts packages/capabilities/src/index.ts packages/capabilities/src/registry.ts packages/runtime/src/runtime.ts` — PASS.
4. `pnpm dlx pnpm@11.19.0 exec tsc --noEmit` — PASS (repository TS project; no full check/build executed).
5. `git diff --check` — PASS.

The new tests execute the real interpreter and generated projection with fake gateways. No schema-only test substitutes for behavioral evidence. Existing authoring projection, continuation, controlled session and tool-loop suites passed, covering affected L5 primitives without claiming the downstream fresh UI L4→L5 smoke.

## Witness index

Each execution JSON contains the actual visible graph, CanvasSourceMap, model requests, report and full execution evidence. Graph can be extracted unchanged as a minimal executable example. Test fake inputs/configuration live in `packages/authoring/tests/canvas-execution.test.ts`.

| File | Actual outcome |
|---|---|
| execution-1 | Identically configured LLM a→b, two calls; b receives a's actual answer; complete output answer-2 |
| execution-2 | Same graph rewired user→b; a disconnected, one call; no decorative-node credit |
| execution-3 / 4 | Same duplicate/rewire behavior through generated executable projection |
| execution-5 | system/history/current assembled in exact roles/order, input producer activation IDs retained |
| execution-6 | History wire removed; no hidden history injection, model sees only system/current |
| execution-7 | Explicit visible loop, 3 model / 2 tool calls, 2 actual back edges, preserved request IDs, false branch ends at output |
| execution-8 | Same loop through generated executable projection |
| execution-9 | Runaway loop actually traverses 4 back edges; MODEL_CALL_LIMIT stops before fifth model request |
| execution-10 | Tool request is real, but return wired to unrelated preset history; TOOL_GROUP_HISTORY prevents continuation |
| rejected-forgery | Fabricated response/call ID cannot cause a tool dispatch; TOOL_BATCH_RESPONSE, zero tools |
| method-hashes | Restore/reorder stable; model/topology/tool purpose+schema change hashes; preset input changes inputDigest only |

Direction/type, required current/initial, mutually exclusive LLM inputs, atomic reconnect and invalid exploration limits are asserted in the same suite. Projection instance ambiguity found in the old helper was fixed by passing actual runtime nodeId through CapabilityContext and selecting that projection; direct legacy helper calls remain compatible. The repeat test and old projection suite now pass. This was a converged targeted fix, not an escalation trigger.
