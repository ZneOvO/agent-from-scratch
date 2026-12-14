# 教学资料来源与限制

2026-11-01核对DeepSeek官方公开资料，未登录账号、创建key、充值或发模型请求。

- [官方首次API调用](https://api-docs.deepseek.com/) 给出官方服务地址https://api.deepseek.com和模型名deepseek-flash，并链接官方API key页面。教学采用该入口，不能把“V4.1”展示名拼成API模型ID。
- [官方API key入口](https://platform.deepseek.com/api_keys) 为官方文档链接目标；本次网页读取返回403，未验证登录后的按钮位置/账号页面。不得假造已实测控制台截图；教程可用明确标注的流程示意与外部官方入口，精确界面截图需施工时从公开可验证页面取得。
- [官方错误码](https://api-docs.deepseek.com/quick_start/error_codes/) 区分401认证失败、402余额不足、429请求受限。教程可帮助定位，不承诺免费额度、固定价格或替用户充值。

当前项目正文权威来自最新候选的packages/capabilities/src/teaching.ts、packages/levels/src/canvas-tasks.ts、apps/web/src/workspace/loop-teaching.tsx及packages/levels/src/session-control.ts。旧connectModelTeaching可作概念材料，操作路径须按当前CanvasCredentialPanel/CanvasWorkbench核对，不能照搬旧骨架和旧通关叙述。

API key教学只需看懂流程，不以注册、充值或提供真实key作为阅读完成条件。应用内配置演示用清楚标注的无效占位值/测试环境，不展示个人账号和密钥。真实操作录屏来自最终新界面；机制动态图标明示意，不冒充实际运行结果。

## 播放行为依据

[MDN自动播放指南](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)说明无音轨或静音视频通常不受有声媒体的自动播放阻止规则影响；[video元素文档](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video)提供本地视频、多格式source和poster等能力。采用无声autoPlay/muted/loop/playsInline，并实际检测播放状态与错误。公开文档不等于本应用WebView2已通过；g01必须在随包宿主和离线环境中确认无需额外点击即可播放。

本机已有Playwright ffmpeg-1011/ffmpeg-win64.exe可作为施工媒体制作工具线索；不要求最终用户安装编码器，包内只带成品媒体和运行时所需资源。
