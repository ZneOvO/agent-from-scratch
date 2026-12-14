# N06 流式回复缺省文案返修

- repair_base：`bf0f33656ab5f2574eaf3eeec7e5d3cc10018e4e`，从干净 `1f516e7ac4f9356046122c67e6e0828c16aa95cd` 安全快进；原 node_base 不变。
- Manager/R01 已有真实路径证据 `corrected-chrome-version-end.png`：工具调用成功 completed，1 次模型/1 次工具、353/57 tokens，但共享“流式回复”仍显示“等待回复”。本次没有重跑这条付费路径。
- 原因：`RunPanel` 将当前轨迹的文本 delta 拼接为空时固定回退到“等待回复”，与运行终态无关。唯一产品修改是把该字符串改为 **“当前轨迹没有可显示的文本回复。”**。该句只描述当前可见轨迹，不推断模型是否生成过文字，也适用于轨迹缺口。
- 原有 delta 拼接、状态、统计、事件缺口、observer、运行、成绩、SSE、工具及凭据逻辑均未改。

验证：`pnpm typecheck` 通过；`pnpm exec eslint apps/web/src/components/RunPanel.tsx` 通过；将当前文件与 repair_base 内容仅替换此字符串后的结果逐字比较（规范化 CRLF），输出 `PASS: RunPanel differs from repair_base only by the neutral fallback text.`；`git diff --check` 通过。产品差异只有 RunPanel 一行，1 insertion / 1 deletion。

这是 Manager 已定位并限定的单字符串显示返修，使用现有真实证据与确定性静态差异核验；按本次要求省略重复复现、假设/插桩、新增镜像测试和全量测试。未启动浏览器或服务，未操作前台、原生权限或 Firefox，未读取密钥，真实调用与费用为 0。没有测试进程或临时产物遗留。

Manager 接受后由 R01 更新最终生产 bundle 并记录此文案变化；本次未构建发布包，不将旧 bundle 描述为已含修复，也不触发重复付费验收。
