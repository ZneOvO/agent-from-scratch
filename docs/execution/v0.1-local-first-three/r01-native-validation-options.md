# R01 原生验证方法备忘

这是 Manager 的验收方法备忘，不改变 R01 节点范围或通过条件，也不是新增验证证据。

## 已有事实

N06 的独立 headless Chrome 可启动；真实外部 FileSystemFileHandle 可以写入 IndexedDB 并跨刷新/完整浏览器重启恢复。headless 原生选择器/授权未完成，不能证明产品中的原生选择、写入、允许/拒绝流程。见 N06/native-followup.md 与其 JSON 证据。

## 独立 desktop 候选方法的实际补查结果

此前曾列出短时 Win32 独立 desktop 与专用浏览器 profile 作为待调查候选。N06 第二次补查 result5fd4dd1ffb3973025dbadc3d39411bd6bf051c09 已完成并接受（集成3bc5b66f2734c520d40ca2bb3fc686543e19d9fa），因此不能再把该工具路径写成尚未调查。

Owner 初始化受支持 Computer Use API 后仅执行一次只读 sky.list_windows，成功，仅记录数量。工具文档没有创建/选择/核对独立 desktop 归属的机制，并说明输入方法自动激活目标窗口；Computer Use skill 要求仅使用其 Windows 应用自动化 API。因此现有方法不能证明输入始终留在独立后台 desktop。调查停止于只读枚举，没有创建测试桌面/浏览器/profile/服务，没有发送输入。详见 N06/native-desktop-feasibility.md、native-desktop-preflight.json。

这不是工具禁用、自动审批拒绝，也不是断言 Windows 不支持独立 desktop。没有新的受支持隔离机制时，不再重复同一路径，不用隐藏/最小化窗口冒充隔离，不改系统显示/输入/辅助功能，不读取个人 profile。

## R01 的剩余执行方式

R01 继续可后台完成的最终候选、真实三关路径、兼容性和隐私验收。原生选择/写入/允许/拒绝仍需真实操作证据；CDP 授权覆盖、mock、OPFS 或仅构造句柄均不能替代。

用户可亲自在专用测试浏览器 profile 完成 N06/manual-credentials-checklist.md 的8步，不需要额外设备或独立desktop。后台隔离约束针对 Agent 自动化。R01先准备可运行的具体最终候选、明确启动/停止方式和待验记录模板，再请求用户完成必要操作；用户完成前保持SEC-02等相应项未验，发布不通过。

文件验证只用本次新建的伪凭据文件和专用临时目录，不需真实key，不执行模型，不增加费用。实际三关付费路径另按test-budget.md管理。
