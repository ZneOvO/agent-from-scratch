# n04 实际检查

工作目录 `D:/CodexWorktrees/canvas-teaching-content-refinement/n04`。命令中的 node 为 `C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe` 24.19.0，已加到命令进程 PATH；Python 为同运行时的 `dependencies/python/python.exe`。以下均已实际运行，非建议清单。后台Vite 5187，仅隔离 headless Chromium，产品真实模型/网页工具请求0。

| 命令 | 退出码 / 结果 | 证据 |
| --- | --- | --- |
| node scripts/tutorials/generate-diagrams.mjs | 0；26+57=83页、22主题 | logs/generate-revision2.log |
| node scripts/tutorials/make-manifest.mjs | 0；210活跃图解、163历史项、8待录 | logs/manifest-revision2.log |
| node node_modules/vitest/vitest.mjs run apps/web/src/tutorials apps/web/tests/tutorial-gate.test.tsx --maxWorkers=1 --no-file-parallelism | 0；3 files / 22 tests | logs/unit-final.log |
| node node_modules/typescript/bin/tsc --noEmit | 0 | logs/typecheck-final.log |
| node node_modules/eslint/bin/eslint.js apps/web/src/tutorials apps/web/tests/tutorial-gate.test.tsx scripts/tutorials tests/integration/canvas-onboarding-gate/read-tutorial.mjs tests/integration/canvas-onboarding-gate/verify-videos.mjs tests/integration/canvas-onboarding-gate/verify.mjs docs/work-products/canvas-teaching-content-refinement/n04 | 0 | logs/lint-final.log |
| node docs/work-products/canvas-teaching-content-refinement/n04/verify-reading.mjs | 0；9组，26页实际阅读/显式开始、重开重看、rev1保留/rev2补读、未见/隐藏不计、保存失败/重试、键盘、L5延后/Esc | reading/verification.json；工具会话退出码0，未另存标准输出 |
| node docs/work-products/canvas-teaching-content-refinement/n04/verify-media.mjs | 0；6组，静音冷启动/整循环/隐藏暂停/原DOM恢复/减少动态重播/坏媒体及新图解帧生命周期 | media/verification.json；工具会话退出码0，未另存标准输出 |
| node docs/work-products/canvas-teaching-content-refinement/n04/verify-pages.mjs | 0；83页、15尺寸样例、3真实表单试放、零pageerror | logs/pages-final.log；TUTORIAL_DATA_ROOT=…/pages-final |
| node docs/work-products/canvas-teaching-content-refinement/n04/verify-pages.mjs l5-intro-save,l5-intro-load,l5-intro-supplements,l5-intro-next-task,l5-intro-task,l5-queue-boundary,l5-deliver,l5-budgets | 0；8页定向复测及尺寸样例 | logs/pages-revision2.log；TUTORIAL_DATA_ROOT=…/pages-revision2 |
| node node_modules/vitest/vitest.mjs run apps/web/src/tutorials/catalog/catalog.test.ts --maxWorkers=1 --no-file-parallelism | 0；3 tests（收尾内容修正后） | logs/revision-checks.log；同批后续lint曾失败，见iterations |
| node node_modules/eslint/bin/eslint.js scripts/tutorials docs/work-products/canvas-teaching-content-refinement/n04 | 0；新audit脚本修复后 | logs/lint-revision2.log |
| node docs/work-products/canvas-teaching-content-refinement/n04/audit-diagram-text.mjs | 0；210图解文字无越界 | logs/svg-revision2.log；diagram-text-bounds.json |
| node node_modules/vite/bin/vite.js build | 0；仅web构建 | logs/revision-build.log；有既有大chunk提示，无构建错误 |
| node scripts/tutorials/verify-dist.mjs | 0；373媒体源/清单/dist字节一致 | dist-integrity.json；logs/revision-build.log |
| node docs/work-products/canvas-teaching-content-refinement/n04/build-audit.mjs | 0；83逐页/22覆盖/12源hash | logs/audit.log |
| Python docs/work-products/canvas-teaching-content-refinement/n04/contact-sheets.py | 0；83页/11联系表 | logs/audit.log；TUTORIAL_DATA_ROOT=…/pages-reviewed |

完整 pnpm check、正式Windows包/宿主/DPI、真实服务请求未运行。n04未改执行器、课程评分或连接服务。阅读测试中的L5业务对象是长期挂载fixture，能证明门禁没有改其身份/队列/停止计数；不能替代真实controller/transport的g01验收。单测另覆盖活动、恢复、未保存成果的既有延后条件。
