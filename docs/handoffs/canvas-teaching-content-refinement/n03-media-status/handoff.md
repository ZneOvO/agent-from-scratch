# n03 连接状态定向返修 handoff

本次基线 `bffb839debe1ac926a90cbd5f2418405b3023f94`，分支 `codex/canvas-teaching-n03-media-status`。仅修复 n05 实际成片暴露的两处状态问题；原 n03 树冻结，课程、评分、连接配置事务、教程和布局均未修改。最终提交 SHA 见 Owner 交付消息。

## 原 n02 Owner 审查后的 epoch guard 补验

主返修提交 `d4e2d99a5999b7fe6197cc3374223bf5f058980d` 后，原 n02 Owner 指出精确微任务反例：handle 从保存项恢复，secret/ref 均为空；调用 `const p = remember(true)` 后不等待 p，立即 configure 新 metadata。saveNew 的已保存分支同步返回，remember 的下一微任务会把旧成功提示写入新配置；外层 run 的 epoch 检查晚于这次 patch。

现在在 `await this.saveNew(epoch)` 与成功 message patch 之间调用 `this.current(epoch)`。新增回归不使用延迟 mock，直接按上述调用顺序断言旧 remember 返回 CONNECTION_SCOPE、新 metadata/autoRestore=false/待绑定状态及其提示均保留，且不调用保存文件/引用 API。补验：修改前精确失败 1 / 27（26 通过），修改后 controller + panel **2 文件 / 36 用例通过**；typecheck、两处受影响文件 ESLint、diff check 均 exit 0，日志 `epoch-guard-*.log`。

以下 7 文件 / 50 用例与 10 项 renderer 是主返修提交 d4e2d99 的保留证据，不与补验用例相加；本次一行 guard 没有重跑 renderer/build/native、没有启动服务、没有新增模型/网页调用。证据索引保留主返修源 hash，并另列当前源 hash 与补验命令。

## 根因与修改

1. `CanvasCredentialPanel` 以本地 `message || state.message` 呈现状态。原“仅重试加密保存”只调用 controller，成功后本地旧失败文字仍覆盖新状态。现在该动作显式显示进行中消息，并在结束后采用 controller 的最新结果；`remember(true)` 成功时记录“已记住连接，当前组件保持已绑定。尚未请求模型。”。再次失败仍显示真实失败并保留重试按钮；成功时按钮消失。重试没有重复图配置提交、select、bind 或模型请求，当前授权 generation 不变。
2. 原详情 cleanup 无条件 `cancelImport()`，原 controller 又无条件进入 superseding run，普通关闭会制造取消文案并推进 epoch，可能中断无关 bind/save。现在详情只释放自己实际持有的导入 handle；prepareImport 尚未返回时关闭，返回后只释放，不再打开迟到文件选择。controller 用当前 epoch 与操作 identity 区分文件选择、确认中的事务；没有 pending token / 当前在途导入时取消为真正 no-op，不发状态事件、不改 epoch/selectionVersion。
3. 确认进行中仍保留私有 token，取消会先提交新的 selection 版本使旧确认失效，再清 token；迟到确认结果释放 imported reference。成功、失败、取消的 finally 只清自己那次 operation，不清后来事务。确认失败也清 token，不遗留“正在确认”状态。

“导入已完成后正常 close”与“确认进行中取消”严格区分：成功完成后表单不再持有 activeImport，关闭/重开不撤销授权、不释放 imported reference，也不会写取消文案；重开仍可导出。只有真正取消在途导入才拒绝迟到授权。A 的取消不影响 B 的选择、generation 或已导入引用。普通绑定/加密保存进行中关闭也继续完成。

## 验证与证据

所有命令在本工作树执行，Node 24.19.0 / pnpm 11.19.0。完整命令、exit code、源文件和外部证据 SHA-256 见 `docs/work-products/canvas-teaching-content-refinement/n03-media-status/evidence-index.json`。

| 检查 | 最终结果 | 数据目录内日志 |
| --- | --- | --- |
| frozen install | exit 0 | install.log |
| 受影响 Vitest | 7 文件、50 用例通过，exit 0 | affected-tests-complete.log |
| typecheck | exit 0 | typecheck-complete.log |
| 受影响源文件/测试/harness ESLint | exit 0 | eslint-complete.log |
| Vite 产品 renderer build | exit 0；既有 >500 kB chunk 提示 | build.log |
| contracts boundary | exit 0 | boundaries.log |
| git diff --check | exit 0 | diff-check.log |
| 实际产品 renderer | 10 项通过，exit 0；无 pageerror | journey-complete.log / journey-complete/evidence.json |

Vitest 覆盖初次保存失败→再次失败→成功、同一表单消息/按钮、普通 A/B close/reopen、普通 bind 进行中 close、prepareImport 迟到、picker/pending/confirm-before-bind/confirm-after-bind 的取消、B 引用隔离、失败确认清理，以及原 document/session/HTTP/bridge 接缝。

renderer 是新隔离 Chromium profile、1366×768、产品 Vite build，通过真实组件箱新增 A/B、双击详情、点击保存/重试/关闭/导入确认/导出。宿主桥接与文件选择使用可控 fixture，授权仍走真实桌面后端协议与 selection 校验。初次保存失败、连续失败、原窗口成功、普通重开、四个导入取消阶段、已完成导入的正常关闭、普通保存进行中关闭共 10 项。断言真实服务端 selectionVersion、credential generation、图内容和 token/ref 数量；没有 DOM 清理、reload 掩盖或替代产品表单。

最终数据：`D:/CodexTaskData/canvas-teaching-content-refinement/n03-media-status/journey-complete/`。关键截图：

- `01-initial-persistence-failure.png` / `02-retry-still-failed.png`：失败和可重试状态。
- `03-same-form-retry-success.png`：同一打开窗口中成功消息，旧失败文字及按钮已消失（滚动到消息位置）。
- `04-normal-reopen-no-import-message.png`：正常重开，已绑定且无取消导入文案。
- `05-cancel-confirm-before-bind.png` / `06-cancel-confirm-after-bind.png`：真正取消确认后待绑定，B 保留。
- `07-completed-import-survives-close.png`：已完成导入后关闭重开仍可导出。
- `08-close-during-ordinary-save.png`：无关保存未被 close 取消。

早期证据保留：red.log 为修复前新增反例 8 failed / 25 passed；journey-01 失败是 harness 误以 levelId 查找草稿（实际存储无该字段），未涉及产品；typecheck.log 的一次失败是测试 mock 参数 tuple 类型，已修正。journey-02 / journey-final 的 9 项是中间检查，最终结论仅以 journey-complete 的 10 项计数。

## n05 重录与边界

入口和选择器未改：双击当前 LLM；`.component-connection`、`.connection-phase`、`.connection-message`、`[data-action="save-component-connection"]`；按钮“仅重试加密保存”“关闭组件详情”“导入凭据文件”“保留文件配置并绑定”。重试成功应拍到“已记住连接…”且没有旧失败/重试按钮。A/B 复用片可正常关闭重开，不需 reload。真实导入已完成后可正常关闭；取消测试应在选择/待确认/确认阶段进行。

只用了无效 fixture 凭据，未读取个人凭据、个人 profile 或个人数据。所有网络请求仅 loopback；服务 DNS/dispatch 被禁止，最终 externalAttempts/modelCalls/webpageCalls 均为 0。headless 不向用户桌面发键鼠或抢焦点。未运行全量 `pnpm check`，未重跑 native DPAPI；原生最终门禁仍由 g01 负责。

3197 为本次租约端口；最终服务 PID 48028 已停止，并核对 PID 不存在且端口无监听，见 service-release.json。3196/5187 未使用。
