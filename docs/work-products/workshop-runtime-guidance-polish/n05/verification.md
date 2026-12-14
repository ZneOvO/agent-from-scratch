# n05 验证与已知限制

- V08：layout-final-v1，83 页加载截图、8 片×5 窗口=40 次真实媒体检查、8 代表性最长文字/分栏/回退检查，EXIT 0。窗口为 1440×900、1366×768、1008×661、1099×768、1101×768；原比例不失真，正文可滚动，固定导航不覆盖。
- 最终差量：diagrams-final-v4 是 4 页最终 PNG，源 SHA 与实际尺寸 1360×1040 已记录；fit-final-v3 是 8 片×3 窗口=24 次顶部/底部截图及真实继续/暂停操作，EXIT 0；fit-l3-final-v4 仅更新 L3 poster 的 3 窗口，EXIT 0。没有重跑整个 83 页矩阵。
- V09：最终 L1 配置、L2 历史的自然完整播放在 playback-v2；独立连接、拖动、L4、L5 两片在 playback-v4；L3 v8 在 playback-v5。每项按最终视频 SHA 合并到 playback-evidence.json，完整自然循环、静音/volume 0、暂停、重播、隐藏停止/恢复、reduced-motion、卸载移除 src、错误回退/重试均通过。所有最终编码文件的逐秒全时轴和关键阶段图已审阅，见 visual-review.md。
- 相关单测：catalog/progress 2 文件 19 tests，tests-final-v2 EXIT 0。未放宽 catalog 的禁止自主 SVG/远程/data: 引用规则。
- tsc --noEmit EXIT 0；定向 eslint v2 及最终差量 v3 EXIT 0。未运行全量 pnpm check、正式 Windows 包装/门禁。
- generation-final 连续两遍生成/manifest 共 4 个命令 EXIT 0，catalog/manifest/29 新图解文件共 31 项字节一致。git-byte-verification 比较工作树、staged blob、全新 checkout-index；保护资产/目录/源文件，catalog hash 与 manifest 相同。
- media-audit 逐项检查 83 页、8 片、434 资产；28 页更新/55 页保留，389 原资产原字节和原来源均保留，新增 45 资产（25 SVG、4 PNG 图解、8 WebM、8 poster）。26 入场页、22 主题与 introRevision 2 保持；contentVersion 为 2.1.0。
- legacy L5 JSON Git blob SHA256 仍为 06f12c4d7aadc2d147a4509c482161ae00b910c6a70d343a425faafb77710e59；工作树 CRLF hash 单列在 media-audit，不混用。课程/evaluator/limits/hash/renderer/运行控制器均未改。

## 失败和迭代保留

record-v2/v3 的 L2 镜头目标太宽，测量守卫拒绝；v1/v4 录制完成但相机过渡不理想，保留而未发布。最终采用 v5/v6，L3 最后采用 v8；v7 真实详情输出折叠时脚本未确认 open，超时后改为真实点击并确认展开状态，未修改产品。所有失败目录、raw 帧、日志均保留。

Vite v1 在发布新 WebM 时 Windows watcher EBUSY 后退出 1，使 playback-v3 的 6 项连接失败；使用 polling watcher 重启后 v4 完整通过。早期 preview-v1 缺嵌套 SVG namespace 导致图标空白，v2 已修；v2 的重复 type 次行挤状态区，在最终共享 SVG 移除，不改变实际端口定义。初次 settled 阶段抽帧 NameError 保留，修复后最终抽帧全部成功。

tests-final 首尝因 4 页 L5 SVG 使用 data:image/png 被既有禁令拒绝，未放宽测试，改为生成阶段离线栅格化 PNG；未采用的新 SVG 移到本轮 unselected-session-svg，旧资产完全未动。eslint-v1 三处脚本未使用变量后修正。fit-final-v2 直接 video.pause 与 React 按钮状态不同步而失败；v3 改为点击实际暂停按钮，24 次真实继续/暂停通过。

封存前 staged-diff-check 首次 exit 2：本轮 7 个制作源文件的 CRLF 触发尾随空白检查，已仅将这些修改源统一 LF；原始证据目录用局部 .gitattributes 保留 raw 字节。之后重新比较 466 源文件的工作树/索引/新导出字节，媒体本身未改。

最终直接 GET 5306/fixture-state 未带浏览器授权 origin，被 403 FORBIDDEN 拒绝；PowerShell shell 仍 exit 0，已在 final-fixture-state.json 如实单列。最终采用每片 recording.json 中已认证请求取得的 fixture-state：real.model/webpage 始终 0。没有因这次只读失败重启或修改服务。自有 53832/30132 进程通过对应 exec session Ctrl+C 停止，两者工具返回 exit 1；端口 5295/5306 已确认无监听，见 services-stopped.json。

## g01 原生复验入口

在新的隔离 Windows profile 从真实更多教学打开下面各页（不读个人 profile、不自动写阅读完成）：L1 l1-connection-fields、l1-connection-reuse、l1-canvas-drag；L2 l2-history-action；L3 l3-result-details；L4 l4-layers；L5 l5-create-ab、l5-model-instance。媒体为 apps/web/public/tutorials/video/v3/<recordingId>.webm，poster 与完整回退步骤随 catalog 离线。

优先检查 1008×661 的 L1/L2/L5 长表单片：正文上下滚动、完整四字段/保存或追加按钮、播放控制可达，标题/tabs/footer 固定；两个主窗口与 Windows 缩放另按计划门禁。让每片完整播放至循环，切后台/宿主隐藏停止、恢复、暂停/重播、减少动态、坏媒体回退。L5 四页 l5-intro-save/load/supplements/next-task 为真实卡片 PNG；查看真实字体/图标和导航。此 Owner 不宣称 headless 检查等同原生 DPI/WebView2 验收。
