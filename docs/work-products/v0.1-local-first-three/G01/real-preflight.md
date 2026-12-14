# G01 单次真实请求预检

用户授权本次计划的全部真实测试累计不超过人民币 1 元，只使用 `deepseek-v4-flash`。Manager 为 G01 一次请求预留 0.10 元，后续节点共用剩余额度；失败不自动重试，不做余额探测。凭据仅从指定文件读取进入进程内存，不打印、复制或提交内容。免费格式检查确认可读且为纯文本 key。

2026-09-09 10:52 UTC 核对官方[中文价格页](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)：`deepseek-v4-flash` 输入缓存未命中高峰价格 3.0 元/百万 tokens，输出高峰价格 9.0 元/百万 tokens；空闲时段各半。这里不依赖缓存命中、当前是否空闲或账户赠送余额，一律按高峰未命中计算。官方当前型号版本是 DeepSeek-V4-Flash-0731，调用名称保持 `deepseek-v4-flash`。

实际请求固定为 `POST https://api.deepseek.com/chat/completions`，模型 `deepseek-v4-flash`，`thinking: {type: 'disabled'}`，`stream: true`，`stream_options: {include_usage: true}`，`max_tokens: 512`。官方[思考模式](https://api-docs.deepseek.com/guides/thinking_mode)和[Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion)确认这些字段。公开页面状态、获取时间及相关摘录见 [official-real-preflight.json](official-real-preflight.json)。

唯一输入为「请用一句简短中文向初学者问好。」：15 个 Unicode 字符、45 UTF-8 字节，单条 user messages JSON 为 75 字节。`connectModelFixture` 的 compose 模式 `autoHistory:false`，只取 task.prompt，无 system、历史、tools 或第二次循环。用 **1024 输入 tokens** 作为覆盖这一极短消息及协议格式开销的保守预算假设，不冒称提前知道供应商 tokenizer 的实际结果。输出有请求侧 `max_tokens:512` 及运行公开限制，模型超时/运行时长均为 60 秒，最多 1 次模型调用，不重试。

保守单次费用估计上界：`(1024 × 3 + 512 × 9) / 1,000,000 = 0.007680 元`，小于该次 0.10 元预留。真实响应后按供应商返回 `inputTokens` / `outputTokens` 计算同样高峰单价的用量上界，保留完整 0.10 元预留供 Manager 累计核算。这是可审计估算与授权边界，不是供应商账单硬限。

此次只调整 manual smoke 接受纯文本凭据与记录预算/usage，生产实现、临时机制关、固定提示、模型请求路径和次数均未改变；先固定提交、运行免费 typecheck / 单文件 lint / `--preflight`，再在该 SHA 上执行一次真实请求。先前 `c076f63a7a973742dcb79ac5e1694fdc661d885a` 的 233 项测试、13 项实际 HTTP、2 项 headless 浏览器及生产启动证据仍覆盖完全相同的产品源码，不重复整套验证。
