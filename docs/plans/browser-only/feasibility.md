# 纯网页版可行性调研

日期：2026-12-14。基于 master（0.4.0）源码阅读和一次 CORS 实测，尚未写任何代码。

## 一、结论

**可行，而且收益很大。** 画布编辑、关卡、教学、运行引擎和评测本来就是 TypeScript，大部分能直接搬进浏览器。后端现在只替浏览器做四件事：代发模型请求、读取网页、存储运行记录与成绩、调度第五关会话。这四件在浏览器里都有成熟的替代做法。

主要风险不在技术上：

1. **国内能不能稳定打开网站**：免费的海外静态托管在国内访问不稳定；要稳定，就得用国内 CDN，而这需要备案域名。
2. **学习进度存在浏览器里，可能会丢**：用户清除站点数据、换浏览器或换电脑，进度都会丢失。
3. **成绩不再防伪**：所有代码都在学习者自己的浏览器里运行。自学场景下这没关系，但以后发证书、做排行榜就得重新引入服务端。

取消"独立导出"之后，第十一关最难的一项要求就没了：导出的项目和平台方案必须保持同一执行语义。后续关卡的实施负担明显变轻。

## 二、后端现在做什么，浏览器里怎么做

| 后端职责 | 现在的做法 | 浏览器里的做法 | 难度 |
| --- | --- | --- | --- |
| 代发模型请求 | `packages/integrations` 用 undici 发请求，配合 DNS 固定、私网拦截和 DPAPI 凭据库 | 浏览器 `fetch` 直接请求模型服务商（实测见第三节）。浏览器本身就是沙箱，私网拦截和 DNS 兜底可以整套删掉 | 低 |
| `read_webpage` 网页工具 | 抓取 docs.python.org，再用 JSDOM + Readability 提取正文 | **浏览器跨域读取被拦**（实测）。改成"课程网页库"，见第五节 | 中 |
| 运行记录、证据、成绩 | `node:sqlite` 存储、HMAC 签名、会话 cookie | 改用 IndexedDB（草稿已经在用）；签名和 cookie 删掉 | 中 |
| 评测判分 | `packages/evaluation`，纯 TypeScript | 直接搬过来 | 低 |
| 第五关会话调度 | `apps/server/src/agent-sessions/coordinator.ts`（排队、补充、存档认证） | 放进 Web Worker 运行，删掉存档 HMAC；关闭页面时运行停止 | 中 |
| 凭据 | 可选 DPAPI 加密"记住连接"，另有凭据文件导入导出 | 默认只在本次使用；勾选"记住"后存进 IndexedDB；文件导入导出保留 | 低 |
| 引擎包里的 Node API | 18 处 `createHash`/`createHmac`，以及 `randomUUID` | 用 `crypto.randomUUID()` 加一个小型同步 SHA-256 实现 | 低 |
| 桌面外壳 | WinForms + WebView2 + 内置 Node，标准包 47 MB，离线包 348 MB | **整体删除** | — |

**关键接缝已经存在**：`apps/web/src/api/client.ts`、`api/session-client.ts` 和 `credentials/connection-controller.ts` 都通过构造参数注入 `transport: typeof fetch`，只有 `workspace/canvas-api.ts` 是直接调用 `fetch`。可以实现一个"本地后端"：它接收 `/api/v1/...` 形式的请求，在浏览器内分发给搬过来的服务代码。界面层几乎不用改，改动集中在 `apps/server` 的替换上。

规模参考（不含测试）：`apps/server/src` 约 230 KB，`packages/integrations/src` 约 70 KB，`apps/web/src` 约 870 KB。前端绝大部分不用动。

## 三、实测：模型服务能否被浏览器直接调用

**方法**：用 curl 模拟浏览器行为：先发预检 OPTIONS，再带 `Origin` 头发一次 POST。全程没有发送任何 key，只看响应里有没有 CORS 允许头。我们还没在真实浏览器里验证，这一步放在第零阶段。

| 服务 | 结果 |
| --- | --- |
| DeepSeek（课程默认） | ✅ 预检通过；带 401 的错误响应也带允许头，所以浏览器能读到错误原因 |
| 阿里云百炼 / 通义（compatible-mode） | ✅ 允许任意来源 |
| Moonshot / Kimi | ✅ |
| 硅基流动 SiliconFlow | ✅ 允许任意来源 |
| CommandCode（项目已支持） | ✅ 预检通过 |
| 火山方舟 | ⚠️ 预检通过，但 401 响应没有允许头。成功响应是否可读，要在浏览器里实测 |
| 智谱 | ❌ 预检没有返回允许头，浏览器会拦截 |
| Anthropic | ✅ 需要带 `anthropic-dangerous-direct-browser-access` 请求头 |
| OpenAI / OpenRouter | 本机网络连接超时，没测出结果（服务本身支持浏览器调用，问题在国内网络） |
| docs.python.org（网页工具） | ❌ 没有允许头，浏览器读不到正文 |

注意：服务商随时可能改 CORS 策略，纯网页版也就没有服务端可以兜底。建议在连接面板里只列出验证过的服务；其他服务按"自行填写，可能不可用"处理。

## 四、取消"导出 Agent"带来的变化

- 现有代码里没有导出 Agent 的实现，它只存在于第十一关的规划里（`docs/levels/11-integrated-project.md` 的"独立项目交付"）。取消导出只需要改课程文档：第十一关保留综合挑战，毕业条件改为"综合任务通过"。
- 不再需要"导出代码与平台方案保持同一执行语义"，路线图里 M2（导出骨架）和 M4 中的导出验收都可以去掉。
- 课程规划里的"只读代码查看"建议保留，它可以替代导出的学习价值：学习者能看到自己的方案对应什么代码，但不用去维护一个独立项目。
- **建议另外保留一个"学习存档备份"**：把进度、草稿和通关快照导出成一个文件，以后可以再导入。它和导出 Agent 不是一回事，作用是防止浏览器丢数据（见第六节第 2 条）。要不要做，需要你决定。

## 五、网页工具怎么办

浏览器读不到 docs.python.org。课程用到的网页是固定的一小组：第三、四关用到 introduction、floatingpoint、controlflow、json、venv，第五关也从同一批 Python 文档里出题。建议做一个**课程网页库**：

- 构建时用现有的 JSDOM + Readability 流程（`packages/integrations/scripts/check-public-webpage.ts` 已有类似逻辑）抓取这些页面，生成正文快照，放在站点自己的静态目录下。
- `read_webpage` 实际通过 HTTP 请求同站快照，浏览器内用 DOMParser + Readability 解析，学习者仍能看到"真的读了一次网页"。界面上标明"课程镜像"。
- 额外的好处：Python 文档改版不会再让题目的标准答案失效。现在是读取线上页面，有这个隐患。
- 版权方面，Python 文档使用 PSF 许可证，允许复制和再分发，条件是保留版权声明和许可证文本。正式发布前，需要你自己核对许可证原文。
- 自由试运行时读不了任意网址。如果要支持，可以让高级用户填写自己的网页读取服务（例如 Jina Reader 一类、支持 CORS 的服务）。不建议默认接入第三方服务。

## 六、新增的风险与对策

1. **国内访问（风险最大）**
   - 风险：GitHub Pages、Vercel、Cloudflare Pages 这类免费海外托管在国内经常打不开或很慢；Gitee Pages 已经停止服务。腾讯 EdgeOne Pages（2026 年 6 月据报道更名为 EdgeOne Makers）分两种：国际站不用备案但只有海外节点；国内节点要求域名备案。以上情况都需要实际测试确认。
   - 对策：短期用国际站或 GitHub Pages 发布测试版；正式推广用备案域名加国内 CDN。另外可以提供"单文件离线版"作为补充：所有资源内联成一个 HTML，下载后双击就能打开。这种方式要单独验证 `file://` 下的 IndexedDB 和 CORS 行为。
2. **浏览器存档会丢**
   - 风险：清除站点数据、换浏览器或换电脑都会丢失进度；Safari 还会清理 7 天没有访问的站点数据。
   - 对策：调用 `navigator.storage.persist()` 申请持久存储；提供学习存档备份；在显眼位置说明"进度保存在这个浏览器里"。
3. **密钥放在浏览器里**
   - 风险：恶意浏览器扩展或页面里的 XSS 可能读到 key。
   - 对策：默认不记住 key；页面不加载任何第三方脚本，配置严格的 CSP；教学页建议学习者单独开一个学习用的 key，账户里只充少量余额。卖点也要讲清楚：**key 只在你的浏览器和模型服务商之间传，没有我们的服务器经手。**
4. **成绩不再防伪**
   - 风险：现在"可信证据"、存档签名和隐藏判定这一整套机制都是为了防止浏览器伪造结果。纯网页版里，标准答案和判分代码都在前端包里，学习者能看到。
   - 对策：自学产品可以接受。在设计文档里明确写出"本版不承诺防作弊"，相关的 HMAC、可信来源校验和来源身份校验可以整体删掉，代码会简单很多。
5. **运行绑在标签页上**
   - 风险：关闭页面运行就停止；后台标签页里的计时器会被浏览器降频；多个标签页可能同时修改同一份数据。
   - 对策：引擎放进 Web Worker 运行；有运行进行中时，关页面前弹出提示；用 Web Locks 或 BroadcastChannel 保证同一时间只有一个标签页在运行。现在中断的运行也不会自动续跑，这一点不算倒退。
6. **旧桌面版数据不迁移**：网页版从零开始。这样反而摆脱了第五关"配置指纹不能改"的历史约束。旧桌面版可以停留在 0.4.0，不再更新。
7. **测试要重做一部分**
   - 服务端的 HTTP/SSE/SQLite 测试需要改写成本地后端测试；fake-indexeddb 已经在开发依赖里。
   - 端到端测试反而更简单：用静态服务器托管页面，再用 Playwright 的 `page.route` 拦截模型请求，不再需要专门的测试后端。

## 七、后续关卡（6–11）在浏览器里能不能做

| 关卡 | 判断 | 说明 |
| --- | --- | --- |
| 6 上下文与压缩 | ✅ | 纯逻辑加模型调用 |
| 7 Skill 与项目资源 | ✅ | 用文件选择器上传 SKILL.md，存进 IndexedDB |
| 8 扩展与编程工具 | ⚠️ 需要浏览器内的代码沙箱 | 方案：内存虚拟文件系统，加上在 Web Worker 里运行的 Pyodide（浏览器里的 Python，和课程的 Python 主题一致）。"停止长命令"对应终止 Worker，"重置"对应恢复文件快照。Pyodide 约十几 MB，进入第八关时才下载，资源放在自己站点上（jsDelivr 在国内不稳定）。这是后续最大的一块设计工作 |
| 9 跨会话长期记忆 | ✅ | IndexedDB |
| 10 subagent 与并行 | ⚠️ 依赖第八关 | 工作副本就是文件快照，三方合并用 JS 库实现；浏览器里并行发起多个模型请求没有问题 |
| 11 综合挑战 | ✅ | 去掉导出后，只是组合前面的能力 |
| 扩展专题 MCP | ⚠️ | 远程 MCP 服务需要开启 CORS，很多服务没有开 |

## 八、对初学者的吸引力

- 打开链接就能学：不用下载 47/348 MB 的安装包，不需要 .NET 和 WebView2，Mac、Linux 和平板也能用。
- 首屏只需要加载约 1.5 MB 的 JS/CSS（现在的 `dist/web/assets` 是 1.4 MB，加上引擎后会略增）；教学录像约 9 MB，按需加载。
- **建议加一个"无 key 体验模式"**：用预先录好的模型回放，在第一关之前带学习者把画布完整跑一遍，先体验，再决定要不要去充值。项目里已经有可以参考的测试替身。硅基流动提供免费模型，也可以作为"免费起步"的选项，但它的工具调用能力需要实测。

## 九、建议的迁移路线

| 阶段 | 内容 | 完成标志 |
| --- | --- | --- |
| 0 技术验证 | 一个静态页：在真实浏览器里用 DeepSeek 流式调用并带工具调用；用 DOMParser + Readability 解析课程页面快照；在 Worker 里跑通 runtime + authoring + evaluation | 第一关在没有后端的情况下完整跑通一次；决定继续还是放弃 |
| 1 引擎浏览器化 | 替换 `node:crypto`；写基于 fetch 的模型传输层；建课程网页库 | `packages/*` 不再依赖任何 Node API |
| 2 本地后端 | 把 CanvasService、存储和评测搬进浏览器，SQLite 换成 IndexedDB；通过注入的 transport 接到现有界面 | 第一到四关和现在的行为一致 |
| 3 凭据与连接 | 删除桌面桥接和 DPAPI，简化连接面板 | 绑定、记住、忘记、文件导入导出都能用 |
| 4 第五关 | 把 coordinator 搬进 Worker，删除存档认证，加上标签页互斥 | 第五关五轮教学和 A/B 交付评测都能完成（原文误写为"五次四过"，第五关的评测规则是一次评测一次通过，2026-12-14 更正） |
| 5 发布 | 静态部署、PWA 离线缓存、持久存储申请、学习存档备份 | 公网地址可以访问，从国内实际打开测试 |
| 6 清理 | 删除 `apps/server`、启动器、打包脚本和原生测试；更新 README、课程和 ADR（取消导出、改写 0003） | 依赖里不再有 fastify、undici、ipaddr.js；jsdom 降为构建期依赖 |

规模估计：到"第一到五关在纯网页版里和现在一致"这一步，工作量和 0.4.0 界面改版相当，或者略大一些。第八、十关的代码沙箱等到实施那两关时再单独设计。

## 十、已确认的决定（2026-12-14）

1. **托管方式**：先做本地 localhost 版本，之后准备备案域名。
2. **学习存档备份**：先不做，以后需要再加。
3. **桌面版**：直接暂停。
4. **网页工具**：先只用课程网页库。
5. **无 key 体验模式**：要做。

后续关卡的重新设计见 [later-levels.md](later-levels.md)。

## 参考

- [MDN：跨源资源共享（CORS）](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/CORS)
- [MDN：StorageManager.persist()](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)
- [Python 文档许可（History and License）](https://docs.python.org/3/license.html)、[PSF License FAQ](https://wiki.python.org/moin/PythonSoftwareFoundationLicenseFaq.html)
- [静态网站托管对比：Cloudflare Pages、Vercel、EdgeOne](https://tech.ifeng.com/c/8xpIltphW0G)、[2024 免费网站部署平台测评](https://juejin.cn/post/7438822895227256832)
- [EdgeOne Pages 正式版发布](https://www.aap.com.au/aapreleases/cision20251222ae52391)
