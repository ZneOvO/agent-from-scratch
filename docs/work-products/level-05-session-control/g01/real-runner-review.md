# 真实 runner 审查包：首次中断，恢复默认冻结

入口 `tests/fixtures/level05/real-runner.ts` 默认立即退出。用户源许可已获批并在33add345完成R2/R3，R4 A因一次按钮disabled误判中断。真实账本8permits，7known/1unknown永久占额；原锁保留。`--resume-real` 默认亦退出，须额外R4 A明确批准和Manager核验后才能配合 `--enable-real`。精确恢复元数据、哈希和命令见 recovery-review.md。

仅已明确授权时读取 metadata 的唯一 sourcePath，一次读取，格式明确选 raw-key 或严格 CredentialFileSchema；配置文件仅按继承 bindingId/endpoint/model 取 secret，不扫描其他文件。浏览器 Files/loadAndBind 使用非秘密 placeholder，经 Node 路由在绑定请求内置换，vault 绑定不 probe。生产工厂无 test override，真实 L4 snapshot 固定，单个活动会话，默认6/输出4096，外部 provider 无自动重试。

账本固定物理路径、fsync JSONL hash chain、wx 独占锁。每个 chain 登记稳定 chainId 与实际 Run；consume ack 前核对服务端 actual Run 并登记，因此 successor 不记到旧 Run。每 Run6、主流程10 Run/60、单个R5链2 Run、一次repair2 Run/12、全局72；未知 permit 永不返还，崩溃锁不自动删除、不能改 commandId 重跑。runner 本身不自动开展 repair，失败保留现场交 Manager。成功/失败收尾复制非敏感账本+SHA256。启动前或 OS 硬中断导致 finally 未执行时，物理原账本仍是权威，恢复时需只读复制，不能自动解锁。

证据层次：`real-ledger.test.ts`现在6项，新增恢复哈希/无批准拒绝、原permit不返还、exception仅1Run6；`production-ledger-gate.test.ts`实际production/API消费屏障证明ack前0permit，登记后validator写1permit并故意抛错，0预留/0CallRecords。这些无收费测试不冒充真实五轮。真实浏览器已完成R2/R3并留下R4部分signed证据；修正后的恢复分支尚未执行。

R3 reload/rebind 后，逐侧以 terminal report 的首 model call 选原 signed request，断言自己 R2 notes 与完整 tool 内容原样出现，并排除另一侧不同笔记。R4至少A手动，在服务端实际非rejected real CallRecord出现后键盘提交；B可用普通预设。R5每侧只有一个followUp。错过真实窗口即停止并保留，不能伪装生效。提交前后permit计数不变；最后按实际报告对账及finalRequest原文/来源验证，保存原轨迹与容量，再success立即停。

尚待真实执行：R4补充有效完成、R5两侧4题前序/原样对应final、两个完整JSON和最终tokens/finishReason、纯提交、最终账本。R3两侧实际首请求历史归属已通过。原错误reason作为历史证据保留；新runner等待按钮可用或实际终态，错误收尾先冻结dispatch、停止并保存terminal。语义完整验证始终不是产品承诺。
