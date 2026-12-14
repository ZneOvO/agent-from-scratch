# n06 · 正式第五关前端整合

最终实现候选 **0472eeb**（含12dfa5a主实现、1de1cd7测试强化、14848ec编辑预览隔离和心跳Owner校验）。证据与本交接独立提交，交付HEAD由最终Owner消息提供。

基于获批 v1.1.0，起始候选 `496980bae91ad9637277b451feacfbfd1da6f388`，接收 Manager 串行 preflight/课程修补至 `227bce7c5be218d300e2c372df68020120c5f499`。只改前端整合、持久化适配及专属测试/证据；没有改协议、后端、judge、依赖或锁文件。

## 产品入口与配置

第四关真实奖励进入第五关，IndexedWorkspace.starter 调用公共 importBuildLoopToSession，保留真实 source snapshotId、模型/工具绑定和循环图；已有第五草稿优先，无第四关历史或新建虚构 A/B。浏览器使用 `docs/work-products/level-04-build-loop/g01/real/completion-proof.json` 的实际已通过第四关快照 `completion-a2bba8db-bc25-422c-a5d1-a50abc809135`。第五教学从用户创建的空会话开始。

沿用 CredentialPanel、CredentialFiles 和 CredentialSession.loadAndBind；不重新设计模型接入。启动和交付预览使用真实 `/session-compile`，不复制服务端 profile、不推造指纹、不探测模型。后端诊断保留节点/端口位置；半成品启动不暗补。五轮帮助的完整参考只读，advanceSessionSolution 保留已学实际内核并留下当轮缺线。

## 生命周期、持久化与视图

sessionControllerFor 在 WorkspaceServices 生命周期内唯一。recover、observe、SSE、租约属于工作区；页面隐藏、切旧关、全屏和 A/B 查看不会 shutdown 或复制 Run。旧关编辑与启动包在权威 lease fieldset 内，不能用 RunObserver.active 替代 canEdit/canStart/canDeliver。恢复先启动独立观察并呈现正在恢复的界面，不等待大归档读取后才显示页面。

心跳独立 single-flight，每5秒依据实际 workspace active/owner/chain/fence/generation 校验；不确认保存/消费、不释放锁、不恢复队列。synchronize 与原子 IDB 保存仍串行。真实HTTP阻塞archive反例及旧generation迟到heartbeat反例位于 frontend.test.ts；旧同串行队列心跳会真实失联，已修复。

不可变交付缓存只在首次open、显式recover和新prepareDelivery后刷新，切关/切会话继续保留；不在每个流事件重读几十MB成绩。页面复用controller已读取的当前archive；其他会话全集仅在空闲列表变化/进入交付时读取。实际请求和全部证据JSON在用户展开详情后才渲染，完整记录未裁剪。

初始/补充/后续任务分开，接受/消费/实际callId/暂停/未保存分别呈现，预设在真实dispatch证据后经普通submitFor提交，保留teachingPreset来源。异步接受只清空同会话仍等于已发送文本的编辑框。保存重写不再次派发，恢复签名归档对齐revision后仅显式手动继续。部分来源无法验证真实显示，不能进入正式证据。

## 作品与完成

原始完整JSON、解析失败、题目、答案解析分区，明确自由题语义未完整验证。历史详情读取认证content中的实际请求/配置，定位实际sourceMap并保留教学轮/当前会话。交付选择A/B各自真实exercise/final Run、来源和共同指纹；SESSION_NOT_SAVED是尚未交付，认证无效另列，固定报告incomplete/not_passed/passed不混同。

正式EvaluationReport唯一来源后端，经现有applyCompletion和实际level.rewards保存完整A/B材料。相同配置只重跑失败侧，变配置两侧需重验；旧报告不可变。删除练习不删除完整通关材料。奖励可展开真实session.control组件；第六关不发布，继承接收由已有n04纯测试覆盖。

## 验证、证据与明确边界

验证采用固定候选矩阵：完整五轮基线 `12dfa5a`，随后只对明确缺陷做测试强化和受影响定向复验。最终实现与结果矩阵见文末，准确命令/数量见 `docs/work-products/level-05-session-control/n06/verification.md`。正式浏览器命令无需环境变量：

```powershell
$env:PATH='C:\Users\23985\Documents\ChatGPT\.agent-learning-worktrees\.level05-manager;'+$env:PATH
pnpm exec playwright test -c tests/integration/level05/e2e/playwright.config.ts
```

可设置 `LEVEL05_EVIDENCE_DIR` 到 g01 自己的输出目录，所有浏览器截图/观察/barriers/capacity/gzip材料随之保存，默认保持 n06/browser。

使用隔离headless Edge、实际HTTP装配/生产课程profile/编译器/控制器/IDB/纯judge，唯一外部wire为显式test-origin确定性输入。未读取用户凭据、未调用付费模型或外网、未发送桌面键鼠。新第五成绩均由实际后端报告生成；故障用例仅设已完成接线图前置，不注入Run、来源或成绩。可选LEVEL05_RESUME_SCENE仅用于从真实已保存浏览器现场定向收敛，不能当作fresh五轮证据；临时scene及签名目录不入库。

重要更正：旧n03 socket SSE用例因Node fetch丢指定Host实际收到403，靠HTTP轮询通过。n06 `sse-transport.ts` 用真实node:http socket保留fixture Host/origin/cookie，并断言event-stream且至少收到真实frame；原n03表述不能作为SSE已验证依据。

浏览器覆盖：真实四→五、首次熟悉度、逐轮键盘缺线/只读参考、A/B创建/改名/切换/删除、R2保存/R3载入/R4双方实际preset/R5手动排队、三次正式判定passed→A失败/B复用→修复A通过、改配置双侧旧作品拒绝、交付零新增调用、完整成绩删除后保留、实际请求定位、全屏焦点、三宽及独立打印；故障浏览器覆盖短刷新同Run/代次变化/队列暂停、旧关和双标签锁、Quota故障只重写、显式继续、停止无接续、后端重启及失去签名根。

仍由g01实际浏览器/真实模型验证：长期失联期限、重连/领取/取消交错、3+3/2000/自动链3、同批多工具半批停止、真实2/6/8预算及token窗口、实际模型五轮A/B和正式real来源作品。上述边界已有n01/n02/n03单元或真实HTTP反例，不把它们记作n06浏览器覆盖。前四关最终全量与pnpm check也属于g01。

容量风险保持可见：测试首次submission响应52,597,021 bytes，fresh后续单侧重交63,676,913 / 74,971,499 bytes；真实浏览器现场IDB约27.7MB。主要是每份认证envelope重复完整compiled program/content configuration，再由自包含正式snapshot重复保存，不是模型提示字符数本身。未裁剪认证材料或修改容量契约。详见capacity-observation.json；g01须用真实页面/材料复核64MiB归档与实际耗时。完整通关证据 gzip 单独归档，摘要含字节/哈希/实际Run ID。

完整fresh两例在 `12dfa5a` 上通过（6.3m，五轮主流程5.4m），随后仅测试强化为 `1de1cd7`：停止场景明确等待待办真实accepted再开第二标签，核对停止后同inputId paused/no callId。主流程及生产不变。完整fresh与强化故障定向结果分别记录，不把定向测试说成再跑一次五轮；g01将按最终测试候选运行完整命令。

截图检查的最后UI修复 `14848ec` 独立保存待办编辑文本，避免手动继续关闭后展开旧编辑框；已消费失败编辑保留原文但禁止保存。其强化故障定向1 passed（49.3s），全仓typecheck/scoped lint通过。生产调度、五轮主流程及正式成绩路径未改；详见verification.md的固定候选时间线。


## 最终验证矩阵

| 固定候选 | 实际执行与结果 |
|---|---|
| 12dfa5a | 无环境变量完整Level05两例2 passed / 6.3m，主流程5.4m；受影响8files/108tests；全仓typecheck/lint+boundary/build；第四关course浏览器2 passed /31.0s |
| 1de1cd7 | 仅加强accepted停止屏障，故障1 passed /51.3s |
| 14848ec | 独立editDraft/继续preview，typecheck/scoped lint，故障1 passed /49.3s |
| 0472eeb（最终实现） | 跨标签旧owner心跳错误只读核对；typecheck/scoped lint；3files/57tests passed /35.18s；最后强化故障1 passed /48.8s（用例39.0s）；build passed，JS677.99kB非阻断chunk提示 |

最后故障已确认accepted输入在generation3停止后paused/no callId，保存重写和stop均0额外dispatch，总调用0→4；最后停止截图已实际查看，不再显示旧owner的STALE提示。心跳错误上报不再只依赖本地epoch：本地lease与真实workspaceStatus核对owner/chain/fence/generation，旧回调忽略、当前连接真实错误保留。无已知待修n06接入缺口；g01剩余真实模型/边界范围见上文与coverage.md。

## g01 旧关门禁返修（2026-10-10）

接替 Owner 基于任务候选 `657d1455e4028de6e21631fbef59c3fde73813f3`，最小实现为 `4f133d8153aff70b789ff522f6ef7640bcb299eb`。g01 n07 首例在输入 2001 个 emoji 后整个图与功能页消失；n06 缩至新会话→绑定→填写输入，4.3s 可复现。DOM 仍完整且 display/visibility/aria-hidden 正常，但 workspace-stage 高度为 0，子元素全部尺寸为 0；无 React 卸载证据。

原因定位到新增 legacy fieldset 内，workspace-stage 多余的 inline-size containment 与受控输入更新的布局交互；提前移除该 containment，同一路径保持功能区高度 749.4375px。全仓容器查询只用于有独立容器的 loop-editor。修复仅删去 workspace-stage 的 container-type 声明，保留 fieldset、disabled、租约检查与循环编辑器独立容器。未变更协议、运行、历史或评测语义。

新增 n07 最小浏览器回归覆盖超长 Unicode 输入后图/输入/运行按钮可见、校验保留原文、零额外模型请求与恢复编辑。n07 全 7 项通过（53.7s），第四关全 3 项通过（1.2m，三轮及 1440/420/390 布局），typecheck、最终 lint/boundary 与 build 通过。完整命令、固定候选说明、修前 trace、DOM 探针、容器查询搜索与修后截图见 [legacy-repair/verification.md](../../../work-products/level-05-session-control/n06/legacy-repair/verification.md)。全部后台 headless Edge + deterministic fixture，无用户 key、无真实付费请求。

这是定向布局返修，不代表再次执行第五关完整五轮或整个仓库 653 tests；完整门禁与真实模型证据仍由 g01 汇总。只报告本机已验证的浏览器布局反例，不声称所有浏览器引擎内部原因均已确认。

最后第五关故障定向命令 `pnpm exec playwright test -c tests/integration/level05/e2e/playwright.config.ts -g 'actual browser recovery'`：1 passed / 2.2m。跨旧关 fieldset 与输入均 disabled、双标签独占、原 Run 重连接回、队列暂停、保存重试与停止零额外 dispatch 均通过；recovery.json 为 0→4 调用，停止后已接受输入 paused。新证据全部在 legacy-repair/session；无此次返修未解决项。
