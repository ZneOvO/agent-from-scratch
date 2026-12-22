# materials：课程自己写的虚构资料

这里是原文（Markdown）。模型读到的是由它生成的快照，在 `apps/web/public/webpage-library/`。

| 目录 | 用在 | 内容 |
| --- | --- | --- |
| `rain-night/` | 第六关“暴雨夜” | `log.md`《值班日志》、`letters.md`《客人来信》、`lines.md`《线路记录》 |
| `cabinet/` | 第 3–5、7、8 关 | `mailing-rules.md`《寄信须知》、`timetable.md`《线路时刻表》、`prices.md`《价目表》、`lost-and-found.md`《失物招领办法》、`parcels.md`《代收包裹须知》 |
| `forwarding/` | 第四关 | 一份引一份的三份转寄资料：`move.md`《搬家转寄办法》、`form.md`《转寄单填写说明》、`renewal.md`《转寄续办办法》 |
| `dispatch-program/` | 第九关 | 派件程序的三份底稿：`draft-1/`、`draft-2/`、`delivery/`。是 Python 程序，不生成网页快照，见下面“改 `dispatch-program/` 之前” |
| `anniversary/` | 第十一关 | 周年庆的五份题：`home/`、`old-street/`、`bridge/`、`ferry/`、`market/`。由代码生成，不要手改，见下面“改 `anniversary/` 之前” |

改完原文，重新生成快照（不联网）：

```
corepack pnpm exec tsx scripts/build-original-webpages.ts
```

原文、快照和判分数据对不上时，`packages/levels/tests/rain-night.test.ts`（第六关）、`station-cabinet.test.ts`（资料柜）或 `forwarding-chain.test.ts`（转寄资料）会失败。

## 能用的写法

一级标题只有一个，它是网页的标题。其余只有二到六级标题、段落、`-` 列表、`1.` 列表、代码围栏。

- 一段写在一行里，段和段之间空一行。
- 加粗、行内代码、链接、引用、表格、HTML 都不能用：快照里只有纯文字，符号会露给模型。生成时会报错，并指出第几行。
- 纯文字的网址（`https://…` 直接写在句子里）可以写，它不是链接语法。现在只有 `forwarding/` 的三份用：下一份资料的网址要让模型从正文里读到。
- 列表的 `-` 和编号不进正文，所以正文里不要写“见第 3 条”。

## 改 `rain-night/` 之前

这三份资料和判分连在一起。数据在 `packages/levels/src/rain-night.ts`，来历见[第六关细案](../../../docs/plans/browser-only/level-06-spec.md)第五节。

- **长度**：4,300、9,700、5,800 字，误差不超过 5%。它决定什么时候超出 14,000 token 的教学窗口，改之前要用真实模型重新量。字数按快照的 `textContent` 数，包括标点和换行，不包括标题。
- **时间**：`HH:MM` 只能是那 13 个标准时间，而且只写在自己的出处里。别的时刻一律不写钟点。否则模型会把它写进公告的时间线，判分却说找不到。
- **那个坑**：日志写“最先出问题的是码头线”，线路记录写明是山脚线，并解释日志为什么会记错。两边都要在。
- **两个结束**：线路全部恢复是 02:35，信全部寄出是 05:30，不能混。
- **阿桂**：只出现在《客人来信》里，信里说了不想被点名。
- **不要出现**：“6 条”“3 天”“5 天”“普通客人”“匿名”。第 3 轮用这些词核对站长的要求还在不在。
- 每份开头写“虚构资料，仅供课程练习”。不写真实的公司、地名和人。
- 三份资料互相照应，改一处要连着看另外两份。例如糖糖的奶茶、顾姐的吹风机、粉色煎蛋伞、豆豆的创可贴、三只鸭子、第 217 号信。

## 改 `cabinet/` 之前

这五份资料和判分连在一起。数据在 `packages/levels/src/station-cabinet.ts`，来历见[前五关换主线的细案](../../../docs/plans/browser-only/levels-01-05-storyline-spec.md)第三、四节。

- **长度**：每份 600–900 字，按快照的 `textContent` 数。短是有意的：学习者每次运行都要把它整份发给模型。
- **有标准答案的句子**：每份两条事实，写在“先说最常问的”里，一句一行，数字只出现一个。`station-cabinet.ts` 里的 `sentence` 要和原文一字不差。
- **固定题**：第 5 关的 4 道题，答案要能从原文里一句话读出来。例如“一封 50 克的信”那个例子不能删。
- **钟点**：`HH:MM` 只写在《线路时刻表》里。别的资料提到时间只说“早上七点”“傍晚五点”，免得两边对不上。
- **互相照应**：平信“20 克以内 1 元”在《寄信须知》和《价目表》里各写了一遍；登记台“傍晚五点关门”三份资料都提到。改一处要连着改。
- **和第六关一个世界**：线路是码头线、山脚线、河湾线，糖糖开奶茶店。不要写出和《线路记录》矛盾的事。
- 每份开头写“虚构资料，仅供课程练习”。不写真实的公司、地名和人，也不出现“Python”。

## 改 `forwarding/` 之前

这三份资料和第四关的判分连在一起。数据在 `packages/levels/src/forwarding-chain.ts`，来历见[第四关新细案](../../../docs/plans/browser-only/level-04-redesign-spec.md)第四节。

- **一份引一份**：《搬家转寄办法》引《转寄单填写说明》，《转寄单填写说明》引《转寄续办办法》，《转寄续办办法》不引别的。第四关教的就是“读了这一份才知道下一份在哪”，这条线不能断，也不能多出别的引用。
- **网址**：每份正文里最多一个网址，就是它引的那一份的，写在那一段的末尾；第三份没有网址。不要提没有引到的资料名，也不要提柜内的五份资料。
- **网址猜不到**：`https://yizhan.example/notice/` 后面是一串没有含义的字母数字（`q7k2m9xd`、`h4w8t3bn`、`z6r1p5vc`）。不要改成看名字就能猜出来的写法，否则模型不用读上一份就能去取下一份。
- **有标准答案的句子**：每份两条事实，`forwarding-chain.ts` 里的 `sentence` 要和原文一字不差。这两条只写在自己那一份里，别的两份不能出现同一个答案。
- **长度**：每份 600–900 字，按快照的 `textContent` 数。
- **只给第四关用**：第 3、5、7、8 关读的是 `cabinet/`，不要让它们引到这里。
- 每份开头写“虚构资料，仅供课程练习”。不写真实的公司、地名和人。

## 改 `dispatch-program/` 之前

这是第九关员工读、改、跑测试的派件程序，不是给模型读的网页。数据在 `packages/levels/src/dispatch-program.ts`，来历见[第九关细案](../../../docs/plans/browser-only/level-09-spec.md)第五节。

- **三份底稿**：底稿一 `src/dispatch.py` 第 17 行 `range(6)`，一周只数到周六；底稿二只比底稿一多 README 末尾那段话；交付底稿周日修好了，`src/fees.py` 第 9 行少了 `+ 1`。行号写在细案和关卡台词里，改代码时别挪动这两行。
- **核对**：在每份底稿的目录里用本机的 Python 跑 `python -m unittest discover -s tests`，结果要和细案那张表一样。跑完删掉留下的 `__pycache__/`（`.gitignore` 已经忽略）。
- **两边一致**：改了这里，`dispatch-program.ts` 要一起改。`packages/levels/tests/dispatch-program.test.ts` 核对一字不差，`apps/sandbox/tests/dispatch-program.test.ts` 在 Pyodide 里跑三份底稿，核对测试结果。
- **不要出现**：真实的公司、地名和人。线路和资料柜一样是码头线、山脚线、河湾线，件数和保管费照《线路时刻表》《代收包裹须知》。

## 改 `anniversary/` 之前

这是第十一关的五份题，每份是一个分站的周年庆。目录里的文件由 `packages/levels/src/anniversary-sets.ts` 生成，来历见[第十一关细案](../../../docs/plans/browser-only/level-11-spec.md)第五节。不要手改，改了代码重新生成：

```
corepack pnpm exec tsx packages/levels/scripts/generate-anniversary.ts
```

- **每份题三样**：`morning/` 上午底稿（九个文件），`noon/` 中午刘师傅换进来的 `src/fees.py`、`src/report.py`、`tests/test_station.py`，`set.json` 这份题的日子、多送几天、几天退回、改动记录的写法、不许改的文件和站长的两段话。
- **测试那张表**：上午底稿 14 条有 4 条没过；上午做完全过；下午开始 18 条有 2 条没过；只修好一处各剩 1 条；两处都修好全过。`apps/sandbox/tests/anniversary-sets.test.ts` 在 Pyodide 里跑五份题的六个样子核对。
- **改动记录的写法**：每份题的写法认自己的例子，不认别的题的例子，也不认上午底稿里的老写法和刘师傅那行。`packages/levels/tests/anniversary-sets.test.ts` 核对这些，也核对代码和目录一字不差。
- **站长的话**：规矩一不超过 100 字，一段话不超过 2000 字。下午那段不重复上午的规矩。
- **不要出现**：真实的公司、地名和人。数据和第九关交付底稿的一样。
