# R01 发布验收记录

**状态：R01 发布验收通过。** 既有自动化与真实三关路径已完成；用户在本会话确认“两个功能均没有问题，允许放行”，F1–F8 与 A1–A5 据此记为 `accepted_by_user` / `passed`，无剩余阻塞。证据方式为用户整体自述，见 [用户验收记录](user-acceptance.md)；未新增 Agent 独立实测或未提供的页面细节。[验收入口](../../../release/0.1.0/acceptance.md)保留此前未验行作为历史。网站本身免登录。用户仍排除 Firefox 兼容和测试，其早先启动失败仅作历史事实。工具-only终态空文本提示已由 N06 做最小显示修正，既有最终显示/bundle复核通过。

## 候选与实际环境

- R01 node_base：`be58c14488c1c43533c6b0a93fc2bd1475244e5d`，包括已接受 N09/G02 与全部 N04/N05返修。
- 首次干净安装/349测试候选：`606435f1bcf349624ef86b5d331d497f34059363`。
- Edge/生产边界、真实首批候选：`5938bbe057b6e22ddb5c20011f7d6fc3ececdb51`。
- 成功真实修正路径/生产Ctrl+C候选：`2e8fd2a0e4328484c96798401f4fcea46ee14870`。其产品源码、构建配置和锁文件与上述349/Edge候选相同；差异只有验收脚本与范围文档，见 verification-asset-delta.diff。
- **最终result/被测候选：`80ae09a847526f10e0802250f38a0873dc28c520`**。合入Manager接受的N06提示修正 `a16b203c191c5aa1d93b4a09d97fd6e8acb954eb`，相对成功真实候选只有RunPanel一句无行为文案变化，见final-product-delta.diff。final-build.log、final-boundaries.json、final-display.json与final-build-manifest.json均来自此最终SHA。之后提交仅交付文档/证据/handoff。
- 原产品接受锚点：N09 `b636cb3a883695dceb9f5fee8e3db4144977b8aa`。当前导入图与产品相等检查见 boundaries.json，未重写 G02 的历史SHA断言。
- 干净实际工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/R01 干净验收`，创建时 Git clean、无node_modules/dist；Windows NT10.0.26200、PowerShell、Node24.19.0、pnpm11.19.0。
- 实际浏览器：Chrome **152.0.7977.84**、Edge **152.0.4191.66**，Playwright1.63.0，均独立headless上下文。未读个人profile、未发送用户桌面输入；所有自建子进程使用隐藏机制。真实浏览器无trace/HAR/video，截图遮蔽password。

## 命令与结果

以下命令均在干净工作树执行，真实请求仅在显式手动脚本中，普通check不调用供应商。

| 命令 | 实际结果与证据 |
| --- | --- |
| `pnpm install --frozen-lockfile` | 266个依赖固定安装，45.9秒；clean-environment.json、clean-install.log。使用本机内容地址缓存不等于完全离线安装保证，首次安装联网前提已写入README。 |
| `pnpm check` | 30文件 **349/349**，lint/类型/边界/build全通过；clean-check.log。没有改产品后盲目再跑全部349。 |
| `node tests/release/audit.mjs` | 当前浏览器与服务端实际esbuild导入图、正式核心无三关ID分支、接受产品一致；boundaries.json/log。 |
| `node tests/release/compatibility.mjs` | 实际Edge手填/教学返回/刷新草稿/key为空、3个公开关卡及第四关404、无执行请求、无pageerror、存档/WebStorage无伪key；compatibility.json。 |
| `pnpm exec playwright test --config tests/release/e2e/playwright.config.ts` | 实际Edge **2/2**，来源明确test，覆盖三关界面、失败独立重玩、原快照不变、SSE、刷新请求引用、停止/迟到隔离和窄屏；edge-events.log、edge-events/*.json/png。 |
| `node tests/release/real-path.mjs --credentials <原指定绝对路径> --max-cny 0.80 --preflight` | 首批免费预检上界0.442944，实际按5阶段停止，见real-preflight.json。 |
| 同脚本去掉 `--preflight` | 5个真实Flash请求：第一关通过、第二关前三轮完整、第四轮完整JSON但goal不符而合法失败；real-journal.json、real-reports.json、real-path-failure.json原样保留。未调用网页，没有自动重试。 |
| `node tests/release/corrected-real-path.mjs --credentials <原指定绝对路径> --max-cny 0.370944 --preflight` | 唯一修正批次免费预检，计入既有预留，任务总保守上界0.955136；corrected-real-preflight.json。 |
| 同修正脚本去掉 `--preflight` | **6个真实Flash+1个真实网页**，三关正式completed/passed，三个真实通关快照、零pageerror；corrected-real-path.json/reports.json/journal.json及截图。 |
| 最终 `pnpm build`、`node tests/release/audit.mjs`、`pnpm exec tsx tests/release/final-display.mjs` | 80ae09a生产构建、对已接受a16b203的源相等与导入图通过；最终组件用既有真实completed报告和49条原事件离线渲染中性提示，随后实际生产页面/bundle/三关目录确认；0新调用，0应用快照植入。见final-*证据与final-completed-no-text.png。 |
| `$env:PORT='3187'; pnpm start`，然后PTY内Ctrl+C及Y | 实際构建后同源服务health成功；Ctrl+C后批处理确认前端口已关闭，Y结束PTY；pty-start.json、pty-stop.json。这是空闲服务的真实终端停止；活动请求取消另由Edge真实UI->后端cancelled的test源场景证明。 |

普通脚本cleanup中的Windows `child.kill()`只作为其自建进程/端口结束证据，未冒称活动请求优雅取消。已结束的真实供应商请求无需重复取消；两批浏览器/服务都关闭且端口不可达，分别在real-cleanup.json与corrected-real-cleanup.json。

免费验收资产有两次定位修正：最初启动轮询12秒不足，改为既定60秒并添加失败清理，Chrome免费预演通过；随后Node侧证据GET漏origin被正式同源保护403拒绝，仅补验收请求header，未放宽产品。Firefox155下载后两种隔离启动均spawn UNKNOWN，详见unsupported-browser.md；后来用户排除Firefox，执行分支已删除，无后续调查。

## 真正的学习过程及成本

首批第四轮原文goal为“学习 Python 入门，形成基础编程能力”，3/30和三活动正确；Judge只指出goal应为Python。这证明公开规则仍然严格。Manager在剩余额度内批准唯一修正完整批次，新建空工作区从第一关重新走，不移植通过快照。第四轮手填system额外明确goal字符串精确为Python，次数与时长仍从前三轮实际历史得到；未修改Judge。

成功路径的四轮消息数为2/4/6/8，每次历史均由真实上一轮回复手动追加。前三轮没有成绩；第四轮同一次回复直接评测，当前历史仍6条，不因解锁自动历史而补入旧回复。第三关只继承模型/消息结构，历史为空，固定两条本关system/user，不带Python历史或旧工具对话。

最终JSON为Python、每周3次、每次30分钟、三个实际非空活动。第三关模型实际生成默认Python教程URL，真实requestedUrl与finalUrl一致、无重定向；标题“3. An Informal Introduction to Python”，正文16,039字符、103块、42代码块，第一段注释与缩进完整。完整源内容引用均逐一重新计算SHA-256/byteLength/mediaType并关联runId/callId，模型和网页都是正式real来源。没有第二次模型总结或额外评分请求。

| 批次 | 模型/网页 | 输入+输出token | 高峰价上估（CNY，非账单） | 保守预留（CNY） |
| --- | --- | --- | --- | --- |
| G01既有 | 1 / 0 | 14+8=22 | 0.000114 | 0.10 |
| N09既有 | 1 / 1 | 353+57=410 | 0.001572 | 0.10 |
| R01首批合法失败 | 5 / 0 | 1166+574=1740 | 0.008664 | 0.384192 |
| R01唯一修正成功 | 6 / 1 | 1711+766=2477 | 0.012027 | 0.370944 |
| **全任务** | **13 / 2** | **3244+1405=4649** | **0.022377** | **0.955136 < 1.00** |

所有模型均为deepseek-v4-flash，endpoint固定官方服务，思考关闭，零自动重试/探测。价格沿2026-09-09核验的官方峰值未命中输入3元/百万、输出9元/百万。`--max-cny`是授权记账，非供应商硬封顶。每次发送前固定实际messages/tools与字节数，第一批阶段上限8k/24k×4/16k字节，修正批8k/20k×4/8k；按UTF8字节+2048格式余量保守估token，超过阶段/累计额度就停止而不裁剪。旧失败预留未释放，两套已存在journal均拒绝再次运行。此后不再付费。

## 图文核查与保留边界

已查看corrected-chrome-json-plan.png、tool-declaration.png、tool-request.png和real-code.png：计划卡片、结构、真实arguments与Python注释缩进可读。真实模型本次没有普通文字，工具请求单独显示，未捏造解释。

corrected-chrome-version-end.png上的粉色条来自Playwright对已折叠password的截图mask坐标，遮住了部分结束页标题，**是截图遮罩伪影**，不是产品样式。原图保留，完整标题可读性复用同产品的edge-events/version-end.png与[N09/version-end.png](../N09/version-end.png)；这两张是明确test源浏览器显示证据，不冒称另一次真实供应商通关。

最终中性提示的final-completed-no-text.png来自最终源码组件与保留的真实report/原trace，明确属于离线展示复核；没有从JSON导入通关快照到应用。页面真实生产启动也显示相同中性文本。该修正不改运行、成绩、费用、存档或事件语义，因此不重复349、Edge行为或付费路径。

## 十模块与33项映射

| 逻辑职责 | 当前正式实现 |
| --- | --- |
| 课程包 | packages/levels/src公开目录与server私有profile/Judge，只有三个公开关卡 |
| 能力 | packages/capabilities，注册定义/primitive/composite与显式消息/工具节点 |
| 方案构建 | packages/authoring，compileForExecution、同一Program/SourceMap与TS投影 |
| 内核 | packages/runtime，唯一调度、Agent状态、激活、预算和不可变终态 |
| 环境 | packages/environments，TaskAttemptRunner生命周期/实际来源收集/清理 |
| 评测 | packages/evaluation，快照、单/五槽、重试receipt与规则成绩 |
| 接入 | packages/integrations，受控模型/网页协议、DNS/压缩/来源；MCP产品流程未实现 |
| 工作区 | apps/web，真实UI/IndexedDB/事务快照/事件回看与generation |
| 应用 | apps/server，正式同源HTTP/SSE/会话/归属/幂等和注册装配 |
| 凭据 | apps/server/credentials及apps/web/src/credentials，内存绑定与主动文件通道 |

每个需求的实际文件、源SHA和结论在 [requirement-evidence.md](requirement-evidence.md)。F1–F8 与 A1–A5 已获用户整体确认并放行，SEC-02、L1-01剩余人工部分及REL-03按用户验收通过，`releasePassed=true`、`pending=[]`。此次收尾仅更新文档和证据清单，未新增测试、构建、浏览器、登录、付费调用或产品代码检查，未读取真实key或操作本地服务；上述历史测试、SHA与费用保持不变。版本范围外的五关、MCP/Skill、作品导出、云同步、崩溃续跑和离线安装包则在用户发布说明中单独明确。
