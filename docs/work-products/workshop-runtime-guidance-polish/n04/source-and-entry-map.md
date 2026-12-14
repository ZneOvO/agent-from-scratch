# n04 输入来源与真实入口

任务卡只投影已有数据，不发起运行、变更评分或创建新的会话控制器。原教学正文、catalog 与协议未改动。

| 场景 | 真实来源 | 操作与边界 |
| --- | --- | --- |
| L1 教学 | `draft.currentInput` | 右侧“教学输入与历史”打开真实编辑对话框；组件详情“前往教学输入”到同一入口并聚焦文本框。 |
| L2 四轮 | 当前草稿输入、`draft.history`；`COMPOSE_INPUTS` 仅在编辑器中标为示例 | 仅通过且 durable 的本轮 Run 可追加；使用该 Run 的原问题与模型回复，`addedRunIds` 防重，换轮清空 currentInput。 |
| L3 教学 | 当前草稿输入及共享工具声明 | 右卡“read_webpage 用途与参数声明”打开真实设置；修改用途/schema 更新所有相关定义与绑定并撤销确认；确认按钮保持原校验。 |
| L4 三轮 | 当前草稿输入；第二轮显示 `teachingState.sourceRunId` | 服务端读取第一轮完整原始历史；未在卡片伪造历史。下一轮操作仍由 `loopTeaching` 原回调执行，保留图和布局。 |
| L1 两题 | catalog `connect-explain` / `connect-steps` | 原 `input.task.currentInput`、`history`、每条 `requirements` 和 `expected`。 |
| L2 三题 | catalog `compose-carry` / `compose-override` / `compose-transfer` | 题面提供的只读历史与预期条件；不使用用户旧回复替代。 |
| L3 两题 | catalog `tool-introduction` / `tool-floatingpoint` | 实际题面 URL 与完整要求。 |
| L4 两题 | catalog `loop-two-pages` / `loop-three-pages` | 完整题面、全部要求与原 `expected.pages`。 |
| L5 未选会话 | `selectedSession` 与匹配的 archive | 显示“尚未选择会话”；不以默认 topic 虚构 A 或任务输入。 |
| L5 编辑框 | 原 `texts[selectedSession:round][kind]` | 分别标明尚未提交的 initial / supplement / followUp。模板仍需用户显式应用与提交。 |
| L5 已接受/未知 | 归属所选会话的 archive.inputs + 原 `sessionInputState(input, commands)` | 保留待处理、保存待确认、未知、已撤回等状态；不改变队列或确认事实。 |
| L5 已消费 | 所选会话 Run ID + `agentSessionId` + `consumedByRunId` + 输入 kind | 编辑框被原逻辑清空后仍展示原 Run 输入。A 活动查看 B 时，不读取 A 的消费输入。 |
| L5 历史 Run | 所选会话 archive.reports 的真实 `createdAt` | 无正在观察的本会话 Run 时，标明“按创建时间最新的已保存”；不依赖 IndexedDB 返回数组顺序。同时间无法唯一排序时不猜选。 |
| L5 五轮要求 | `sessionRoundLesson` / `SESSION_ROUNDS`；四、五轮 `sessionArtifactFormat(selectedTopic)`；第五轮原 challenge.restrictions | 全文在常驻任务卡内滚动，保留原 A/B 主题、公开原题、格式与交付边界。 |

## 设置与运行入口

- 顶部任务选择仍使用原任务切换回调。运行、停止、评测按钮及其原屏障保留。
- 状态条“运行设置”包含每个模型的真实配置入口、调用预算、连接状态和“重试连接准备”。
- 组件详情中的共享输入、工具声明和运行额度跳转打开上述真实对话框；不再保留旧 `workbench-controls` 或隐藏 details。
- “复制所选组件”、显式采用 8192、配置原子 undo/保存回滚由 n01 原实现继续处理。
- L5 四个 tab 的父层保留同一个 SessionWorkspace/controller。顶部“正在查看”只调用原 `controller.select`；停止始终作用于 workspace 活动任务。
- L5 运行、保存、恢复、输入账本及交付回调未替换。普通草稿编辑仍先使旧配置 undo 失效。

## n05 重录提示

1. L1 模型连接继续双击 LLM Call；录入连接在该实例对话框中完成。
2. L2 输入和真实追加改从右侧“教学输入与历史”进入；追加后关闭设置，可见右卡新轮输入为空、历史增加。
3. L3 共享用途/schema 从右卡入口进入；模型实例 toolCalls 配置仍在原对话框。
4. L4 下一轮从输入对话框原“保留作品”按钮执行；第二轮右卡同时显示原 sourceRunId。
5. 公共题要求已在右卡默认展开，长内容滚动卡片；不要重录旧“本关目标与提示/公开要求”折叠排。
6. L5 录制时保留右侧“正在查看/活动归属”，展示清空编辑框后原 Run 输入仍在、A 活动看 B 不改变归属；四 tab 共享此卡。
7. 内核说明与参考仍可阅读，实际接线区先于大段说明；读取路径证据缺失时所有线中性，保留明确提示。

本文件描述最终入口意图；具体验证结果和原始工件见 handoff 与命令记录。浏览器证据不等同原生 Windows 验收。
