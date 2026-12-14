# 蓝白组件图 UI 本地交付

前三关已统一为组件图与渐进模块 Tab：首关绑定后进入输入，第二关手动保存真实历史后推进，第三关确认声明后查看同次请求与网页结果。白功能页支持并排/全屏，日志可收起；真实事件驱动运行图标，通过并保存后显示奖励与手动下一关，末关保持“三关完成！”。

本地集成通过：`pnpm check`（363测试）及指定四套浏览器（22通过、1既有OPFS跳过）。[验证与R1–R13索引](verification.md)记录准确范围，[八态实图/参考对照](visual-comparison.md)展示最终外观。未验证真实付费供应商或系统文件授权，不改变旧发布声明。

产品候选 `349be680811d643850fe8e156e4da0be5fc3d037`；被测验证提交 `e951e8fa8482499b0dc98904ff4c340ee2d52312`。本地 master 已合入 `3767e87746c5b2c2d35f9094f49e25c735232a58`，其后仅补执行记录，不改产品源码。原仓库依赖和 dist 已就绪，构建文件哈希与本次门禁完全一致，原目录独立端口启动检查通过且已停止。最终关系见 [Manager 集成记录](../../../execution/blue-white-progressive-ui/integration-review.md)。

## 本地启动

当前原工作目录已安装并构建完成，可直接在其中运行 `pnpm start`（默认3000端口）；下方是从干净目录重建并使用独立端口的完整步骤。

Node 24.19.0、pnpm 11.19.0，在仓库目录运行：

```powershell
pnpm install --frozen-lockfile
pnpm check
$env:PORT='3291'
pnpm start
```

打开 `http://127.0.0.1:3291`；端口需空闲，可改其他本地端口。Ctrl+C停止。更换端口会使用另一份浏览器存储；密钥需主动绑定且不会随草稿保存。本次检查已停止3291服务，未改动原3000服务。

构建产物：`dist/web/index.html`、`index-Cr7FZoUk.js`（446716字节）、`index-CfS4S93G.css`（18731字节）、`dist/server/index.js`。[SHA-256](build-hashes.json)与[生产冒烟](production-smoke.json)可核对；构建目录不纳入Git。本次以空闲3291启动生产dist，health、页面、JS/CSS均200，页面异常0、key/模型调用0。

原发布的本地运行/恢复、供应商及原生文件操作验收记录继续以 README 和 `docs/release/0.1.0` 为准。本次只交付本地UI升级，无公网部署或远端推送。
