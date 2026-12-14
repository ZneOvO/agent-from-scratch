# R01–R18 证据索引

Manager 已于 2026-10-10 审核并追加唯一 success：最终账本 80 行、25/72 permits，SHA256 df88b088b39fe40ad66656ac204b5689cd51aa4af200dca72db9f2b0c003cd17。原 79 行逐字保留，PID9224 退出经独立核实后旧锁已释放；封存新增模型请求0。最终账本、hash 与回执见 g01/final-seal。g01 门禁已完成，后续仅由 Manager 集成本地任务候选；未 push 或发布。

2026-10-10 最终真实结果：用户已明确批准 B 额外修复；累计 25/72 permits（21 个真实课程 model calls、1 独立 probe、1 永久 unknown、2 pre-HTTP rejected）。A 修复两 Run/2 calls、B 修复两 Run/3 calls；原 A 未重跑。实际正式 report 29969973-7ecc-41bc-b830-b32d401e3ffc 的 A/B 均 passed，唯一 accepted slot 为 1/1，锚点为原 A final run-50398047-0230-4dce-974e-8eae7953bf20，共同指纹 403a780ea4a8e5acf5f572635fedede20589e94ec808ee0375e84dbdaa4a18ac；completion-950efc0a-8a72-48c2-88cd-7cecc3f24c4f 已真实持久化。成功后不再模型调用。

正式成功响应已被 UI 保存；原 runner 读取约 83 MB 响应时发生 Playwright inspector cache eviction，未改变正式判定。原失败完整保留，零模型 finalizer 只读取已保存结果，不重新提交。最新证据为 `real-commandcode-repair-conditionals/` 与 `real-final-closeout-verified/`，具体可复算容量见 `context-sizing.json`；历史确定性与兼容证据继续有效。Manager 最终核验和 canonical success 记账已完成。

| 需求 | g01 与已集成节点证据 | 状态/边界 |
|---|---|---|
| R01 正式关/四→五 | production/、production-and-idb 日志；真实 L4 快照继承，五关公开目录，production test route 404 | 确定性门禁通过 |
| R02 五轮显式能力 | browser/、level05.txt；n06 缺线/两编辑入口断言 | 确定性与真实五轮通过；R2/R3 原证据、R4 实际补充、R5 修后正式双卷 |
| R03 A/B 独立生命周期 | browser/observations.json；n06 改名切换删除/成绩保留 | 确定性通过 |
| R04 完整组/部分组 | browser-boundaries/partial-tool-stop.json；n01/n02 重复事件/ack 反例，653 集成 | 半批仅1工具/0组 |
| R05 持久化屏障 | browser/barriers.json；n06 保存失败重写，计数不增 | 浏览器通过 |
| R06 补充边界 | browser-boundaries/capacity.json；3条独立 user，普通回复后同 Run 继续；n06 生效定位 | 确定性通过 |
| R07 新 Run/容量 | browser-boundaries/capacity.json；3+3/2000/自动3且追加不重置 | 浏览器通过 |
| R08 跨入口单活动 | n06 CSS 修复后 Level05 故障1/1；原 browser/barriers.json | 旧关/双标签锁通过 |
| R09 恢复/竞态 | browser/recovery.json；browser-boundaries/long-disconnect.json、claimed-reconnect-stop.json | 真47秒失联；已领取禁撤回，实际新 Run 归属，晚 ack 不重派 |
| R10 历史可信恢复 | production/authentication-key.json、browser-boundaries/trace-corruption.json；real-conditionals-repair-readonly-fixed/actual-backend-recovery.json、complete-import-proof.json、original-materials-unchanged.json | 正常大存档 A/B 可信恢复通过；丢 key 反例可读不可验，轨迹清理保留 |
| R11 双卷与来源 | real-final-closeout-verified/completion.json.gz、context-sizing.json；n04 JSON/judge反例 | 真实双卷 passed；完整 JSON、各自前序四题原样及完整来源通过；自由题语义未完整验证为持续限制 |
| R12 纯提交 | browser/capacity.json、observations.json；单侧重复/变配置双侧 | 通过：最终正式交付与零模型刷新均保持 25；原 A-only 未发提交的历史保留 |
| R13 预算/容量 | http-budgets/ 六组、context-sizing.json、ledger tests | 通过：2/6/8 HTTP与全局72硬门禁；21实际课程请求逐条校准，25占额不返还；HTTP缓存丢弃口径限制明确 |
| R14 手动/预设 | n06 普通入口测试、browser/；real-commandcode/round-4-arithmetic-supplement-proof.json.gz、round-4-conditionals-supplement-proof.json.gz、round4-source-proof.json | 真实 A 手动补充（普通回复后消费）与 B 预设生效通过；B 实际工具续调已覆盖 |
| R15 奖励/六关转换 | n01/n03接收端与653tests；production五关目录 | 第六关未生产注册 |
| R16 视觉/键盘 | visual-review.md、browser/三宽、n06键盘图/投影/焦点断言 | 详列实际查看范围 |
| R17 兼容 | check653、L4/n07/n08；production/idb-v1.json、idb-v2.json | 填充升级/旧快照/评分通过 |
| R18 真五轮交付 | real-runner/ledger可审代码、release/0.3.0 | 真实正式双卷 passed、1/1、真实 A final 锚点；25/72，模型已停止，完整旧失败保留 |
