# n03 证据与复验

最终产品及边界说明见 `docs/handoffs/canvas-teaching-content-refinement/n03/handoff.md`。本目录只提交必要 harness 和证据索引，大日志/隔离浏览器数据不进仓库。

最终证据根：`D:/CodexTaskData/canvas-teaching-content-refinement/n03`。核心文件为 `renderer-journey-11/evidence.json`、同目录八组 PNG、`affected-tests-final.log`（21 files / 164 tests）、`typecheck-final-02.log`、`affected-eslint-final-03.log`、`web-build-final-02.log`。SHA256 和实际命令见 `evidence-index.json`。

`renderer-server.ts` 建立本地可信课程初态及新的 vault，宿主协议由隔离内存替身实现。它拒绝将替身说成 DPAPI。`renderer-journey.mjs` 用全新 headless Chromium profile，禁止外部网络，真实点击/双击/键盘操作实际 WorkspaceApp，在真实服务 dispatcher 断言独立模型请求。最终旅程 14 项通过，模型/工具替身调用分别 14/7，外部真实调用 0/0。

复验需使用新数据目录与新 profile，并先由 Manager 分配端口 3196：

```powershell
$env:Path = 'C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin;' + $env:Path
& 'C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin/pnpm.cmd' exec vite build
$env:N03_DATA = 'D:/CodexTaskData/canvas-teaching-content-refinement/n03/renderer-new'
node --import tsx docs/work-products/canvas-teaching-content-refinement/n03/renderer-server.ts
# 第二个受控后台命令，在 ready 后执行：
$env:N03_EVIDENCE = 'D:/CodexTaskData/canvas-teaching-content-refinement/n03/renderer-journey-12'
node docs/work-products/canvas-teaching-content-refinement/n03/renderer-journey.mjs
```

完成后停止本次 server，核对 3196 无监听。不要复用个人 profile；不要连实际模型。若复用同一个服务目录，多次完成会按真实不可变完成规则积累，因此推荐全新服务数据目录；harness 会使用输出目录末尾编号作为新 token 参数的一部分以形成新方法。

图像顺序：01 完整新连接；02 保存 A；03 配置已存授权失败；04 已绑定但文件保存失败；05 两张 L5 当前节点表单；06 原 L5 内核；07 长保存项；08 新连接校验错误。最终 1366×768 图像已人工查看。早期 1440×900 图像保留但以最终 1366 图为最终控件证据。原生 DPI 与系统合成画面未测。
