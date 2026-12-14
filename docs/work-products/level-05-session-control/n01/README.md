# n01 capacity evidence

采集时间、传输与每页摘要以 measurement.json 为准；两页完整 WebpageResult 在 introduction.json / controlflow.json。采集使用现有 createPublicTransport → extractWebpage，原公网地址、解压、下载、重定向策略全部保留；只请求计划指定两页，模型调用为零。

capacity.json 与 capacity-replay.json 是同一完整正文上的离线五轮样本。R1 空会话，R2 读取和笔记，R3 速查，R4 再读、练习和补充，R5 再读、练习和补充，再排队整理。正常每个主题3次完整网页读取；stress每个读取Run用满4工具、3条补充及3后续任务。system/user用满2000code points，工具响应assistant预留1024、普通assistant预留16384，UTF8按四字节Unicode字符测量。预留不是4096tokens→字符保证。

| 正常样本 | wire code points峰值 | 模型HTTP bytes | API+64KiB配置 bytes | IDB历史 bytes | 证据材料 bytes | 归档 bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A算术 | 170546 | 523306 | 588393 | 580396 | 2579757 | 3225689 |
| B条件分支 | 232079 | 585079 | 650166 | 642169 | 2993116 | 3700821 |

正常峰值232079×1.25向上取1024，得到候选上下文290816（余量58737）。原512KiB全局API不足，n02新会话路由采用独立16MiB body上限；归档总量上限64MiB，超单请求采用1MiB chunks。四字节UTF8最大公开上下文约1.2MiB，加64KiB配置仍明显小于新API上限。采样与DTO大小在发送前明确检查，不裁剪有效历史。

stress A/B分别376533/622665code points，超过候选容量，应明确在dispatch前拒绝；完整压力归档7246801/9883988bytes仍在归档上限内。详细事件/详情材料估算正常约18.5/21.2MiB、压力约44.5/61.3MiB，不能使用5MiB可裁剪轨迹承载有效历史或可信来源。报告估计同一请求的多个显示副本，因此不是实际EventJournal环形buffer或IndexedDB物理使用量。

inputTokens始终unknown；输出为synthetic allowance，未调用模型或证明真实输出完整性。g01须记录每个实际调用inputTokens、模型官方窗口和输出预留，完整五轮实际峰值、API请求/归档上传、IndexedDB物理体积和事件/详情体积，按实际峰值加公开25%余量校准。不能把RunReport累计inputTokens当上下文峰值。

复现：node node_modules/tsx/dist/cli.mjs scripts/measure-level05-context.ts --replay。真实重采只用无--replay入口；该入口只请求指定教程，不读取凭据。
