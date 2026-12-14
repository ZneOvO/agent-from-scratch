# n06 output token limit repair

Repair base: `b3f603b78a1ecb5d9599187f14c79b037582dc43`, clean when received. Original n06 base remains `ee41a85aacde23d37c73e8fdbd150150138b0f4f`. Branch: `codex/first-four-canvas-n06`. Owner: Astra high, no escalation or delegation.

## Cause and scope

g01's production L2 method legitimately used 1024 output tokens. The first L3 visit correctly copied the full previous graph, including 1024. The common field incorrectly advertised 2048 for L3, while new L3 LLM components also defaulted to 1024. The compiler correctly rejected both values above L3's actual 512 limit before creating a Run. Supplied counterexample: g01 `real/failure-l3.txt` and `real/real-l3.log` (g01 retains authoritative real-call evidence; this repair did not modify it).

`CanvasService.compile` reads `publishedPackages[].level.challenge.limits`; `canvasExplorationLimits` adjusts call counts and duration only. The UI now reads the same published manifest through `canvasOutputTokenLimit`, rather than a separate numeric table. The common field's max, empty-graph displayed default, newly added LLM config, and validation all consume that value:

| Level | Max and new LLM default |
| --- | ---: |
| connect-model | 512 |
| compose-messages | 1024 |
| call-tools | 512 |
| build-loop | 2048 |

Existing graph values are not rewritten. The near-field warning lists every invalid LLM by node ID and actual value, including when the first LLM is valid. A mixed-value graph displays an explicit mixed-value placeholder instead of implying all models share the first node's value. Manual entry retains the existing common-setting behavior of applying the chosen value to every LLM. The field describes this consequence and the legal integer range. It exposes `aria-invalid` and links help/error text through `aria-describedby`.

Run is disabled for invalid output limits, with the exact range and instruction to open common settings visible in the workbench status, button title and settings summary. Closing the settings does not conceal the reason. The existing status notice remains visible alongside the limit reason, preserving save/connection/operation errors (Manager review caught the initial replacement behavior; the existing UI regression now checks that both texts remain). Only an explicit edit changes graph configuration; valid edits clear the warning and allow Run subject to existing connection/teaching gates. First-copy inheritance, independently persisted drafts, compiler rules, scoring, projection, L4 plugin and compact view are unchanged.

## Regression evidence

Command (Node 24.19.0, pinned pnpm 11.19.0):

```text
pnpm dlx pnpm@11.19.0 exec vitest run apps/web/src/workspace/canvas-output-limits.test.tsx
```

Before the product fix: 2 passed / 3 failed. Exact counterexamples:

```text
call-tools field max: expected "512", received "2048"
build-loop new LLM maxOutputTokens: expected 2048, received 1024
inherited mixed L3 graph: expected aria-invalid "true", received null
```

The test harness first required jsdom's missing dialog/DOMMatrix platform primitives to be stubbed; the above final red run had no unhandled errors. After the fix, the original five tests passed. A sixth test additionally checks the single-model 1024 value remains visible in L3 and that reopening the persisted draft restores the warning without a graph change.

Final affected tests:

```text
pnpm dlx pnpm@11.19.0 exec vitest run apps/web/src/workspace/canvas-output-limits.test.tsx apps/web/src/workspace/canvas-store.test.ts apps/web/src/workspace/canvas-connection-metadata.test.ts apps/web/src/editor/sharedcanvas/TeachingCanvas.test.tsx
Test Files 4 passed (4)
Tests 12 passed (12)
Duration 4.31s
```

After the Manager's notice-preservation review, the affected output-limit suite was rerun: 1 file / 6 tests passed (13.53s), including simultaneous status notice and limit reason. Targeted ESLint also passed again. The final typecheck before that text-only JSX adjustment passed.

The tests render the actual workbench and TeachingCanvas, add LLMs through the component shelf, change the real field and persist through the actual IndexedDB draft store. Each new default compiles with the real authoring compiler and the backend's published rules; cap + 1 produces `OUTPUT_TOKEN_LIMIT` for all four levels. The inherited `[512, 1024, 1536]` L3 chain preserves all original values, lists both invalid nodes, disables Run with a visible reason, then compiles successfully and enables Run after explicit input 512. The source graph remains unchanged. Network transport rejects all unexpected requests; only local credential-selection fixture calls are accepted. No runtime model or tool is dispatched.

Other checks:

```text
pnpm dlx pnpm@11.19.0 exec tsc --noEmit
pnpm dlx pnpm@11.19.0 exec eslint apps/web/src/workspace/CanvasWorkbench.tsx apps/web/src/workspace/CanvasOutputTokenSettings.tsx apps/web/src/workspace/canvas-output-limits.test.tsx
pnpm dlx pnpm@11.19.0 exec vite build
git diff --check
```

All pass. Vite: 622 modules; built in 2.87s; existing chunk size warning remains (JS 1,053.63 kB, gzip 326.50 kB). No full `pnpm check` and no full course replay were run.

## Delivery boundary

Real model calls: **0**. Real webpage calls: **0**. No credentials or task ledger were read or changed. The supplied g01 failure text was read only; no g01 files or Manager state were changed. No servers/listeners or foreground input were used, including port 3210. This is DOM/compiler regression evidence, not a native visual or production course rerun. g01 owns final native verification and rebuilt release ZIP.
