# 证据索引

| 节点/验收 | 证据 | 结论 |
| --- | --- | --- |
| 启动前置 | plan-reference.md；53 个文档基线、12 节点及 6 工件核验 | 通过 |
| N01 工程与契约 | docs/work-products/v0.1-local-first-three/N01/verification.md；install/typecheck/lint/contracts-test/build.log；startup.json | 精确依赖安装、13/13 契约测试、静态/边界/构建、后台启动均通过 |
| N01 关联需求 | REL-02/ARC-01/DATA-04/SEC-01/SEC-05 的本节点前置证据 | 仅节点范围通过，整体要求仍待下游集成验收 |
| 真实 DeepSeek | 尚无专用凭据/额度，未调用 | 待验证 |

N01 证据候选 c91a6b54c130dfb9a61e11d512b75d1c3583a653；单独交接提交不改产品。不得将健康接口视为其他模块实现证据。

- N03：docs/work-products/v0.1-local-first-three/N03/verification.md；tests.log 40/40（内核27+契约13）、typecheck/lint/build/imports通过；result 47879ca6b7dca507f3c63e8536b0b7fb8b6581eb。覆盖 ARC-03/04、DATA-03/04、SEC-01 的节点范围；真实/跨模块组合留后续。
- N01 返修：docs/work-products/v0.1-local-first-three/N01/repair-json-verification.md 与 before/tests/typecheck/lint 日志；普通 JSON/嵌套/草稿/快照/字典转换前诊断，48/48 通过。N03 实现未改，相关测试在修复候选重验通过。
- N02：docs/work-products/v0.1-local-first-three/N02/verification.md、check.log、dependency-refresh-*.log、observations.json及生成TS；32项N02测试与typecheck/lint复验通过；真实TS类型检查及实际投影回调行为对比通过。ARC-02/03的完整组合仍待G02。

- N04：docs/work-products/v0.1-local-first-three/N04/verification.md，test/targeted-test/typecheck/lint/build.log及official-*.json；定向72/72、分支120/120通过。python-public-result.json与python-quality-comparison.json记录正式传输16039字符/103块/42代码块，嵌套代码缩进已修。未发真实模型请求，不代表G01/N09/R01通过。

- 2026-09-09：N01大内容补齐：docs/work-products/v0.1-local-first-three/N01/repair-content-verification.md与repair-content-*.log；24项contracts/typecheck/lint通过。N06消费此接口后的相关复验待其交付。

- 2026-09-09：N06：docs/work-products/v0.1-local-first-three/N06/verification.md、final-check.log、browser-test.log及5张截图；181/181（N06 26）、静态/build和8项核心浏览器通过。OPFS shell退出/完整Chromium spawn UNKNOWN记录保留，最终1项skip不算通过；manual-credentials-checklist.md列R01未验原生项目。真实模型/工具调用零，API为显式fixture。

- 2026-09-09：N04来源认证：docs/work-products/v0.1-local-first-three/N04/repair-source-auth-verification.md与对应tests/typecheck/lint日志；78/78通过，无网络。N05消费此认证后的实物工厂联验待其交付。

- 2026-09-09：N05：docs/work-products/v0.1-local-first-three/N05/verification.md、targeted-test.log、final-check.log、observations.json；31/31定向、全仓218/218、静态/build通过。Manager提取核对初轮4成功+1未完成为null结论、补测失败后4/5 passed共6请求；同第四轮仍1请求。大observations需结构化提取，勿原文全量打印。真实HTTP/SSE/模型门禁仍待G01。

- 2026-09-09：N01根测试配置：docs/work-products/v0.1-local-first-three/N01/repair-test-execution-verification.md及check.log，218项/static/build通过，不改产品公开超时或断言。G01新增清理失败证据late-session-reproduction.log，返修归N04，未闭环前不得接受对应门禁。

- 2026-09-09：N04处置返修：docs/work-products/v0.1-local-first-three/N04/repair-disposal-verification.md及before/after/tests/typecheck/lint日志。2项前失败后通过、80/80相关通过；已合入候选6aafc129，实际G01 HTTP反例需在该依赖上闭环。

- 2026-09-09：G01确定性证据已核验，位于C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-G01/docs/work-products/v0.1-local-first-three/G01/：verification.md、final-check.log（233/233）、browser.log（2/2）、browser-observations.json、production-start.json及两截图；同一result c076f63。未执行real-smoke、无真实模型证据，G01总门禁blocked。原生权限仍留R01必验，三关发布未完成。

- 2026-09-09 费用授权恢复：本次累计上限 CNY 1.00，仅 deepseek-v4-flash；专用凭据为用户指定根目录 api_key_fortest.txt，不入库。G01 一次预留 CNY 0.10（执行前以官方价格与输入/输出上界核算），后续 CNY 0.90 尚未动用。Manager 串行放行并记录请求和保守费用，授权额度不等同供应商硬账单封顶。

- G01 当前证据 accepted：real-smoke.json（1 个 real call、10 delta、22 tokens、完整非空/stop/passed）、real-smoke-validation.json（exit 0、服务关闭）、real-preflight.md/official-real-preflight.json（官方参数/费用上界）。result fbdbbe11，生产源码与确定性 c076f63 相同，复用 233/233、HTTP13/13、浏览器2/2。累计费用账本见 test-budget.md。

- 2026-09-09：N06 native-followup.md、native-followup-chrome-launch.json、native-followup-chrome-handles.json及probe-native-files.mjs：Chrome152隔离headless启动、外部真实FSA句柄/IDB刷新重启通过；权限prompt/getFile拒绝及picker Abort/permission timeout为事实，未标人工流程通过。命令和targeted eslint exit0，无真实模型/工具请求，临时profile清理。

- 2026-09-09：N07 verification.md、final-check.log（255/255）、browser.log（3/3）、browser-observations.json、production.json及截图全部同result75ba660。实际空草稿/手填/超限零调用/单请求/length/部分停止/两份独立快照/失败保留旧进度/secret不进作品通过；官方来源分层与登录前局部图文已核，登录后事实仍留R01。新增付费调用0。

- 2026-09-09：G02 verification.md、tests.log 10/10、typecheck/lint/build、boundaries.json、observations.json、recovery.json 同 result e694dda；两轮显式循环及删除回传/回边反例、复合/投影、五槽补测/隔离、注册扩展、正式 HTTP/SSE 到本地存档与重启边界通过。所有传输均显式 test，存储使用注明的 fake-indexeddb，并复用 N06/N07 浏览器证据；付费0。

- 2026-09-09：N08 verification.md/final-check.log267项、browser.log2/2、browser-observations.json/production.json同70686cc、4截图；四轮消息2/4/6/8、第四轮零额外调用、手动/自动去重和开关冻结、错误完整回复入历史/partial不入、两种启动窗口取消/回退generation、旧快照不变、2000/2000/24000实际原文发出、超限零调用、420px通过。真实模型0，真实四轮留R01。

- 2026-09-09：N06 native-desktop-preflight.json记录sky初始化与唯一list_windows成功，仅输出数量；native-desktop-feasibility.md区分事实/文档判断，未调用任何输入或创建环境。JSON/15链接/diff检查通过，无产品改动、0模型0费用。N09新增确定性矩阵当前26/30，4个超时/断连证据问题未闭环；不将其记录为节点通过。

- 2026-09-09：N03 timeout-repair/diagnosis.md、red.log、differences.log、repro.test.ts.txt；model/tool/overall均3/3 EVIDENCE_INTEGRITY，sameRequestRef全true且runtime late前后全等。source sent到late incomplete引发canonical不一致，另timeout被适配器误标CANCELLED。仅诊断通过，产品返修待验。N09静态/生产/browser初步证据留其未接受树。

- 2026-09-09：N04 classification-repair/verification.md及red/minimal-green/pre-send-red/pre-send-green/targeted-tests/classification-final/typecheck/lint日志：分类3红到绿、未发送model/tool2红到绿、相关102项、最终调整17项通过。实际真实请求/费用0，不改Runtime或N05协议。

- 2026-09-09：N05 timeout-repair/verification.md、affected-tests.log、observations.json、响应式超时与未发送来源前后探针；固定result46382da受影响58/58、typecheck/lint通过。包括17项截止/伪造/正常完成反例，实际N04三种超时、取消、迟到model/tool成功及无发送来源路径。实际G02组合/恢复测试通过；旧SHA产品相等审计历史失效，R01按新候选核查。真实模型0、费用0。


- 2026-09-09：N09 verification.md/check.log349、browser.log2/2与browser-observations.json、production.json/build-manifest、截图、real-preflight/real-smoke/real-verification/real-cleanup全部核验。真实1Flash1网页completed/passed，同run两real call，工具ID/arguments/requestedUrl关联；16039字符/103块/42代码块，无重定向。用量410tokens，高峰价上估0.001572、仍保守计账0.10。最终证据result b636cb3，未重复付费。


- 2026-09-09 用户范围调整：明确“无需兼容Firefox，不用进行测试”。Firefox从本次兼容验收移除，不再启动/测试，也不作为发布阻塞；已发生的免费启动失败仅保留历史事实。本次实际浏览器验收以Chrome/Edge为准，不把未做的Firefox降级记通过。Chrome真实三关路径继续，Chrome/Edge原生权限和登录后教学事实仍为剩余必验。此为用户直接指令，不需重复请求许可。


- 2026-09-09：N06 response-fallback-repair.md，单字符串产品等值验证、typecheck/单文件eslint/空白检查通过；0模型0费用。R01真实截图作为原缺陷事实保留，最终构建由R01定向复验，无需再次真实供应商请求。


- 2026-09-10：R01 最终证据入口为 [verification.md](C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-R01/docs/work-products/v0.1-local-first-three/R01/verification.md)；最终 result 80ae09a847526f10e0802250f38a0873dc28c520，clean 交付 HEAD 490fea12fa207ca00e0a37d58988f45354a431e3。已有 clean-check.log 349/349、Chrome 实际成功三关 6Flash+1网页、Edge 2/2 SSE/取消、14 请求/结果引用、final-build/display/boundaries、72 文件 evidence-manifest 和 86 文件 privacy-check 记录。Manager 本轮只读核对清单/链接/33需求映射，无新增测试或收费。全任务估算 CNY0.022377、保守预留0.955136；SEC-02、L1-01相关部分及REL-03未验，不计通过。精确来源SHA、复用边界、截图伪影及清理记录见 [R01-review.md](R01-review.md)。

- 2026-09-10 用户手动放行决定已同步：R01 纯文档 clean HEAD e76da4645a42a7300081a760550187a274061410，被测 result 仍为 80ae09a847526f10e0802250f38a0873dc28c520；7 文件仅为当前交付文档和 evidence-manifest，72 文件摘要清单一致。F1–F8、A1–A5 均 awaiting_user_validation / blocking，由用户手动确认后放行，原生未验与缺 API key 无关。未保留非阻塞草稿结论；未运行测试、构建、浏览器、登录或收费调用。整节点未接受、未合入，master 未变。

- 2026-09-10 最终放行：用户运行最终候选后明确“两个功能均没有问题，允许放行”。F1–F8、A1–A5 依据用户整体自述确认通过（非 Agent 独立实测）。R01 result 80ae09a847526f10e0802250f38a0873dc28c520、clean handoff 66a52d70025a50332b473d711a7a6a486b65c53e；73 文件清单一致、33 需求无未闭环、无产品改动，Manager accepted。无冲突合入任务 f00e173632cffde2feefade1ea09e63b9436cdc7；全部12节点完成，进入最终合并裁决且已取得当前候选放行。按本次授权把本地 master 从76b25f8快进到f00e173，完成交付。后续仅追加管理收尾记录；本轮0测试/0收费，无push/部署/工作树清理，用户网页服务继续保留。最终记录见 final-release.md。
