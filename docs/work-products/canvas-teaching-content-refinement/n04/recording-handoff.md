# n05 镜头与媒体接缝

状态：n04 完成内容、图解与播放器。以下实录均未录制，不能把 pending 图解计作视频完成。旧 6 片原字节/来源保留，全部重录；新增独立连接复用与 L5 当前模型片。`scripts/tutorials/recordings.json` 是注册清单，`page-media-map.json` 给出每页文案、图目的、媒体与 pendingRecording ID。

| 片段 ID / 页面 | 必须拍清的起点 → 动作 → 结果 |
| --- | --- |
| l1-connection / l1-connection-fields | 双击明确的 LLM → 新连接 → 四基础字段与保存 → 配置/绑定阶段状态。至少包含配置保存后绑定失败、已绑定但加密保存失败与仅重试保存的辨别；可分短段。 |
| l1-connection-independent / l1-connection-reuse | 两个真实 LLM，A 选 alpha、B 选 beta → 各自保存 → B 复用 alpha → 重开 A/B，身份、选择、模型保持独立；不回写保存项。 |
| l1-connect / l1-canvas-drag | 组件箱按住 → n01 真形状跟随 → 画布内放下 → 同类型 socket 接线与开口箭头。不是旧卡片配新字幕。 |
| l2-history / l2-history-action | 实际本轮输入/回复 → 评测通过 → “将本次真实问答加入历史并进入下一轮” → 历史新增原 user/assistant。 |
| l3-results / l3-result-details | 当前 tools.execute.results→output.toolResults → 真实 fixture 请求/成功工具结果 → 实际输出和本轮详情 URL/ID 对照。 |
| l4-layers / l4-layers | 当前真实图 → 全部/数据/执行视图 → 圆/方端口、同 socket 路径、控制入口；视图切换不改图。 |
| l5-sessions / l5-create-ab | 第一轮 A 算术准备输入 → B 条件分支准备输入 → 切回 A 保留输入；这轮不运行。 |
| l5-model-connection / l5-model-instance | 当前内核每个真实 LLM 的配置入口 → 各自完整表单与保存项 → 关闭返回同一内核；不使用旧全局首模型面板。 |

实际模型/网页工具请求预算仍为 0。使用独立 fixture/profile、无效示例 key，不登录账号或创建真实 key。配置片不需要请求模型，保存与绑定也不应被演成验证调用成功。

## 表单取景与播放器

配置三页已设 `layout: recording`：`l1-connection-fields`、`l1-connection-reuse`、`l5-model-instance`。主题菜单折叠，正文/媒体控件移右侧，中央不强制 16:9。播放器仍只有原 `TutorialMedia`，自动静音循环、暂停、重播、减少动态与完整文字回退不变。

实测来源：n03 `renderer-journey-11/01-current-instance-full-form.png`（1366×768）；只对真实画面取 x=229,y=40,w=908,h=639 的矩形，包含实例标题、配置身份、已保存/新连接、模型服务/API ID/地址/key、记住选项、保存和绑定状态。不拼接字段，不重建假表单。source image / crop / metrics 的 SHA 见 evidence-index。

| 客户端 | 中央区域 | 图像实际呈现 | 结果 |
| --- | --- | --- | --- |
| 1440×900 | 939×681.5 | 939×660.8，1.034× | 标题、字段、保存、状态、正文与页脚同屏 |
| 1366×768 | 939×570 | 810×570，0.892× | 完整主表单，不需要追着字段滚动 |
| 1024×662 | 944×640 | 909×640，1.002× | 主体按原尺寸，正常纵向滚动，页脚固定 |

1024×662 是按原生最小外框 1024×700 保守扣除窗口装饰后的 renderer 案例，不是原生/DPI 门禁。g01 负责正式宿主测量。n05 需按最终实际片段比例复测；不要把完整桌面 1366×768 生硬压进小 16:9 区域。错误消息若增长，保留完整表单/动作并使用真实滚动镜头；基本字段镜头与高级/实例折叠区镜头分开，不同时展开所有区。

## 稳定控件

- L1–4：节点双击或 inspect → `dialog.component-details`；先取标题中的实例 ID。
- 表单：`.component-connection[data-binding-id]`，区域“模型连接”；按钮“已保存连接”“新连接”；select label“选择已保存连接”，选项含 ID/服务/模型。
- 四字段 labels：“模型服务”“模型 API ID”“服务地址”“API key”；主操作 `[data-action=save-component-connection]`，文案“保存配置”或“保存配置并恢复连接”。
- 状态：`.connection-phase`、`.connection-message`；失败重试“重试连接工作区”“重试连接准备”“仅重试加密保存”。解绑实文“解绑当前组件”。
- L1–4 能力：展开“实例参数与显示名称”，启用当前实例 toolCalls；read_webpage 声明区只负责用途/schema。
- L5：`[data-configure-model="call"]` 等当前真实 node ID；按钮“配置模型 {nodeId}”；实例参数折叠区“实例输出上限与请求能力”；关闭“返回内核”。
- 通用高级区：“高级参数与连接操作”；导入先预览，再“保留文件配置并绑定”。导出含明文凭据，演示只用无效值。

阅读准备必须调用动态 `readTutorial`，逐页显示最后显式开始。旧 `record-ui.mjs` 仍有旧公共连接控件与镜头，n05 必须按本表改录制动作后才运行；n04 没有提前录片。

## 注册与验证

新片使用 `/tutorials/video/v2/` 路径。录完核验后在 recordings.json 中填 `status: verified, src, poster, sourceCommit, playbackEvidence`。播放证据 results 必须匹配最终 sha256，并有 width/height/duration、looped=true、stopped.paused=true。再运行 generate-diagrams、make-manifest；清单不会把未录旧片换成新来源。每关至少一段实录与独立连接过程是 n05 的最终验收项。
