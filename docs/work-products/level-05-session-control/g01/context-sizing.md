# 最终真实容量验收

2026-10-10：真实 A/B 正式双卷 passed，累计 25/72 permits。其中 21 个签名课程模型请求、1 次独立探针、1 unknown、2 HTTP 前 rejected；旧占额不退。两侧最终练习/自测均为完整 JSON，前序全文原样在 final 请求；A/B 分别有 2/4 条完整已保存工具消息实际进入 final。原准备失败、原格式失败和修复历史完整保留，未裁剪来源。

逐请求 inputTokens 峰值 **48,760**，outputTokens 峰值 **1,928**；完整生产 serializer 重构 body 峰值 **191,294 bytes / 180,036 code points**。每条请求明细如下，不能将 Run 累计 tokens 当上下文峰值。正式两侧输出以 stop/complete 结束，工具请求以 tool_calls 续轮；reasoning_tokens 未由生产协议保留，记 unknown，不能用请求 off 推断实际为零。

[CommandCode 精确模型页](https://commandcode.ai/models/deepseek-v4-1-flash)与[官方模型目录](https://commandcode.ai/docs/reference/cli/models)于2026-10-10核对：deepseek/deepseek-v4.1-flash 的 context 为 1M tokens。该路由 max-output 未得到明确值，记 unknown；不套用上游384K。实际课程固定输出4096、reasoning_effort off，已通过工具续调与完整JSON功能验收。

集中课程 maxContextCodePoints 仍为290816，来自 n01 正常合成232079+25%样本向上取整。实测完整body峰值低于该值，未调参数；字符余量不是 token 保证。保留每Run6、可选2–8、来源/题量/接续限制。

| 口径 | 实际值 |
|---|---:|
| arithmetic 完整会话归档（SessionStore.read全部行重组） | 18940664 B |
| conditionals 完整会话归档（SessionStore.read全部行重组） | 22906748 B |
| 全浏览器 storageState，含旧失败/旧交付 | 235797668 B |
| 实际持久化正式 response JSON | 82977262 B |
| 正式 completion JSON | 41705458 B |
| navigator.storage.estimate IndexedDB物理估算 | 23945216 B |

单会话归档上限64MiB、chunk上限1MiB、会话请求body上限16MiB；实际A/B大于直接恢复阈值，采用原完整分块契约。逻辑JSON、浏览器压缩/物理存储估算、请求体与响应体是不同口径。原正式HTTP响应调试缓存被驱逐，线上传输byte数 **unknown**；82,977,262B是UI实际保存后重新序列化的decoded response大小，不能冒充HTTP网络计数。确定性场景响应53–75MB/持久化19–34s仍见原browser/capacity.json。

| Run / Call | input tokens | output tokens | body bytes | body CP | finish |
|---|---:|---:|---:|---:|---|
| run-90f91e8b-e443-499a-ab2e-4937de705067 / 12c54587-cac7-46ac-b77e-1d5ac21f9b2a | 18985 | 1107 | 68596 | 60158 | stop |
| run-e0623ad4-fe5d-4fa0-8e0e-e74812c867ac / e03af6d6-0f0b-4f07-a677-7ccd63659811 | 14359 | 1212 | 50938 | 46339 | stop |
| run-e2b32acb-7e4c-48d3-b48e-600dd4d5923b / 067be2c0-166d-4a48-8137-9f36fb8fae72 | 317 | 65 | 606 | 510 | tool_calls |
| run-5cb9cba0-9603-4bfa-b55e-67bc9beacfac / 82bd8eed-c5ad-4bcb-8437-094693c9352d | 6516 | 1148 | 22684 | 20886 | stop |
| run-fd57d428-4859-4d3c-874f-7503cc50bd3f / fabdb988-c317-432d-a32b-c5f797d3ae77 | 8007 | 66 | 27120 | 23951 | tool_calls |
| run-e0623ad4-fe5d-4fa0-8e0e-e74812c867ac / 5c149a0e-24a0-41a7-bf3c-f4de86f80931 | 13128 | 1196 | 46199 | 42459 | stop |
| run-e2b32acb-7e4c-48d3-b48e-600dd4d5923b / 0da7708c-0bc1-4d5f-854c-095a6e93d291 | 5096 | 1399 | 18361 | 18204 | stop |
| run-50398047-0230-4dce-974e-8eae7953bf20 / b45c5667-d595-4dde-8fc7-9bbbd79a295e | 20528 | 942 | 74519 | 64757 | stop |
| run-512f3c28-05ff-4449-b8be-cbccda8bd412 / f60ca422-9852-4fa6-9d01-c530a3b5fd74 | 17475 | 1053 | 62748 | 55533 | stop |
| run-3b9f4987-e67e-416b-9ecc-bf4e0a141299 / 4c1d63f9-9f7c-4acc-9ca8-2dbb346b8fbc | 15926 | 1218 | 56888 | 50955 | stop |
| run-11bc581c-f2b3-4d09-a4c2-10b703841097 / a8377a79-7f7a-41d7-b223-8b20bea74273 | 34269 | 1189 | 134498 | 128377 | stop |
| run-265f5a9c-0c3a-4cd8-87a9-ceffb17ca314 / f603d5ae-93e4-4226-998b-8a0eef986a80 | 9857 | 1928 | 38957 | 38716 | stop |
| run-7a31e509-9aeb-4bb6-ac03-374e76fda11e / 70968fe8-9ddd-409f-9952-21eb8c9fbe3a | 23132 | 1184 | 90237 | 85931 | stop |
| run-7a31e509-9aeb-4bb6-ac03-374e76fda11e / 96940751-f6c3-4ab6-b3d3-c068b45c7dee | 13560 | 66 | 51704 | 47641 | tool_calls |
| run-ccb736fa-72fe-4de0-9422-40d8b456c9c4 / b63216ee-a15b-4123-a2a6-20916cf583b5 | 11806 | 1337 | 45775 | 43304 | stop |
| run-11bc581c-f2b3-4d09-a4c2-10b703841097 / 848c9085-b7d3-4a68-b9da-705241531549 | 24742 | 52 | 96216 | 90236 | tool_calls |
| run-5a2461fc-6890-4b2d-81cc-842d1b2034e3 / aada66c3-a3ef-462d-9f06-7847bdaf82be | 35859 | 1066 | 140398 | 132645 | stop |
| run-265f5a9c-0c3a-4cd8-87a9-ceffb17ca314 / 2dccce8b-6826-42f3-9582-0314bfd093ca | 319 | 63 | 611 | 511 | tool_calls |
| run-27ad121b-e57c-4c2c-859d-ee8dc89dec4d / 74870e27-46cb-4feb-b5ab-b1c3c32a83f9 | 37454 | 52 | 146298 | 136973 | tool_calls |
| run-27ad121b-e57c-4c2c-859d-ee8dc89dec4d / 3ecc0373-2a93-45e8-b770-ceca2adf57ed | 46981 | 1273 | 184580 | 175114 | stop |
| run-ccc4c5b0-2b62-42cb-8175-5e7139be4c62 / 134efd65-cfd3-44a4-8db0-35084751c5dd | 48760 | 1150 | 191294 | 180036 | stop |

逐轮/主题存档增长完整数据见context-sizing.json real.historyGrowth，每项链接原gzip；全部来源仍在signed evidence。measure-real-final.mjs可重复生成归档整体量测与汇总，provider-body由同production serializer重构，不声称是抓包。
