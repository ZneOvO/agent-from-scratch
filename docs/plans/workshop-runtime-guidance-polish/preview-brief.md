# 工坊组件、运行反馈与任务导航：规划准备

2026-11-02开始调查，2026-11-03完成计划。使用long-task-planner；本轮只读调查与独立交互样例，不修改产品代码、不启动产品服务、不读取个人profile或凭据。用户已明确认可样例，并随后批准完整v1.0.0计划；批准记录见plan-manifest.json，完整范围见implementation-plan.md。上一任务批准及交付状态不变。

## 基线

- 最新候选：ca08e4b6017cd3824275450e5da7f89a3124dff2，分支codex/canvas-teaching-task。
- 工作树：D:/CodexWorktrees/canvas-teaching-content-refinement/task，调查时干净。
- 旧任务canvas-teaching-content-refinement状态ready_for_user_merge_decision。master仍为fccea5ce2fc102f86409c291e608a54e40ab48af，不能从旧master重做。
- 上轮包：D:/CodexWorktrees/canvas-teaching-content-refinement/g01/release/AgentLearning-0.3.0-windows-x64-20261102T234731Z.zip，记录399808920字节，SHA256 84d46033b3fcff8ce87b0d9b55bb199108fa6692300b5f6ecfc8650c50e2cf5c。历史check05记录106文件/1056测试通过；本轮未重跑或重算旧包。
- 生产输入447ec4c17cc945bb506aea83c67299e27ebee7bf；源/包对应及旧失败限制见该工作树docs/handoffs/canvas-teaching-content-refinement/g01/handoff.md。
- 系统历史实测150%、DPR1、窗口DPI96；客户区1440×900、1366×768、最小1008×661。100/125%未实测；CapturePreview不能证明系统合成字体。旧服务ready超时根因仍未知，不沿用成功截图宣称根因已解决。
- 本轮基线及祖先未见AGENTS.md；执行时复核。C约23.55GB、D约109.04GB可用，继续D盘隔离任务/数据，不删除旧产物。

## 用户已确定

1. 保留暖色拼装工坊，采用精致功能模块：清楚的大图标、统一端口排列、适度形状差异；先看完整组件与运行动态样例。
2. 删除截图中的整排折叠栏，右侧常驻当前任务卡，展示当前轮目标、输入和完成条件；预算等次要设置进工具栏，输入与历史仍有便捷编辑入口。
3. 五关新组件默认输出上限8192，可调低。旧草稿原值保留，提供显式采用新默认值操作；旧成绩、完成未评测运行、旧通过版继续可读、评测和继承。
4. 五关同步组件外观与真实运行反馈；L5现有内核编辑器及只读展开也覆盖，但不更换编辑方式或会话机制。
5. 普通更多教学每次首主题首页；重看入场每次首页；定向教学进入指定主题首页。同一次打开切主题也从该主题首页开始；首次强制教学尚未完成时自动恢复保持续读。
6. 所有Owner、接替与进一步委派继续gpt-6-astra/xhigh，最多2并行，不自动升降档。

## 用户原始问题与已确认事实

截图四个折叠标题对应CanvasWorkbench的workbench-controls；展开定位右侧并覆盖画布，目标、分轮动作与题目要求藏在不同面板。还存在运行失败旁notice保留“本次运行已启动”的矛盾展示，纳入同一运行反馈整改。

L2更多教学第二主题首页为append-real-history / l2-history-action。不是已经证明的浏览器视频固有溢出：当前recording布局主动把tabs改为默认收起details、隐藏课程行与页标题，另强制570/640像素stage。应修复全部同布局页并验证真实媒体加载后的几何，不能只改poster。

现有图形虽有轮廓和微弱running高亮，实际running由500ms证据轮询推导，快速节点会跳过；连线无运行事实映射。应基于已有SSE/activation/sourceMap做只读运行投影，不能按固定计时或静态全图播放假执行。

输出上限现在是L1 512/L2 1024/L3 512/L4 2048/L5 4096。前四关新增默认直接等于关卡硬cap。提高cap牵涉方法hash及L5课程依赖指纹，不能仅替换UI数值，必须设计旧预算profile与可信旧快照兼容。

## 样例边界

样例路径：C:/Users/23985/.codex/visualizations/2026/11/01/01a19570-11f6-75b0-a93a-d3e4cf93a110/workshop-runtime-polish.html。

包括工作台常驻任务卡、11类共享组件与L5四类能力外观、运行/停止/完成/评测示意、教程常驻导航及重开归零。它使用本地示意数据、预接线和定时动画，明确不是产品运行证据；正式组件仍按真实端口和真实事件实现，课程起始图/解锁规则不变。教程媒体为拟议图解，不冒充现有产品操作录像。

当前样例SHA256：e0323d39f7001d253cd0a32142934b5047b3f0d60032c1bcfa6d48552067365f。check-workshop-runtime.cjs及workshop-polish-preview-check.json位于同目录：浏览器pageerror为空；运行/停止/完成/评测、15个组件/能力样例、More和Intro主动重开首页通过。1024/736/390/320宿主宽度下三种视图无横向溢出，画布节点都在画布内且互不重叠；有效iframe宽度为992/704/358/288。截图同目录workshop-polish-*.png。早期样例输出节点被裁断已在独立样例内修正并复验，不将这些结果称为正式产品验收。

本轮不更换图引擎、不重做课程或通关条件，不改运行/评测分离及零额外调用；保留独立模型连接、所有既有业务数据、历史包与证据。

## 样例确认

2026-11-03，用户针对展示的样例回复“没问题，这版样式非常好”。据此冻结本样例外观与信息层级，不再重新选视觉方向。完整引用与截图复制到supporting/reference；本次是样例认可，不代替新v1.0.0施工计划的整体批准。
