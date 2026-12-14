# n01 验证索引

工作树 `D:/CodexWorktrees/canvas-editability-budget-singletons/n01`；Node 24.19.0，固定 pnpm 11.19.0。完整可重放命令、环境、每次真实退出码见 `commands.json`。没有全量 `pnpm check`、打包、真实模型/网页请求或个人数据读取。

## 成功检查

- `affected-03.log`：6 文件、52 测试全部通过。包括四关 React/IndexedDB 自动迁移与重开撤销、L5 两模型及保存失败、一次性与语义失效、真实本地 adapter、8193/unknown policy/其他预算拒绝，以及 ca08e4b 原签名历史向量。
- `final-focused-01.log`：3 文件、4 通过、16 定向跳过。证明同库不同 writer 的 CAS 冲突、schema 对象键顺序等价、首次新关继承、真实 L5 活跃 Run 锁直到完成/持久停止后才迁移。后者保留同一 runId、A 会话与已接受输入，迁移没有新增调用。
- `final-focused-02.log`：2 通过、27 定向跳过。新增空白首存 checked、来源 processed 标记不继承，以及 beforeunload 写入期间阻止离开、写后解除。
- `final-focused-03.log`：6 通过、15 定向跳过。最后增加迁移保存期间整个 Canvas 暂停输入（inert），避免正在等待落盘时的布局动作被忽略；写后恢复编辑。重验四关自动/重开撤销与输入/布局保留。普通运行仍沿用原来的可调布局策略。
- 最终 `typecheck-03.log`、`lint-02.log` 加收尾 `lint-03.log`、`boundaries.log`、`build-05.log` 均 exit 0；build 仅既有大 chunk 提示。

## 正式浏览器证据

`D:/CodexTaskData/canvas-editability-budget-singletons/n01/browser-v3/evidence/browser-evidence.json` 是 headless Chromium 中真实 built WorkspaceApp，不是 mock UI。17 个动作、21 个真实编译/运行请求、11 张截图；摘要在 `browser-summary.json`。

五关旧稿通过正式组件详情显示实际 8192；L1 原512、L2原1024、L3原512、L4原2048；L5 两个原4096，首次 L4→L5 新稿也升8192。覆盖重开后撤销、再重开不强升、采用默认后手改512、复制低值且独立 binding、恢复最后通过版并重开。L5 参数无需打开折叠项即显示。

L1 与 L4 通过正式运行按钮到实际本地记录型 adapter；冻结 Run 与原始 wire body 一起写入 evidence。实际三次 `max_tokens` 分别8192、512、8192，L4 原 maxModelCalls=5 保持。L5 的真实编译/prepared/start/adapter 在 `level05-session-compilation.test.ts` 中使用共享迁移函数产生方案，然后分别实际发送8192与手动512；没有用字符串搜索代替 wire。汇总见 `wire-summary.json`；L5 原始文件为大根的 `session-current-evidence.json` 和 `session-current-evidence-manual-512.json`。

浏览器 fixture adapter 共3次本地模型、0网页；真实外部模型/网页/DNS全部0。初次创建本地会话的预期401记录在成功证据中；没有429、pageerror或外部请求。浏览器成功使用 build-03，收尾 build-05只增加新空白首存元数据和保存期间关闭/输入保护，已定向DOM验证；未重跑整条浏览器旅程。

## 失败保留与修复

- `typecheck-01.log` exit2：可选元数据不能显式赋 undefined，已修成条件 patch。
- `affected-01.log` exit1：35项中7失败。测试引用未导出的 helper、过时按钮名称，以及切关反例的新目标 fixture 未声明已处理导致按新规则正常迁移。修复测试构造与引用，保留原测试语义。
- `affected-02.log` exit1：38项中1失败；输入保存刚完成时点击仍禁用的undo，改为等待可用，不放宽产品保存锁。
- browser-v1：连接注册尚未 ready、busy 暂为 false 时迁移开始，落盘后的画布锁阻止发布。完整回滚旧512与旧policy、没有成功标记；失败截图/JSON保留。修为等待 `connections.ready` 且CAS前后检查连接忙状态。
- browser-v2：CAS 使用原始 JSON.stringify，schema 规范化对象键顺序造成单窗口误报并发。修为现有 stableJson 比较；仍保留完整内容CAS和业务守卫，增加真正不同writer及键重排两个反例。
- `lint-01.log` exit1：浏览器脚本未用helper与fetch全局声明，已清理，最终lint通过。

## 旧来源与保留边界

`baseline-reverification.json` 重算原7文件长度/SHA256，全部与原 provenance 相同，来源 commit `ca08e4b6017cd3824275450e5da7f89a3124dff2`。历史测试只复制到独立临时目录；原 Run/签名、methodHash、sourceMap、limits、L5 fingerprint、原 A/B 作品签名与合法配对均通过原路径，混新fingerprint拒绝。原历史评测零新调用。本节点没有新增历史UI入口，那属于n03。

大产物清单和SHA256见 `large-artifact-index.json`。5291原listener PID37416路径已核验并关闭，`server-owned-process.json`/`server-release.log`记载释放；server退出码1来自Owner按PID停止长期服务。没有桌面输入、原生WinForms/WebView2或OS字体栅格化证明；这些由g01承担。
