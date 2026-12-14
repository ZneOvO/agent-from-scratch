# 本地同源应用

`pnpm dev` 在 `http://127.0.0.1:5173` 启动 Vite，通过同源代理连接 3000 后端。`pnpm build` 后 `pnpm start` 在 `http://127.0.0.1:3000` 同源提供正式静态页面和 `/api/v1`。仅监听 loopback；`PORT` 可选择本地端口。发布入口不从环境读取任何模型密钥。生产默认装配 N07 正式课程目录；当前候选仅注册已完成的第一关，其余关卡由后续节点逐个发布。

## 可信注册

`createProductionApplication({origins,webRoot,registration})` 自行创建真实 N04 host 和同模块 verifier，不提供 transport、origin 或评测测试策略覆盖。`ApplicationRegistration` 提供公开目录、环境/判定注册及服务端 `resolveProfile(level,input,purpose)`。N07 已将默认 provider 换为 `packages/levels/server.createCourseRegistration()`；后续两关扩展同一提供者。局部测试使用该工厂的 packages/capabilities/views/tools 参数，不能改生产目录去暴露测试包。公开只允许三个固定关卡 ID。

`resolveProfile` 必须验证本关允许输入、目的和教学状态，返回带固定案例与真实依赖内容的 profile。HTTP body 的 Program、profile、limits、origin 等未知字段严格拒绝；调用者不能借普通请求指定内部判定。后端经 `prepareEvaluation` 同次编译发行 snapshot/preparedRun/profile，再交 N05。模型/工具/EvidenceSource 保留原对象身份，只有 RuntimeDependencies 外层装配；所有运行共用一个 N03 scheduler。

公开 `LevelManifest` 与教学不能包含私有 Judge 源码或隐藏参考答案。评测快照按共享接口原样持久化案例与依赖实际内容，因此 profile 中这些可持久内容也必须适合交付浏览器；私有判定实现保存在 Judge 注册闭包。应用不静默剥快照字段。

## API 与会话

已实现共享 contracts 的全部最小操作：session/create、course/level/teaching/hint、compile、runs/get/cancel/events、evaluations/get/resume/cancel、credentials/revoke、content。GET 同源浏览器使用 `Sec-Fetch-Site: same-origin`；POST 带 Origin。脚本验收需显式合法 Origin。Host 与 Origin 的 host 必须匹配允许的确切 loopback 地址/端口；无 CORS 通配。匿名 health 仅报告版本。

会话 token 为随机 256 位、HttpOnly、SameSite=Strict cookie；服务器只以 SHA-256 token 摘要索引。会话活动延长闲置期限，绝对八小时不延期；到期取消评测/非评分运行、关闭 SSE、撤销 vault、清理证据与应用归属。每个受控调用重新查会话和固定凭据 generation。JSON 限 512 KiB，启动/凭据变更共享每分钟20次；读取每分钟240次、编译60次、停止120次、每会话最多4条 SSE。相同 session/operation/requestId 同内容返回原承诺，异内容409；HTTP队列满429，不触发外部请求。

所有读/停/续接先验证会话归属，外部身份返回可识别失效响应。SSE每帧为共享 ObservationResponse，`afterSeq` 优先于 `Last-Event-ID`，每100ms批量读取内核窗口；断开只停止订阅，不停止模型。大内容先确认session/run，再映射N03或N04 `{ref,value}` 到 ContentResponse；终态过期后不能绕运行失效读取内容。

非评分路由使用 TaskAttemptRunner，保存进程内原始 receipt。`acceptExistingRun(sessionId,runId,requestId)` 是仅可信教学控制器可用的内部服务方法，以同次准备和原 receipt 判分，不再执行模型。**它没有新增公共 HTTP DTO**；N08 可将第四次点击直接发 evaluation，或者另接可信教学控制器，不能在浏览器伪造 receipt，也不能把前三轮评分。生成后的第四轮正式公共教学接法归 N08。

## 隔离验收

`tests/fixtures/g01/server.ts` 仅在独立命令启动。它使用生产构建的同一个 web bundle、实际 N02/N03/N04/N05/N06，仅 N04 外部 wire transport 和评测 origin 明确为 test。`/__g01/state` 只存在于此入口，生产构建和目录均不含它、fixture模型或测试评测工厂。

`pnpm exec vitest run tests/integration/g01` 检查实际 HTTP/SSE；`pnpm exec playwright test --config tests/integration/g01/e2e/playwright.config.ts` 使用隔离 headless Chromium，不使用 route 模拟API，不打开用户桌面。`node tests/fixtures/g01/check-production.mjs` 验证根构建启动，只持有自己的后台 child 并自行关闭。

真实流式验收必须先收到用户专门指定的凭据文件绝对路径和明确费用额度，再运行 `pnpm exec tsx tests/fixtures/g01/real-smoke.ts --credentials ABSOLUTE_PATH --max-cny AMOUNT`。文件可以是包含 DeepSeek 已定配置的 CredentialFile JSON，也可以是纯文本 `sk-` key；后者仅在内存构造已定连接，不改写或复制秘密文件。追加 `--preflight` 只检查明确文件格式及固定请求预算，不发模型请求。命令只发一次、输出至多512 tokens、60秒、不重试；额度是用户授权记录，不冒充本地能控制供应商计价。使用官方高峰、缓存未命中单价记录保守费用上界及实际 token 用量上界，执行前核对来源日期及所有真实测试的累计预算。该命令没有默认秘密路径、环境搜索或自动启动。缺少真实证据时 G01 保持未通过。

# Canvas v2

前四关新版画布使用受控桌面 workspace 的可信持久 Run、公开2/3/2/2题组和同次评测。接口、教学/成绩、原因码、SQLite事务、跨重启认证、retention、连接恢复及正式宿主真实预算开关见 n03 API与存储交接（该文档已随历史过程记录删除，用 `git show b864570:docs/work-products/first-four-canvas-experience/n03/api-and-storage.md` 查看）。新命名空间不迁移旧记录；第五关认证及5次4过保留。
