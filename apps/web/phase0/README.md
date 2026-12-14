# 阶段 0 技术验证页面

这个目录只为[实施计划](../../../docs/plans/browser-only/implementation-plan.md)的阶段 0 服务。它不是课程页面，也不进入正式构建（`pnpm build` 不会带上它）。阶段 1（2026-12-14）已经把这里验证过的做法正式搬进引擎，页面现在直接用引擎的正式代码，不再有替身。等项目负责人在真实浏览器里跑完下面的检查，这个目录就可以删掉。

## 它验证什么

计划要求在真实浏览器里确认四件事：

| 计划里的编号 | 页面上的检查 | 要不要 key | 怎么运行 |
| --- | --- | --- | --- |
| 1 | 检查 1：用 fetch 流式调用模型，完成一次工具调用 | 要 | 填 key，点按钮 |
| 2 | 检查 2：自带的同步 SHA-256 和 WebCrypto 结果一致 | 不要 | 打开页面自动运行 |
| 3 | 检查 3：第三关参考方案在浏览器里编译、运行、读网页库快照并判分 | 不要 | 打开页面自动运行 |
| 4 | 检查 4a：后台标签页里流式读取不中断（本机慢速流） | 不要 | 点按钮后切到别的标签页 |
| 4 | 检查 4b：后台标签页里真实模型的流式输出不中断 | 要 | 填 key，点按钮后切到别的标签页 |

## 怎么运行

```
corepack pnpm install --frozen-lockfile
corepack pnpm phase0
```

然后用浏览器打开 `http://127.0.0.1:5174/`。

检查清单（给项目负责人）：

1. 打开页面，等几秒。检查 2 和检查 3 应该自己变成"通过"。
2. 点"开始检查 4a"，**立刻切到别的标签页**，等这个标签页的标题变成"✅ 完成"再切回来（约 40 秒）。
3. 在"真实模型的连接"里填上自己的 API key。服务地址和型号默认是 DeepSeek，一般不用改。
4. 点"运行检查 1"，等结果。
5. 点"开始检查 4b"，同样立刻切走，等标题变成"✅ 完成"再回来。
6. 点"复制全部结果"，把复制到的文字交给接手开发的人。

key 的去向：只留在页面的内存里，只发往你填写的服务地址。不写入浏览器存储，不出现在页面显示和复制出来的结果里，刷新页面就没了。检查 1 和检查 4b 各调用一次模型，费用很小。

如果检查 1 提示 `NETWORK_INTERRUPTED`，按 F12 打开开发者工具看 Console。有 CORS 报错的话，说明模型服务不允许浏览器直接调用，这正是这项检查要发现的问题，请把那一行报错一起带回来。

不开浏览器也能跑的部分：

```
corepack pnpm phase0:verify
```

它把检查用的代码打成浏览器包，放到一个去掉了 `Buffer`、`process`、`require` 的环境里运行，并让计时器像浏览器那样返回数字。它能确认浏览器包不依赖 Node 模块（打包结果里没有任何外部依赖）、引擎在只有 Web 标准接口时能走完整条路。它**不能**代替上面的真实浏览器检查。

## 文件

| 文件 | 做什么 |
| --- | --- |
| `index.html`、`main.ts` | 页面和按钮 |
| `checks.ts` | 四项检查本身。不碰 DOM，页面和自检脚本共用 |
| `engine.ts` | 把一张画布走完"编译 → 运行 → 取证据 → 判分"。照 `apps/server/src/canvas/service.ts` 写，去掉了存储和会话 |
| `public/webpage-library/` | 这个页面自己的网页快照。**是占位内容**，不是真实网页。正式快照放 `apps/web/public/webpage-library/`，还没有生成 |
| `../../../vite.phase0.config.ts` | 这个页面的构建配置：只多了检查 4a 用的本机慢速流 |
| `../../../scripts/phase0-snapshots.ts` | 生成占位快照 |
| `../../../scripts/phase0-verify.ts` | 上面说的自检 |

## 和正式引擎的关系

阶段 0 时，引擎源码里还有浏览器跑不了的地方，这个页面靠构建配置在打包时换成替身。阶段 1 把这些地方都改掉了，替身目录 `shims/` 和打包时的替换已经删除：

| 阶段 0 的替身 | 阶段 1 的正式做法 |
| --- | --- |
| `node:crypto` 的 `createHash`、`randomUUID` | 引擎改用 `packages/contracts/src/sha256.ts` 和 `crypto.randomUUID()` |
| `Buffer` | 引擎改用 `packages/contracts/src/platform.ts` 的 `utf8Bytes`、`utf8ByteLength` |
| 计时器的 `.unref()` | 引擎改用 `unrefTimer`，有这个方法才调用 |
| fetch 传输层 | `packages/integrations/src/fetch-transport.ts` |
| 读网页库快照 | `packages/integrations/src/webpage-library.ts`；`createHost` 的第四个参数接入网页正文的来源 |

阶段 0 留下的三个问题已经定了：

- 快照文件的格式：`WebpageSnapshotSchema`，在 `packages/integrations/src/webpage-library.ts`。
- 网页库怎么接进适配器：作为参数传给 `createHost`，不再用模块级变量。`checks.ts` 里的 `configureWebpageLibrary` 只是这个页面自己记住用哪个库。
- 没有快照的网址：返回 `WEBPAGE_HTTP_ERROR`，属于"可恢复"，运行不中断。
