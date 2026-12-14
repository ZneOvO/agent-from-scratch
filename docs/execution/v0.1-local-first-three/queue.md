# DAG 队列

最终快照：2026-09-10。全部节点 done，任务已完成并合入本地 master。历史失败和返修链保留在 progress-log.md / integration-log.md。

| 节点 | 依赖 | 状态 |
| --- | --- | --- |
| N01 | — | done |
| N02 | N01 | done |
| N03 | N01 | done |
| N04 | N01 | done |
| N05 | N02, N03, N04 | done |
| N06 | N01 | done（含最终中性提示返修） |
| G01 | N05, N06 | done |
| N07 | G01 | done |
| N08 | N07 | done |
| N09 | N08 | done |
| G02 | N07 | done |
| R01 | N09, G02 | done（两组用户手动验收已确认通过，合入 f00e173） |

R01 result 为 80ae09a847526f10e0802250f38a0873dc28c520，clean handoff 为 66a52d70025a50332b473d711a7a6a486b65c53e。用户确认“两个功能均没有问题，允许放行”后，F1–F8、A1–A5 记为 accepted_by_user / passed；Firefox 保持用户排除。无 queued、active 或 blocked 节点，不再自动安排测试或收费调用。
