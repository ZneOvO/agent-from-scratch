# 配置事件定向返修

Base：`0c30b0294f56a5ad86ee48b1a61723244e35753a`。仅修复第四关UI事件值与异步保存队列的边界，不改变后端、费用门禁或Manager/g01工作树。真实供应商调用0，没有读取真实密钥。

修复前正式React/headless稳定复现：选择模型上限6，IndexedDB保存4（`before-fix-error-context.md`，15秒轮询期仍4）。原因是排队updater在事件返回后才读取DOM target，此时受控输入已回滚或改变。

修复：次数/checkbox同步读取原始value/checked，再提交函数式patch；endpoint/model文本输入同步捕获每次按键，并在本地缓冲到其保存队列清空后才与durable head对齐，避免逐字输入被旧props覆盖。其他配置对象不保留DOM事件引用。

验证使用 `LEVEL04_EVIDENCE_DIR=docs/work-products/level-04-build-loop/n04/config-repair`，旧browser证据保留。

- `pnpm typecheck`、受影响两文件eslint、Vite build通过。
- 两项正式React/headless用例：配置定向+三轮完整路径。配置通过selectOption选择2/6，真实键盘pressSequentially输入endpoint/model，点击autoHistory开关，核对IndexedDB、切Tab、刷新，以及实际POST input和同选值编译rules。三轮用例由UI选择6，实际evaluation固定input与冻结execution-profile均为6。
- `configuration-events.json`保存两次选择的实际POST、draft和attempt；`actual-fixture-records.json`保存这次选择6的三轮实际fixture records及完成snapshot；两者origin均为test。
- `configuration-six.png`为修复后的配置画面。只用假key绑定本地fixture，不绕过正式表单或费用gate。

中间测试使用任意未知model名，被后端正确拒绝“无verified toolCalls”；更正测试输入为既有fixture支持的deepseek-flash，未修改验证规则。checkbox测试使用真实click后轮询持久化值，因异步保存期间受控DOM可能短暂回显旧值，不用Playwright要求同步切换的uncheck断言代替持久化断言。
