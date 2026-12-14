# n01 验证报告

核验实现提交：`0a7d80a32b0e31db30f0714f165490ad4df6a670`。该提交后的变化只有本报告、交接和证据文件。

环境：Windows NT 10.0.26200.0 x64，Node 24.19.0，pnpm 11.19.0，Playwright 1.63.0 headless Chromium。所有 browser context 独立、无个人资料、无前台鼠标键盘。实际 viewport 1440×900 / 1366×768 CSS px，DPR=1；没有原生 Windows DPI 结论。

| 检查 | 实际退出码 / 结果 | 证据 |
| --- | --- | --- |
| 冻结 offline 安装 | 0，lockfile 无变化、无新增依赖 | install.log |
| pnpm typecheck | 0 | typecheck.log |
| 受影响 ESLint | 0 | lint.log（成功无输出） |
| node scripts/check-boundaries.mjs | 0 | boundaries.log |
| pnpm exec vitest run apps/web/src/editor/sharedcanvas | 0，3文件/10测试 | component-tests.log |
| pnpm exec vite build | 0，625模块，真实生产renderer | build.log |
| visual-check.mjs | 0 | visual-check.log、visual-verification.json |
| visual-workbench.mjs | 0 | l4-check.log、l4-verification.json |

V01节点自验通过：11类组件形态与功能色分明；状态有形状/文字而非仅颜色；标题16 CSS px、辅助12 CSS px；80%编辑视图标题12.8屏幕px。50端口实际命中矩形约24×24屏幕px，同节点相邻命中不重叠，归一化锚点在90%→80%缩放保持一致。低于80%明确概览并禁用接线，有可操作的返回编辑按钮。原measured缓存和React节点身份保持，周期父渲染后节点和焦点一致；真实工作台显示名编辑自动保存后输入焦点保持。

1440×900主工作台画布底部835.8125、输出底部890；1366×768画布底部709.8125、输出底部762。两种尺寸document.scrollWidth分别1440/1366，无横向溢出。L4在附加教学完成按钮存在时也无溢出（输出底部890/762），全图概览经过所有11节点落在画布范围内的断言，编辑视图保留可读标题及平移能力。

L1截图来自实际工作台UI添加/键盘接线/运行，执行的是本地服务 + 确定性测试网关；输出为该次Run真实保存的fixture结果。详情打开和显示名保存不增加模型/工具计数。L4前置进度由测试服务真实compile/start/evaluate生成；浏览器仅播种当前作者测试图，不直接写passed，也不把图库fixture伪装为课程运行。

L4事实是11节点/24边（13数据、11控制），不是计划11/20参考路由门禁。n02仍负责11/20和30/60图的路由及交互验证；n01未扩大线路算法范围。n03/n04继续详情/课程整合；g01继续原生与最终完整check/ZIP。

真实外部调用0模型/0网页。当前L1服务最终累计2次替身模型（其中最后自验增量1）、0工具；L4独立seed为17模型/6工具替身，读取画布/详情阶段增量0/0。旧调用预算与旧证据完全未使用。

验证中已解决的问题：初版类型声明不满足XYFlow Record约束、fixture诊断缺字段、compact默认值改变后的旧断言、测试脚本等待首帧/resize稳定以及概览隐藏按钮的定位方式。最终日志均退出0；早期中间截图已重新生成，不作为交付证据。

屏幕像素截图、JSON与日志的SHA256和实现提交关联在 `verification-results.json`。独立L1服务profile位于本目录`fixture-service`（不提交）；独立L4服务profile为本次新建临时目录`canvas-visual-n01-fcedMO`（不提交）。两类fixture资料均未混入产品或ZIP。
