# Desktop bridge v1

本契约由 n01 提供。正式入口是 WinForms/WebView2，不是外部浏览器。只允许主窗口来源 `http://127.0.0.1:3210`；顶层/子框架外部导航被取消，popup/download 默认拒绝，没有 host-object/任意执行或任意路径 API。

## 宿主与 Node 私有边界（n03）

`apps/server/src/index.ts` 在建立 application 前 await `readDesktopBootstrap()`。它只从继承 stdin 读取一次 `v=1,type=bootstrap`，包含随机 token、workspaceId、绝对 dataRoot、DPAPI CurrentUser 保护并恢复的 receiptKey、test 标志。token 和 receiptKey 不进环境变量、HTTP、日志或 renderer。Node stdout ready 带相同 token、自己的 PID、serviceInstance；宿主还校验 HTTP health instance。陌生端口占用直接报错。共享单实例互斥锁按 Windows 用户和 profile 划分，Job 只拥有本次 Node 子树。

`getDesktopContext()` 返回只读 `{workspaceId,dataRoot,receiptKey,test}` 或 undefined（开发浏览器）。不要序列化整个 context。n03 应在该 dataRoot 内打开新版数据库/证据目录，用 receiptKey 作为私有验证根；不得返回或记录它。恢复 pending/证据损坏/缺密钥的判定由 n03 负责，n01 不宣称这些功能已实现。第五关既有持久认证目录在桌面启动时显式置为 `dataRoot/level05`，避免测试碰到旧用户目录。

在创建 application 返回前调用：

```ts
registerDesktopBackend(app, {
  async active() { return { active: /* owned run/evaluation/session has in-flight work */ false }; },
  async cancel() { /* request abort for every owned active run; reject on failure */ },
  async drain() { /* await all transports, evidence writes, DB transactions, fsync */ },
  async restore({sessionId, workspaceId, connection, secret}) {
    // Validate live session belongs to this desktop workspace;
    // validate exact provider/endpoint/model/options; bind to vault, no probe/model/tool request.
    // Never persist plaintext or include secret in a result/error/log.
  },
});
```

该例中的注释是接入义务，不是可交付默认实现。当前未注册时明确返回 `DESKTOP_BACKEND_NOT_REGISTERED`；restore 任何错误都被折叠为无敏感内容的 `DESKTOP_OPERATION_FAILED`。宿主只接受自己私有管道上的结果。所有请求带 token 与 32 位随机 id；未知方法、错 token、额外 schema 字段拒绝。Node 串行处理 active/cancel/drain/restore，宿主每次等待最多 15 秒。

## Renderer 客户端（n05 / n06）

入口 `apps/web/src/desktop/bridge.ts`，`createDesktopBridge()` 在普通浏览器返回 undefined。仅创建一个实例；teardown 调用 dispose。握手 `hello()` 返回 version/workspaceId/dataRoot/profileRoot/origin/test，不包含令牌或密钥。生产目录为 `%LOCALAPPDATA%/AgentLearningDesktop/{profile-v2,data-v2,connections}`；profile UDF 和 origin 不跟随 exe 解压位置改变。只在显式 `--desktop-test=<a-z0-9-id>` 下使用 `tests/<id>/...`。测试模式必须处于非输入 Windows desktop，无法用隐藏窗口冒充隔离。

Connection DTO：`{id,provider,endpoint,model,options}`。id 为 1–64 位字母数字/下划线/短横线，endpoint 为不带 userinfo/fragment 的绝对 http(s) URL；options 仅 JSON scalar/嵌套对象，不允许 key/secret/token/password/authorization 字段。endpoint/provider/model/options 必须和保存版本深度一致才可恢复。

- `saveConnection(connection,secret)`：仅用户主动选择记住后调用；完整记录使用 DPAPI CurrentUser 加密并通过临时文件 flush/原子替换。普通草稿/JSON 配置不保存 secret。
- `listConnections()`：只返回非敏感 Connection 元数据。`restoreConnection(connection,sessionId)` 将解密 secret 仅经私有 stdin 给 Node；客户端只收 `{restored:true}`。启动恢复零探测。
- `removeConnection(id)`：取消记住时删除持久副本；不会自动撤销当前会话绑定（n05 应按产品需要同时调用现有 revoke）。
- `importConnection(sessionId)`：仅显式用户动作打开真实系统经典 OpenFileDialog（AutoUpgradeEnabled=false），读取最多 64 KiB。取消返回 `{cancelled:true}`；成功返回 `{importToken,connection,bindingId,format}`，**此时没有绑定或持久化**。secret仅在native临时内存中，不能返回renderer。`bindingId` 在旧文件中保留；native格式为null，由前端显式选择目标binding。
- `confirmImport(importToken,connection,sessionId)`：用户确认元数据并完成下述HTTP选择后，才经私有restore绑定，返回 `{restored:true,credential:{token,connection,sessionId}}`。不能更改导入元数据来校正预设；想改provider/endpoint/model/options必须取消并重新输入相应凭据。
- `cancelImport(importToken)`：取消确认并丢弃pending。单个pending槽，5分钟到期；新选择（含取消/无效文件）、导航、重启及关闭均清除。confirm尝试即消费token，错误后需重新选择，不能重放。token绑定本窗口/workspace、原session及完整元数据；不会拿一个文件的secret配另一个文件的metadata。
- `rememberImportedConnection(credential)`：只有显式勾选记住才调用，使用DPAPI保存；导入默认不记住。`releaseImportedConnection(token)` 在前端撤销/切session/改配置/卸载时调用，释放确认后的临时引用。该引用单槽、30分钟到期，仍校验session和全部元数据；新导入/导航/重启/关闭清除，不放普通草稿或localStorage。
- `exportConnection(source)`：显式真实系统经典 SaveFileDialog（AutoUpgradeEnabled=false），标题说明明文密钥；`source` 可为已记住的 `{id}`（兼容旧字符串id）、手工输入的 `{connection,secret}`、或确认导入返回的 `credential`。后两者不要求先记住。取消返回 `{cancelled:true}`，不写文件/DPAPI；成功 `{exported:true}`。导出格式是 `{connection,secret}`，可由本原生选择器重新导入。不存在后台明文备份或任意路径API。
- `openExternal(url)`：仅 http(s)、无 userinfo，系统默认浏览器；外链不继承 bridge。n06 应将应用外链显式接到这里。
- `writeClipboard(text)`：显式文本复制，32 KiB 上限；没有任意读剪贴板权限。

原始请求：`{v:1,id,method,payload}`；原始响应：`{v:1,type:'result',id,ok,value}`。方法是 hello、connections.list/save/restore/remove/import/import-confirm/import-cancel/remember-imported/release-imported/export、external.open、clipboard.write、flush.ack。客户端错误/超时拒绝 Promise，不能把失败显示为保存成功。

### n05 两阶段接入顺序

1. 用户点击导入，调用 `importConnection(sessionId)`，展示返回的provider/endpoint/model/options，并明确旧文件适配的provider标签。取消确认调用 `cancelImport(importToken)`，不修改草稿或绑定。
2. 用户确认后 `POST /api/v1/canvas/connection`，body为 `{canvasVersion:'2.0.0',workspaceId,bindingId,connection}`，使用当前session和既有CSRF防护。connection必须原样使用返回元数据，bindingId为用户已确认目标（旧文件提供原bindingId供展示/选择）。POST失败则cancelImport，不confirm。
3. POST成功后 `confirmImport(importToken,connection,sessionId)`。服务端仍验证live session、workspace和精确元数据，不探测。失败不显示绑定成功、不自动重试；重新选择或输入凭据。
4. 成功后 `GET /api/v1/session`，从 `credentials` 按选定bindingId读取 `CredentialBindingStatus` / generation。私有桥仍只确认restore成功，不透传任意后端对象；GET也不产生外部调用。用户明确勾选记住才 `rememberImportedConnection(credential)`。后续导出可直接使用credential，secret始终不回renderer。

已记住连接同样先POST精确选择，再 `restoreConnection(connection,sessionId)`，最后刷新session状态。取消记住仍remove；当前会话撤销继续走既有revoke。记住/取消记住与本地显式导出是独立动作。

### 旧 CredentialFile 格式与有限错误

原生选择器明确适配 `configVersion:'1.0.0'` 的 `{configVersion,connections:[{bindingId,endpoint,model,options,secret}]}`，与 `apps/web/src/credentials/files.ts` / contracts一致。仅允许一个连接，0个/多个均拒绝并提示用户另存单连接文件；未知版本拒绝，不猜语义。校验旧IdSchema、HTTPS无userinfo/query/fragment且443、temperature[0,2]、topP[0,1]、thinking disabled/enabled，拒绝额外字段/选项；保留原endpoint/model/options/bindingId，不做官方地址或模型清洗。旧文件无provider，固定非官方含义的 `openai-compatible` 标签并生成安全native id；必须给用户确认。native格式 `{connection,secret}` 保留明确provider和id。

客户端 `DesktopBridgeError.code` 仅有限枚举：`IMPORT_SINGLE_CONNECTION_REQUIRED`（另存仅含一个连接的文件）、`IMPORT_VERSION_UNSUPPORTED`（选择受支持版本）、`IMPORT_FILE_INVALID`（检查格式/大小/权限再选择）、`CREDENTIAL_REFERENCE_INVALID`（已取消/过期/不同session/失效，重新选择）、`CREDENTIAL_METADATA_MISMATCH`（配置改变，重新输入对应凭据）、`DESKTOP_OPERATION_FAILED`（检查当前session及选择后重新操作）。不返回异常文本、文件内容、路径或secret。

## 关窗握手（n03 / n06）

n06 注册 `bridge.registerFlush(async () => { await allPendingDraftAndLayoutTransactions(); })`。必须真正等待 IndexedDB transaction.complete 及 debounced 写入队列；没有注册、抛错或超时均失败。浏览器开发可以保留原有保存路径，但不能伪 ACK。

空闲：后端 active → 宿主发 `{v:1,type:'flush',id}` → 客户端 await callback → `flush.ack {requestId,ok}` → 后端 drain → shutdown → WebView2 dispose → exit。有运行：选择继续保留窗口；选择停止则 active → cancel → flush → drain → shutdown。flush 截止 10 秒，backend 截止 15 秒；失败显示中文错误，窗口和进程保留，允许重试。只有用户再次明确选择“强制退出（未确认保存）”才走强制退出；Job 崩溃清理不表示保存成功。

`test.configure/test.native-file/test.capture/test.close` 只在隔离测试模式开放；`--test-cdp=<ephemeral port>` 也必须同时有显式测试 profile，生产不开调试端口。test.configure 的文件选择仅接受 test root 子路径；测试外链/剪贴板只验证请求，不启动用户浏览器或改用户剪贴板。

## 状态与责任

n01 的原生 fixture 已验证协议，正式 UI/后端仍需 n03、n05、n06 按此契约接入。不能把 fixture callback 当作生产落盘、取消或连接恢复的完成证据。最终 g01 必须重新用整合后的 ZIP 验证所有路径。

测试文件选择的正式控件路径：test.native-file 只接受隔离 test root 下的 .json，然后仍打开真实系统对话框。内部 NativeDialogFixture 先验证 PID、GW_OWNER 和 #32770，枚举文件名 Edit/ComboBox 与确认 Button 后仅对该窗口 WM_SETTEXT/BM_CLICK。不存在 SendInput/全局键鼠或切换桌面。
