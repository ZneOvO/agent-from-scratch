# n03 验证记录

2026-09-30，独立测试工作树，Node 24.19.0 / pnpm 11.19.0。全部浏览器运行 headless，无前台窗口、键鼠占用、模型或供应商请求。

| 验证 | 最终结果 |
| --- | --- |
| adapter Vitest | 5 passed；真实 compiler，不是 mock 编译 |
| 独立 Playwright config | 6 passed |
| 全仓 typecheck | passed |
| editor/loop ESLint | passed |
| git diff --check | passed |
| 原版交互示例 | 8状态完成，配置解锁/并排/全屏/图标/窄屏通过，0 pageErrors、0 externalRequests |

参考已读原始设计说明，并复制原型到本节点目录后台运行原 capture-reference.cjs；执行输出后移除重复脚本/HTML，只保留生成参考状态图与原 reference-verification.json。参考演示不是产品证据。

## 视觉对照

- [原版并排](reference/03-input-docked-hover.png)、[原版窄屏](reference/08-messages-narrow.png)：白顶栏、浅蓝点阵、14px圆角蓝白模块、蓝焦点/选中、下方帮助。
- [实际1440](browser/1440-editable.png)、[只读1440](browser/1440-readonly.png)：完整测试循环的详细编辑页，真实数据端口与控制端口分组，长标题换行；实线控制和虚线数据曲线在模块背后，右侧逐出口文本消除交叉歧义。
- [实际420](browser/420-editable.png)、[只读420](browser/420-readonly.png)、[实际390](browser/390-editable.png)、[只读390](browser/390-readonly.png)：节点纵排、连线诊断栏下移；全页较长但没有横向溢出或丢失连接按钮，折叠来源和帮助可达。
- [桌面内480px容器](browser/480-container-current-parts.png)：只显示两节点并隐藏部分端口，容器查询独立于1440视口生效；执行输入仍是完整同一 solution。截图故意留空右侧以证明容器边界，不是正式并排产品截图。

相对参考的合理差异：本节点是详细接线功能页，包含更多数据类型、入口/出口、来源和真实编译定位，需要更宽的卡片；不复刻172px缩略图列，也不接管参考的侧栏、课程顶栏、功能Tab、模型配置或日志。三列/纵排根据详细内容扩展，颜色、点阵、圆角、轻阴影、焦点和底部帮助保持同一视觉体系。全部显示测试标识，无奖励或通关模拟。正式并排空间关系由n04接入后核验。可选只读代码投影有nodeId到代码行链接；已验证断线导致编译拒绝时移除旧投影。

截图人工检查：长 append 标题完整换行；注册长端口名可折行；回边和线交叉不覆盖文字，精确目标在控制列表/数据来源可读。默认数据曲线关闭以减少杂乱，截图主动开启验证区分。只读按钮淡化但标签仍可读。布局上移之后 solution JSON完全不变。

## 边界与失败记录

首次 Playwright 等待服务超时：config 未设置 repo cwd，补齐后通过；首次状态测试选择器匹配两个隐式/显式status，改为组件状态选择器后通过。最终六项全部重新运行。

一次组合命令的递归测试输出清理被自动审批拒绝（未给具体原因）；没有请求额外权限，改用逐文件补丁删除两份局部测试临时输出。最终没有残留于交付目录的失败测试报告。

R02/R12/R14 只覆盖本节点编辑器范围：正式课程轮次、运行记录不可变、原子恢复、迟到响应、真实两页模型任务和正式通关都不由本夹具证明。

## Manager 定向返修：可恢复呈现态

补齐受控 `editorState` + `onEditorStateChange`；导出 JSON schema/type/default helper。order、selected、replace、showData 与 solution 分开保存。新 scope 不能继续使用已隐藏/禁止/不存在的选中源；渲染不触发反向写回，下一次呈现交互清理失效来源。

新增 `editor-state.test.tsx` 两项 DOM 测试：序列化→卸载→恢复挂载精确重现顺序/选择/更换/数据线模式；期间 solution onChange 为0、原solution不变；恢复后的明确目标点击才触发连接。另测新恢复prop立即生效与新scope禁用旧选中来源，并确认不会利用遗留更换模式越过当前限制。

返修按Manager要求只跑新增2项（2/2 passed）、改动文件ESLint（passed）、全仓typecheck（passed）、diff check（passed）；此前5+6检查及截图是原始提交的证据，未冒充返修后浏览器复测。视觉布局没有改动。首次类型检查发现新DOM测试误用了Playwright的exact选项，删除该冗余选项后定向测试与类型检查均通过。
