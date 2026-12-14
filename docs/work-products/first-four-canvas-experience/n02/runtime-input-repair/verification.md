# Canvas v2 runtime input repair

Repair base: `42221f57e1e00168f3661dace0c363064fb5c072`, branch `codex/first-four-canvas-n02`. Approved plan digest: `d8b669bd9f6e44d558583a07cd9f291e0ff88fc713b613e77e5f3cfdbb6ad1ee`.

The runtime counted every string recursively inside `FixedInput.task` as new user input. Canvas v2 stores explicit history there, so a trusted 45,000-character tool response prevented round-two continuation before any node or model activation. L2 accumulated messages and source-run metadata caused the same problem.

## Change and trust boundary

`packages/runtime/src/runtime.ts` now recognizes the executable v2 input contract after the existing Program/registration validation. There must be at least one known Canvas v2 teaching primitive (or its internal `history.read`); all other nodes must also be v2 teaching primitives or the existing projected `finish`/`state.write` at 1.0.0. `input.current.text` must refer exactly to `task.currentInput`, and `input.history.messages` exactly to `task.history`, with no extra input ports. All other nodes must have no direct `FixedInput` references. `task.currentInput` must be a string.

For this contract, only currentInput counts toward maxInputCodePoints. The runtime does not trust task flags, caller version metadata, SourceMap, or an added boolean. Legacy/mixed/custom-path Programs retain recursive task accounting. A valid history-only graph remains runnable: executable wiring does not have to satisfy the later mechanism evaluator to receive correct input accounting.

No schema, model/tool provenance, role-specific message limit, context strategy, context allowance, HTTP request-body limit, truncation, or L5 execution policy changed. All outgoing messages still pass the existing runtime checkMessages. The server's actual serialized-request 512 KiB gate and end-to-end continuation fixture remain owned by n03.

## Reproduction and regression witnesses

The real runtime plus fake model gateway in `packages/runtime/tests/canvas-input.test.ts` covers:

1. Exact 45,000-character tool message, original role/order/tool_call_id, and 2,000 Unicode code points of current input arrive unchanged in the actual model request and complete execution evidence. Source-run metadata is excluded from new input accounting.
2. Eight valid L2 history messages totaling 12,000 characters reach the actual model request unchanged.
3. A history-only v2 graph receives all 45,000 characters without an input.current activation.
4. 2,001 Unicode code points of current input fail INPUT_LIMIT with zero activations and zero model calls.
5. Complete content below 197,632 but full wire messages above it fail CONTEXT_LIMIT with zero model calls. The complete assembled history remains present in runtime evidence; no truncation occurs.
6. A historical user message above 2,000 still fails USER_LIMIT before dispatch.
7. A legacy Program with v2-looking task fields still fails INPUT_LIMIT on the complete task.
8. Mixed versions, redirected currentInput references, and an extra direct task-input reference each retain the old task boundary and make zero calls.

`red.txt` captures the pre-fix run: 4 failed / 5 passed. The exact symptom is INPUT_LIMIT on the valid 45k history and accumulated L2 history. `green.txt` captures the first post-fix run: 10 passed. `targeted-tests.txt` captures the final expanded affected suite: **7 files / 104 tests passed**, including existing runtime loops, sessions and continuation behavior plus Canvas execution/projection tests.

Commands (all run in this n02 worktree with Node 24.19.0):

```powershell
pnpm dlx pnpm@11.19.0 exec vitest run packages/runtime/tests/canvas-input.test.ts
pnpm dlx pnpm@11.19.0 exec vitest run packages/runtime packages/authoring/tests/canvas-execution.test.ts
pnpm dlx pnpm@11.19.0 exec eslint packages/runtime/src/runtime.ts packages/runtime/tests/canvas-input.test.ts
pnpm dlx pnpm@11.19.0 exec tsc --noEmit
git -c core.longpaths=true diff --check
```

Changed-file ESLint, project typecheck and diff whitespace checks passed; corresponding captured outputs are `lint.txt`, `typecheck.txt`, and `diff-check.txt`. One nullable test-output assertion was corrected during typecheck before the final affected test run. The previous full 178-test result remains historical; this repair does not claim a repeated full-suite run.

Real calls: **0 model / 0 webpage**. Explicit test-origin fake gateway only. No credentials, server/frontend changes, merges, pushes, publication, or model escalation. Manager state/events were not written.
