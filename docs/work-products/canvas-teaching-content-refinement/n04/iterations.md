# 失败与修正记录

这些是制作过程中的失败，不列为通过证据。最终图像在 `D:/CodexTaskData/canvas-teaching-content-refinement/n04/pages-reviewed`；来源为保留的 `pages-final` 全83页与 `pages-revision2` 八页定向修正。不要以早期 `pages` 工作目录作为最终成品。

| 发现 | 原因与修正 | 记录状态 |
| --- | --- | --- |
| 完整1366×768截图压进旧媒体区，字段过小 | 改紧凑 recording 布局；真实身份至保存区域908×639，不拼接字段；1366呈现810×570 | 首次失败在会话工具图像中已审阅；当时工作目录同名 PNG 后被迭代覆盖，原失败文件未保留，不能把后来的同名文件当作初版。这里明确保留失败判定与取景参数。 |
| L2首个 system 标签贴标题分隔线 | 端口标签依真实socket行排列，增加文字间距 | 旧同名工作图已覆盖；最终全文/近景均检查。 |
| L5 新组件实际宽约256px、端口8–10px，且遗漏 enter | 按实际 SessionKernelEditor 的 entry/exits/data 分类，扩大620宽图示；catalog测试逐口比注册 | 最终主窗口端口可读；首版不是合格证据。 |
| L4 loopScene 只有节点没有路径 | 三张机制图分别展示数据/执行分层、initial/update/repeat及同源 messages→append.messages、true/false出口 | 不画未来接口。L1–4实际 response 类型保留 response；L5才是 modelResponse。 |
| toolCalls 旧声明区勾选入口 | 全部正文、步骤、图注改为当前 LLM 的“实例参数与显示名称” | Manager/n03只读抽核确认。 |
| 第五轮前序练习与第四轮练习易混 | intro-task/queue-boundary/deliver 明确第五轮同配置先 exercise，再在运行时排队 self-test，交付零生成 | pages-revision2保存修正截图，pages-final保留修正前快照。 |
| 3项队列额度容易读成总次数 | budgets 明确同时待处理上限、消费后可再提交 | 同上。 |
| L5示例卡文字贴底 | 卡顶部上移、增加22px内高，未缩字号 | 四个组件页定向重渲染。 |

制作命令失败：初版 generator 使用 node:module 注册 tsx/esm 被运行时拒绝（exit 1），改 tsx/esm/api；首次 catalog 单测 import 多了一层相对路径（exit 1），改正后22测试通过；首次定向 lint 缺 browser globals（exit 1），添加声明后通过。这三次发生在最终日志收集前，错误已在工具会话中报告，本文件为文字记录，不伪造原始日志。

最终收尾的 `logs/revision-checks.log` 保留真实 lint 失败：新 audit 脚本 unused join（exit 1）；删除未用 import 后 `lint-revision2.log` exit 0，SVG边界检查210项通过。`git diff --check` 曾因保留字节目录中混合CRLF出现尾空白（exit 1），仅规范三个已修改文本文件的换行，计划与历史媒体未动。

正式 Windows宿主、DPI、最小化生命周期的最终门禁未由本节点重复；交g01。新实录尚未制作，交n05。旧WebM只验证播放器格式/生命周期，不是当前操作片验收。
