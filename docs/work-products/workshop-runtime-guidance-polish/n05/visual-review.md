# 最终成片完整审阅

全部 8 片均在真实 TutorialPlayer 从自然开播到首个完整循环，不 seek 或提前终止；timeupdate 的 wall/time 序列见 playback-evidence.json。另逐张查看最终编码文件每秒联系表覆盖全时轴，并查看起点、关键动作、结果的全尺寸图。静帧审阅用于看清字段，完整自然播放用于确认连续时序；两者共同构成本轮浏览器审阅，不冒称原生 WebView2 验收。

| 片 | 最终版本 | 编码尺寸 / 时长 | 完整时轴图 | 起点 / 关键动作 / 结果 |
|---|---|---|---|---|
| l1-connection | record-v5 | 960×680 / 36.84s | D:/CodexTaskData/workshop-runtime-guidance-polish/n05/record-v5/l1-connection/encoded-review-final/contact-*.png（4 张） | start.png / filled.png / result.png |
| l1-connection-independent | record-v5 | 960×680 / 47.16s | D:/CodexTaskData/workshop-runtime-guidance-polish/n05/record-v5/l1-connection-independent/encoded-review-final/contact-*.png（4 张） | start.png / b-beta.png / result.png |
| l1-connect | record-v6 | 1120×520 / 17.24s | D:/CodexTaskData/workshop-runtime-guidance-polish/n05/record-v6/l1-connect/encoded-review-final/contact-*.png（2 张） | start.png / connected.png / result.png |
| l2-history | record-v5 | 960×680 / 19.88s | D:/CodexTaskData/workshop-runtime-guidance-polish/n05/record-v5/l2-history/encoded-review-final/contact-*.png（2 张） | start.png / real-history.png / result.png |
| l3-results | record-v8 | 1120×520 / 31.24s | D:/CodexTaskData/workshop-runtime-guidance-polish/n05/record-v8/l3-results/encoded-review-final/contact-*.png（3 张） | start.png / request-url.png / result.png |
| l4-layers | record-v6 | 1120×520 / 12.2s | D:/CodexTaskData/workshop-runtime-guidance-polish/n05/record-v6/l4-layers/encoded-review-final/contact-*.png（2 张） | start.png / control.png / result.png |
| l5-sessions | record-v6 | 1120×520 / 37.16s | D:/CodexTaskData/workshop-runtime-guidance-polish/n05/record-v6/l5-sessions/encoded-review-final/contact-*.png（4 张） | start.png / prepared-b.png / result.png |
| l5-model-connection | record-v6 | 960×680 / 38.8s | D:/CodexTaskData/workshop-runtime-guidance-polish/n05/record-v6/l5-model-connection/encoded-review-final/contact-*.png（4 张） | start.png / call-bound.png / result.png |

L1 配置片完整保留四字段、记住连接、保存失败仅重试保存、绑定失败再授权；独立实例片显示 A/B 保存项各自变化与重开。L2 显示新 dialog、真实两条 user/assistant、追加后输入清空。L3 最终 v8 的来源 URL/标题及关闭按钮完整，输出保留同一工具 ID。L4 只切观察层，未改接线。L5 A/B 第一轮只准备不运行；call/review 配置真实保存授权并返回同一内核，没有模型调用。

静态 L5 图解中的“本轮未执行”和数据来源数量来自只读夹具，不是伪造的业务运行证据。L5 缺精确路径证据的批准 fallback 保持：不为录像补亮线。

短窗中完整视频需要滚动正文区才能看上下部分；24 个最终实例检查实际点击下部继续/暂停按钮，标题、tabs、页标题和 footer 保持固定。见 fit-final-v3/fit.json；L3 新 poster 补测 fit-l3-final-v4。83 页联系表 page-review-final 复用已通过页面截图，只替换最终 4 页 PNG 与 8 片最终编码片的页面截图；用于逐页用途和映射审阅，不代替原尺寸判断。
