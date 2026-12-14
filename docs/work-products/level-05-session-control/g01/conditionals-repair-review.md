# B 修复最终结果

2026-10-10 最终真实结果：用户已明确批准 B 额外修复；累计 25/72 permits（21 个真实课程 model calls、1 独立 probe、1 永久 unknown、2 pre-HTTP rejected）。A 修复两 Run/2 calls、B 修复两 Run/3 calls；原 A 未重跑。实际正式 report 29969973-7ecc-41bc-b830-b32d401e3ffc 的 A/B 均 passed，唯一 accepted slot 为 1/1，锚点为原 A final run-50398047-0230-4dce-974e-8eae7953bf20，共同指纹 403a780ea4a8e5acf5f572635fedede20589e94ec808ee0375e84dbdaa4a18ac；completion-950efc0a-8a72-48c2-88cd-7cecc3f24c4f 已真实持久化。成功后不再模型调用。

已授权链已消耗，不可再执行。B Run27ad121b…与ccc4c5b0…三个真实 calls 均 completed/reconciled；原 A90f/5039 保持。原 runner 的 HTTP response inspector-cache 读取失败保留；实际 UI 已保存 passed，零模型 finalizer 不重新提交。

## 历史准备与授权前状态

# B修复准备的当前结论（2026-10-10）

g01尚未完成，不能标记ready_for_merge。当前累计22/72 permits：19 known sent（含1次独立probe）、1 unknown、2 preHTTP rejected。A原计划修复已用2个真实Run/2次请求，原始练习与最终卷通过公开JSON parser及四题原样比较，前序全文进入最终请求；不是正式双卷通过。B额外一次2Run/最多12请求仍待用户批准，若获批最多累计34；不重跑A或前四轮，输出4096、每Run6和全局72不变。

n06修复后，在9889dfed候选重build，仅运行一次严格真实冷恢复：

`pnpm exec tsx tests/fixtures/level05/real-recovery-readonly.ts --conditionals-repair --archive-fixed`

真实A/B后端恢复及GET200通过，不可验组为空，A10组/B8组；B选中且启动可用（未启动），经UI绑定NONSECRET本地占位做production compile得到同403a指纹。全部102,856,540 B原state完整导入并重新导出hash6ea83d42…一致；全部署名groups/evidence/blobs原样保留。UI预检后的state SHA d0d942e3…仅修改selected session和draft revision/updatedAt；见post-recovery-metadata-differences.json。账本22/d3970fe6…与原锁c5f28ed1…逐字未动，0validator/0blockedStarts、未读真实key。截图已实际查看，无旧schema报错/无裁剪。证据目录real-conditionals-repair-readonly-fixed；旧false readiness目录与诊断完整保留。

B真实入口、负例与默认disabled已准备，proposal审批flag仍false。只有收到真实用户B例外并由Manager写入审定metadata/固定candidate/释放旧锁后才启用；本次不写任何真实授权或启动Run。

## 历史准备与误报纠正（保留审计；以下旧readiness结论不适用）

> 纠正：3026f09 的完整导入/导出hash与compile成功属实，但截图显示恢复HTTP错误和启动禁用；本地unverifiable=[]不等于本次后端恢复成功。末尾“入口可用”表述撤回。B付费冻结，正在零调用定位实际HTTP错误。

# B额外修复入口（授权待定，默认关闭）

当前A checkpoint cbf5272，22累计=19known sent（含probe）+1unknown+2preHTTP reject。A两Run公共artifact/原样比较通过，前序全文进final；因为UI过滤旧fp B而未发正式POST，runner等response超时退出，新增unknown=0，锁保留。不能说A已正式双卷通关。

准备命令：`pnpm exec tsx tests/fixtures/level05/real-runner.ts --repair-topic conditionals --enable-real`。未有additionalTopicRepair.approvedBy=user与additionalFailedTopicRepairApproved=true则拒绝；proposal为false，禁止直接当批准元数据。Manager须等实际人类回复、固定candidate、独立验证旧PID退出/账本hash并释放旧锁；脚本不能自己解除旧锁或造用户回复。

专门phase repair-exception仅B第五轮、一次链2Runs/12、每Run6/output4096/全局72。保存22旧额，最多变34（此前总44是A/B各耗满12的保守上界；A实际仅2）。A唯一原计划repair已消耗，不能重跑A，也不重跑前四轮或probe。负例覆盖无批准/manager代批/false/错topic/hash/fp/扩大24，均零permit且账本原hash不变；第三Run、第二链拒绝。

恢复A最新102,856,540 B原state，按完整分块helper导入所有store/row/localStorage并整备份比hash。同binding、同新403a…配置，只填当前公开sessionRoundInput(5,conditionals)；初始练习与排队最终，单活动链。actualstart指纹审定、实际Run登记在ack前、fsync permit在dispatch前。B不改A签名原文；最终正式snapshot明确断言A仍为run-90f91e8b…前序与run-50398047…最终。

输出独立real-commandcode-repair-conditionals，不能覆盖旧失败。B全链结算后freeze，真实提交响应保存并立即判定：非200/not_passed/incomplete保全后停止，禁止自动修复；passed才检查正式1/1/completion、纯提交和reload零新增、容量/三宽截图。不会把等待heading超时替代实际失败报告。

无调用预检查命令：`pnpm exec tsx tests/fixtures/level05/real-recovery-readonly.ts --conditionals-repair`。只在本地vault绑定NONSECRET占位供production compile，不读真实key，所有Run闸门关闭，账本/锁不变。结果见real-conditionals-repair-readonly，正式许可仍待Manager转达。

验证已完成：ledger10/10，typecheck/定向eslint/default-disabled通过；latest state分批完整恢复及整份导出102,856,540 B哈希6ea83d42…与原一致，27store全行/count相等，签名不可验列表为空。production compile403a…通过，22账本d3970fe6…不变，0validator/0blockedStarts，未读取真实key。冷恢复1440截图已实际查看，A完整10组历史/入口可用无裁剪。
