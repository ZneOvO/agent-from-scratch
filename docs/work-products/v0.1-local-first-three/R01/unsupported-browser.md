# Firefox 后台启动历史记录：用户已排除本次兼容测试

**当前范围：用户明确要求无需兼容 Firefox、不用进行测试。** 此文件仅保留该指令前的真实失败事实；不再启动 Firefox，不转向其它浏览器重复调查，不将这项列为发布阻塞，也不把它标为通过。

2026-09-09，在隔离后台环境用 `pnpm exec playwright install firefox` 下载成功，实际文件为 Playwright Firefox **155.0 / build 1543**，路径位于工具的 `AppData/Local/ms-playwright/firefox-1543/`。未安装到用户桌面或修改个人 profile。

第一次通过 `firefox.launch({ headless: true })` 启动，返回 **`browserType.launch: spawn UNKNOWN`**，没有进入页面或发生凭据导入/导出。详见 [firefox-launch-failure.log](firefox-launch-failure.log)。第二次使用明确同一个 exe、参数 `--version`、`windowsHide:true`、5秒上限独立探针，返回 **`spawnSync ...firefox.exe UNKNOWN`**；status=null，stdout/stderr 均为空。文件存在，长度1,362,432 bytes，VersionInfo为155.0，签名状态NotSigned，本机没有 `C:/Program Files/Mozilla Firefox/firefox.exe`。

这些事实不证明具体失败原因。没有把它解释为审批拒绝、平台禁用或 Windows 不支持，也没有更改安全/显示/输入设置来绕过。两次启动都未成功创建可操作的浏览器实例；相应本地服务已经结束，见 compatibility-cleanup.json。没有付费请求。

实际 Edge 的已过结果单独保存为 compatibility.json（supportedFsa=true），不能代表不支持 FSA 的降级通过。凭据状态机模拟测试仍有效，Chrome/Edge 原生权限仍须单独验收；用户排除的 Firefox 兼容不再属于本次 SEC-02 发布门槛。

不要求用户为了此项另装或测试浏览器。发布验收入口已注明这项范围变更；验收脚本也移除了 Firefox 启动分支。
