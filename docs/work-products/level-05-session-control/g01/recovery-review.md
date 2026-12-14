# 真实执行中断与恢复审查

用户已于 2026-10-10 明确批准继续使用原 api_key_fortest.txt、总最多72请求。首次真实执行候选 `33add345195c3ba6a6a56c809c6027b9cfbce793`；原 `real/` 全部证据保留，不覆盖。已登记5个主Run，账本8 permits，其中7个有真实签名CallRecord、1个R4第二请求仅有permit，派发/结果未知且永久占额。

R1无调用；R2 A/B各2请求、R3 A/B各1请求，四链均completed。R3实际首请求原样包含自己的R2笔记/来源，另一侧不同笔记不在其中。`real/round-3-history-proof.json.gz` 两侧 ownNotes=2、ownSources=1。R4 A已有1个model工具请求（tool_calls，8007 input/66 output）和1个真实工具结果；较晚 browser-state 保存了完整 toolBatch 签名，未保存最终回答或terminal report。旧report仍running，不伪造completed/interrupted或正式reconciliation。

## 失败诊断与修复

原 `real/failure.json.gz` 的“Real model completed before manual control became available”只是旧runner在一次isEnabled=false后的错误推断，原文保留。实际采样在启动约3121ms时，Run随后仍running；没有现场React working计数/截图，因此不把原因断言为已经观察到的内部状态。

无收费正式浏览器反例在模型已派发后阻塞start路径archive read，按钮暂时disabled；释放保存/同步后，同一Run按钮enabled，普通键盘补充被accepted。`logs/start-settling-disabled-20261010.txt` 1/1、23.3s；browser-boundaries/start-settling-disabled.json/png。这证明一次disabled不能代表终态。修正runner等待按钮enabled或服务端实际terminal；不延迟真实provider。失败先冻结validator（不再产生permit），停止实际活跃Run、等terminal并采集报告/页面/IDB后关闭；对仍缺terminal的情形记settlementError和未知占用，不伪造结束。

## 冷恢复验证

`real-recovery-readonly.ts` 不读取key、不打开ledger writer、不解锁；阻断所有start/credential入口，production validator亦硬冻结。使用既存本机签名key目录 `test-results/g01-real-authentication`，从原browser-state在独立浏览器上下文恢复。首版截图在reconnecting时取样，随后补了恢复按钮重新enabled的严格settled版本。

最终 `real-recovery-readonly-settled/`：UI“已保存/暂停待办”、新Run入口可用；A4组/B3组、unverifiable=[]；四个原completed报告不变，R4部分toolBatch可读。实际查看截图无裁剪。validatorAttempts=0、blockedStarts=0，账本逐字节不变，lock保留。恢复state解压15,218,937 bytes，SHA256 `37a4f2b84d40389940ee832b751088930e7fa24d63cdb8f980d4c6fe555e4ed6`。

## 精确恢复授权与命令

当前**未获额外R4 A Run例外批准**。默认执行下面命令立即退出，无读取key/改账本/调用：

```text
pnpm exec tsx tests/fixtures/level05/real-runner.ts --resume-real
```

仅Manager取得明确 additionalRound4AApproved 后，核验新干净candidate、旧PID33736已退出、原ledger SHA256、原证据SHA256，再亲自处理旧lock；runner不自动解锁。Manager在唯一授权metadata中设置 additionalRound4AApproved=true、recoveryStateSha256以及 recovery 对象（approvedBy=user、additionalRound4AApproved=true、ledgerSha256、unresolvedChainId、evidenceSha256、oldOwnerPid=33736、oldOwnerExited=true、knownRequests=7、unknownRequests=1）。ledgerSha256=`8b120c4cd2eeead32df0a1e9c309434222026ab894c78e8c644f2eaad33f61b8`；unresolvedChainId=`cf3d13a7-8a3f-4bd2-902f-ac6bd8c00bb2`；evidenceSha256必须等于原 `real/browser-state.summary.json` 中解压内容hash。

oldOwnerExited是Manager独立检查后的声明，**ledger模块不自行验证进程已退出**。evidenceSha256由Manager独立核验，runner还会比较原browser-state解压hash；哈希或额外批准不符时，测试证明原JSONL不变、无closure/permit。writer新建的排他锁失败保留，仍不自动解锁。

获批且核验后唯一付费入口：

```text
pnpm exec tsx tests/fixtures/level05/real-runner.ts --resume-real --enable-real
```

运行日志先写ignored test-results，不能在clean guard前制造tracked/untracked证据文件。恢复输出只写新 `real-resumed/`；若目录非空则拒绝。原 `real/` 不覆盖。恢复writer先追加保守审计关闭事实事件（缺terminal、7known/1unknown、旧PID退出声明、证据hash），不伪造reconciliation，不返还任何permit。单独exception phase只允许1个R4 A新Run/6请求；原main最多10Run/60、唯一R5 repair最多2Run/12、全局72保持。

恢复只从当前R4接线开始：额外A1Run，再原计划B1Run，然后R5每侧前序+followUp共4Run。新增总6Run最多36请求，旧8永久占额，至多44；若最后需要唯一R5修复2Run/12，累计最多56，仍受72硬拦。不重放已完成R2/R3，也不自动使用修复链。实际恢复runner尚未执行。

## 已有真实容量

`real-partial-capacity.json` 从7个真实signed请求，用同一production serializer重构完整body并取各请求usage。实测峰值input11806、output1928、wire43304codepoints/45775bytes，完成原因stop/tool_calls；不是Run累计token。R4第二请求unknown，无输出截断/窗口适配结论可补造。R4/R5全流程和两份最终JSON、纯提交仍pending。
