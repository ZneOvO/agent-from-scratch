# g01 交付 handoff

唯一施工树 `D:/CodexWorktrees/canvas-onboarding-refinement/g01`，分支 `codex/canvas-onboarding-g01`，初始集成基线 `d399ea45f0a04c0a10561eb6fac8976fb0d0a4f2`。批准计划原始内容未改、未 stage；没有 master merge、push、发布或删除旧工作树/包/证据。

V01–V12 的必需验证已完成。逐项结论、失败保留、不同源码/包的证据继承见 `docs/work-products/canvas-onboarding-refinement/g01/acceptance.md`；机器可读命令清单为同目录 `commands.json`。一次生产服务启动超时未复现且原因未知，已如实保留，见后文。

## 正式包与源码

- ZIP：`D:/CodexWorktrees/canvas-onboarding-refinement/g01/release/AgentLearning-0.3.0-windows-x64-20261102T094941Z.zip`
- SHA256：`d22e71225276022a1a9fd4db958776d0beff0ea41beb2f4dae44dba1fe5fe23b`
- 大小：391,953,071 字节；8150 文件，解压 863,735,626 字节。
- 构建源：`0a7ce5cb9805755eae3c947d9452f030845ece3d`。package 前检查产品/测试源无未提交 diff；包内说明也已提交。`package-final.result.json` 退出 0。
- 构建后的独立 pointer harness 修正：`6e329be0a84bfacef1d0e6db2375c6d7eee361a0`；只滚入真实按钮、核对命中并支持小尺寸定向补验，产品源和 ZIP 没变。先 lint/语法检查并 commit，再执行 native。不是仅文档变动，关系见 `post-package-harness-source.json`。
- 后续封存提交只包含本 handoff、报告、原始证据、汇总脚本及字节校验结果。最终 Owner 回报的候选提交包含上述源，包仍对应准确构建源 `0a7ce5c`。

逐文件 ZIP 清单在包旁 `.zip.manifest.json`，也封存为 `g01/package-file-manifest.json`。独立只读审计 `g01-zip-readonly-audit-final.json` 证明所有 CRC/SHA/路径与 sidecar、173 dist 文件、163 教材素材及 manifest 的 public/Git/dist/ZIP 四方一致；无 fixture profile/个人 key/默认调试口。`使用说明.txt` 为 2609B LF，与 Git 的 README 精确同字节，SHA256 `00f2a1348b45ce1b2bf6856f62ef9b8ecc5d322c27eb52d72dc5c9842d252011`。锁 JSON 的 CRLF/LF 差别只作值等价声明。

教材为 64 页 / 15 必读 / 22 有序 topic / 49 详细页；163 资产 3,420,213B，ZIP 压缩 payload 2,927,449B（不含 entry header）。manifest 180,069B，SHA256 `320d6fe3720dbcc6dc8a0f1089b04493a9476c30f31bc0a4c60c75c029bc73f2`；catalog SHA256 `6052a3ff54e385ac3d28638b564148007c9d1fb21d3ef92ac43721363f0cf150`。最终六片均 VP8 /25fps/无音频。L1 新片来源 `cb2fce76`，SHA256 `d4079dbacd5383bfc8847c4abda400c521e8cda5bdf947a46792bade092a32e3`，15.4s；其余五片保持 `245dbf6` 来源和原字节。

## 实际检查结果

| 检查 | 结果及范围 |
| --- | --- |
| `pnpm check`，构建源 `0a7ce5c` | 退出 0；102 文件 /1003 测试，lint、边界、类型检查、生产 build 全到达通过。`check-final.log/result.json` |
| 原 canvas-loop E2E | 退出 0；1 个完整旅程，原九题、L4 三轮、L5 前两轮/停止恢复。生产业务源同字节继承，`canvas-loop.log` |
| 完整 L5 E2E，`0a7ce5c` | 退出 0；1 test 9.1m / 总9.4m；原五轮、A/B、坏 A 拒绝、修复 A、reward、两份 PDF、改配置拒绝、删 B 后快照保持。22 次本地 fixture 模型调用，errors[]；release gates 1–6 各一次。`level05-final/` |
| `pnpm test:desktop <最终 ZIP> --integrated` | 退出 0 /170.609s，19 项。初段生产 renderer/backend；后段明确为生命周期 fixture，不能冒充教材。`desktop-final.result.json` / `package-desktop-verification.json` |
| 新包完整原生教材 | 退出 0 /299.219s，20 项。无点击 cold autoplay、视频页冷重启、未读负例、15 必读页/五关 More、六片自然循环/离页停止、两尺寸/最小、真正 host minimize/restore、异常/减少动态/阅读 flush 失败重试。`tutorials/attempt-1793613790983/` |
| 修复后首帧原生预览 | 24 个唯一组合。1440 的12组为 `pointer/attempt-1793614126591` 中成功子步骤（整次命令后因1366 offscreen取点退出1）；1366 完整12组用已提交 `6e329be` 运行，退出0/168.062s，`attempt-1793614542330`。汇总 `V02-preview-combined.json` 不改写前次退出码。 |
| 不受影响的原生几何/手势 | 旧包60箭头样本/四档缩放/11轮廓；实际 compile error socket 单独退出0。跨界前安装 RAF，首 outside 起47帧/765.2ms viewport/node/edge稳定；再入平移、外侧释放还原、显式删除/撤销和取消通过。`source-relationship.json` 明示继承边界。 |
| 原生旧资料/L5 生命周期 | persistence 两项、session 四项退出0：原九题与四关 graph/lastPassed 保持；活动 A→B→More 同 Run IDs/同 mounted DOM，必要 Stop/recover、空闲必读、unknown GET503 恢复、暂停队列/solution/输入保持。仅比较实际字段，不宣称直接比较 controller 对象或全部草稿字段。 |

新包媒体结果汇总 `native-media-summary.json`：七个后台 PID 的 baseline 与每次 close 前计数独立相等，均 model/tool 0/0，避免重启清零掩盖调用；seed 前置材料另列。四轮真实 minimize/restore 有八条 Win32 IsIconic 状态及 native visibility 事件。隐藏视频停在1.48s；恢复后1.5022→1.9114s；用户暂停1.9519s、减少动态偏好2.0145s保持。document.visibilityState 仍为 visible，未伪造 hidden 或强制放开 autoplay。

## 保留反例与限制

- 首轮 full check 唯一 EXDEV（C Node→D临时目录 hardlink）退出1；原日志/堆栈在 `attempts/check-01`。仅测试增加严格 EXDEV copy fallback，其他错误仍抛出；原5项及最终全量通过。
- 首轮完整 L5 达到原660s总时限退出1，奖励/打印尾段未执行完，不计通过；保留 `attempts/level05-01`。最后只增加总测试预算到1200s，原单步断言、业务限流/预算均未变，完整旅程随后通过。
- 首次新包完整教材启动在生产服务 ready 的原60s上限失败，尚未出现WebView/CDP，profile `onboarding-tutorials-84d73afb`，证据 `attempts/native-final-startup-01`。根因未确定。未修改ZIP、启动上限或播放政策；静态读检查结束后，同SHA全新目录/profile完整复验成功。不能把该失败删去或断言是资源竞争。
- 小尺寸首帧失败为 harness 未滚到真实 Tool Use 按钮，原 failure.png / first.exists=false 保留。修正后仍保留原首RAF、实际socket outline/title、drop前不写图、单实例/单撤销断言；1440已过部分没有重复扩大测试。
- 所有 WinForms 实例在 `codex-real-player-...` 独立 desktop，输入 desktop 前后均 Default。实际 Windows11 build26200 /系统150%/WebView DPR1；1440×900、1366×768，实际最小1008×661。CapturePreview 是WebView渲染，PrintWindow仅物理诊断。100%/125%未实测，未改全局DPI。
- WebView context/renderer外网阻断、localhost可用；后台fixture为封闭deterministic dispatcher，不宣称OS/后台Node全网络防火墙。外部真实模型/网页工具调用0；未验证真实provider调用，符合预算0。个人profile/key未读，旧资料/包/失败attempt保留。
- 实际仅两个Owner，初始spawn显式 `gpt-6-astra/xhigh`、`fork:none`，后续复用、无进一步委派。工具未独立回显effective配置，Manager有效配置记录为null/unknown。

## 接收与复跑

新入口是 `tests/integration/canvas-onboarding-native/README.md`，所有 native 通过 `tests/integration/n06/perf/isolated_desktop.py`，不得在 Default desktop 直接启动。使用本节点真实配置 JSON 可复跑；最后小尺寸 helper 参数为 `--preview-only --preview-small-only`。固定 Node24.19.0/pnpm11.19.0，当前进程 PATH 前置任务 toolchain；临时/profile/解压在 D。最终测试实例均已关闭；无服务发布。

Manager 三份只读审计已复制进候选 evidence：`g01-zip-readonly-audit-final.json`、`g01-native-harness-audit-r3.json`、`g01-source-inheritance-review.json`。后续 Manager 仅需按正常节点验收/机械集成；本 Owner 不合并 master 或发布。

最终字节封存已通过：`TUTORIAL_EVIDENCE_NODE=g01 node scripts/tutorials/verify-git-bytes.mjs` 退出 **0**，针对证据提交 `ab674a63a4fc37b814a2a2a11ee372ed450bbe00` 比较 **772 文件**的工作树 / Git blob / 全新 `git checkout-index` 导出字节，目录为 `D:/CodexTaskData/canvas-onboarding-refinement/g01/checkout-6d6Vcv`。逐文件 SHA 在 `docs/work-products/canvas-onboarding-refinement/g01/git-byte-verification.json`；范围为教材 assets/catalog/maker 源与本节点已提交 evidence，不声称全仓所有文件都作了字节导出。首轮771文件的成功记录保留在 `attempts/byte-seal-01.json`，之后只修正报告的DPI实测表述，再做本次772文件最终封存。

最后 seal 提交只添加该生成结果并更新本 handoff 结论，不改产品、媒体或任何已检查证据；结果自然引用其实际读取的前一提交，不自引用未来提交。所有 task 服务/原生应用进程已结束，端口检查见 `final-port-check.json`。Owner 交回最终提交后冻结写入。
