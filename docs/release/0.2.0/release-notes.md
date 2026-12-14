# 0.2.0 本地验收候选

第四关「构建循环」已完成确定性门禁及真实三轮验收，供最终本地合入决定。没有合入 master、推送远端或公开部署。course 1.1.0；既有 level/storage/API/solution 默认版本保持1.0.0，新循环能力显式注册为1.1.0，旧第三关能力和计分语义保留。

## 固定版本与启动

- 原实现集成候选：`966c31361571b5735dd1e6bac3f3db998abfe268`。
- n04 配置事件返修：`8b5c40db4c6ff49f6142ea84fec9507dc0a5e206`；g01 固定产品候选/生产构建：`279b1d13390414608921a4a9e0e9fcbd78d416b5`。
- 完整真实验收固定候选：`d6739aacc7952d4bd8bb6671226ca00faa4178ca`。相对上条仅有验收资产与证据变化，运行产品相同；后续交付提交仅补证据和文档。
- 保留工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/level04-g01`；分支 `codex/level-04-build-loop-g01`。最终节点 HEAD 见 [g01 交接](../../handoffs/level-04-build-loop/g01/handoff.md)及 Owner 最终回报。

在上述工作树启动已构建版本：

```powershell
$env:PATH='C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/.level04-manager;' + $env:PATH
pnpm start
```

访问 `http://127.0.0.1:3000`。可重建命令为 `pnpm install --frozen-lockfile --offline`、`pnpm build`；运行要求 Node24.19.0 / pnpm11.19.0。页面首次建立本地会话，首关初稿为空；绑定凭据不会探测模型。存档在当前浏览器，凭据仅绑定到后端会话，刷新/新会话按界面重新绑定。第四关从第三关通关快照开放；不发布第五关入口。

完整产物哈希：[build-hashes.json](../../work-products/level-04-build-loop/g01/production/build-hashes.json)。

| 文件 | bytes | SHA-256 |
| --- | ---: | --- |
| `dist/server/index.js` | 383016 | `4913c7d7c61797fa452172cdccd61d94238c7ef2e5447f06fde382d3b4b82692` |
| `dist/web/assets/index-DveAWr35.js` | 548165 | `76c7fe8fa08425579bda75e286df82f618193b816367449c6ecd4c64533f38ee` |
| `dist/web/assets/index-D4MLJsyV.css` | 25825 | `7c25907757b888d690bf64b688560aa5a1612ad46e1cef658f64213ca7d27354` |

## 已实现的学习路径

第一轮亲手接回原助手工具请求及结果；第二轮复用第一轮完整真实消息组生成单页笔记；第三轮从新对话开始，按有/无工具请求分支顺序读两页、回传完整正文并继续，最终两张 JSON 知识卡由同次运行可信判定。不会追加评分模型请求。

界面提供真实节点活动、逐次请求/工具结果、长正文滚动、代码投影、完整尝试快照、恢复与新历史重试。奖励展开的是实际通过图，后续继承只复制能力与配置，不带旧知识卡/历史/凭据；目标自己的上限仍生效。此前 R11 composite 后继缺陷已修复并验收，不能再引用早期 n02 草案作为当前限制。

公开限制：模型默认4、可选整数2–6；每响应最多2工具请求，全次最多处理4；每次输出2048 tokens；模型60秒、网页30秒、全次300秒。完整 wire messages 上限197632 Unicode code points，包含角色/关联ID/工具参数，排除不发送的messageId；成功工具消息仅含sourceUrl/title/textContent，不重复blocks也不裁剪正文。

数值依据 [n01真实容量测量](../../work-products/level-04-build-loop/n01/measurement.json)：两页正文16039/35642 code points；默认四请求最坏已测 wire 路径160461，加余量37171得197632。最大本地API估算312329 bytes低于512 KiB，轨迹估算4268211 bytes低于5 MiB，不需要提高全局传输限制。它不是任意长网页的无限容量保证。

## 验收结果

`pnpm check`：lint/边界/typecheck、42 files / 498 tests、web/server构建通过。五配置顺序运行：workspace10通过+既有1跳过，n07 6通过、n08 3通过、n09 3通过、原第四关三轮1通过。修复配置事件异步读旧值后，只重跑受影响第四关配置/完整三轮/g01选择复现3项以及构建/生产冒烟，全部通过；不把重叠用例相加。

实际 dist 公开四关API均200、未发布入口404、无测试包泄漏、默认连接绑定零启动请求。实际历史导出的全部行由v1升级v2后不变，3个旧通关快照和5项其引用旧能力定义一致。详见 [完整命令、R01–R14证据索引](../../work-products/level-04-build-loop/g01/verification.md)。

真实验收使用未修改的生产应用/adapter/transport/evidence，模型继承原第三关快照：`https://api.deepseek.com`、`deepseek-v4-flash`、`options={}`。没有重跑收费前三关，也未绕过公网地址校验。实际两页正文与已测长度相同。

| 完整成功路径 | 已确认模型请求 | 供应商报告 input / output / total tokens |
| --- | ---: | ---: |
| 第一轮 | 1 | 350 / 51 / 401 |
| 第二轮 | 1 | 4857 / 400 / 5257 |
| 第三轮 | 2 | 15216 / 236 / 15452 |
| 已知合计 | 4 | 20423 / 687 / 21110 |

第三轮一次模型响应请求两页，顺序执行两工具，然后一次模型响应正常结束；同次评测 `a2bba8db-bc25-422c-a5d1-a50abc809135` passed，实际完成快照 `completion-a2bba8db-bc25-422c-a5d1-a50abc809135` 已保存。前两轮原工具组逐字一致，最终请求完整两篇正文无blocks，四个核验答案正确，实际奖励可编译继承到限制2的隔离测试接收关卡。见 [真实总结](../../work-products/level-04-build-loop/g01/real/summary.json)、[通关证明](../../work-products/level-04-build-loop/g01/real/completion-proof.json)。

## 失败记录与额度口径

第一次真实脚本启用因产品配置选择6实际保存4，在外部派发前被门禁拦住，预约0；已由n04修复。第二次启动后，验收脚本轮询报告漏Origin而失败并关闭进程，原运行不可重读。这1次预约的实际发送和usage仍未知，永久按已消耗1计入原总上限，不能称为0或从账本删除。

Manager在原14请求硬上限内明确允许一次脚本修复后的人工重启（task记录commit `34051ed`，`g01-inputs.json.manualRecoveryDecision`）。先完成同runner成功/异常采集/404修正三种独立无费用演练，再执行恢复。当前总预约 **9/14**：未知1 + 新教学1+1 + 第三轮预约6；第三轮实际尝试 **1/2**，成功后锁定，不再调用。已知usage21110不包含旧未知调用。没有供应商账单货币硬上限、没有根据历史人民币额度推算本次费用。完整 [账本](../../work-products/level-04-build-loop/g01/real/budget-ledger.json)和两类历史失败均保留。

凭据文件只按明确授权绝对路径在Node内存读取3次，无内容进入日志/证据/截图/Git。UI只输入无敏感占位符，Node向同一生产会话绑定实际凭据，再转交真实HTTP绑定结果；未替换任何运行/评测/内容响应。保存的浏览器状态排除了会话cookies。

## 剩余限制

- 既有 native OPFS 用例仍为原先的1项skip。本次未重测历史headless句柄退出问题，不宣称当前Edge不支持；没有新增核心场景skip。
- Vite保留大于500 KB chunk警告；构建成功。
- 窄屏完整循环图较长，靠逐轮聚焦、全屏与纵向滚动使用；1440/420/390实图、键盘/焦点和长正文滚动已核验。真实截图见 [1440](../../work-products/level-04-build-loop/g01/real/real-cards-1440.png)、[420](../../work-products/level-04-build-loop/g01/real/real-cards-420.png)、[390](../../work-products/level-04-build-loop/g01/real/real-cards-390.png)。
- 旧未知调用仍是实际usage/发送总数的不确定项；成功链路和通关证据完整，不把未知项伪装成已核实。

