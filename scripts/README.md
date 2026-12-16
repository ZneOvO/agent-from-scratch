# scripts/ 说明

| 文件 / 目录 | 谁在用 | 做什么 |
| --- | --- | --- |
| `check-boundaries.mjs` | `pnpm lint` | 三条检查：`packages/contracts/src` 只导入 `zod` 和同目录文件；浏览器侧代码（`packages/*/src`、`packages/levels/server`、`apps/web/src` 除测试和 harness）不能导入 Node 模块、只能在 Node 里跑的库和只给 Node 用的目录；`packages/integrations/src/real-host.ts` 只有正式宿主入口可以导入 |
| `build-webpage-library.ts` | `pnpm webpage-library:build` | 生成课程网页库：联网读取 `packages/levels/src/course-webpages.ts` 列出的网页，写到 `apps/web/public/webpage-library/`。全部成功才写文件。要在能访问 docs.python.org 的机器上运行。现有快照是 2026-12-14 生成的。虚构资料不归它管，原样保留 |
| `build-original-webpages.ts` | `corepack pnpm exec tsx scripts/build-original-webpages.ts` | 把 `packages/levels/materials/` 里的虚构资料生成快照，放进同一个目录。不联网，抓来的网页快照原样保留 |
| `level04-context-sizing.ts` | `packages/integrations/tests/context-sizing.test.ts` | 按网页内容测算第四关的上下文容量。纯计算，不联网 |
| `tutorials/` | 手动运行 | 教学页的内容源文件，以及图解、录像、素材清单的生成和核对工具。见 [tutorials/README.md](tutorials/README.md) |

`pnpm dev`、`build`、`preview` 直接调用 Vite，`typecheck`、`test`、`test:e2e` 也不经过这个目录。

`tutorials/content-data.mjs`（连同它导入的两个内容源）被 `apps/web/src/tutorials/catalog/catalog.test.ts` 导入，改名或挪位置前先看这个测试。
