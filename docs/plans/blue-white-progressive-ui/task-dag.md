# 执行 DAG（生成视图）

由 [plan-manifest.json](plan-manifest.json) 的 nodes 生成，仅供阅读；调整依赖时修改入口并重新生成本文件。本视图不承载批准或执行配置。

```mermaid
flowchart LR
  n01["n01 · 蓝白主题与侧栏外壳"]
  n02["n02 · 组件图、模块功能页与渐进 Tab"]
  n03["n03 · 图形运行状态与通关反馈"]
  g01["g01 · 完整集成验证与本地交付"]
  n01 --> n02
  n02 --> n03
  n03 --> g01
```

| 节点卡 | 直接依赖 |
| --- | --- |
| [n01](nodes/n01.md) | 无 |
| [n02](nodes/n02.md) | n01 |
| [n03](nodes/n03.md) | n02 |
| [g01](nodes/g01.md) | n03 |
