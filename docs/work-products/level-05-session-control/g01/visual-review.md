# 实际视觉复核

2026-10-10 g01 Owner 实际打开 retained `browser/` PNG 查看，不把截图生成当视觉通过。1440/420/390 的交付页均看过：题目、公开答案和原 JSON 入口分离，窄屏正常纵向排布。交付确认三个宽度均看过：两侧原始 Run 选择、共同指纹、确认动作完整，长 ID 换行/选择控件内显示。完整证据的 JSON/hash 不受屏幕摘要影响。

实际查看清单：delivery 三宽；delivery-confirmation 三宽；running-queue 三宽；session-long-history 三宽；actual-kernel-detail 三宽；save-failure-420；manual-continue-confirmation-390；stopping-420；fullscreen-return-390。其余已留截图不声称本 Owner 全部逐张看过，n06 原 visual-review 有节点级完整范围。

桌面会话列表与历史并列；420/390 列表转为上方横向卡片，活动归属、停止/恢复仍可见。长历史在自身区域滚动，状态 Run ID 在390换行。内核详情的只读提示和真实连线可见，窄屏单列节点可读。保存失败与停止中状态明确保留未结束含义。全屏返回截图可见焦点边框回到按钮。正常浏览器 viewport 截图仅显示当时可视区域，不声称一次截图含全部长页。

键盘接线/断线、投影入口、确认焦点、全屏返回与详情定位由原 Level05 浏览器测试断言，见 `logs/level05.txt`/`browser/observations.json` 和 n06 索引。新增边界检查在 headless Edge 独立上下文执行，无桌面焦点抢占。n06 修复旧关 containment 后另有 n07/Level04 三宽与 Level05 定向回归，未改变会话页布局和锁语义。

## 2026-10-10 最终真实双卷

最终稳定恢复补证：real-final-settled/settled-proof.json.gz 记录 A/B 两个实际 archive complete HTTP200、恢复按钮已启用、重连提示消失；1440/420/390 三宽稳定截图已实际查看，四题长文本/RunID自然换行、双侧passed和课程完成卡片可读无裁剪。validator/blockedPosts均0，25账本与旧锁逐字不变；不重新提交、不重导出大state。
此前 real-final-closeout-verified 三图为冷恢复进行中，不能称稳定空闲；最终稳定三图仅以 real-final-settled 为准。原截图均保留。
