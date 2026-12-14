# n04-final-tests handoff

基线：`86811c75bafaeb4b44ea59a71e6f6959997d6b48`。分支：`codex/canvas-teaching-n04-final-tests`。最终提交 SHA 与 clean 状态由交付消息提供。

只改两份授权测试及本修复证据。host-visibility 通过真实逐页入场、显式开始和“更多教学”主题/页按钮选择当前视频 `l1-connection-fields`、动态页 `l2-roles-wires`，移除首屏媒体类型假设；原 host 顺序/隐藏阅读/同元素时间焦点/暂停/减少动态/帧恢复/无 bridge 断言保留。platform-initialization 按当前 connect-model 的 intro 数量逐页核对 ID 后开始；其后台 L5 recovery/cleanup/flush/save barrier/权限和 session 初始化断言未改。未写完成标记、未替换生产 catalog、未放宽行为检查。

修复前同两文件：exit 1，4 failed / 2 passed；修复后：exit 0，2 files / 6 tests passed。类型检查、两文件 ESLint、diff check 均 exit 0。实际命令、反例与限制见 `docs/work-products/canvas-teaching-content-refinement/n04-final-tests/README.md`；`evidence-index.json` 包含基线/当前源码及所有日志大小和 SHA256，外部目录为 `D:/CodexTaskData/canvas-teaching-content-refinement/n04-final-tests/`。

生产、教学/媒体、Gate、课程、连接及计划包未改；因此无需重录或重包。未跑全量 check，不启动服务/占端口、不操作原生窗口，不读取个人凭据、不做真实模型/网页请求。g01 同步此测试提交后负责最终完整 pnpm check。本 Owner 提交并核 clean 后停止写树。
