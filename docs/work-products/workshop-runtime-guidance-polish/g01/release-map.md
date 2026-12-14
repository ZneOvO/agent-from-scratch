# 发布物与证明边界

生产源检查点：`17d4b3a883d9150d20579d4691e57a9b1e66593a`。在完整 `pnpm check` 通过并提交该检查点后，执行 `pnpm package:windows`，exit 0。之后的 g01 更改仅为测试 harness 和证据文档；产品源、dist 和 ZIP 没有被替换。

最终 Windows x64 离线 ZIP：

`D:/CodexWorktrees/workshop-runtime-guidance-polish/g01/release/AgentLearning-0.3.0-windows-x64-20261103T130734Z.zip`

- 大小：408,051,302 字节。
- SHA256：`df8f1d6ae7dbc679ac7132cab053529c85f8a278975da8e1f58e040d6c0dd9a1`。
- 8,421 个文件；未压缩总长 881,710,237 字节。
- 444 个 dist 文件与打包源逐字节 SHA256 一致。
- 434 个媒体文件（194 个当前 catalog 使用、240 个保留）全部一致。包含 8 段最终 v3 WebM。
- 包内使用说明与检查点的 `scripts/launcher/README.txt` 一致。
- legacy L5 依赖 Git blob SHA256 保持 `06f12c4d7aadc2d147a4509c482161ae00b910c6a70d343a425faafb77710e59`。没有把工作树行尾 hash 当作 Git blob hash。

外置根 `D:/CodexTaskData/workshop-runtime-guidance-polish/g01` 中的 `production-source-map.json`、`dist-map.json`、`package-inventory.json`、`package-media-map.json`、`package-audit.json` 给出逐文件来源和字节/hash 对应。n05 的逐媒体原始录制源提交仍以该节点资产清单为准；本检查点不能替代各片的录制源。n05 `188b407a` 的 83 页、28 更新/55 保留、389 旧资产保留、45 新资产和 8 片真实重录见已合入 n05 handoff/verification。

## 未修改包与测试副本

`native-lifecycle-01` 在 CreateDesktop 中执行真正的 `test:desktop <ZIP> --integrated`，exit 0。verify-package 先解压并启动未修改的产品包，然后才在提取副本内换入生命周期 fixture 页面/后端。其后半证明关闭、保存、原生对话框、故障和恢复协议，不作为课程或教程证据。

`native-tutorials-02` 也先从原 ZIP 新解压、新 profile 启动未修改产品，检查 intro/离线媒体可读，然后关闭；后续真实教学/故障旅程使用该提取副本的专用后端。所有这些副本的 renderer、WinForms host、Node 和 WebView2 Runtime 来自原包。Canvas、Session、旧签名 A/B 的专用 fixture 各有独立提取目录和 `fixture-preparation.json`，记录原服务器和替换后的测试服务器 hash。测试副本不能当作交付 ZIP。

`startup-diagnostic` 是额外的全新诊断提取副本；只在其中增加阶段 marker。原包与产品源码没有诊断 marker；该次成功不计为产品门禁通过。

## 网络、秘密与采集边界

只用显式新建的 task profile 和 fixture 数据；没有读取个人 key 或业务数据库。没有运行旧 `g01-secret-audit.mjs`、`g01-real-*`。审计只扫描候选包的文件名及产品 JS/maps 中的 provider key、fixture secret、测试后端入口模式；未发现匹配。不声称执行了全系统秘密扫描。

renderer 测试拦截并拒绝 localhost/127.0.0.1 之外的请求；后端模型、网页、DNS 行为为闭合 fixture。记录的应用模型调用是 fixture dispatch，不是真实外网模型调用。真实模型和网页工具请求为 0。这是应用和测试 transport 的控制，不是全 OS 防火墙。

所有原生窗口由 `tests/integration/n06/perf/isolated_desktop.py` 在 `codex-real-player-*` CreateDesktop 中创建。输入桌面始终为 Default，没有切换到测试桌面或向用户桌面发送键鼠。实际客户区为 1440×900、1366×768、1008×661。机器 OS 缩放 150%，窗口 DPI 96/unaware、renderer DPR 1；1366 逻辑客户区对应 2049 物理像素。`dpi.json` 逐次记录逻辑/物理和采集方式。

PNG 主要来自 WebView2 CapturePreview，证明实际 renderer 布局；不证明 Windows compositor 的字体栅格化。100%/125% OS 缩放没有实际测量，不能从 DPR 1 推导为已测。原包包含固定 Runtime，启动和素材读取均可离线；没有默认调试端口、fixture 默认或测试数据库混入 ZIP。
