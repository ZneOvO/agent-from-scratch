# n04 integration fixture

Use Node 24.19.0 and the approved pnpm 11.19.0 shim. Set TEMP/TMP to D:/CodexTaskData/canvas-onboarding-refinement/n04/tmp. No real API keys, external model requests, external webpage tools, or personal browser profiles are used.

- `pnpm exec tsx tests/integration/canvas-onboarding-gate/server.ts`: fresh deterministic genuine course service on 3194. Generates nine valid prior public-case records; no tutorial completion is seeded. Fixture generation records the actual Git base separately from later UI recording commits.
- `pnpm exec vite --config tests/integration/canvas-onboarding-gate/vite.config.ts`: actual WorkspaceApp and standalone player harness on 5184; proxy preserves Host.
- `node tests/integration/canvas-onboarding-gate/verify.mjs`: five real startup scopes, page visits/Start/Esc/reload, preserved old graph/grades/Run evidence, optional topics/focus and zero dispatch.
- `node tests/integration/canvas-onboarding-gate/inflight.mjs`: accepted Run while more opens, delayed restore lookup, accepted configuration transaction, directory focus and L5 pending-wire cancellation. Results use unique attempt directories.
- `read-tutorial.mjs`: shared real UI reading helper. It never inserts completed progress; it waits for media readiness, turns visible pages, presses Start and waits for durable save.
- `node tests/integration/canvas-onboarding-gate/record-ui.mjs`: refresh all six product clips; optional comma-separated clip IDs. Real reading is required before preparing a clip. Current Git HEAD is the recorded UI source; run only after committing/fixing the UI. Raw frames/profile remain in D task data. Canvas crops derive from the actual canvas location.
- `TUTORIAL_EVIDENCE_NODE=n04 node scripts/tutorials/extract-posters.mjs`: actual result-frame posters.
- `node tests/integration/canvas-onboarding-gate/verify-videos.mjs`: all six fresh-context/no-click automatic loops and off-page stopping, plus invalid-video fallback.
- `node tests/integration/canvas-onboarding-gate/verify-small-media.mjs`: 1366x768 player/footer and crop readability.
- Set `TUTORIAL_EVIDENCE_NODE=n04` and `TUTORIAL_UI_SOURCE_COMMIT=<actual recording source>` for make-manifest.mjs. Original diagram source stays n03; regenerated video/poster source is n04. Build Vite and run verify-dist.mjs with the same evidence node.

The n03 catalog/page mapping/contentVersion 1.0.0/introRevision 1 remain unchanged. Full native WebView2, DPI and Windows package gates belong to g01; these scripts are headless renderer checks.
