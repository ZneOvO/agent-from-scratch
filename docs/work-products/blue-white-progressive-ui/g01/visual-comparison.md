# 八态参考与最终集成实图

全部实际图在产品 base `349be680`、验证 HEAD `e951e8f` 上本次生成，并经 Owner `view_image` 目视。Manager 另已目视八态、末关静态与对比度。参考副本8态仅为演示检查，不能作为产品证据。

| 状态 | 批准参考 | 本次实际页面 | 对照结论/必要差异 |
| --- | --- | --- | --- |
| 01 初始单图 | [参考01](../../../plans/blue-white-progressive-ui/supporting/reference/01-graph-desktop.png) | [实际01](course/N07/01-graph-desktop.png) | 白紧凑顶栏、浅蓝点阵、仅单LLM，左隐藏/右日志显示。增加浏览器存储提示、保存状态、可展开轨迹。 |
| 02 配置并排 | [参考02](../../../plans/blue-white-progressive-ui/supporting/reference/02-config-docked.png) | [实际02](course/N07/02-config-docked.png) | 左小图172px、主导白功能页、图标/细线Tab、右320px日志；真实凭据撤销/文件说明使页面略高。 |
| 03 输入hover | [参考03](../../../plans/blue-white-progressive-ui/supporting/reference/03-input-docked-hover.png) | [实际03](course/N07/03-input-docked-hover.png) | 解锁并选中输入，配置可回看，深蓝hover白字；真实限制/编译入口保留，帮助在操作底部。 |
| 04 全屏 | [参考04](../../../plans/blue-white-progressive-ui/supporting/reference/04-input-fullscreen.png) | [实际04](course/N07/04-input-fullscreen.png)、[退出](course/N07/04-return-docked.png) | 功能页独占，隐藏图/顶栏/日志；Escape恢复内容、选中Tab与焦点。 |
| 05 调用中 | [参考05](../../../plans/blue-white-progressive-ui/supporting/reference/05-running-demo.png) | [实际05](presentation/05-model-running.png) | 图与标题同时旋转，真实流式结果和停止入口；实际评测身份、统计、部分回复带来额外高度。 |
| 06 完整课程通关 | [参考06](../../../plans/blue-white-progressive-ui/supporting/reference/06-completion-demo.png) | [实际06](presentation/N09/06-completion-manual-next.png) | 回复Tab、蓝奖励/勾选、解锁组件、手动下一关完整呈现。图在动画结束后截取，标题为静态“已通关 · 成绩已保存”。 |
| 07 消息组装 | [参考07](../../../plans/blue-white-progressive-ui/supporting/reference/07-messages-docked.png) | [实际07](course/N08/07-messages-docked.png) | 消息→LLM、小图与白功能页并排，唯一首轮Tab；真实角色选择、计数、预算使功能页增高，预览默认折叠。日志显示本关尚未运行。 |
| 08 窄屏消息 | [参考08](../../../plans/blue-white-progressive-ui/supporting/reference/08-messages-narrow.png) | [实际08](course/N08/08-messages-narrow.png) | 390×1600，紧凑双块横排/箭头向右，功能页及日志下移，无横向溢出。真实字段导致全页超过1600px，保留自然纵向滚动。 |

01–07 均 1440×1000 视口；所有 fullPage 图保留实际滚动高度。实际日志 320px（原型约262px）符合批准范围；字体、SVG具体笔画、宿主8px外边距不设逐像素阈值。没有未说明的重大层次/比例偏差。

补充实际状态：

- [末关动画后“三关完成！”](presentation/N09/three-complete-static.png)、[刷新旧成绩静态同标题](presentation/N09/three-complete-refreshed.png)：无第四关按钮，保留继续尝试/记录/目录。
- [全屏奖励](presentation/06-reward-fullscreen.png)、[减少动画](presentation/reduced-motion-reward.png)、[停止](presentation/cancelled.png)、[保存失败无奖励](presentation/save-failed-no-reward.png)。这些首关 N07 夹具只注册第一关，不用其奖励证明下一关。
- [工具阶段独立运行](presentation/N09/tool-running.png)、[390×844工具声明](presentation/N09/narrow-declaration.png)、[390×1600三模块](presentation/N09/tools-narrow-three-modules.png)。
- [390×844长回复](presentation/long-reply-390.png)、[420×844长回复](presentation/long-reply-420.png)：完整文字保留、回复区可滚动，不撑出水平页面。
- [200% CSS缩放](course/N07/input-200-percent.png)：文字及按钮可操作，键盘Tab箭头/全屏/Escape仍可用；缩放下布局更高窄。此项不是浏览器菜单缩放声明。
- [主按钮计算对比度](workspace/primary-contrast.json)，真实 generic 主按钮与共享布局均≥4.5；[共享几何](workspace/layout-verification.json)记录172px图/882px功能页/320px日志。

开工复制完整原型与脚本到 `reference-run`，使用 bundled `NODE_PATH` 后台运行；原批准附件未修改。执行副本 HTML/脚本随后移除，保留[结果](reference-run/reference-verification.json)及8张重现参考图；这些不列入实际产品图。
