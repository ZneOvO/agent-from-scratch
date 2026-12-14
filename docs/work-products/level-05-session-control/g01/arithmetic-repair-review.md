# 原计划唯一修复链准备

当前累计20 permits，原7+9课程known sent、1独立probe、1unknown、2rejected均保留。失败checkpoint为e927706；两侧结构未通过，g01未完成。

只实现A：`pnpm exec tsx tests/fixtures/level05/real-runner.ts --repair-topic arithmetic --enable-real`。默认不带enable立即退出；conditionals参数拒绝。写入前要求clean固定候选、原source授权、最新actual state hash和20占额账本hash、新403a…配置指纹。metadata的topicRepair应由Manager按附proposal设置，candidate仅在合入新教材与本入口并通过无调用preflight后固定。不是新用户例外授权。

从real-commandcode/browser-state恢复，不重放R1–R4。保留历史署名及前后hash，通过真实UI重新绑定同CommandCode；仅用修后sessionRoundInput(5,arithmetic)公开输入，不手写题目答案。起始exercise和手动排队final共2 Run，每Run6、全链12、累计最多32。两Run消费确认前登记，validator在dispatch前fsync；实际start指纹必须为审定的新共同403a…，不会把旧产物改贴新指纹。

输出独立real-commandcode-repair-arithmetic，原目录不可覆盖。A侧使用原parseSessionArtifact及compareSessionArtifacts检查原始exercise/final；此时B仍旧配置，服务器整体提前拒绝混合指纹提交（SESSION_EVIDENCE_INVALID），不提供逐侧正式报告。runner直接捕获真实HTTP响应并保存，不能把局部检查说成正式通过。纯提交前后计数相同；保存最新状态和报告供后续B审查。失败冻结、settle、不重试。成功仅结束A修复checkpoint，不追加global success。未实现未经用户许可的B例外入口；B若将来批准需单独explicit user authorization、phase及两Run12硬限，理论总上限44仍低于全局72。

先执行无调用检查：`pnpm exec tsx tests/fixtures/level05/real-recovery-readonly.ts --topic-repair`。它不读key、不写canonicalledger，阻止所有Run及页面credentials POST，仅向本地vault绑定明确非秘密占位字符串供production compile，恢复最新state，调用生产session-compile核验新指纹并保存两侧公开输入（不是执行B）。需合入n04、重build后运行；已实际通过新教材preflight，指纹403a780ea4a8e5acf5f572635fedede20589e94ec808ee0375e84dbdaa4a18ac。

已通过：ledger9项（含hash错误/B/额度扩大零账本写入、每Run6/链2Run12、二次链拒绝），typecheck、定向eslint、默认disabled。日志以repair-*命名。不会重复此前已通过653项或全五轮。

## 完整恢复验证（ee804128 + gate harness修复）

首版Playwright newContext({storageState})在应用加载前关闭，日志repair-preflight保留。分批完整导入原27个store（含57M字符的单条sessionSubmissions），每行读回SHA256及count全部相等；重新导出全98,143,516 B storageState哈希8affbf04fa367264db86786fd8392646d325d47a77ba545024f4c92de025dcaa，与原始备份逐字一致。原教学/失败记录均未删。same headless Edge生产UI正常恢复，actual署名history两侧unverifiable=[]。首版分批后缺本地binding导致compile失败，保留日志；最后仅绑定NONSECRET本地占位（不读user key、无provider call）后production compile通过。20账本/锁不变，0validator、0blockedStarts，最终退出0。此处证明测试载入方式可修复，不声称已诊断Chrome底层崩溃根因。

1440冷恢复截图已实际查看，完整历史8组、恢复和启动入口、2000字符限制可见，无裁剪。最终static/lint/defaultdisabled通过日志为repair-ready-*；先前类型草稿失败日志不算通过。全局署名正式判定仍待同配置B获批重做后完成。
