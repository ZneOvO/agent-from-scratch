# 本次真实测试费用记录

用户2026-09-09授权整个任务累计最高人民币1元，仅deepseek-v4-flash。跨节点、恢复、失败和修正路径均共用此上限；只读用户指定原项目根目录api_key_fortest.txt，不保存密钥或密钥哈希，不入Git。

当前实际总计：13次模型请求、2次网页读取，全部模型为deepseek-v4-flash。服务返回用量累计4649 tokens，按官方峰值未命中输入3/输出9元每百万上估CNY0.022377；这是公开价格估算，不是实际供应商账单。保守计账保留CNY0.955136，小于用户上限1.00。所有付费验证已停止，不再请求。

| 批次 | 实际模型/网页 | 实际tokens | 峰值价格用量上估CNY | 保守计账CNY | 结果 |
| --- | --- | ---: | ---: | ---: | --- |
| G01 | 1 / 0 | 22 | 0.000114 | 0.100000 | 流式完整非空passed |
| N09 | 1 / 1 | 410 | 0.001572 | 0.100000 | 实际工具请求/默认网页passed |
| R01首批 | 5 / 0 | 1740 | 0.008664 | 0.384192 | 第一关passed；第二关第四轮完整JSON的goal不符合公开规则，not_passed；停止，无自动重试 |
| R01唯一修正批 | 6 / 1 | 2477 | 0.012027 | 0.370944 | Chrome完整三关passed，六模型一网页，无自动重试 |
| 合计 | 13 / 2 | 4649 | 0.022377 | 0.955136 | 保留全部失败和成功证据 |

R01总分配0.80，实际保守占0.755136；G01/N09合计保留0.20。未占用空间0.044864不构成额外请求授权，当前没有新请求计划。

## 预检与执行约束

价格来源：https://api-docs.deepseek.com/zh-cn/quick_start/pricing，2026-09-09核查，flash高峰/cache-miss输入3、输出9元每百万tokens。所有脚本额度参数仅表示授权记账，不是供应商账单硬封顶。失败、取消或用量不明均保留对应预留；不按节点重新取得1元，不自动重试。

- G01固定1024输入+512输出上界0.007680，保守预留0.10；实际14输入+8输出。证据G01/real-smoke.json、official-real-preflight.json、real-preflight.md。
- N09固定b636cb3a883695dceb9f5fee8e3db4144977b8aa，实际消息/声明644 UTF8 bytes，以bytes+2048估计2692输入，512输出，上界0.012684，保守预留0.10；实际353输入+57输出。证据N09/real-preflight.json、real-smoke.json、real-verification.json、real-cleanup.json。
- R01首批被测5938bbe057b6e22ddb5c20011f7d6fc3ececdb51，正常六模型上界0.442944。每次发送前校验实际消息/声明bytes、仅Flash、512/1024/512输出，先落journal再转发；实际只发送前五阶段，保留0.034752+4×0.087360=0.384192。第四轮goal为“学习 Python 入门，形成基础编程能力”，其余3/30/三活动正确，严格Judge如实拒绝。actual usage为21+63、27+160、199+146、358+142、561+63。证据R01/real-journal.json、real-reports.json、real-path-failure.json、real-cleanup.json。
- Manager在读取首批原JSON/判定后，依用户既有额度核准唯一修正完整路径。只在手填system明确公开goal=Python要求，时长/次数继续来自真实历史，不改Judge、不植入通关快照。新工作区执行，独立固定corrected-real-* journal拒绝重复执行，原批证据保留。
- 修正批固定2e8fd2a0e4328484c96798401f4fcea46ee14870；字节上限第一关8k、第二关各20k、第三关8k，输入上界各bytes+2048，输出512/1024/512；免费preflight上界0.034752+4×0.075360+0.034752=0.370944。实际usage为21+62、27+171、210+211、434+161、666+104、353+57。证据R01/corrected-real-preflight.json、corrected-real-journal.json、corrected-real-reports.json、corrected-real-path.json、corrected-real-cleanup.json。

所有真实脚本禁用trace/HAR/video，敏感信息写证据前校验；浏览器、服务和端口均已关闭。后续仅离线核对、免费停止验证和文档交接。

用户最新排除Firefox兼容测试；此前Firefox启动尝试不涉及模型，也没有费用，不再测试或作为发布阻塞。

- 2026-09-10：最终交付已收妥；此前“免费停止验证”现已完成并有 PTY 记录。本轮仅核对既有账本与文档，不再运行任何测试或外部调用；上述累计费用不变。
