# N01 定向补齐：大内容 API 契约

原 node_base：`76b25f8e98656799969e0df7e8c50f28434fcf5d`。本次 repair_base：`1ea1e0e493fda482300e93d1b722cf3522783476`。N01 工作树原 HEAD `50ec35fb4c712f58672289a55d573073e0484038` 干净，按 Manager 指定 fast-forward 到本次候选。环境仍为 Windows PowerShell、Node 24.19.0、pnpm 11.19.0。

## 缺口与补齐

N06 接入时发现 `API_ROUTES.content` 已存在，但公共响应 DTO 和 ApiClient 读取方法缺失。本次在 `packages/contracts/src/api.ts` 增加：

```ts
ContentResponse = {
  protocolVersion: '1.0.0';
  runId: string;
  contentRef: ContentRef;
  content: JsonValue; // 由 NonSensitiveJsonSchema 校验
};
ApiClient.getContent(runId: string, contentId: string): Promise<ContentResponse>;
```

请求保持既有 `GET /api/v1/content/:contentId?runId=...`。G01 在校验 session/run 归属与有效期后，将 N03 runtime.getContent 或 N04 evidence.getContent 的 `{ref,value}` 映射为 `{contentRef,content}`。DTO 只验证数据形态与敏感字段，不能代替后端授权。

新增测试 fixture `fixtureContentResponse`（run-1/content-1）与 `invalidFixtures.content`。SSE data 仍采用 `ObservationResponse`，没有改变事件协议、应用路由实现或存储行为。当前候选没有已实现的 ApiClient 类；所有已合入的契约/fixture 消费者通过全局类型检查。N06 已收到字段、方法和 fixture 约定。

## 验证

| 命令 | 结果 |
| --- | --- |
| `pnpm test:contracts` | 3 文件 24/24 通过：[repair-content-tests.log](repair-content-tests.log) |
| `pnpm typecheck` | 全候选通过：[repair-content-typecheck.log](repair-content-typecheck.log) |
| `pnpm lint` | 通过，含共享导入边界：[repair-content-lint.log](repair-content-lint.log) |
| `git diff --cached --check` | 提交前通过 |

三个新增用例核验 JSON 往返保留 run/ref/实际内容、客户端方法类型、必需 run 与协议版本，以及敏感正文的定位拒绝。仅修改 contracts/fixture/针对性测试与 N01 自身证据交接。没有修改 N06/G01，实现由其 Owner 完成；没有重跑网络请求、收费调用、前台 UI 或完整产品构建。
