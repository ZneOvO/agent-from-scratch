# 生产教材接口

contentVersion=2.0.0 与 introRevision=2 独立；五关入场为 5/5/4/5/7 页，共26页。按真实数组长度显示标题、页点与顺序阅读，最后显式开始才完成。旧 revision 独立保留，不改草稿、成绩或课程解锁。

22 个详细主题、57 页详细教学与26入场页全部来自 tutorials.json。组件/任务采用 split 布局；完整表单录像采用 recording 布局，按真实素材比例显示，不强制16:9；最小窗口用正常纵向滚动，底部控制固定。

当前210个本地图解资产已生成；8段最终实录映射属于后续 n05，目录目前展示准确图解，不将旧入口视频标为当前完成。历史163项媒体原字节及来源保留在 manifest.retainedHistoricalAssets。每关至少一段实录的成品条件由 n05 完成。

正式入口不使用 harness。catalog/harness.tsx 只作逐页渲染，reading-harness.tsx 用隔离DB验证真实阅读门禁。内容只读，不包含连接、运行或评分动作。

详细topic ID按顺序：

- connect-model: get-api-key, model-connection, canvas-connect, run-read-evaluate
- compose-messages: roles-and-assembly, append-real-history, system-json, same-method-new-input
- call-tools: tool-description, tool-wiring, tool-results, tool-new-page
- build-loop: data-and-control, append-tool-messages, branch-and-memory, finish-and-stop, loop-two-three-pages
- session-control: session-ab, session-save-load, session-supplements, session-next-task, session-stop-recover-deliver

提示定位使用这些topic ID和对应slide.id（完整映射见docs/work-products/canvas-teaching-content-refinement/n04/page-media-map.json）。API key登录后页面仅有诚实流程示意，未验证账号内按钮位置。媒体/目录字节由局部.gitattributes固定，不改批准计划属性。
