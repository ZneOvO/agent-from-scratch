# N09 · 第三关工具调用与版本结束验收

状态：节点实现与必需的真实验收已通过，待 Manager 接受。最终产品 / 真实被测候选为 `b636cb3a883695dceb9f5fee8e3db4144977b8aa`。原 node_base 为 `05eb5f83ee1879897739355de0b5bf12f0c07f72`；补充接受依赖为 N04/N05 的任务候选 `308a936bc8690561b8dbe4a968ea48399e312d88`。后续提交只有本节点证据与交接，不再变更产品。

## 范围与执行事实

新增公开 call-tools 包、私有来源 Judge、对应课程视图、教学/提示与版本结束页，正式课程只注册 connect-model、compose-messages、call-tools。共享 WorkspaceApp 仅追加两项用户可读奖励名称，未新增运行器、存档、凭据容器或调度器。

第三关从第二关真实通过快照的 modelBindings/messageStructure 导入允许配置；message mode 是导入槽，自身骨架始终为 messages → call → requests → execute → finish。新 conversation 用本关 system/user；input 每次重建，不使用 Python 历史、composeState 或以前的工具对话。即使自动历史能力已解锁，也没有工具回传或第二次调用路径。

用途与 url 说明初始为空，string 选择和必填确认初始未确认，用户亲手完成后才运行。声明同步进入 model tools、工具 BindingSpec 与 tools.execute 的预检 schema，只有类型/含义/required，任务地址不写入 schema。工具请求 arguments 由模型实际生成，不替换或修补。完整响应才预检，多个请求全部零执行。第三关限制实际为模型 1 次 / 60 秒 / 512 tokens、工具 1 次 / 30 秒、整体 90 秒，网络实体与解压内容各 2 MiB。

Judge 对权威 timeout / limit 诊断先判 failure，再处理一般 interrupted；用户 cancelled、明确 BODY_INTERRUPTED 等外部中断为 inconclusive；损坏 gzip 协议、页面错误、无正文、无标题、错目标、未知/无/多调用、非法参数及所有 length 都不能通过。URL 规范化忽略 scheme/host 大小写、默认端口与片段，保留 path/query；真正读取另一个 URL 仍失败，允许指定目标发起后的受控重定向。

三个区域分别呈现给模型的定义、完整实际请求及普通文字、实际网页来源/标题/正文。代码采用保留缩进的 pre/code，页面内容只作为文本/结构展示。截图见 source-and-code.png、tool-rewards.png、version-end.png、narrow-declaration.png；Manager 与 Owner 均已检查正文代码与奖励文案。

## 确定性与浏览器验证

| 检查 | 结果与证据 |
| --- | --- |
| 完整 `pnpm check` | 30 文件、349/349；lint / typecheck / build 通过。见 check.log |
| 本关正式链异常矩阵 | 33 项，包含于上述 349：正常、独立重试、无/未知/多个调用、缺失/类型错/多余/非法 URL/不完整 JSON、length 完整与不完整、错误目标、空正文/无标题、HTTP/非 HTML、网络/解压限额、坏 gzip、公开/私有重定向、断流、停止/迟到、三种超时、零调用输入/配置拒绝、伪来源与空内容拒绝 |
| 超时真实性 | 测试仅同步缩短局部测试包的 60/30/90 限额；走真实 runtime，单调用实际 interrupted + CALL_TIMEOUT/EXTERNAL_TIMEOUT、整体 failed + DURATION_LIMIT；原始 evidence 非空，Judge 为 TOOL_LIMIT，迟到不改已定评测。正式限值同时断言为 60000/30000/90000 |
| N04 两个定向回归 | BODY_INTERRUPTED → incomplete；损坏 gzip → failure。见 body-interruption-green.log、body-decode-green.log |
| 生产 bundle + headless 浏览器 | 两个完整场景均通过，见 browser.log、browser-observations.json。一次流通过三个实际界面；第三关三次独立尝试为 3 模型 / 2 网页（中间多调用为零网页），不带历史，旧通过快照不变，全部定义与结果刷新保留 |
| 刷新首次响应窗口 | 第二个场景 hold 首次 evaluation GET，让 runId 尚未登记；在真实请求后修改当前 system，再刷新。只用相同 runId/binding 与校验 digest/byteLength/mediaType 的实际 requestRef 恢复原 declaration/messages，最终两次尝试记录保留且没有额外模型；无 requestRef 不制造已发送记录。该断言在固定候选的 tools.spec.ts 中，browser.log 2/2 闭环 |
| 最终静态复验 | lint-final.log、typecheck-final.log 均通过 |
| 真实生产启动与边界 | production.json：三关目录、第三关教学、第四关 404，客户端无私有 Judge/测试源，生产服务无测试 wire；零模型/网页。build-manifest.json 记录最终构建文件 SHA-256 |

完整 check 命令从集成提交 `e4e47195ae2f950bebe011eeac3e4ef90619c849` 启动。期间完成两项最终整理：同一 CSS 从组件移至浏览器 main 入口，避免 Playwright 在 Node 载入 toolState 时解析 CSS；教学句子明确所有 length 均失败。这两项整理提交为最终 b636cb3，执行/判定/测试源未变；差异完整保存在 final-source-delta.diff。最终 lint、typecheck、browser、production、preflight 和真实模型验收均在 b636cb3。check 的最后 build 阶段已包含相同最终源码，产物与 build-manifest.json 对应。不因这两处非执行变更再重复 349 项。

初始 upstream-*-failure.log 为发现 N03/N04/N05 边界问题的历史 red 记录，不是当前失败；见 upstream-reproduction.md。N04/N05 修复来自接受分支，N09 没有绕过或重写可信证据来源。旧 G02 verify-boundaries.mjs 对 N07 产品 SHA 的历史断言已经失效，不为变绿改写它；有效架构行为测试已包含于本次 349 项，其他历史复用范围见 G02 的 verification。

## 唯一真实验收与费用

免费预检及唯一真实执行命令（凭据只在内存读取）：

```
pnpm exec tsx tests/fixtures/n09/real-smoke.ts --credentials C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/api_key_fortest.txt --max-cny 0.10 --preflight
pnpm exec tsx tests/fixtures/n09/real-smoke.ts --credentials C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/api_key_fortest.txt --max-cny 0.10
```

唯一模型为 https://api.deepseek.com / deepseek-v4-flash，思考关闭；没有探测、自动重试、第二次总结调用或其他付费型号。preflight 冻结声明与消息共 644 UTF-8 bytes，以 1 token/byte + 2048 格式余量估计输入最多 2692、输出最多 512，官方高峰未命中价格 input 3 / output 9 元每百万，上界估计 CNY 0.012684，低于本节点分配 0.10。--max-cny 是授权记录，不是供应商硬封顶。

实际于 2026-09-09 15:03:33–37 UTC 执行：completed / passed，恰好 1 个 real 模型调用和 1 个 real 网页工具调用。模型结束原因为 tool_calls，真实生成：

```json
{"name":"read_webpage","arguments":{"url":"https://docs.python.org/3/tutorial/introduction.html"}}
```

原始请求 ID 为 call_00_fQ7WASG0XSjAp231VS6b1903，与工具结果 tool_call_id 相同；实际工具请求中原 arguments 未被替换。real-verification.json 离线复核了 requestRef 内容 digest / byteLength、实际定义/消息、模型 callId、同 run 工具 callId 与 URL 的完整关联，没再发任何请求。

网页实际标题为 **3. An Informal Introduction to Python**，requestedUrl 与 finalUrl 均为上述指定 URL，redirectChain 为空，fetchedAt 为 2026-09-09T15:03:36.831Z。正文 16,039 字符、103 个结构块、42 个代码块。Owner 已查看开头说明与前五个代码块：注释、解释器 >>> 提示、换行与缩进保留，数字运算/变量示例完整；与实际内容 SHA-256 一致。完整正文与所有代码块保存在 real-smoke.json，不以 HTTP 200 代替提取质量验收。

服务返回 usage：**353 输入 + 57 输出 = 410 tokens**。按高峰价上估 CNY **0.001572**，不是账单。沿 Manager 保守账本仍按本节点 0.10 计入，连同 G01 已记 0.10，任务累计保守 0.20，R01 预留 0.80；本节点没有额外真实请求。真实脚本在写证据前检查已登记 key 与 session cookie 不在输出中，原 raw key 未写入代码、浏览器或仓库。real-cleanup.json 记录 app.close 已完成，命令退出 0。

## 剩余边界

本节点没有未完成验收项。R01 仍须完成真实三关用户贯穿路径、原生凭据文件授权流程与受登录保护的教学事实；本节点的 headless 场景不冒充原生 picker 权限验证，也不豁免已有清单。真实模型+网页来源证据在相关实现未变时可复用，不应为了形式再付费。无 push、部署、master 合并或前台桌面操作。
