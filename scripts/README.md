# scripts/ 说明

| 文件 / 目录 | 谁在用 | 做什么 |
| --- | --- | --- |
| `check-boundaries.mjs` | `pnpm lint` | 三条检查：`packages/contracts/src` 只导入 `zod` 和同目录文件；浏览器侧代码（`packages/*/src`、`packages/levels/server`、`apps/web/src` 除测试和 harness）不能导入 Node 模块、只能在 Node 里跑的库和只给 Node 用的目录；`packages/integrations/src/real-host.ts` 只有正式宿主入口可以导入 |
| `check-quick.ts` | `pnpm check:quick` | 提 PR 前的快检查：同时跑代码检查、依赖边界、类型，再跑这次改动牵到的单元测试。长测试的名单也在里面。用法见 [tests/README.md](../tests/README.md) |
| `check-links.ts` | `pnpm check:links` | 手动跑，要联网：挨个打开“真实产品怎么看？”里的原文链接（`apps/web/src/levels/guide/real-products.ts`），看打不打得开、依据的那一节和摘的那句原话还在不在。什么时候跑见 [tests/README.md](../tests/README.md) |
| `build-webpage-library.ts` | `pnpm webpage-library:build` | 生成课程网页库：联网读取 `packages/levels/src/course-webpages.ts` 列出的网页，写到 `apps/web/public/webpage-library/`。全部成功才写文件。前五关换成驿站主线以后，这个列表是空的，现在没有真实网页的快照；以后再加真实网页时才用得上。虚构资料不归它管，原样保留 |
| `build-original-webpages.ts` | `corepack pnpm exec tsx scripts/build-original-webpages.ts` | 把 `packages/levels/materials/` 里的虚构资料生成快照，放进同一个目录。不联网，抓来的网页快照原样保留 |
| `build-share-image.ts` | `corepack pnpm exec tsx scripts/build-share-image.ts` | 生成分享链接时用的预览图 `apps/web/public/share.jpg`。标题或者人物换了才要重做。不联网 |
| `level04-context-sizing.ts` | `packages/integrations/tests/context-sizing.test.ts` | 按网页内容测算第四关的上下文容量。纯计算，不联网 |
| `tutorials/` | 手动运行 | 教学页的内容源文件，以及图解、录像、素材清单的生成和核对工具。见 [tutorials/README.md](tutorials/README.md) |
| `walkthrough/` | 手动运行 | 初学者走查的工具：开着一个浏览器全程录、初学者用的操作命令、看走到哪了、合成带心里话的录像。见[初学者走查怎么做](../docs/plans/learner-experience/walkthrough-method.md) |

`pnpm dev`、`build`、`preview` 直接调用 Vite，`typecheck`、`test`、`test:e2e` 也不经过这个目录。

`tutorials/content-data.mjs`（连同它导入的两个内容源）被 `apps/web/src/tutorials/catalog/catalog.test.ts` 导入，改名或挪位置前先看这个测试。
