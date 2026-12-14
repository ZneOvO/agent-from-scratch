# N06 后台原生文件验证资产调查

后续独立 desktop 方法已完成只读能力补查：原生工具可枚举窗口，但受支持接口缺少 desktop 创建/选择/归属确认，输入自动激活目标，无法证明后台隔离。因此没有开展原生产品验收，详见 [独立 desktop 可行性记录](./native-desktop-feasibility.md)；R01 使用更新后的 [精简人工清单](./manual-credentials-checklist.md)。以下历史 headless 证据及其边界保持不变。

调查基线：N06 handoff `6d47179aa7c7aad84541bc05f6d03cd3ab3bbb17`。此次只修改验证脚本/证据/交接，不改产品代码、不改 integration/master，不开展 G01/R01 正式课程验收。使用 diagnosing-bugs 的最小反馈回路；按 Manager 限定，复用已有失败日志，不反复启动已知失败方案。

## 可运行的后台命令

在 N06 工作树执行：

```powershell
node apps/web/tests/native/probe-native-files.mjs --browser=chrome --phase=launch
node apps/web/tests/native/probe-native-files.mjs --browser=chrome --phase=handles
pnpm exec eslint apps/web/tests/native/probe-native-files.mjs
```

以上实际通过。最终 handles 探针约 7.2 秒，Node/ESLint 均 exit 0；权限阶段按实际结果记录，**exit 0 / probeCompleted 不表示原生用户授权通过**。关键句柄身份、文件内容匹配、IDB写入、刷新/重启后的原生实例恢复是必须通过的断言；权限未完成有单独结果。

测试浏览器是已安装的 `C:/Program Files/Google/Chrome/Application/chrome.exe`，版本 **152.0.7977.84**，不是个人profile。脚本 `spawn(...,{windowsHide:true})`，强制 `--headless=new`、新建专用临时profile、loopback CDP/HTTP；只访问本脚本的空测试页，页面外部请求被拒绝。不启动应用课程服务、不读取真实凭据、不发模型或工具请求。浏览器仅通过CDP在隔离headless页收事件；没有用户桌面键鼠或前台窗口。

每次运行创建自己的 `n06-native-probe-*` 临时目录；完全关闭自己启动的浏览器后，只在核对绝对父路径与前缀后清理该目录。最终报告 `temporaryProfileCleaned:true`，测试HTTP服务已关闭。

## 确认到的真实机制

完整事实：[native-followup-chrome-handles.json](./native-followup-chrome-handles.json)。初始最小启动结果：[native-followup-chrome-launch.json](./native-followup-chrome-launch.json)；初始记录的字段名为name，最终脚本使用stage避免与文件名/错误名混淆。

| 实际探针 | 结果及准确含义 |
| --- | --- |
| 直接spawn完整已安装Chrome | 启动成功；secure context；showOpenFilePicker/showSaveFilePicker/FileSystemFileHandle均存在 |
| 原生外部文件句柄 | 脚本生成一份明确伪凭据JSON，通过CDP `Input.dispatchDragEvent`把该外部文件送入隔离页。浏览器实际提供FileSystemFileHandle，getFile读取内容匹配。不是OPFS，不是DataTransfer/handle/permission mock。 |
| 该次drop的权限 | read=`granted`，readwrite=`prompt`；只证明自动化drop上下文的浏览器行为。事件isTrusted=true仍不能当作人类授权证明。 |
| 实际IndexedDB存取 | 将原生handle本身写入真实IDB；刷新、彻底退出再用同一个专用profile重启后，仍为真实FileSystemFileHandle实例 |
| 刷新/重启后的授权 | read/readwrite均为`prompt`；getFile返回NotAllowedError。证明“存了句柄”不等于“仍获准读取”，不能由绝对路径或缓存秘密绕过。 |
| 明确无用户动作的原生picker | 在新页面、任何Playwright evaluate/click之前，以CDP Runtime.evaluate `userGesture:false`调用，实测userActivation=false，返回SecurityError：必须处理用户动作 |
| 自动点击原生picker | headless内点击测试按钮，showOpenFilePicker返回AbortError；没有人选择文件，不把它等同于真人点击取消的UI验收 |
| 自动点击requestPermission | 恢复的handle在headless中请求read授权，4秒界限内未完成，记录TimeoutError后关闭专用浏览器。没有自动授权或伪造允许/拒绝。 |

探针顺序已修正：不使用Playwright evaluate结果推断“没有用户动作”，因为其求值可能合成短暂activation；未完成的permission请求也可能阻塞之后的picker，因此先独立测试picker，再最后观察permission请求。没有把这些未完成路径改成成功。

## 上次启动失败的定位限度

调查前提出三个可证伪方向：下载/二进制不完整、Node通用进程启动失败、Playwright参数/特定浏览器组合问题。只读检查CFT153、headless-shell、已安装Chrome152和Edge152可执行文件，都有MZ/PE x64头，不能仅凭这个排除全部完整性/系统执行策略问题。

相同Node 24.19.0可以用最小参数启动已安装完整Chrome，排除了“此环境完全不能后台启动完整浏览器”。此次提供**已验证可用的验证资产启动路径**；没有证明旧CFT153 `spawn UNKNOWN` 的根因，也没有强制重试旧命令、重装浏览器或修改系统权限。未扩大Edge/浏览器矩阵。原CFT/OPFS失败日志作为历史事实保留。

## R01 最小剩余未验项

真实句柄序列化/刷新与重启恢复的浏览器基础能力已有上述证据。以下仍必须在隔离测试设备/隔离桌面由验收者完成，后台drop不能替代：

1. **原生选择与写入**：在产品“保存配置/读取配置/另存/重选”流程中真人选定文件及位置，成功写入和读取，取消不丢草稿；没有取得这类picker授权，故未验证`createWritable`获准后的产品路径。
2. **原生授权生命周期**：真人有效授权之后的刷新/重启可读性、权限持久化、撤销权限、重新允许/拒绝。此次仅证明自动化drop权限在刷新后回到prompt以及未授权getFile拒绝。
3. **已获授权句柄指向的文件变更**：移动/删除后原生NotFound与重选恢复。未绕过当前prompt权限去制造此路径。
4. **产品完整接法**：读取后后端bind/generation、服务重启重新bind、兼容浏览器与实际作品/代码/轨迹/日志隔离，按既有R01清单执行。历史核心headless/模拟权限测试仍有效，但不是此次原生授权验收。

按[人工验收脚本](./manual-credentials-checklist.md)记录具体结果；不需要重测已证实的底层句柄“是否可被IDB序列化”，但必须完成产品选择器/授权的实际路径。当前没有发现产品代码缺陷，因此不改产品。此次有界调查在可复用后台命令和上述准确边界处结束。
