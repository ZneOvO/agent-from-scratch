# g01 保留失败与限制

所有正式测试的真实退出码见 `command-results.json`；日志、各次新 profile、旧包和失败截图均保留在 `D:/CodexTaskData/canvas-teaching-content-refinement/g01`。后次通过不覆盖前次失败。原生一律在 CreateDesktop 隔离桌面执行，输入桌面保持 Default；未切换用户桌面。

## 已定位的失败

| 尝试 | 实际失败与处理 |
| --- | --- |
| check-01 | wrapper 未在子进程 PATH 首位，嵌套 pnpm 版本不符，检查开始前退出 1。改为进程级固定 PATH，无全局工具更改。 |
| check-02 | 1056 用例中 4 失败：host-visibility 仍假定首 intro 是视频/动态页；platform-initialization 硬编码 3 页。后者实际是 connect-model 的 5 页，L5 controller 只在后台参与恢复。n04 定向测试修复已验收；产品未因此修改。check-03 全部 1056 通过。 |
| canvas-loop E2E 01–03 | 配置详情关闭后输入/历史 details 折叠；第三次又把动态 `[open]` 当稳定 locator。改为实际展开入口和稳定元素索引，原课程/评分断言保留。 |
| canvas-loop E2E 04 | L4 新第二模型需要逐实例绑定，且频繁实际运行触发原速率限制。补实际组件入口绑定和真实 61 秒等待；05 完整通过。 |
| tutorials-01/03/04、cold-probe-01/04 | 零用户激活断言失败。最初 Playwright 测量本身可能授予激活；独立 raw CDP 无输入对照随后证实原 EXE 的启动 `ExecuteScriptAsync` 纯读取也授予激活。最小 C# 修复和红/绿因果证据见 n02-native-read handoff。04 的 catch 还因 page 已关闭掩盖主错误，原 steps/failure 中的激活失败保留。正式 package02 在 tutorials05 冷端通过。 |
| cold-resume-01/02 | 误选默认首主题的第 4 页、以及 exact 标签忽略主题页数文本。改为实际“配置模型连接”主题及非默认 `l1-connection-reuse`；未改播放或进度状态。 |
| tutorials05 | L4 主题选择器折叠，harness 错把隐藏 tabs 当已展开；该次严格冷恢复、资产核对和已通过阅读步骤有效。修正真实 summary 操作。 |
| tutorials06 | 26 页、每关 More、8 片自然整循环、最小化/错误回退/减少动态均通过；最后一段多余 reload 触发真实 429。去掉冗余 reload，以当前真实关卡为前提；独立 media-faults01 实际 IDB 写失败→关闭拒绝→重试→正常重启通过。未把 tutorials06 整体写为 exit 0。 |
| pointer04/06 | 按下时初始化恢复仍把画布切为 locked，记录了 disabled=true、没有捕获；按钮截图事后可编辑不能证明按下时已就绪。harness 等真实 idle recovery 和初始化网络稳定后再起手；首个有效 move 的首绘帧要求未变。 |
| pointer05 | harness 正则转义语法错误，原生未启动。 |
| pointer07 | 12 组首绘帧/落点/单次撤销、5 种取消和 outside ≥500 ms 等通过；后续 snap 从视口外源端口起拖失败。改为可见输入重接 grip，保留坐标/命中记录及所有几何/重接断言；pointer09 geometry-only 通过剩余范围。 |
| pointer08 | 启动命令漏传 CANVAS_PYTHON，resize 前失败；09 正确进程环境下通过。 |
| connections01 | 新 fixture 构造器错误地用 runtime junction；原宿主明确拒绝链接。保留安全规则，另建真实文件副本；276 runtime 条目无 reparse、EXE/Node/WebView2 EXE 与 ZIP 哈希一致后 connections02 全 20 段通过。不是私有 ready 超时。 |
| form-shot01/02 | 01 的测试 profile 名超过宿主 64 字符上限，缩短标签并增加 preflight。02 把初次 save 文案误当 remember 重试文案；真实初次结果为“配置已保存，当前组件已绑定”。03 按 save 契约通过。 |
| persistence01 | 无动作四关阅读和 9 个旧 Run 深等已过；显式恢复后错误地要求原输入 graph 数组顺序。生产恢复明确使用已冻结 last-passed.method.canonicalSolution（nodes/edges 按 canonical 顺序），其 methodHash 未变。仅将显式恢复及其重启后的图比较基准改为该冻结 canonical 图；纯阅读原图和全部旧 Run/grade/receipt/evidence 仍逐字深等。02 全部通过。 |
| Session01 两张空白截图 / 后续布局观察 | Session01 行为断言通过，但 unread-active-recovery-priority 与 normal-restart-read-and-queue-preserved 两图同为 6,345 bytes，不能证明可见状态。零新增 Run 的真实重启观察（session-shots-01、session-layout-01）定位了产品缺陷：L5 空 fieldset 被 gate.css 广域选择器赋予 height:100%，高度 1,074.578 px，将 workspace 推至 y=1,286.563；稳定两帧后仍在首屏外。原两张图没有当时完整滚动数据，不倒推其唯一成因；新反例及 computed style 确证布局缺陷。原 n04 Owner 一行收窄选择器，只给 graphical-workspace 的直属 fieldset 满高。旧包/原图/诊断原 profile 全部保留，新 package03 按三状态/三尺寸和 L1–4 高度链复验。 |
| layout-bundle-prep01 | 外部准备脚本的 Windows ESM import 使用 D: 路径而非 file:/// URL，执行前失败，未修改包。02 改正 URL 后两份干净解压、独立 fixture 编译通过。 |
| layout-gate01 | 正常三尺寸通过、实际新 Run 的 UI running 和 dispatcher count=1 已确认，但立即读 IDB 并断言 report，缺少持久化屏障。瞬时 IDB 行字段未采集，不回填为 starting 或旧 report；源码可证缺屏障。02 按启动前后 Run ID 差集、非 starting ID、真实 persisted running report/modelCalls=1 等待，不会选到历史 crashed/running 快照。两次各 1 显式 held fixture 调用，真实调用 0。 |
| layout-gate02 | 9 组正常/活动未读/unknown 三尺寸全部通过。后续 L1 最小尺寸 surface 实测 217.078 px，外部脚本自行加入的 ≥219 px 阈值无计划依据，导致整体 exit 1。原测量/截图保留；独立零 Run 的 canvas-only 分支按真实满高链、底栏 clip 和 surface 占用剩余区域验证，不修改产品或把 217 改记 219。 |
| layout-canvas01 | 新分支在后台 Session 恢复“核验并恢复已保存档案”、fieldset disabled 时过早测量；临时 readonly 提示占位使底栏超出视口。保留当时 body/几何/图，后续等待真实恢复提示消失、fieldset enabled、画布可编辑再测；满高/底栏断言未放宽，没有新增 Run。 |
| layout-canvas02 | L1 三尺寸通过；外部脚本将 L2 真实入口“组织消息”误写为“组装消息”，locator 超时。03 按实际目录文本进入，L1–4 全部 12 组通过；01/02/03 均未新增 Run。 |

## 不冒称已解决的观察

- 原包、generic fixture、native-read 诊断包共三次出现 **60 秒私有 stdout ready announcement 超时**（tutorials02、tutorials-fixture01、cold-probe02）。这发生在 HTTP 所有权校验和 WebView 创建之前；外层 CDP 超时是随后现象。根因仍未知。没有延长业务期限或把一次重试成功当解释。
- 已保留三个原 profile 的 native-events、外层日志和启动结果。Node 的 10 秒 bootstrap timer 只覆盖其函数执行后等待首行的区间，不覆盖静态模块求值及后续 application/listen，因此不能用“10 秒未退出”排除启动阶段。一次安全阶段探针成功为 bootstrap 11 ms、application 458 ms、listen 13 ms、ready publish 1 ms，只证明该次成功。
- 新路径下还观察到 Node 存活但 HTTP 暂未监听约 45 秒，随后正常启动的情况；connections02 全部 ready 约 63.1 秒。没有足够证据将旧失败归因为负载、I/O 或 C# root-read。修复只针对用户激活，不声称修复 ready 超时。
- pointer01–03 未同时记录按下瞬间 disabled/inert/恢复阶段，早期未出现/取消预览的确切原因未决；04/06 有明确初始化锁反例，不能倒推全部旧轮次。最终 07/09 在有资格的真实手势前提下通过，未吞掉 blur、增加可容忍首帧或禁用恢复逻辑。

## 证据的适用边界

- 本机实际 OS monitor scale 为 **150%**，WebView DPR=1、窗口 DPI=96；实测客户区 1440×900、1366×768、最小可达 1008×661（outer 1024×700）。100%/125% 系统缩放未测，未修改全局 DPI。CapturePreview 证明 renderer；PrintWindow 只作物理窗口诊断，不能据此宣称系统合成字体质量。
- 常规媒体自然循环和严格零激活冷恢复分别验证。冷恢复是已读完并保存非默认主题页后，经真实 More/同主题按钮返回；More 不在启动时自动弹出。冷端 raw CDP Runtime.evaluate 全部 userGesture=false，未连 Playwright、未调用 play/seek、未写 React/IDB/video 状态。
- 外网边界为 renderer route 阻断非 localhost 请求，backend 采用封闭 fixture dispatcher；不宣称全 OS 或 Node 防火墙隔离。桌面安全测试有一次刻意的 example.com 导航请求被阻断，不是网页工具调用。真实模型和网页工具请求均为 0。
- test:desktop 初段使用未修改的生产 renderer/backend；其后生命周期、凭据及错误测试替换独立副本中的 server/page。它不能替代 actual tutorial 或组件 UI 整链，后两者有独立正式宿主结果。
- n01 的性能证据是既有 headless 证据，未无变化重测：30 nodes/60 edges 接近或首次目标阶段最大帧 19.7 ms、稳定 19.6 ms；128/512 为 142.3 ms、22.4 ms。142.3 ms 是阶段最大帧间隔，包含首次吸附等工作，**不是纯 routing 耗时**；不能承诺 schema 上限与常用图同样流畅。
- n02/n03 反序/迟到/跨 scope、import 在途确认取消、过期和旧 DPAPI 兼容专项按原 handoff 引用。g01 新增真实组件 UI→native DPAPI/private pipe→request 层整链，不把专项 bridge 与 HTTP 的分离证据拼成同一次整链。
- Session 清空阅读记录是明确的 unread-state 故障输入，不是 revision1 迁移证明；revision 迁移复用已验收 n04 专项。L4 A/C 多 binding 来源由 connections02 证明；generic Session round5 输入只用于控制器/历史/队列门禁，完整课程五轮/双作品/零新增调用交付由独立 L5 E2E 证明。
- L5 布局修复后，原 Session01 的四个 Run、非空 A/B 历史、队列和恢复证据仍只证明其原行为断言；两张空白图不作可见性证据。新布局 gate 从已关闭的本任务 Session01 profile 复制真实独立文件至新 UUID，不改原 profile，不伪造 Run/历史；另通过一次实际 held fixture Run 验证活动延后和 unknown 状态的首屏布局。两条 L5 影片录制时已先进入 fixed/inset 全屏，n04 已核三组全屏几何与两视频 hash 不变，因此无需重录。
