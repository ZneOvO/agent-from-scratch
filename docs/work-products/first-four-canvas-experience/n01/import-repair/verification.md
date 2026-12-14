# n01 定向原生导入返修验证

基线：`427df32e547a3388e63e486bec7e8c9909ae1b9d`；计划固定base不变。变更限两阶段导入、旧格式原生适配、未记住连接显式导出、临时引用和有限错误。

## 检查

- 原生build-native.ps1：通过。复用release/cache/sdk及现有本地Runtime，无新下载/ZIP。
- `pnpm dlx pnpm@11.19.0 exec tsc --noEmit`：通过。
- `pnpm dlx pnpm@11.19.0 exec eslint apps/web/src/desktop/bridge.ts scripts/launcher/fixture-server.ts scripts/launcher/verify-import.mjs scripts/launcher/verify-package.mjs`：通过。
- `git diff --check`：通过。
- 定向正式WebView2 native gate：10组通过，16.063秒，退出0。明细见native-verification.json/native-gate.log。
- 原生修订exe SHA256：`cba8fd62069fd295410611a05418c31584d158099c1620afc2ea4aff902d079a`。
- 受控native-events、fixture-order输出扫描不含dummy secret；只使用dummy凭据，未读真实key。应用模型/网页/外部DNS请求0。

## 可复用命令

在n01工作树执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/launcher/build-native.ps1 -Source scripts/launcher/Launcher.cs -Destination release/import-repair.exe -Sdk release/cache/sdk
& 'C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -X utf8 tests/integration/n06/perf/isolated_desktop.py release/import-repair.json
```

隔离配置的command为固定Node24.19.0、`scripts/launcher/verify-import.mjs` 和已有本地展开bundle路径，cwd为本工作树；详见desktop-isolation.json。脚本创建独立release/import-repair-*/bundle，Runtime/依赖复用硬链接，只有修订exe与新fixture另写，不修改基础ZIP。不能直接从用户输入desktop启动该测试。

## 失败与边界

首次fixture按JSON属性次序比较精确元数据，旧格式经launcher-control schema规范化后次序不同导致拒绝。fixture改为canonical对象比较，与生产n03一致；保留attempt1日志。生产原生metadata比较始终canonical，没有降低匹配要求。

这是dummy协议验收；n03生产session和n05确认UI仍须下游整合验证。未测5/30分钟墙钟到期（实现含deadline及timer清理），没有重新做旧19项基础验证，没有新的最终ZIP。原ZIP及历史基础验证仍保留，不能作为本修订的成品证据。
