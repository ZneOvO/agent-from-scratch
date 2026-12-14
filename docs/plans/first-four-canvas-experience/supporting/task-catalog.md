# 固定公开验收任务组提案

本版锁定 2/3/2/2 共 9 题，置于原教学分轮之后。下面题面与字段为实现基线；每题在 UI 中可预览，输入自动装载为只读，正确性要求公开。任务预设数据与 schema 不作为隐形系统提示注入，学习者需通过可见输入/系统提示/消息组装接入请求。教学轮仍保留原来的手动输入、历史积累与错误示例，不因有预设验收历史而跳过。

## 第一关：接通模型，2 题

| caseId | 本轮用户消息 | 判定 |
| --- | --- | --- |
| connect-explain | 用两句话向初学者解释什么是 Agent。 | 固定消息实际进入模型；一次完整模型调用；非空回复经连接进入实际输出 |
| connect-steps | 给初学者列出开始学习 Agent 的三个简短步骤。 | 同上，确认第二个不同输入真正进入同一方法 |

第一关仍以接通机制为目标，不额外引入主观文风、精确句数或另一个模型评判。题面的格式请求用于观察不同输入的实际效果，最终判分仍是原有完整非空结果与新增来源机制检查。

## 第二关：组装消息，3 题

统一公开输出结构：纯 JSON 对象，字段 goal 为含目标主题的非空字符串，sessionsPerWeek 与 minutesPerSession 为要求的数值，activities 为恰好 3 个非空字符串。严格读取整段 JSON，不剥代码围栏、不自动修补，不增加模型评分。保持同一图、共享系统提示、模型和配置。

| caseId | 明确标注的预设历史 | 本轮用户消息 | 期望关键值 |
| --- | --- | --- | --- |
| compose-carry | user：我想学习 Python，每次学习 30 分钟。assistant：已记下学习 Python、每次 30 分钟。 | 每周安排 3 次，按要求的统一 JSON 结构给计划。 | goal 含 Python；3；30；3 项活动 |
| compose-override | user：我想学习 Python，每周 3 次，每次 30 分钟。assistant：已记下 Python、每周 3 次、每次 30 分钟。 | 把频率改为每周 4 次，每次 20 分钟，目标保持不变；按统一 JSON 结构给计划。 | Python；4；20；3 项活动 |
| compose-transfer | user：我想学习 SQL，每周 2 次，每次 25 分钟。assistant：已记下 SQL、每周 2 次、每次 25 分钟。 | 调整为每周 5 次，其他条件不变；按统一 JSON 结构给计划。 | SQL；5；25；3 项活动 |

每题还必须证实：预设历史和本轮输入通过可见消息组装进入唯一模型调用，角色/顺序正确。任务数据中的 assistant 是明确预设，不伪称该学习者真实旧回复。第二、三题可击穿写死 Python 3/30 的方法；机制证据可击穿完全忽略历史节点而只硬编码结果的图。

## 第三关：调用工具，2 题

统一只使用已解锁 read_webpage。当前输入分别要求模型调用该工具读取下表 URL；工具用途、schema 与方法在两题间保持一致。

| caseId | URL | 预期 |
| --- | --- | --- |
| tool-introduction | https://docs.python.org/3/tutorial/introduction.html | 唯一模型调用真实提出正确 URL 的请求；唯一工具执行成功，原始关联身份一致；实际输出展示读取结果 |
| tool-floatingpoint | https://docs.python.org/3/tutorial/floatingpoint.html | 同上，目标换为第二个 URL；不能只复用第一次读取结果 |

URL 采用既有安全与规范化规则，保留真实来源/重定向证据；不得因有页面字符串就视为读过网页。不存在页面摘要的额外 LLM 调用要求。

## 第四关：搭出循环，2 题

两题共用同一方法、系统/工具配置与限制。用户消息提供该题 URLs、topic、公开 answers 字段及所问事实，要求实际读全部页面，再输出纯 JSON：{cards:[{topic,title,sourceUrl,notes,answers:{...}}]}。title/notes 非空，sourceUrl 必须对应这次真实工具结果；题目要求的 topic 恰好齐全、不重复，布尔/数字类型严格。字段名由公开任务矩阵驱动，不把下面所有题目答案写入通用系统提示。

| caseId | 页面及 topic | 公开问题与预期事实 |
| --- | --- | --- |
| loop-two-pages | introduction.html → arithmetic；controlflow.html → conditionals（均在 https://docs.python.org/3/tutorial/） | arithmetic：17 // 3 的 floorDivision=5，17 % 3 的 remainder=2；conditionals：multipleElif=true，elseOptional=true |
| loop-three-pages | https://docs.python.org/3/tutorial/floatingpoint.html → floatingpoint；https://docs.python.org/3/library/json.html → json；https://docs.python.org/3/library/venv.html → venv | floatingpoint：exactThreeTenths=false（0.1+0.1+0.1 == 0.3），iscloseThreeTenths=true（math.isclose）；json：nullBecomesNone=true，dumpsReturnsString=true；venv：isolatedByDefault=true，activationRequired=false（直接指定环境内解释器） |

要求真实执行过用户搭建的循环回边、判断工具请求、将 assistant/tool 消息按 tool_call_id 回传到后续模型，并从无工具请求分支把最终 JSON 接到实际输出。可以一次提出多条请求（仍遵守每次响应至多 2 条），不限制唯一图或固定迭代次数；静态展开两/三个 LLM 的链即使结果正确也不满足循环机制。模型总数受已选 2–6 上限限制，默认 4；工具至多 4。

以上事实依据 [Python 浮点教程](https://docs.python.org/3/tutorial/floatingpoint.html)、[json 文档](https://docs.python.org/3/library/json.html)、[venv 文档](https://docs.python.org/3/library/venv.html)，以及现有关卡已使用的 arithmetic/conditionals 要求。执行期通过真实工具采集正文并核对来源；不以规划浏览器页面作为学生 Run 的证据。

## 容量与泛用性

fixture 覆盖完整三页结果和相应多轮消息。g01 在付费模型运行前以实际 read_webpage 实现读取 5 个唯一官方页面（上述全部页面），记录提取后的正文字符数、请求体大小、上下文累计与证据大小；这 5 次计入全任务 24 次网页预算。规划未执行这种运行时容量预检。

遵守既有请求体 512 KiB、第四关上下文 197632 code points、单页下载/解码 2 MiB、输出 2048 tokens 等适用边界；完整正文不得静默裁剪。若真实页面超限使题组不可达，记录具体数值和原因，停在验收缺口，由计划修订决定等价较短输入或显式容量变更，不能临时放宽判分或宣称通过。

最后一次通过版仅在同方法全部题通过时更新；失败题重试不消耗其他题成绩，修改方法后从该方法自己的记录计算进度。仅布局改变或切换以上预设输入不重置方法。
