# n03 · 图形运行状态与通关反馈交接

批准v0.5.0，输入 `ee94fdca6b284e8895d3bc9f9d26b2d4158b502c`；实现 `4e93c504b48e38bb64f7f5e1bd170db630353904`，最终实现 `58db55ea10f83a83838751d5a8fe2b41cc1556e4`（末关标题静态保留修正）；文档证据随后续提交交付。只写n03工作树，无模型升档、子代理、计划/Manager状态修改或远端动作。请求Astra medium，effective无工具回显，记未知。

## 交付与来源

`workspace/run-presentation.ts`纯函数接受ObservationView和准备标识，不接受正在编辑的Draft。按trace.runId过滤事件，再按seq处理，用nodeId/activationId联合键追踪活动。node.started的实际kind映射llm.call→LLM、messages.build→消息、tools.execute→工具；model.delta确认实际模型活动，匹配的node.completed/call.recorded结束该激活。不同激活/其他run不会错误结束当前节点。

同run明确终态优先于旧queued/running报告，立即停止全部动画；断线、正在请求停止、序列缺口、未知事件版本在无终态时显示待确认。历史回放始终静态且显式标识历史。图与模块标题使用同一次projectRun及activityFor，工具单独高亮。launch通过校验后、flush/compile/等待handle前detach旧observer并清空旧view，准备阶段不会继续显示上一次终态。

RunObserver增加仅前端`source: live/history`和`connection: connecting/connected/disconnected/stopping`，未改HTTP/SSE协议。WorkspaceApp删除跨更新合并旧report，observer自己在直播中携带初始报告。replay只带本地summary/models，没有旧实时report。terminal事件/observation让active立即false；SSE无终态结束时，在等待最终getRun前立即disconnected，保留取消能力。generation仍隔离迟到watch/replay。

RunPanel迁移图标空态、状态徽标和浅蓝回复，展示runId/来源，统计真实结果，保留查询/停止/时间线/本地记录。实际模型信息仍由requestRef内容和digest/bindingId校验后保存至summary；没有用当前草稿冒充已发参数。日志余额按钮通过onLocate打开LLM配置，官方余额外链归配置底部帮助。

## 奖励与导航边界

CompletionNotifications只登记本页面主动startEvaluation取得的evaluationId。只有report完成且passed、`applyCompletion`成功，且此前没有该evaluation快照时，才接受`evaluationId/snapshotId`键并产生新奖励。成功键记在会话Set，失败不记，允许显式重新读取后成功保存发奖；刷新/恢复评测不在started集合，重读已有快照不再发奖。store已有事务和唯一evaluation索引未改，未重写落盘去重。

新CompletionReward在WorkspaceLayout新增`result`插槽，位于画布下方且不受功能页显隐影响。全屏仍可看到奖励，ModuleActions停止入口保留；旧成绩静态。动画结束只关闭fresh样式；末关无论fresh/旧成绩都显示“三关完成！”。reduced-motion取消旋转与入场动画，文字及全部动作等价。下一关需手动点击；末关有继续尝试、记录、目录，ToolLevelEditor显式结束页保持。

新结果只增加“有回复可查看”入口，不调用openModule，不自动改Tab/焦点。用户点击入口才打开LLM/reply。n02的真实解锁事实、原子历史推进、generation/CAS、工具尝试选择未改。R3/R8观察器与控制器继续常驻。

## 证据与g01接续

[验证记录](../../../work-products/blue-white-progressive-ui/n03/verification.md)有准确命令、提交关系、参考链接和差异；[05](../../../work-products/blue-white-progressive-ui/n03/05-model-running.png)、[06](../../../work-products/blue-white-progressive-ui/n03/06-reward-docked.png)、[全屏奖励](../../../work-products/blue-white-progressive-ui/n03/06-reward-fullscreen.png)、[工具](../../../work-products/blue-white-progressive-ui/n03/N09/tool-running.png)。

R9：初轮31相关单测通过，最终observer+projection18通过（重叠不相加）；R10：N07新增2条覆盖停止、保存失败/恢复、一次动画、回放刷新、reduced-motion。N07失败代表1通过，N09工具停止/前置两关1通过。lint/typecheck/build在4e93c50代码通过；58db55e仅按Manager要求调整末关标题条件优先级，不另跑无变化检查。无未解决验证失败。

局限：N07单关fixture不显示下一关；g01需完整N09课程截图检查手动下一关与末关动画后/刷新后“三关完成”。末关标题修正需在该既有路径加静态断言，不用新镜像单测。四套完整矩阵及全仓check仍归g01。Manager发现的n02未知view目录已通关标记回归未被本节点改动，待n02定向修复后再合成。

原型副本8状态执行通过；批准附件不变。没有真实付费调用、推送或前台窗口。所有测试服务已退出，旧n01工作树未写。
