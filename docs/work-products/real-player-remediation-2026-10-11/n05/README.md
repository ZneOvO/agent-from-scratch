# n05 evidence · test origin only

实现提交 `5382dfe42dfa55be854f7d2fdec81adcf2786c02`；完整说明见 [handoff](../../../handoffs/real-player-remediation-2026-10-11/n05/handoff.md)。

- `baseline-red.log`：修复前停止报告/耗时不一致和无法直接改源两个反例。
- `targeted-tests.log`：最终5文件43测试通过，包含受影响的HTTP assembly。
- `course-e2e.log` / `editor-e2e.log`：最终3项与8项headless浏览器测试通过。
- `browser-course/stopped-state-1920.png` / `stopped-state.json`：第三轮停止后终态、日志计时、原始attempt与test调用记录。
- `browser-editor/direct-source-reselection.png` / `session-shared-readonly.png`：改选源和第五关共享锁定证据。
- 其他浏览器图片和JSON由既有套件产出，保留窄屏、恢复、草稿与通关测试快照验证。
- `*-attempt*.log` 和 `cancel-http-tests.log` 保留首次驱动/实现失败。后者记录整session等待会让队列多执行的反例；最终已用preparation范围修复，43项全过。
- `affected-lint.log`、`typecheck.log`、`web-build.log`：静态检查和测试所用生产Web构建。

所有模型/网页调用均由 test adapter 确定性返回。真实模型和真实网页请求数均为0；本目录不构成真实课程通关证明。不含用户凭据。
