# n06 覆盖索引

完整五轮基线 `12dfa5a`，最终实现 `0472eeb`（受影响定向验证矩阵见handoff）。B=实际页面操作＋正式HTTP；H=已有真实HTTP/协议/持久化用例；U=公开课程/契约单元。B仅使用明确test-origin external wire，不能充当real模型验收。

| 需求 | 本节点页面/整合证据 | 边界及g01剩余 |
|---|---|---|
| R01 | B main：实际第四关奖励、真实source ID/配置、空A/B；U frontend首例 | real模型不重复跑前四关 |
| R02 | B main：R1–R5、每轮半成品reload不变、只读reference、逐端口键盘操作、实际调用 | 真实模型完成五轮仍g01 |
| R03 | B main/fault：新建/改名/A运行看B/删除确认；完整旧成绩hash保留 | 同时删除/启动边界H n03 |
| R04 | B main真实模型-工具完整组与详情 | 多工具半批停止、重复ack主要H n02/n03；g01页面补 |
| R05 | B fault：真实persistBundle Quota拒绝、0新增调用重写、手动续跑 | IDB abort/CAS/ack丢失H n03 |
| R06 | B main：A/B R4实际dispatch后preset，历史实际请求；H controller补充反例 | 多条/终态精确竞态H n02/n03，g01补 |
| R07 | B main：普通终态后新Run、R5链接续与单侧重跑 | 3+3/2000/链3边界H contracts/n02/n03，非本次B |
| R08 | B fault：跨会话、旧关、双标签锁与stop期间禁启动 | 两标签同时抢启动/领取取消H n03，g01补 |
| R09 | B fault：同runId generation2恢复、队列暂停、无重复；H frontend独立心跳/迟到旧代次 | 长期失联/重连领取取消交错H n02/n03，g01真实窗口 |
| R10 | B fault：同签名根和新签名根重启；B main删除保留完整成绩 | H n02/n03篡改、恢复分块；U/H frontend clearTrace保留content |
| R11 | B main：纯JSON/无效JSON真实not_passed、A/B独立卷/打印、自由语义说明 | U n04公开题/选项/URL/同会话前序；real质量g01 |
| R12 | B main：0交付调用、passed→A失败/B原Run→A修复、配置变化双侧拒绝、旧成绩不覆盖 | 正式实模型来源g01 |
| R13 | B main记录每屏障等待、53–75MB响应phase；静态现场体积分解 | 2/6/8/length/token/真实页面字符容量g01；不将存储字节当模型窗口 |
| R14 | B main：实际dispatch后teachingPreset，R5键盘手动排队 | 迟到预设/手动改字失败保存H n03；精确人工窗口g01 |
| R15 | B main：真实奖励组件展开；U n04 session test receiver/importSessionToContext | 第六关未生产发布 |
| R16 | B main/fault：三宽截图实际查看、键盘接线/排队/确认、全屏焦点、实际请求sourceMap | 视觉记录见visual-review.md |
| R17 | 108受影响测试，v1/v2与成绩兼容H n03；B旧第四关course回归 | g01最终pnpm check与早期关完整浏览器 |
| R18 | 不宣称已完成 | g01 real-origin五轮/模型/正式双卷/生产release |
