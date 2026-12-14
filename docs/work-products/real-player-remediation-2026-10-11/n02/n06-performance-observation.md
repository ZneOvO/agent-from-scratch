# 给 n06 的规模样本与非归因观察

固定源码 aa3ec5ba1f966e2c5d033be6102803b051798995，5个选定浏览器用例运行期间没有修改产品/测试源码。前三类输入/反馈及claimed场景均通过；course在第三次交付等待响应超时。此次失败不归入此前的HMR污染。

原始日志：logs/browser-fixed-source.log；阶段数据：browser/capacity.json；失败截图/可访问树：browser/fixed-source-course-failure/。代表test来源快照 browser/completion.json.gz 是本轮首次正式交付通过后的完整不可变通关快照，压缩/解压字节、SHA256、历史组/消息/来源数量见 n06-sample-manifest.json。不是第三次失败时的新快照；没有读取真实凭据或追加真实请求。

## 测量口径

测量定义来自 tests/integration/level05/e2e/course.spec.ts submitDelivery，而非性能专用基准：

- bytes：HTTP content-length 响应头。
- headersMs：测试进程从设置waitForResponse/按键前的Date.now起，到Playwright观察到submissions响应。包含服务端处理和首响应等待，不能当作纯网络。
- bodyMs：同一起点，到http.finished；累计值，不是独立body阶段时长。
- parsedMs：浏览器包装HttpSessionApiClient.submitWorks的入口到原submitWorks Promise完成。包括fetch/body读取、JSON解析和schema/脱敏工作，且起点与测试进程at略有差异；不是纯JSON解析时间，不能直接与headersMs相减归因。
- durableUiMs：测试起点到确认对话框消失且交付按钮重新可用。包括结果处理、本地持久化、React/UI提交及测试轮询，不是纯渲染时长。

首次 53,516,373 字节：headers 10,661ms / body 11,276ms / parsed 13,837ms / durableUi 21,334ms，passed。
第二次 64,794,675 字节：headers 13,622ms / body 14,192ms / parsed 17,300ms / durableUi 23,892ms，预期not_passed（算术损坏，条件分支通过）。
第三次：修复算术后再次交付，在course.spec.ts:142→submitDelivery:30等待/api/v1/submissions响应30s超时。未取得响应字节数或分段终点；UI为中文连接未确认反馈。是否由15s客户端有界请求、服务处理、负载或其他机制引起尚未独立验证。不得直接归因于渲染，也没有为通过提高超时。

n06应使用自身有界、隔离有界面测量进行复核，本观察不代替PERF-01验收。n01冻结旧manifest/evidence均未修改。
