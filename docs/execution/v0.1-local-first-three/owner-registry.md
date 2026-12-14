# Owner 注册表

当前快照：2026-09-10。无活动 Owner；最多两个 Owner 的执行额度不变。

| 节点 | Owner | 分支 | 工作树 | 状态 |
| --- | --- | --- | --- | --- |
| N01 | /root/n01_owner | codex/v0.1-local-first-three-N01 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N01 | done，保留可恢复 |
| N02 | /root/n02_owner | codex/v0.1-local-first-three-N02 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N02 | done，保留可恢复 |
| N03 | /root/n03_owner | codex/v0.1-local-first-three-N03 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N03 | done，保留可恢复 |
| N04 | /root/n04_owner | codex/v0.1-local-first-three-N04 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N04 | done，保留可恢复 |
| N05 | /root/n05_owner | codex/v0.1-local-first-three-N05 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N05 | done，保留可恢复 |
| N06 | /root/n06_owner | codex/v0.1-local-first-three-N06 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N06 | done，保留可恢复 |
| G01 | /root/g01_owner | codex/v0.1-local-first-three-G01 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-G01 | done，保留可恢复 |
| N07 | /root/n07_owner | codex/v0.1-local-first-three-N07 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N07 | done，保留可恢复 |
| N08 | /root/n08_owner | codex/v0.1-local-first-three-N08 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N08 | done，保留可恢复 |
| G02 | /root/g02_owner | codex/v0.1-local-first-three-G02 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-G02 | done，保留可恢复 |
| N09 | /root/n09_owner | codex/v0.1-local-first-three-N09 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N09 | done，保留可恢复 |
| R01 | /root/r01_owner | codex/v0.1-local-first-three-R01 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-R01 | done，用户验收通过，已集成并合入 master |

R01 最终 result 80ae09a847526f10e0802250f38a0873dc28c520、clean HEAD 66a52d70025a50332b473d711a7a6a486b65c53e；Manager 已核对交付并接受整节点，合入 f00e173；全部节点完成，无继续施工或测试。

## 历史注册事件（不代表当前状态）

| 节点 | Owner | 分支 | 工作树 | 状态 |
| --- | --- | --- | --- | --- |
| N01 | /root/n01_owner | codex/v0.1-local-first-three-N01 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N01 | done |
| N02 | /root/n02_owner | codex/v0.1-local-first-three-N02 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N02 | done |
| N03 | /root/n03_owner | codex/v0.1-local-first-three-N03 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N03 | done |
| N04 | /root/n04_owner | codex/v0.1-local-first-three-N04 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N04 | done |
| N06 | /root/n06_owner | codex/v0.1-local-first-three-N06 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N06 | done |
| N05 | /root/n05_owner | codex/v0.1-local-first-three-N05 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N05 | done |
| G01 | /root/g01_owner | codex/v0.1-local-first-three-G01 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-G01 | done：真实门禁通过，已接受合入 |
| N07 | /root/n07_owner | codex/v0.1-local-first-three-N07 | C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N07 | done |

N01/N02/N03长期Owner保留可返修。N04/N06已派发节点卡、实际目录/基准和后台隔离规则；根依赖/contracts归N01。


- 2026-09-09：/root/n06_owner 在原工作树恢复有界验证调查：定位完整 headless 浏览器 spawn UNKNOWN / 原生句柄验证能力，不运行付费模型、不读取个人 profile，不提前宣称 R01 权限验收通过。与 G01 同时最多两 Owner。

- 2026-09-09：/root/n06_owner 本次验证资产补查 done，原工作树保留；当前只有 /root/n07_owner 活动施工。


- 2026-09-09：N08 /root/n08_owner、G02 /root/g02_owner 当前active，分别分支codex/v0.1-local-first-three-N08与-G02，工作树为.agent-learning-worktrees/v0.1-N08与v0.1-G02；共同node_base5fc8727460da4113f979ac3a94964a6b2df15d5e。N07当前done。

- 2026-09-09：G02 /root/g02_owner done，核验通过并已集成；N08 /root/n08_owner 仍 active，待最终固定 SHA 全检与交接。

- 2026-09-09：N08 /root/n08_owner done，正式交接已接受；N09 /root/n09_owner active，独立树v0.1-N09，分支codex/v0.1-local-first-three-N09，base05eb5f83ee1879897739355de0b5bf12f0c07f72，已派发节点卡/接缝/后台隔离/唯一真实调用预算规则。

- 2026-09-09：恢复/root/n06_owner做有界原生方法补查，repair_base05eb5f83ee1879897739355de0b5bf12f0c07f72；与N09同时共两Owner，不提前施工R01交付。先证明隔离、15分钟内给可行性结论，只伪key/0模型/0费用。

- 2026-09-09：N06补查done已接受。恢复/root/n03_owner active：repair_base3bc5b66f2734c520d40ca2bb3fc686543e19d9fa，诊断N09超时终态证据完整性失败，先定归属再修自有范围；N04网络中断分类返修queued，暂不激活第三Owner。

- 2026-09-09：N03诊断done已接受。N09 waiting_upstream，原Owner/干净中间HEAD f153bc9保留。恢复/root/n05_owner与/root/n04_owner两者active，repair_base均78c225b6318e80d5b4288a37f0265099fd3d3af2；分别证据截止语义和网络/取消错误分类，0真实请求。

- 2026-09-09：N04 done已接受；N05 active正在合入49d2f98并做最终联验。N09复用原Owner active，安全合入49d2f98，先修BODY_INTERRUPTED识别/奖励文案并准备免费真实脚本，N05未接受前不收费。

- 2026-09-09：N05 /root/n05_owner done，最新修复已接受；N09 /root/n09_owner为当前唯一active Owner，已合并308a936并固定e4e4719，进行刷新恢复/固定SHA验证/免费preflight及一次真实请求。原Owner和原node_base均保留。


- 2026-09-09：N09 /root/n09_owner done已接受；创建/root/r01_owner为当前唯一active Owner，实际树v0.1-R01、分支codex/v0.1-local-first-three-R01、base be58c14488c1c43533c6b0a93fc2bd1475244e5d。派发节点卡/边界/真实路径/0.80预算/后台隔离/原生与account剩余事实，不把未验改通过。


- 2026-09-09：恢复/root/n06_owner active做R01真实截图发现的RunPanel空delta固定“等待回复”文案返修；与/root/r01_owner同时共2Owner。N06仅最小中性fallback，不改observer/runtime/判定，0真实/0费用。


- 2026-09-09：N06空文本中性文案返修done已接受；当前唯一active为R01，已通知合并a16b203，仅更新最终bundle/受影响展示后交接，不重跑真实调用。

