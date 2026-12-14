# n05 — 完整操作演示与离线素材

已交付8段真实产品renderer操作成片，原6片逐项重录并原字节保留，新增双LLM独立选择/复用与第五关各模型表单。五关均有实录，22稳定主题均保留过程图解或演示，26入场+57详细页=83页。

- 注册：`scripts/tutorials/recordings.json`，8 verified；视频/poster均在 `apps/web/public/tutorials/video/v2/`。
- 精确媒体事实：`media-audit.json`（逐片真实source、raw/encoded、相机、phases、codec、bytes/hash、poster与回退对应、旧6片和dist字节清单）。
- 播放证据：`playback-evidence.json`，自然整循环及生命周期，hash对应最终成片。
- 页面映射：`page-media-map.json`，全部83页最终文案/图目的/媒体ID；22主题覆盖同时见外部 `pages-final/layout.json`。
- 稳定大证据：`evidence-index.json`；raw逐帧JPEG索引由其中的各raw-frame-index.json继续引用。
- 审阅、失败与检查：`review.md`、`checks.md`；旧checkpoint移至`checkpoint-history.md`，不是交付状态。
- 最终交接：`docs/handoffs/canvas-teaching-content-refinement/n05/handoff.md`。

主要复现脚本：`renderer-server.ts`（真实registry/desktopBackend，模拟host文件store）、`record.mjs`（实际UI动作及DOM相机）、`focus-frames.py`、`extract-review.py`、`verify-playback.mjs`、`preview-final-candidates.mjs`、`verify-pages.mjs`、`finalize-media.mjs`、`audit-media.mjs`。

服务需先获得端口租约：3196冻结dist fixture录制，5187教材Vite；串行使用。先复制媒体再启动Vite，避免Windows文件watch竞争。录制的sourceCommit常量与fixture-baseline必须匹配，录前重新构建对应实际产品源码。旧片真实来源不会随文档/教材引用提交而改写。录制source guard特意排除catalog（工作中的媒体引用/取景harness）；实际画布/连接/内核产品源码必须与其冻结commit一致，录制从关闭教材后的真实工作台开始。

工具链：bundled Node `C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe`；Python同dependencies/python/python.exe；ffmpeg为本机Playwright随包ffmpeg-1011。录制/编码工具仅开发时使用，用户播放只需已打包本地WebM，无运行时下载或编码器要求。

所有profile/课程/保存项均是隔离测试数据，无效示例key。真实模型/网页工具0；不读取个人凭据、不登录账号、不操作用户桌面。浏览器自动播放/hostVisible验证不是原生最小化/DPI证据。
