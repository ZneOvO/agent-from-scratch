# n03 第五关模型入口局部样式返修

基线 `8d3d13d3694b132ec75755be6e7d3db1ae8f9d10`；分支 `codex/canvas-teaching-n03-l5-entry`。唯一产品修改是 `apps/web/src/editor/session/session.css` 中新增 `.session-model-connections > button` 规则，提交 SHA 由最终交付消息给出。

## 修复

全局 `style.css` 的 `nav button` 使用 width:100%、display:grid、grid-template-columns:28px 1fr，并带侧边导航的 margin/padding。Session 内核只将 nav 设为 flex，没有覆盖按钮；纯文本标签落进 28px 列，call/review 被挤成竖排。

局部规则覆盖 display/grid、flex、width/min-width/max-width、margin/padding，恢复普通边框，允许标签正常断行，并用 overflow-wrap:anywhere 防止长 ID 横向溢出。按钮组沿用现有 flex-wrap。未修改导航结构、React 行为、连接、课程、预算、评分、教程或媒体；现有 hover、focus-visible、disabled 样式继续生效。入口原本允许查看只读模型详情，本次未增减 disabled 行为。

## 实际 renderer 验证

使用产品 Vite build、原 L4 双模型通过版 fixture 和真实 L5 页面，通过“全屏工作区”→“内核编辑”操作。1440×900、1366×768、1008×661 均为 **headless Chromium 模拟 viewport，不是原生窗口/DPI 验收**。

| 模拟尺寸 | call / review | 160 字符 ID | 点击与返回 |
| --- | --- | --- | --- |
| 1440×900 | 同排单行，宽 110.38 / 131.33，高 38.39 | 单行，横向溢出 0 | 正确组件 / bindingId，底部返回可达 |
| 1366×768 | 同排单行，宽 110.38 / 131.33，高 38.39 | 单行，横向溢出 0 | 同上 |
| 1008×661 | 同排单行，底边 597.42，完整同屏 | 两行，高 60.78，横向溢出 0 | 同上，长身份完整换行 |

共 6 组真实入口检查通过：每尺寸的 call/review 以及长 ID。逐一点击后标题与组件身份匹配；call bindingId=model，review/重命名后的长 ID bindingId=review-model。各尺寸 hover 背景变化和 Tab 到 review 的可见焦点均通过。15 张截图及完整 DOM 几何记录在 `D:/CodexTaskData/canvas-teaching-content-refinement/n03-l5-entry/renderer-03/`。

长 ID 是独立 fixture 阶段：在重新载入产品前，把隔离草稿内已有 review 节点及其引用重命名为 160 字符稳定 ID，再由产品正常读取。未修改截图 DOM、注入替代样式或绕过详情入口。测试包含 call/review 与有连字符的长 ID；CSS anywhere 规则也适用于没有分隔符的入口标签。

## 命令与证据

固定工具链 Node 24.19.0 / pnpm 11.19.0。精确命令、源文件 raw/LF SHA-256 与每个外部证据 hash 在同名 work-products 的 `evidence-index.json`。

- `pnpm install --frozen-lockfile`：exit 0。
- `pnpm exec vite build`：exit 0，保留既有 >500 kB chunk 提示。
- 两份 renderer harness 的 ESLint：exit 0。
- `node docs/work-products/canvas-teaching-content-refinement/n03-l5-entry/renderer-journey.mjs`：exit 0，6 组通过；pageErrors=[]，external=[]。
- `git diff --check`：exit 0。

本次仅布局，不写镜像 CSS 单测、不跑全量 check/typecheck/native，不重录媒体。早期 renderer-01 把 React 两个同一行 text rect 误认为两行；renderer-02 使用旧 IndexedDB 名而等待，主动结束后改为产品实际 v2 名。两次早期记录保留，最终验收仅 renderer-03；生产 CSS 在首轮修复后未再变化。

fixture 复用 n05 的隔离 server，拷贝到本树并改独立数据目录和 3197。服务预置课程材料通过原 fixture transport 产生 model=29/tool=16 的测试调用；进入 renderer 后 model=0/tool=0。真实模型/网页调用全程 0，未读取个人凭据或个人 profile。浏览器网络限 loopback，无用户桌面键鼠/抢焦点。原生尺寸、DPI 与桌面宿主最终门禁仍由 g01 验证。

最终服务 PID 31556 已停止，核对 PID 不存在且 3197 无监听，见 service-release.json。3196/5187/3210 未使用。n05 同步此候选后沿用 `[data-configure-model="call"]` / `[data-configure-model="review"]` 和“返回内核”入口重录 L5 配置片即可。
