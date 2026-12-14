# n05 交接

n05 已完成最终教材媒体：83 页逐页审计，28 页更新、55 页保留；8 段全部从最终实际 UI 重录并完成编码后全时轴审阅及自然完整播放。389 原资产原字节/原来源保留，45 新资产在 v3。contentVersion 2.1.0，introRevision 2、26 入场页/22 主题不变。

施工树 D:/CodexWorktrees/workshop-runtime-guidance-polish/n05；分支 codex/workshop-polish-n05；产品 UI 源/基线 0e56796c389fcc2c8dfef992ccfa37d70e7626e3。唯一 Owner 复用原 gpt-6-astra/xhigh，无再委派。未改产品 renderer、工作台控制器、预算、协议、评分、课程版本或 legacy fingerprint；唯一前端代码为 catalog harness 的 v3 试片路径。

## 交付与接口

- scripts/tutorials 更新生成器、manifest、recordings registry、poster/字节核验工具及 README。所有制作命令显式使用本轮 evidence/data 根，无旧任务默认写入。真实 ComponentGraphic/几何用于共享图解，L5 使用真实只读卡片截图组合生成 PNG；没有另一套手绘 L5 卡片。
- apps/web/public/tutorials/diagrams/v3：25 SVG、4 PNG；video/v3：8 WebM +8 编码后 poster。catalog/manifest hash 同步，连续两遍生成字节相同。
- docs/work-products/workshop-runtime-guidance-polish/n05：page-audit、recording-audit、media-audit、page-media-map、playback-evidence、visual-review、source-and-provenance、verification、commands 与 artifact-sha256；完整失败保留。
- 大证据 D:/CodexTaskData/workshop-runtime-guidance-polish/n05。最终记录 v5（L1 配置/独立连接/L2）、v6（拖动/L4/L5 两片）、v8（L3）。每片有真实脚本/镜头区域/尺寸/编码/时长/字节/SHA、三阶段和逐秒全片联系表；详情和精确路径见 visual-review.md 与 media-audit.json。

## 自验结果

V08 原 83 页 +40 录像窗口 +8 代表页检查通过；最终 4 页 PNG 差量、24 个真实顶部/底部控制检查、L3 poster 3 窗口补测通过。V09 最终 8 片按 SHA 合并的完整自然循环及静音、暂停、重播、隐藏停止、减少动态、卸载、坏媒体回退通过。相关 19 tests、tsc、定向 lint 均 EXIT 0。生成幂等与工作树/索引/新 checkout 字节核验通过。没有跑全量 pnpm check 或正式 Windows 门禁。

fixture 预置真实执行/评测完成的课程资料和旧成绩，不是零成绩从零旅程；录制中的操作均真实，所有 key 无效。每次实际读取教程，不预写新 scope 完成状态。真实外部模型/网页请求 0。L5 缺精确路径证据 fallback 未改，不为画面伪亮线。

## 限制、失败与下游

短窗的长表单视频按 n02 布局在正文中滚动，完整字段/按钮和播放控制可达；不把单张 top 截图的裁切误报为完整控件同时在视口内。当前为 headless Chromium 实测，g01 继续正式 WebView2/Windows/DPI/离线包播放检查，具体 8 页与 4 图解入口列在 verification.md。

制作迭代和真实失败详见 verification.md/commands.json：宽镜头守卫、Vite EBUSY 与连接失败、L3 折叠状态脚本、初次阶段抽帧变量、禁止 SVG data 引用、初次 pause 状态脚本均已最小修正并保留原件；未放宽规则。停止前一次无 origin 的只读快照请求被 403 拒绝，已明确记录，采用最终录制内已认证 fixture 快照证明零外部请求。

自有 fixture PID 53832 / Vite PID 30132 已通过原 exec session Ctrl+C 停止（工具返回 exit 1）；5295/5306 确认无监听。计划只刷新相同 blob 索引，无 cached 内容变更。提交后树和证据冻结，等待 Manager 验收；未 merge/push/发布。

外置最终封存：artifact-sha256.json 含 8,280 文件，共 1,166,986,926 字节；索引 SHA256 3cd55a22a8985caadfc08866f5b2f0d3127d96a337f01185ab31ec44515cad20。包含两个 fresh checkout（含最终 checkout-xykCx0）、全部失败素材、自己的关闭 fixture 及最终录制/审阅数据；此清单取代早期 7,814 文件版。
