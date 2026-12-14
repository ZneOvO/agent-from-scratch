# Static evidence index

This is harness implementation evidence only. Native/UI/DPAPI journeys were **not run** by this support. No service or port was used.

| Input / output | SHA-256 |
| --- | --- |
| `tests/integration/canvas-onboarding-native/session.mjs` | `2d144d35480473ada4c687fe699215275cb0a99b1ad6c8e3986cb256540146a4` |
| `tests/integration/canvas-onboarding-native/persistence.mjs` | `864c0235a76c10e53a1604c940c0d2d2e06fb8b172a5398f70a0c9c8050acba7` |
| `docs/work-products/canvas-teaching-content-refinement/g01-state-harness/static-check.mjs` | `2d451d135fa33030367b0edd7f631df6d9f3caeb9cc276f75529ac581cb365b5` |
| `D:/CodexTaskData/canvas-teaching-content-refinement/g01-state-harness/static-evidence.json` | `065b709ae6343e6754c1253d0fdf31d75112e8c0fabd8636efdad0724283644e` |

Hashes are exact file bytes at final static validation. These source files have LF bytes; checkout may apply CRLF. Compare Git blobs/LF when integrating into another tree.

Reproduce from this tree with pinned executable `C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe` and argument `docs/work-products/canvas-teaching-content-refinement/g01-state-harness/static-check.mjs`. The checker does not import the journeys. It reuses `D:/CodexWorktrees/canvas-teaching-content-refinement/g01/node_modules` and that tree's ESLint config read-only. Its report contains exact arguments, exit codes and source hashes.

Final static invocation: exit **0**; three syntax checks, one targeted ESLint invocation and one diff-whitespace check all exit **0**. Earlier syntax/lint inspection also passed. No runtime result or screenshot is represented by this index. See the [handoff](../../../handoffs/canvas-teaching-content-refinement/g01-state-harness/handoff.md) for runtime assertions, new Run/cooldown cost, common compatibility and remaining native verification boundaries.
