# N09 交接 · 第三关工具调用与三关收尾

状态：节点实现、自验与必需真实验收完成，待 Manager 接受。

- 分支：codex/v0.1-local-first-three-N09。
- 工作树：C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N09。
- 原 node_base_commit：05eb5f83ee1879897739355de0b5bf12f0c07f72。
- 接受依赖补充：308a936bc8690561b8dbe4a968ea48399e312d88，包含 N04/N05 终态证据与中断分类修复。
- 最终 result / 真实被测 SHA：**b636cb3a883695dceb9f5fee8e3db4144977b8aa**；之后只提交证据和交接。

## 交付与接缝

正式 call-tools 公开包、私有来源 Judge、教学/三级提示、对应编辑与观察页面、三关公开目录和 v0.1 结束页。用户亲手填写 read_webpage 用途、选择 url 字符串类型、确认必填并填写说明；声明 JSON 不包含预填实际地址，完整模型 response 的 arguments 才是执行参数。

继承第二关通过快照的非敏感模型绑定与消息结构，仅导入允许的 mode 配置，自身 tool binding ID 为 webpage，model ID 仍为 model。第三关 conversation / input 每次独立，没有 composeState、Python 学习历史或旧工具对话。autoHistory 是已解锁偏好，不改变本关独立模式。

同一共享 Program 为 messages → llm.call → tools.requests → tools.execute → finish，一模型/一网页，60/30 秒、512 tokens、网络/解压内容各 2 MiB、整体 90 秒。多个请求先整批拒绝，零工具执行；没有 appendToolResults 或回到模型的边。失败可人工独立重试，已有证据与不可变通关快照保留。

通关使用原 N06 applyCompletion 事务保存实际 EvaluationSnapshot（声明、工具绑定、消息结构及来源证据），奖励为 tools.requests / tools.execute，UI 显示“工具定义与绑定”“单次工具执行”。结构供后续版本导入，但不创建第四关任务或运行入口。结束页有继续尝试、回看记录、返回课程。

N09 的 toolState.attempts 按 runId 保存固定提交的定义/消息及实际回复/网页结果。刷新发生在 runId 首次保存前时，展示记录仅从同 run/binding 且 digest/byteLength/mediaType 相符的实际 requestRef 恢复，绝不采用修改中的草稿替代已发请求。原观察器与存档继续处理运行恢复、SSE 和成绩；无 requestRef 时如实显示未发送或现有诊断。

## 可信判定与修复衔接

指定目标为 https://docs.python.org/3/tutorial/introduction.html。规范化 scheme/host 大小写、默认端口和片段，保留 path/query；模型实际请求与网页 requestedUrl 都须匹配目标。允许受控重定向，标题/正文必须非空，Judge 不按固定标题或模型自述判断。来源和调用身份由 N04/N05 的正式 factory / evidence 验证保证，本关没有伪造 real 或放宽来源边界。

单调用超时的 runtime 状态可为 interrupted，因此先识别 CALL_TIMEOUT / EXTERNAL_TIMEOUT / DURATION_LIMIT / limit 并判 failure，再处理一般中断；用户 cancelled、明确 BODY_INTERRUPTED 等为 inconclusive。坏 gzip 的 BODY_DECODE_FAILED 仍失败。所有 finish_reason=length 本次失败，即使参数恰好完整，教学和运行前限制已明确说明。

## 验证与真实费用

全检 349/349，N09 异常矩阵 33 项；最终静态、生产启动/三关边界与两个完整 headless 浏览器场景通过。最后 CSS 入口移动与 length 教学句子的来源差异、各被测提交与复用证据在 [verification.md](../../../work-products/v0.1-local-first-three/N09/verification.md) 明确记录；没为历史 G02 SHA 断言更改实现。

固定候选经正式生产后端真实完成 **1 次 deepseek-v4-flash + 1 次 read_webpage**，passed，无探测、自动重试或第二次模型。真实 arguments 为指定默认 URL；请求与最终 URL 相同，无重定向；标题为“3. An Informal Introduction to Python”，正文 16039 字符、103 块、42 代码块，已检查原正文与代码缩进。完整实际声明、请求/结果引用、参数与来源链在 real-smoke.json、real-verification.json。

usage 353 输入 + 57 输出 = 410 tokens，高峰价上估 **CNY 0.001572**。任务授权累计 1 元，沿保守账本计本节点 0.10，加 G01 0.10 为累计0.20，R01仍预留0.80。原指定 raw key 仅内存读取，输出写入前验证 key/cookie 不在证据；未复制凭据到仓库。服务关闭已记录 real-cleanup.json；本节点不再真实调用。

## R01

可复用未变更的本节点真实工具来源与正文证据，继续完成三关真实用户路径、原生文件授权与既定受登录保护的教学事实。headless 测试只证明其覆盖的页面/存档行为，未冒称 Chrome/Edge 原生 picker 或权限流程通过。产品发布仍由 R01 完成最终验收，本节点没有 master 合并、push、部署或前台电脑操作。
