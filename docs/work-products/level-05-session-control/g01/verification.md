# g01 最终验证

Manager 已于 2026-10-10 审核并追加唯一 success：最终账本 80 行、25/72 permits，SHA256 df88b088b39fe40ad66656ac204b5689cd51aa4af200dca72db9f2b0c003cd17。原 79 行逐字保留，PID9224 退出经独立核实后旧锁已释放；封存新增模型请求0。最终账本、hash 与回执见 g01/final-seal。g01 门禁已完成，后续仅由 Manager 集成本地任务候选；未 push 或发布。
最终稳定恢复补证：real-final-settled/settled-proof.json.gz 记录 A/B 两个实际 archive complete HTTP200、恢复按钮已启用、重连提示消失；1440/420/390 三宽稳定截图已实际查看，四题长文本/RunID自然换行、双侧passed和课程完成卡片可读无裁剪。validator/blockedPosts均0，25账本与旧锁逐字不变；不重新提交、不重导出大state。


2026-10-10 最终真实结果：用户已明确批准 B 额外修复；累计 25/72 permits（21 个真实课程 model calls、1 独立 probe、1 永久 unknown、2 pre-HTTP rejected）。A 修复两 Run/2 calls、B 修复两 Run/3 calls；原 A 未重跑。实际正式 report 29969973-7ecc-41bc-b830-b32d401e3ffc 的 A/B 均 passed，唯一 accepted slot 为 1/1，锚点为原 A final run-50398047-0230-4dce-974e-8eae7953bf20，共同指纹 403a780ea4a8e5acf5f572635fedede20589e94ec808ee0375e84dbdaa4a18ac；completion-950efc0a-8a72-48c2-88cd-7cecc3f24c4f 已真实持久化。成功后不再模型调用。

付费候选固定 `a73f8361e31b18e5f24f1d6af825b223be2110ab`，dist 为已严格冷恢复通过的 9889 产品产物。B 入口唯一执行两 Run，三 calls completed/reconciled，未重试。原 runner 在 response.json 发生 inspector cache eviction 后正确 settle（无活动 Run、settlementError=null），保存的实际正式 response 已 passed；后续只读 finalizer 禁止 credentials/Run/submissions，重取原 IDB 正式结果并核验三宽/刷新。原失败日志不能改写成原 runner exit0。

完整来源、逐请求容量、原始 JSON、正式 1/1 与锚点见 real-final-closeout-verified；原初次三宽也保留在 real-final-closeout-final。新增 gate static 与只读执行日志另列 logs/finalizer-*；不重复已通过的 653 项及课程全套。

# 历史：B 修复前验证状态

历史状态（2026-10-10，B 修复前）：累计 22/72 permits，19 known sent（含一次独立 probe）、1 unknown、2 pre-HTTP rejected。R4/R5 已真实执行，原双卷格式未通过；A 在新教材指纹 403a… 下两个真实 Run 的公开 JSON 解析及四题对应通过，B 额外两 Run≤12 待用户批准，批准后最多累计 34。A-only UI 因 B 同指纹作品缺失未发正式提交；正式双卷仍 partial，g01 不为 done/ready_for_merge。

修复候选 `9889dfed238e1a58c14cac6ca9035aca91dcc27e` 的严格零模型冷恢复已通过：完整 102,856,540 B 导入逐行 hash/count 验证；操作前重导出与原 6ea… hash 相同。实际 A/B 后端 GET 均 200、无不可验组，B 选中且启动可用但未点击，403a… 编译成功；原 groups/evidence/blobs 与 A 作品不变，最终状态仅三项 UI 元数据变化。validator/blockedStarts 均 0、账本 22/d397… 与旧锁字节不变；截图已实际查看。独立证据 `real-conditionals-repair-readonly-fixed/`，build/typecheck/定向 lint 日志为 `logs/archive-fixed-*-20261010.txt`。旧 false readiness 与失败证据保留，不算通过。

以下按各次执行保留历史；当时的计数、授权和失败状态不代表当前状态。

> 历史 A 修复 checkpoint（2026-10-10）：累计22 permits=19 known sent（含1probe）+1unknown+2preHTTP rejected。A两Run completed、原JSON parser/四题原样compare通过、前序原文进入最终请求，新共同指纹403a780e…；UI因B旧配置缺少可选材料未发正式POST，runner等待response超时后已settle退出，新增未知占额0。锁保留。g01未完成，B额外链仍待用户批准。完整证据见real-commandcode-repair-arithmetic/checkpoint.json；以下较早状态为历史。

> 历史状态（2026-10-10，CommandCode 原实跑后）：g01 未完成。R4 A/B 和 R5 A/B 的 6 个 Run 均已结算，新增 9 次真实模型请求；正式提交为两侧 not_passed，未增加调用。累计 20 permits（17 known sent，含 1 次独立探针；1 unknown；2 发送前 rejected），旧占额均保留。runner 已退出，settlementError=null，账本锁保留。A 多余顶层 exercise；B 多余 exercise/sourceUrls 且缺 questions/answers[].sourceUrls，公开格式歧义由 n04 处理。修后教材改变配置指纹；A 使用原计划唯一修复链，B 额外链尚未获批。完整原始证据见 real-commandcode/failure-checkpoint.json；未执行修复调用。下方较早状态按历史记录理解。

# 历史验证矩阵与逐次证据（2026-10-10）

历史状态（2026-10-10，准备恢复失败阶段）：源许可及额外 R4 A 已批准；7efbc14 的唯一准备恢复再次以 DNS_ADDRESS_INVALID 在 HTTP 发送前 rejected。完整 failed 终态、seq1–19 无缺口轨迹及账本已保存于 real-resumed-after-preflight/。累计 10 permits：7 known sent、1 原 unknown、2 known rejected，均不返还；两次恢复新增 provider HTTP 均为0。finally 已退出，锁保留，禁止第三次真实重试。R2/R3 不重放，R4/B4/R5 尚未完成，需 Manager 退责任模块进行无收费生产路径诊断。g01 未完成。

恢复日期 2026-10-10。最初固定输入 `657d1455e4028de6e21631fbef59c3fde73813f3`，工作树 `level05-g01`；Node24.19.0/pnpm11.19.0、Windows、隔离 headless 浏览器。产品返修后的候选及定向覆盖在最终 handoff 记录。当时未读取用户密钥，付费模型调用 0，源授权 pending；此句仅记录最初确定性验证阶段。下面的 test-origin 模型响应不是实际模型验收。

| 检查 | 结果与证据 |
|---|---|
| 最终 Level05 原五轮+故障 | 已完成2/2、6.1m，保留 `logs/level05.txt`、`browser/` 完整gzip/hash/三宽/PDF，不重复 |
| pnpm check | 58 files/653 tests passed、291.22s，lint/typecheck/build passed；`logs/check-20261010.txt` |
| 旧架构测试修复 | 仅将已不存在课程1.1.0查询改为1.2.0并显式assert存在；权限、未知程序版本和零dispatch断言原样保留 |
| Level04 全套 | 3/3；`logs/level04-built-20261010.txt`、`legacy/level04`。更早启动因缺dist超时，不计通过 |
| n08 全套 | 3/3、47.4s；`logs/n08-20261010.txt`、`legacy/early/N08` |
| n07 全套 | 原5/6，超长输入操作区消失；定向复现仍失败且无pageerror，`legacy/n07-failure/trace.zip`。退n06修复，修后证据由Manager合入 |
| 补浏览器边界 | 3/3、2.3m；`logs/boundaries-20261010.txt`、`browser-boundaries`：3+3/2000、普通回复后三条独立user、链3/追加不重置；两工具半批停止只派1工具/0有效组；真实关页47秒跨15+30秒失联期，同Run interrupted/队列paused/不重复调用 |
| 产物 pnpm start + IDB | 3/3、17.5s；`logs/production-and-idb-20261010.txt`、`production`：health、五关目录、真实第四→五配置/空会话、生产无test工厂；实际浏览器填充v1/v2升级，草稿/历史/轨迹/成绩完整保留 |
| 硬预算与本机key模块 | 6/6；`logs/ledger-authentication-20261010.txt`。仅临时测试账本和隔离签名目录，真实账本未创建 |

新增 gate 脚本单独完成必要静态与定向测试，不因只加测试/报告而重复无变化的653个测试。候选测试期间没有更改受测产品实现。

## 新候选与补充验证

产品候选更新为 `eefe6e2c3ed8b7a439a83e6be13a706b05990fbd`。n06 仅删除 workspace-stage 无消费者的 inline-size containment，修复 fieldset 后代归零；禁用/租约逻辑未变。n06 的修复后 n07 7/7、Level04 3/3、Level05 故障/旧关跨入口锁 1/1 与 static/build 证据随候选合入。此前原五轮完整证据仍有效，不重复六分钟整套。

| 新增检查 | 结果与证据 |
|---|---|
| 实际 HTTP 2/6/8 | 6/6，41.82s；`logs/http-budgets-20261010.txt`、`http-budgets/`；最后一次成功与需再调用的预算拒绝，真实 socket/协议，外部 provider 为 test |
| 清理轨迹/损坏来源与恢复竞态 | 2/2，56.1s；`logs/boundaries-integrity-race-fixed-20261010.txt`；轨迹清理保留四张历史/证据表，篡改标签+冷恢复可读但不可复验；跨页重连停止抢占已领取 successor |
| 已领取禁撤回 | 1/1，34.5s；`logs/claimed-withdraw-20261010.txt`；实际 consumedByRunId 指向新 Run，UI 无撤回按钮，晚 ack 不新增调用；不是声称单条撤回成功 |
| 最终静态/构建 | `logs/gate-lint-20261010.txt`、`gate-typecheck-fixed-20261010.txt`、`gate-build-final-20261010.txt` 通过；最后 runner 改动另有 `runner-review-*`，新增集成测试另列最终 scoped static |
| 容量提取 | `logs/measure-gate-fixed-20261010.txt`，完整 gzip/hash 校验、16 个 signed model calls、两侧原样前序和工具消息入最终请求；`context-sizing.json` |
| 默认真实执行开关 | `logs/real-runner-disabled-20261010.txt`；未读授权/凭据、未创建真实账本、未启动服务器 |
| 生产消费→硬计数挂点 | 1/1；`logs/production-ledger-integration-policy-fixed-20261010.txt`、`production/ledger-integration.json`；actual Run登记后才ack，validator持久1permit后故意阻断，0预留/0CallRecords；未执行真实浏览器runner |
| 最后 credential/R3/clean guard 静态 | `logs/runner-credential-final-typecheck-20261010.txt`、`runner-credential-final-lint-20261010.txt` 通过；source格式明确选择，source授权仍pending |

静态通过以 `gate-typecheck-fixed-20261010.txt` 及最终 `runner-credential-final-typecheck-20261010.txt` 为准；`gate-typecheck-final-20261010.txt` 是保留的 TS18048/TS2589 草稿失败日志，不计通过。

保留所有初次失败日志：缺产物启动、旧 n07 布局、草稿 TS、容量 wrapper 解析，以及初版恢复测试未重启后端/仅拦截单页 ack 的 harness 问题。修复对应 harness 后只定向复验，没有修改产品实现来迎合门禁。

仍需用户来源许可和 Manager runner 审查，随后在固定干净候选执行真实五轮、逐请求 token/输出及容量校准。真实调用 0、真实账本尚未创建；不能宣称完整计划已完成。
