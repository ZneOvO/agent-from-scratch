# N04 定向返修：处置后迟到证据重建

repair_base：`5f4dbd844ea5fc07472f162d73622887af8d650c`。原工作树确认干净后fast-forward至Manager指定已接受候选；原node_base仍为`6e017d16e1d1a1d47e99e52b84a7e65d8dab312a`。未合入未接受G01实现。

失败来源：G01固定候选`1abb16b2b808ac55e7389fd7da0109a78b36d15e`的`tests/integration/g01/application.test.ts`中`does not recreate disposed session evidence when an external transport finishes late`。实际loopback HTTP启动hold fixture，确认sent后推进绝对会话到期，取消runtime并dispose vault/evidence，800ms忽略abort的传输收尾后，旧session的getCallRecords重新出现一条incomplete记录。G01日志`late-session-reproduction.log`在其工作树已只读核对；cookie归属返回401正常。

根因：原证据仓库dispose只删除两个Map；旧adapter闭包持有writer，随后put/record能向同session重新写入。recordCall回调也再次触发，造成失效会话数据恢复。

最小回归先失败后修复：新增`evidence-disposal.test.ts`两项。第一项直接验证处置后迟到content/record不可保存、recordCall不再触发、重新取得reader/以旧ID调用不重开、重复dispose幂等且另一session正常；第二项通过现有模型adapter与显式Promise gate模拟已sent但忽略abort的held传输，取消/凭据处置/仓库处置后释放传输，断言旧session无记录和旧内容、无额外回调及秘密泄漏。没有按固定毫秒休眠猜竞态。

修复前2/2失败，包含记录重建、内容重建和回调触发共8个失败断言（repair-disposal-before.log）。修复后最小2/2通过（repair-disposal-after.log）。

实现：仓库私有Set保留已处置session ID；dispose先关闭再删数据。put保持原始产生处脱敏和ContentRef返回契约，但已处置ID的ref是未入仓临时引用；record在已关闭时直接忽略且不触发context.recordCall。无新增异步等待或抛错影响adapter正常取消收尾。关闭标记不存正文、记录或密钥，仅在host生命期内保留非敏感session ID；同ID不可重新启用，其他session不受影响。

相关检查全部通过：N04集成/凭据80/80（原78项+本次2项，repair-disposal-tests.log）；typecheck（repair-disposal-typecheck.log）；lint含contracts依赖边界（repair-disposal-lint.log）。只运行规定相关检查，不重复公网Python读取、收费模型或无关产品测试。修复未改G01/runtime/vault/contracts/评分/协议/网络策略；G01自己捕获redact闭包的修正不在本分支。

全部为后台命令验证；未使用Computer Use、前台窗口、用户桌面输入或系统显示/输入/辅助设置变更。G01实际HTTP反例将在Manager接受合入后由原Owner复验，本记录不冒充已完成跨端复验。
