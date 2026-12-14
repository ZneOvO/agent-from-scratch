# n04 交付证据入口

已完成五关26页入场（5/5/4/5/7）与22主题57页详细教学，contentVersion 2.0.0 / introRevision 2。210个当前本地图解、42页过程图、41页静态图；8段实录明确待n05，历史163项媒体保留原字节/来源。本节点未录新视频。

- `page-media-map.json`：每页最终全部正文、提醒、图目的、组件/端口、媒体及待录ID。
- `content-audit.json` / `topic-coverage.md`：83页功能/端口/当前解锁/任务对照，22主题覆盖，现行源文件hash。
- `recording-handoff.md`：8片起点→操作→结果镜头、稳定selector、完整基础表单取景与尺寸结论。
- `checks.md`：真实命令、退出码、结果与未测范围；`iterations.md` 保留失败/改正记录，明确早期同名工作图覆盖的限制。
- `dist-integrity.json`：373个当前+历史媒体源/manifest/dist哈希一致；这是web构建，不是正式Windows包。
- `evidence-index.json`：外部大文件路径、字节与SHA256；不索引隔离浏览器profile内部文件。

最终渲染在 `D:/CodexTaskData/canvas-teaching-content-refinement/n04/pages-reviewed`：83个逐页PNG、11张contact-XX联系表、尺寸近景、真实表单试放及最小窗口滚动图。`layout.json` 保留全83页与八页定向修正来源；`pages-final`和`pages-revision2`均留存。目录名中的 final 是首次全页快照，最终交付以 reviewed 汇总为准。

源码复现：先运行 scripts/tutorials/generate-diagrams.mjs 与 make-manifest.mjs，再起分配端口Vite。verify-pages.mjs、verify-reading.mjs、verify-media.mjs只用隔离后台renderer；不操纵用户桌面、不发真实模型/网页工具请求。首次阅读必须用动态 readTutorial 逐页显示最后显式开始。contact-sheets.py读取 TUTORIAL_DATA_ROOT；build-audit.mjs组合已保存截图并生成对照；index-evidence.mjs封存证据哈希。

表单原始来源为n03真实1366×768图，裁切范围 x229/y40/w908/h639。1440实际图939×660.8，1366实际图810×570；最小1024×662图909×640正常滚动、页脚固定。没有将裁切图写进生产教材冒充录像；仅隔离 formTrial 路由试放。n05需对真正成片再验证。

读取门禁及播放器测试通过，但L5长期业务对象为fixture，真实controller/transport与正式宿主最小化/DPI仍属g01最终验收。公开API事实2026-11-02查官方文档；登录后页面未核实并明确标为流程图，未登录/创建key/充值。
