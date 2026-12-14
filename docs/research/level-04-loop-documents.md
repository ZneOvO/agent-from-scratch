# 第四关循环任务的两页官方资料核查

查询日期：2026-09-09。检查范围限于普通 HTTP GET、HTML 标题和正文文本；未运行 Readability，未调用模型，未使用凭据或安装依赖。

设计状态更新（2026-09-24）：用户已确认两页 Python 官方教程、算术运算与条件分支、带来源的简短笔记这一任务方向，见 [第四关设计](../levels/04-build-loop.md)。下文具体题干和例子仍为候选，未作为完整任务与评分标准确认；原核查日期和验证范围不变。

## 页面与知识点

本机使用普通 HTTP GET 请求下列 Python 官方教程页面。两页均返回 `200`、`Content-Type: text/html`，HTML 均包含 `role="main"`，且正文与代码示例直接存在于返回的 HTML 中，无需执行页面 JavaScript 才能取得本次核查的小节文本。[P1][P2]

| 页面 | 本次 HTML 标题（实体解码后） | HTML 长度 | 适合初学者的小节及知识点 |
| --- | --- | --- | --- |
| [An Informal Introduction to Python][P1] | `3. An Informal Introduction to Python — Python 3.14.7 documentation` | 71,833 字符 | [Numbers][P1N]：`/` 为除法；`//` 为向下取整除法；`%` 取余。官方示例包含 `17 // 3` 得到 `5`、`17 % 3` 得到 `2`。 |
| [More Control Flow Tools][P2] | `4. More Control Flow Tools — Python 3.14.7 documentation` | 139,861 字符 | [if Statements][P2I]：`if`、`elif`、`else` 条件分支；可以有零个或多个 `elif`，`else` 可省略。 |

HTML 长度是字符数，不能当作下载字节数、正文长度或 token 数。版本标题是查询时快照；任务设计不宜固定断言 `Python 3.14.7`。两个具名小节及其锚点本次均存在，但未验证未来版本长期不变。[P1N][P2I]

## 具体题干候选，待讨论

> 请读取给出的两页 Python 官方教程，为初学者整理一张简短笔记：第一部分解释 `/`、`//`、`%` 的区别并给出一个算术例子；第二部分解释 `if`、`elif`、`else` 的作用并给出一个条件判断例子。每部分标出对应来源链接。

这个候选同时使用两页中范围明确的基础知识，适合展示“取得一页工具结果 → 将结果回传 → 继续读取另一页 → 综合作答并结束”的过程。该过程是教学设计建议；本次没有验证模型会自然采用这个调用顺序，也没有确认最终通关标准。任务正文应提供两页完整 URL，避免把寻找资料额外引入本关。

如果后续希望最终回答更短，可把例子改为解释指定的 `17 // 3` 与 `17 % 3`，并说明一个 `if/elif/else` 的用途。上述候选不要求学习者先具备 Python 编程能力，也未建议将精确措辞或固定代码答案作为评分条件。

## 未核实与实施前待验证项

- 尚未运行 Readability；未验证标题提取、导航剔除、代码示例和正文完整性。检查所用的 HTML 去标签只为人工确认文本存在，不是生产提取实现。
- 尚未测量提取后的两页正文总长度。第二页的 HTML 比第一页长，是否适合整页回传以及上下文与输出预算，需要结合真实提取结果再确定。
- 本次本机访问成功，不能据此保证生产后端或其他网络环境的连通性与稳定性。
- 未验证模型工具调用、工具结果回传、再次调用、最终摘要质量或停止行为；没有产生任何模型运行验收结论。

## 官方来源

- [P1：Python Tutorial — An Informal Introduction to Python][P1]：页面标题、HTTP/HTML 检查。
- [P1N：Numbers][P1N]：算术运算说明及示例。
- [P2：Python Tutorial — More Control Flow Tools][P2]：页面标题、HTTP/HTML 检查。
- [P2I：if Statements][P2I]：条件分支语法说明及示例。

[P1]: https://docs.python.org/3/tutorial/introduction.html
[P1N]: https://docs.python.org/3/tutorial/introduction.html#numbers
[P2]: https://docs.python.org/3/tutorial/controlflow.html
[P2I]: https://docs.python.org/3/tutorial/controlflow.html#if-statements
