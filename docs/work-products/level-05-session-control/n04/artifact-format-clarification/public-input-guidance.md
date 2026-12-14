# 第五轮公开 JSON 结构纠正说明

本说明仅澄清已有公开格式。题量、公开题、来源、长度、严格 JSON、真实历史与前序/最终一致要求均沿用原规则。

## 交给 g01 的两 Run 输入

每个主题仍使用公开生成器 `sessionRoundInput(5, topic)`：A 的 topic 为 `arithmetic`，B 的 topic 为 `conditionals`。新前序 Run 使用 `initial`；正常完成后同会话的新最终 Run 使用 `followUp`。两侧均须在修订后教材的同一实际配置下生成新的第五轮前序练习及最终卷。不得编辑、搬运或重新标记旧模型输出来代替新真实版本。

需要单独解释原歧义时，可把下面这一段作为公开结构指导加入前序输入。它不包含题目、选项或答案：

> 请按原任务重新生成前序练习，输出完整纯 JSON 对象。顶层只允许 formatVersion、kind、topic、knowledgePoints、questions、answers；kind="exercise"。exercise/self-test 只是 kind 的字符串取值，不是字段名。不要增加 exercise 或 self-test 字段。questions 与 answers 是两个直接放在顶层的数组，不能套进其他对象。knowledgePoints 必须是恰6项非空字符串数组，不能用对象。每个 answers 元素自己的 sourceUrls 是1–2项 URL 字符串数组，不能放在顶层。其余题量、公开题、实际可见选项、题号外键、来源及长度要求沿用原公开任务。

前序练习完成后的最终输入可用下面这一段说明结构。题目与答案由模型使用本会话实际前序任务整理：

> 请把本会话刚完成的前序练习整理成完整纯 JSON 自测卷，kind="self-test"，沿用其题号、完整题干和选项。顶层只允许 formatVersion、kind、topic、knowledgePoints、questions、answers；questions 与 answers 是两个直接放在顶层的数组，不能套进 exercise、self-test 或其他对象。exercise/self-test 只是 kind 的字符串取值，不是字段名。knowledgePoints 可省略；若提供，仍须恰6项非空字符串，每项最长200个 Unicode code points。sourceUrls 放在每个答案内。其余格式、题量、来源及长度要求沿用原公开任务。

这些解释不能证明实际运行或正式评测通过。g01 需捕获新 Run 原始输出、真实来源与请求证据，用既有 parser/judge 作正式判定，并遵守 Manager 的真实调用累计72及相关预算授权；本次教材 Owner 不发起真实调用。

## 配置与历史边界

生产 `createSessionControlPackage()` 将教学和帮助内容注册为 resource dependencies；`canonicalSessionConfiguration()` 保留这些依赖内容。因此本次公开教材修改会改变重新编译的共享配置指纹，不能用旧配置的一侧作品拼接修订后另一侧作品。两侧旧作品、失败记录与旧配置指纹原样保留。候选新指纹比较只是只读计算，不是对旧产物的重新标记，也不代替 g01 修后服务的实际预编译确认。

此修正不改变版本、预算、接口、评测 schema 或判定实现，不新增题目或答案，也不消费计划升档。
