# 第三关网页读取工具候选核查

查询日期：2026-09-09。本文记录官方资料与一次公开页面 HTTP 读取检查，不代表正文提取或模型调用验收已经完成。

设计更新：已确认第三关采用平台后端 HTTP 获取公开静态网页，再用 Mozilla Readability 提取标题与正文，默认练习使用下文 Python 官方教程页面。详见 [第三关设计](../levels/03-call-tools.md)；下文初步建议保留为选型时的比较依据。

已确认的教学范围：向模型提供网页读取工具说明，观察模型生成调用请求，由平台提供的执行组件读取指定官方技术文档 URL，显示标题和正文。结果回传模型、再次调用与结束条件留到第四关。本文不扩大到搜索、整站抓取或浏览器自动操作。

本次未注册、登录、创建或使用 API key，未调用 Firecrawl、Tavily 或模型 API，未下载媒体。文档中的免费或无密钥入口也未调用。大陆部署环境的网络连通性、目标页成功率和付费流程均未验证。

## 初步建议，待用户决定

建议首版教学样例采用**平台后端 HTTP 获取公开静态 HTML，再用 Readability 等库提取正文**。指定 Python 官方教程等正文直接存在于 HTML 的页面，可以完成本关“工具说明 → 模型请求 → 执行结果”的教学目标；执行组件内部处理网页获取与正文提取，学习者先理解名称、用途和 URL 参数。Readability 官方接口提供标题与纯文本正文，本次也确认一个 Python 教程页面通过普通 HTTP 返回 HTML、标题及教程正文标记。[R1][P1]

这仍是候选建议：Readability 对所选教程的正文提取质量尚未实测，技术文档的代码块、表格与导航去除效果须在实现时验证。普通 HTTP 不执行网页 JavaScript，正文只在脚本运行后出现的页面超出这条路径的默认能力。[R1]

若用户希望第三关一开始就覆盖 JavaScript 渲染网页，**Firecrawl 单页 Scrape 是更直接的备选**：官方明确返回 Markdown 正文和 `metadata.title`，并说明支持动态网页。Tavily Extract 也提供动态页面提取路径，但公开响应结构未承诺独立标题字段，需要另行解决标题来源，不宜直接假定它满足“标题 + 正文”全部结果字段。[F1][T1][T4]

## 三条路径比较

| 项目 | 后端 HTTP + Readability | Firecrawl 单页 Scrape | Tavily Extract |
| --- | --- | --- | --- |
| 读取指定单页 | 平台 GET 指定 URL，再将 HTML 转为 DOM 供库解析；Readability 本身负责提取，不负责联网。[R1] | `POST https://api.firecrawl.dev/v2/scrape`，传单个 `url`。[F1] | `POST https://api.tavily.com/extract`；`urls` 可为单个字符串或数组，本关可只传一个 URL。[T1] |
| 标题 | `parse().title`。[R1] | 官方样例有 `data.metadata.title`。[F1] | 文档的结果字段有 `url`、`raw_content` 等，**未声明独立 `title` 字段**；不能据此承诺返回标题。[T1] |
| 正文 | `textContent` 为去除 HTML 标签后的文本，`content` 为处理后的 HTML；不原生输出 Markdown。[R1] | `formats: ["markdown"]` 返回 Markdown；还支持 HTML。本关无需 JSON 提取或截图格式。[F1] | `raw_content`，`format` 支持 `markdown` 或 `text`；传 `query` 时变为相关片段组合，本关若要完整提取正文应省略该参数。[T1] |
| 额外账号或密钥 | 提取库不需要服务商账号、API key；平台仍承担部署、网络和维护成本。这是自建路径的工程成本判断。[R1] | 官方当前支持无账号、无 API key 入门；提高限额可创建免费账号并使用 key。[F2][F4] | 官方当前支持显式 keyless 模式，无账号、无 key；传 `X-Tavily-Access-Mode: keyless`。常规鉴权使用 Tavily key。[T1][T3] |
| 公开免费额度 | 无第三方提取服务 credit 账单，不等于平台运行零成本。 | 无 key 免费，按 IP 每天限制请求数和 credits，已查页面**未公布具体数值**。官方另写免费注册可得 1,000 credits；该页未说明补充周期，不能说成每月 1,000。[F2] | Keyless 免费且限流，已查页面**未公布具体数值**。注册 key 的免费计划为每月 1,000 credits，无需信用卡。[T2][T3] |
| 公开调用成本 | 库本身采用 Apache-2.0 许可证；主机、带宽等成本取决于部署。[R1] | 基础 scrape 每页 1 credit；JSON 提取等选项另计，本关只取 Markdown 可避免这些额外选项。每 credit 的货币价格本次未核查。[F1] | basic 每 5 次成功 URL 提取消耗 1 credit，advanced 每 5 次成功提取消耗 2 credits；失败提取不收费。按量价格为 $0.008/credit。[T1][T2] |
| 静态与动态页面 | 按候选配置不执行脚本，适合正文已有 HTML 的公开页面；Readability 建议保持 jsdom 脚本和远程资源加载关闭。[R1] | 官方声明支持动态、JavaScript 渲染网页；具体站点的可用性仍需测试，不能解释为任意网页必定成功。[F1] | 官方建议 simple 内容用 basic，动态或 JavaScript 渲染页面用 advanced；advanced 增加延迟与成本。[T4] |
| HTTP 与 MCP | 网页获取是普通 HTTP，库调用是本地函数，不涉及 MCP。 | REST 接口可直接实现；官方另提供 MCP，属于另一种接入方式，不是单页 scrape 的前提。[F1][F3] | REST 接口可直接实现；官方另提供 MCP，keyless 文档同时列出两条路径。[T1][T3] |

Firecrawl 的无密钥额度按 IP 共享；如果所有学习者都从同一平台后端出口访问，不能把它当作每位学习者单独拥有的免费额度。Tavily keyless 的具体限流维度本次未查明。两家的公开免费说明均不能替代课程上线所需的容量与稳定性验收。[F2][T3]

Tavily 的 credits 按成功提取次数累积计算；文档提醒，未达到 5 次成功提取时，单次响应的 `usage.credits` 可能为 0。因此不能把一次显示 0 解读为后续提取都免费。[T1][T2]

## 一次静态页面读取检查

2026-09-09，本机通过普通 HTTP GET 读取：[Python 官方教程，第 3 节][P1]。

- HTTP 状态：`200`。
- Content-Type：`text/html`。
- 返回 HTML 长度：71,833 字符；不是正文提取长度。
- HTML 的 `<title>` 解码后为：`3. An Informal Introduction to Python — Python 3.14.7 documentation`。
- HTML 存在 `role="main"` 和正文标记 `Using Python as a Calculator`。

这只证明该 URL 在本次本机检查中能通过普通 HTTP 返回包含标题和正文标记的 HTML。没有运行 Readability，没有验证正文提取完整性，也没有验证模型会正确发出工具调用，更没有验证生产后端连通性。[P1]

## 对后续设计讨论的影响

- 可以先讨论学习者如何填写工具用途与参数、如何辨认模型调用请求、如何查看执行结果；这些不依赖最终选用哪家服务。
- 建议工具对外保持单一 URL 参数，并将返回结果归一为来源 URL、标题、正文；缺失标题或正文时要明确反馈，不让模型补写抓取结果。这是待定设计建议，尤其 Tavily 需要先解决标题来源。
- 建议使用已验证的公开官方静态文档作为首个练习目标。若采用后端直读，需在实现验收中明确可接受域名、重定向、响应大小与超时边界，并验证正文提取效果；这些属于执行组件的实现职责。
- 若选 Firecrawl，接口 HTTP `200` 与 `success: true` 仍不足以证明目标网页读取成功，还要检查 `metadata.statusCode`；官方明确 API 状态与目标页状态是两层结果。[F1]
- 若选 Tavily，应检查 `results` 与 `failed_results`，并验证目标 URL 的非空正文；不以 API 返回 `200` 代替每个目标页面的成功判定。[T1]
- 本关可直接通过 REST 或本地函数执行工具。采用第三方服务不要求同时引入 MCP 教学；这三条路径都不需要增加一次模型调用来生成网页摘要。[R1][F1][T1]

## 来源

以下官方文档和官方源码均查询于 2026-09-09。引用的服务能力与价格是查询时快照；无密钥支持以专门的最新 keyless／限流说明补充一般 API 参考中的鉴权描述。

- [R1：Mozilla Readability 官方仓库 README][R1]：API 返回字段、Node.js 用法、脚本执行边界与许可证。
- [P1：Python 官方教程，第 3 节][P1]：本次仅 GET HTML。
- [F1：Firecrawl Scrape][F1]：单页 REST、返回字段、动态网页、基础 credit 成本与目标页状态解释。
- [F2：Firecrawl Rate Limits][F2]：keyless 限额维度、免费注册额度与套餐限流。
- [F3：Firecrawl MCP Get Started][F3]：MCP 独立入口与认证方式。
- [F4：Firecrawl Introduction][F4]：REST 无账号、无 key 入门与账号入口。
- [T1：Tavily Extract API 参考][T1]：URL 参数、响应字段、鉴权、格式与用量。
- [T2：Tavily Credits & Pricing][T2]：每月免费额度与提取计费。
- [T3：Tavily Keyless][T3]：无账号调用的显式请求头、免费限流、REST 与 MCP 两种入口。
- [T4：Tavily Extract Best Practices][T4]：basic、advanced 与动态网页适用范围。

[R1]: https://github.com/mozilla/readability/blob/main/README.md
[P1]: https://docs.python.org/3/tutorial/introduction.html
[F1]: https://docs.firecrawl.dev/features/scrape
[F2]: https://docs.firecrawl.dev/rate-limits
[F3]: https://docs.firecrawl.dev/mcp-server
[F4]: https://docs.firecrawl.dev/introduction
[T1]: https://docs.tavily.com/documentation/api-reference/endpoint/extract
[T2]: https://docs.tavily.com/documentation/api-credits
[T3]: https://docs.tavily.com/documentation/keyless
[T4]: https://docs.tavily.com/documentation/best-practices/best-practices-extract
