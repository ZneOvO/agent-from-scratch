# n01 验证记录

日期：2026-11-01。源码基线为已批准计划覆盖层。未读取真实凭据，未调用真实模型或课程网页。

## 结果

- 受影响 TypeScript 全仓 typecheck：`pnpm dlx pnpm@11.19.0 exec tsc --noEmit`，退出 0。
- 受影响文件 ESLint：server index/launcher-control、desktop bridge、package-windows、prepare-webview2、zip-directory、verify-package、fixture server/renderer，退出 0。
- 正式前后端 `pnpm dlx pnpm@11.19.0 package:windows` 构建成功，Vite 仅既有大 chunk 警告；x64 .NET Framework CodeDOM 编译成功。原生最终修订另用相同 build-native.ps1 重编进 release 目录，并用 zip-directory.mjs 生成最终归档。
- 最终原生 ZIP smoke：19 个具名检查全部通过，131.797 秒，退出 0。命令和 desktop 证明见 desktop-isolation.json；逐项结果见 native-verification.json、native-smoke.log。
- 最终归档 387425862 bytes，6916 个文件；SHA256 `56e0361339a7d34cb97cadae6f446882495eae0b08d8407ab17c65b9739993b3`。绝对路径/清单见 artifact-summary.json。
- Node exe SHA256 与官方 Node 24.19.0 SHASUMS256.txt 的 win-x64/node.exe 完全一致，manifest 也匹配；SDK/CAB/许可证锁定值见 artifact-summary.json 和 scripts/launcher/*-lock.json。
- manifest 扫描未发现 .dpapi/.sqlite/.db/profile-v2/api_key_fortest 文件；没有用户 profile、证据或密钥混入 ZIP。

## 原生证据

测试系统为 Microsoft Windows 11 家庭版 中文版 10.0.26200。正式 WebView2 Runtime 156.0.4314.58，SDK 1.0.4314.35，Node 24.19.0。客户区 1440×900，96 DPI（100%）。production-ui.png 是原始 ZIP 中旧 React 页，fixture-ui.png 是同一原生宿主的 fixture 页；均由 WebView2 CapturePreview 输出。

独立 desktop `codex-real-player-n01-native`，input desktop 前后均 `Default`，不 SwitchDesktop、不全局 SendInput。CDP 仅通过该宿主显式测试临时端口连接，不启动独立 Chromium。二次启动激活发生在隔离 desktop 内。

文件选择最初使用自动升级的现代 picker，在隔离 desktop 无可用文件名/确认控件；精确失败见 picker-initial-failure.jsonl。正式实现改用系统经典 Open/SaveFileDialog（AutoUpgradeEnabled=false），仍是真实系统对话框。当前线程内测试 timer 只控制已核对 PID、GW_OWNER 的 #32770，以 WM_SETTEXT/BM_CLICK 操作文件名和确认。native-events.jsonl/native-picker.log 保存控件类型与选择成功事件。Save 导出和 Open 导入真实控件均已通过。

19 项涵盖冷启动、二次启动、缺生产回调拒绝假保存、Job 清理、DPAPI save/list/restore/remove、端点和会话拒绝、窄桥/导航、显式文件导入导出、真实文件选择器、空闲 flush→drain、换解压目录恢复、继续运行、取消失败、停止 cancel→flush→drain、flush失败、drain失败、flush超时、陌生端口保留、缺验证密钥不再生。细分检查数量以 JSON 的 19 个组为准。

## 未宣称范围

n03 后端 active/cancel/drain/restore、持久证据与评测，n05 连接 UI，n06 草稿 flush 尚未在本节点实现，默认缺回调会明确失败；fixture 并非它们已完成的证据。正式 UI 整合后 g01 必须重验。

Win10、1366×768、125% DPI、真实 DeepSeek/9题未在本节点测试。外链 shell 参数通过测试记录确认，但为不干扰用户桌面，未真正拉起系统默认浏览器。生产 CDP 不开放；测试只使用显式隔离 profile。完整 pnpm check 与跨模块门禁留给 g01。
