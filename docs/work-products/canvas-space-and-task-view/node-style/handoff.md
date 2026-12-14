# 前四关节点尺寸和样式修订

本次修订接续候选 `9c7f99f`。产品源码为 `7299fe0b7151a5bb181788eea18858627a1a93f0`。根据用户对第一版节点过小的反馈，前四关默认节点加宽、加高，恢复已有的用途说明，并加大标题、类型图标和端口行的间距。端口、连线和拖入预览使用同一份实际几何。加载存档保留手工坐标，紧密的旧布局可显式整理并一步撤销。

| 80% 下的三个指定节点 | 上一版屏幕宽高中位数 | 新版屏幕宽高中位数 |
|---|---:|---:|
| 第三关消息组装、LLM Call、Tool Use | 156.8 × 136 px | 211.2 × 188 px |
| 第四关工具执行、历史回传、循环历史 | 156.8 × 163.2 px | 211.2 × 218.4 px |

同图分别取自两版 Windows WebView2。1440×900 和 1366×768 下，三节点与两条线在 80% 整理并定位后完整同屏；1008×661 下可定位和平移。50% 和 65% 验证了实际拖线、键盘接线、重接、回边调弯和撤销。使用隔离学员图与本地替身，外部模型和网页请求均为零。

- [新版 Windows 便携包](D:/CodexTaskData/canvas-space-and-task-view/node-style/delivery/AgentLearning-0.3.0-windows-x64-20261105T173703Z.zip) 的 SHA-256 为 `ca1b86658846abfec2f884ea3fb4d252a63c720878b318d23c98c6a8395028fa`。8,423 个解压文件均已核对；原封包通过启动、正常关闭和重开。操作录像采用同一个宿主与前端的独立副本，只替换了测试服务端。
- [第三关对照](D:/CodexTaskData/canvas-space-and-task-view/node-style/delivery/L3-compare.png)、[第四关对照](D:/CodexTaskData/canvas-space-and-task-view/node-style/delivery/L4-compare.png) 均以原始屏幕像素裁取。操作短片为[第三关接线](D:/CodexTaskData/canvas-space-and-task-view/node-style/delivery/L3-actions.mp4)与[第四关回边重接](D:/CodexTaskData/canvas-space-and-task-view/node-style/delivery/L4-actions.mp4)。
- 完整 `pnpm check` 通过 lint、类型检查、117 文件共 1,177 项测试及构建。[成功的完整日志](D:/CodexTaskData/canvas-space-and-task-view/node-style/logs/check-06.log) 和[Windows 校验记录](D:/CodexTaskData/canvas-space-and-task-view/node-style/delivery/verification.json) 保留源码、原包哈希和新旧尺寸。前两轮曾有等待超时，最终复验仅限制了验证进程的 CPU 亲和性和单测并发度，沿用仓库中的全部断言和超时。
