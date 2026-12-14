# n06 archive completion payload repair

Base: `cbf52729ef3c683b66937091ea69c32c0591e861`.
Branch: `codex/level-05-session-control-n06`.

## Defect and repair

`restoreSessionArchive` spread its versioned `base` into the final chunk-upload completion request. `CompleteSessionArchiveUploadRequestSchema` is a strict object accepting only `workspaceId`, `agentSessionId`, `commandId`, and `uploadId`; the extra `schemaVersion` therefore made the real endpoint reject recovery after all chunks had uploaded.

The sole production change constructs those four completion fields explicitly. Direct small-archive restore and upload begin retain their required `schemaVersion`. Contracts, security gates, archive size limits, signatures, and archive content are unchanged.

## Regression evidence

- Existing `apps/web/tests/session-control.test.ts` large-archive test now parses completion through the original strict schema. Its existing UTF-8 chunk-boundary, per-chunk digest, whole-archive digest, byte-count, and full-text assertions remain.
- New `tests/integration/level05/archive-recovery.test.ts` invokes the actual `restoreSessionArchive` and `HttpSessionApiClient` through an isolated loopback HTTP server with the production application routes and original strict schemas. It covers both a small archive and a >16 MiB archive containing 4,200,000 emoji, producing more than 16 chunks. It checks successful HTTP responses, exact completion fields, retained begin/direct-restore versions, and unchanged evidence content. A native Node HTTP transport preserves the fixture's registered Host/Origin while the listener uses a random isolated port.
- Evidence is explicitly synthetic and untrusted; the real authentication layer still marks it unverifiable. This tests transport/schema recovery without pretending to authenticate a real signed archive. Both cases assert zero model requests and zero tool requests.
- Before the production fix, the strict test failed with `unrecognized_keys: schemaVersion`; real large-archive HTTP recovery failed with `Request schema or version is invalid.` Small-archive HTTP recovery already passed. See `red.log` (2 failed, 1 passed, 31 skipped).
- After the repair, both complete test files passed: 34/34. See `green.log`.
- Full repository TypeScript check passed; targeted ESLint on the three changed TypeScript files passed. See `typecheck.log` and `lint.log`.

Commands (prepend the Manager pnpm 11.19 shim and cached Node runtime to PATH):

```text
pnpm exec vitest run apps/web/tests/session-control.test.ts tests/integration/level05/archive-recovery.test.ts -t "large authenticated archive|restores through the real HTTP routes"
pnpm exec vitest run apps/web/tests/session-control.test.ts tests/integration/level05/archive-recovery.test.ts
pnpm typecheck
pnpm exec eslint apps/web/src/workspace/session-recovery.ts apps/web/tests/session-control.test.ts tests/integration/level05/archive-recovery.test.ts
git diff --check
```

## Integration boundary

No credential key was read and no model/provider call was made. No browser foreground was opened, real saved state modified, Manager state written, or g01 harness/report changed. The independent g01 Owner remains responsible for zero-call browser restoration of the latest actual user archive. This repair does not claim final level-five acceptance or that real-state browser revalidation has already passed.
