# N07 验证记录

被测实现 / result：`75ba660f80a6794f6ec03eb79bf796012e94879f`。node_base_commit：`cad60d74233305d1a22f1c9fc3385bc14384b208`。证据在后续独立提交中追加，不改变被测产品代码。

环境：Windows，Node 24.19.0、pnpm 11.19.0、TypeScript 5.9.3、Vitest 5.0.0、Playwright 1.63.0、隔离 headless Chromium 153.0.8010.12。`pnpm install --frozen-lockfile` 成功，根 package/lock/配置均未修改。

| 检查 | 结果与证据 |
| --- | --- |
| 标准 pnpm check | lint、共享依赖边界、typecheck、22文件255/255测试、Vite/esbuild构建通过，见 [final-check.log](./final-check.log) |
| 课程包与正式应用组合 | N07 新增22测试包含引用/版本/先修环/未知视图或能力/缺投影/后端环境与判定绑定；正文/提示/导入来源缺失拒绝；固定purpose/input与Unicode边界；真 N02/N03/N04测试wire/N05/G01应用装配单次评测 |
| 本关判定 | 正常非空、length通过；空文本不通过；断连与供应商密钥/型号错误未完成；运行中/取消/中断/失败（含超时终态）和错callId均不通过。运行超时机械执行复用上游，不额外等待60秒/付费模拟 |
| 零调用边界 | 超2,000 Unicode code points、夹带历史、空模型字段、改512输出上限均在外部wire前拒绝。每次有效点击只记录1次wire，未运行探测或自动重试 |
| 真实浏览器与实际HTTP/SSE | 3/3通过，见 [browser.log](./browser.log)、[browser-observations.json](./browser-observations.json)。生产web bundle与正式N07注册，独立测试应用仅把外部wire和评测origin设为test，没有浏览器route拦截 |
| 浏览器存档/教学 | 初始实际IDB endpoint/model为空；首次询问与教学返回保留编辑；官方链接新标签；逐级提示不自动填字段；刷新恢复填写的公开值而key为空；未绑定/超限零调用 |
| 浏览器评测/奖励 | 同一次length通过、用量缺失显示“服务未提供”；两次通过各存固定快照，原快照按身份保持；随后401定位API key字段且保留旧成绩。停止保留部分回复，3.2秒迟到与刷新不产生通关/新请求。全部普通IDB表无伪key；无pageerror |
| 文案布局 | 人工查看1440px与420px截图，首关摘要只展示2,000字符/512tokens/60秒/一次模型/不自动重试；其他限制和TypeScript按需展开，窄屏无水平溢出 |
| 正式生产入口 | health/session/course HTTP200，目录只有首关；两张本地流程图HTTP200；浏览器bundle没有私有Judge正文/测试工厂/假key/测试路由。见 [production.json](./production.json)，与浏览器记录同一被测SHA |
| 免费官方事实 | 公开文档/价格/FAQ与未登录页面已读取；未登录局部截图已发布，详见 [teaching-sources.md](./teaching-sources.md)。后端实际模型请求0，费用0；没有读取专用真key |

## 截图

- [教学正文](./teaching-top.png)、[教学图示与官方截图](./teaching-diagrams.png)
- [首关length通关](./first-completed.png)、[失败重试保留旧成绩及字段定位](./failed-retry-old-progress.png)
- [停止后部分回复](./stopped.png)、[窄屏配置与限制](./narrow-layout.png)
- [官方未登录局部截图](./official-platform-public.png)，截去二维码，仅展示空白登录区域；这是来源截图，未进行账号操作。

## 检查中的修正与复用

早期注册运行时发现依赖构造把完整level对象误当VersionedRef展开，导致严格schema拒绝；现仅显式取id/version。首轮测试的两个失败是错误地在attempt.diagnostics查供应商错误，已改核对权威call.error。首轮浏览器断言误用IDB随机主键排序后的第一个快照识别首轮，现验证原快照按身份完整保留。这些问题均已修正，最终同SHA检查全通过，没有降低判定或绕过失败。

上游G01真实模型烟测、N04公共网页与访问/脱敏规则、N05证据身份/快照与评测原子性、N06存档冲突/原生凭据待验清单保留效力。没有默认重跑其所有浏览器/网络矩阵。标准check包含既有确定性测试，是本节点规定候选检查。

## 明确交由 R01 的必验项

第一关最终真实完整学习路径必须在合入后完整候选上验证，G01临时样例不可代替；本节点没有借test证据声称真实通关。登录后注册/实名认证/充值/key创建/账单图文与最低充值额仍按节点卡移交，具体操作见 teaching-sources.md 清单。N06原生文件选择器与授权持久等未验项继续有效；本节点浏览器存档成功不证明这些原生动作。

所有启动进程已结束，正式启动探针仅持有自己的windowsHide child并关闭。浏览器均headless临时上下文；未激活用户前台或发送桌面键鼠，未更改系统设置。
