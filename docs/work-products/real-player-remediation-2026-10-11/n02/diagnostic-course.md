# n02 course 单次诊断与续跑停点

Manager因新故障授权本次独立诊断。产品固定aa3ec5ba1f966e2c5d033be6102803b051798995；只增加course测试观测，没有修改产品、请求期限、Playwright 30s响应等待或评分规则。它是新的受控test来源运行，不是原失败的精确重放。真实模型/网页请求0；本次正式交付POST共3次，无自动重试。原始stdout/stderr含服务输出保存在logs/course-diagnostic.log，exit1。

## 直接轨迹

| 次序 | commandId | 结果 |
|---|---|---|
| 1 | d4b60f7c-e9b4-4aa3-b81a-8cd1fe5f604b | 200/passed；53,516,225字节；headers/body/parsed/durableUi 10,315/10,792/13,251/20,629ms |
| 2 | 6814af7b-97b7-461b-a6dc-2227d0e8d0b5 | 200/预期not_passed；64,794,495字节；13,862/15,168/18,120/25,141ms；条件分支仍通过 |
| 3 | 075eb28f-fe05-4f9b-b54c-b890b00fa7fd | fetch-start 1791707582798；15,009ms AbortSignal.reason=Error SESSION_REQUEST_TIMEOUT；15,010ms fetch-error且aborted=true；submitWorks原异常15,015ms；requestfailed net::ERR_ABORTED；随后Playwright等待响应30s超时 |

第三次中止堆栈为src/api/session-client.ts:30:19，原异常全文和时点见browser/diagnostic-course/delivery-diagnostics-from-log.json。它直接证明本次请求被客户端15s期限中止；尚不分解服务端处理、网络、JSON、存储或渲染成本。前两次阶段口径沿用n06-performance-observation.md，不能将累计时间当单独阶段。

## 保留与已知采集缺口

- browser/diagnostic-course/pre-delivery-storage.json.gz：第五轮结束、首次正式交付前的完整storageState（含IndexedDB）。同时原文件仍在test-results/level05-scene/storage.json.gz，供既有RESUME参数读取。
- browser/diagnostic-course/test-only-session-authentication-v1.json：本次本地test模式临时signer，仅供重放此无真实凭据场景。来源路径见同目录signer-path.txt；原临时目录保留。不要用于production或真实来源验证。
- failure-modal.png / failure-context.md：失败时仍开的交付dialog和可访问树。afterEach试图点其背后的技术详情，被modal遮挡，另有15s动作超时。因此本次未保存展开后技术截图和final-storage，不能声称这些存在。
- 原始abort reason与submitWorks异常已在console事件中实时写入日志；delivery-diagnostics-from-log.json是按原行解析的副本，不是补造浏览器状态。
- 采集hook随后仅作顺序修正：先保存诊断/profile，再关闭交付dialog和打开详情。tsc和lint通过；没有再次运行浏览器，修正后的采集hook尚待下一次获准suffix实测。
- diagnostic-service-cleanup.json：30905/30906无监听，服务退出；signer和日志未删除。

## 下一次获准修复后的最小续跑

在本工作树先引入Manager指定repair-02，冻结源码，再用既有预交付profile。无需重复五轮、3个n02专项或claimed。

```powershell
$env:PATH='C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin;' + $env:PATH
$env:LEVEL05_RESUME_SCENE='1'
$env:LEVEL05_RETAIN_SCENE='1'
$env:LEVEL05_DIAGNOSE_DELIVERY='1'
$env:LEVEL05_EVIDENCE_DIR='docs/work-products/real-player-remediation-2026-10-11/n02/browser/repair-02-suffix'
pnpm exec playwright test --config tests/integration/level05/e2e/playwright.config.ts --grep 'actual inherited five rounds'
```

上述命令已在引入repair-02后的固定b5648af执行，logs/repair-02-suffix.log记录exit0、1 passed。仅续跑后半段，不重走五轮；第三次200/passed，采集hook成功生成final-storage及diagnostics。若迁移工作树，需将保留profile复制到对应test-results/level05-scene/storage.json.gz；将test signer放进新的专用临时level05-browser-*目录，并把绝对目录写入signer-path.txt，不能指向生产签名目录。保留的首访平台cookie会失效，既有RESUME分支通过公开按钮重建并填入明确test-only key，恢复历史由真实协议完成。
