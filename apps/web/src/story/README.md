# story：员工和剧情

“AI 驿站”里员工的形象、气泡、剧情对话框和全部台词。设定见[主线设定](../../../../docs/plans/browser-only/storyline.md)，写台词的规矩见[学习体验规范](../../../../docs/plans/learner-experience/standards.md)第十二节，样子见[视觉与交互规范](../../../../docs/plans/ui-refresh-b/visual-spec.md)第 7 节。

第 1–9 关都接上了。第一到四关在右侧引导最上面（`levels/canvas/GuideRail.tsx`，什么时候说哪句在 `levels/canvas/level-01-story.ts` 到 `level-04-story.ts`）；第 5–9 关在右侧引导最上面（`levels/session/SessionGuideRail.tsx`，什么时候说哪句在 `levels/session/level-0*/progress.ts`）。

## 先看一眼

```
corepack pnpm dev
```

打开 `http://127.0.0.1:5173/story-preview.html`。能换员工、改名、换状态、看完整的对话框和每一句台词。地址末尾加 `#staff` 可直接打开应聘窗口，`#change` 打开换人或改名窗口。预览页不进正式构建。

## 怎么用

只从 `index.ts` 导入：

```tsx
const seen = createStorySeen();

<EmployeeCard model={modelName} reaction="level-06/overflow" />

const opening = useScene('level-06/opening', { seen, ready });
<button onClick={opening.replay}>重看开场</button>
{opening.open && <StoryDialog scene="level-06/opening" onClose={opening.close} />}

const arrival = useArrival({ model: modelName, ready });
{arrival.dialog}
```

| 名字 | 做什么 |
| --- | --- |
| `EmployeeCard` | 任务旁边的员工。`model` 是正在用的模型名称，只用来写那行小字，没连接传 `null`；`reaction` 是该说的那句。“换人 / 改名”自带 |
| `EmployeeFace`、`EmployeeSays` | 引导缩成顶条时用：只有头像，和一行台词 |
| `StaffPicker` | 选员工、起名字的窗口，选完放自我介绍。`change` 表示换人或改名 |
| `useArrival` | 第一关用：第一次接通模型，停 0.8 秒响铃，打开选人的窗口。`ring` 随时再接 |
| `StaffProvider`、`createStaffStore`、`useStaff` | 选了谁、叫什么，存在 `localStorage`，各关共用。演示里传它自己的名字 |
| `StoryDialog` | 一段剧情。需要时才挂载；几句排在一页上，站长回话的地方才换页；看完、跳过、按 Esc 都调用 `onClose` |
| `useScene` | 该不该开着：`ready` 以后没看过就自动打开，关掉就记住，`replay` 重看 |
| `LevelScenes`、`useLevelScenes` | 一关的开场和收尾：开场先放，收尾在通过以后放一次。后者还告诉页面现在有没有剧情开着，别的弹窗可以等一等 |
| `createStorySeen` | “看没看过”的记录，存在 `localStorage`。演示里传它自己的名字（`agent-learning-demo-` 开头） |

- `vacant` 给第一关用。还没选人时，员工卡画剪影，开场展示老站长的信封。选人以后重看开场，会看到自己选的员工。别的关不传，先由第一位顶上。
- “减少动态效果”跟着系统设置和页面的勾选（`ui/motion.ts`）；`reduceMotion` 给预览页单独控制用。
- 开场要等别的弹窗关掉再放，用 `ready` 控制，免得叠在一起。

## 文件

| 文件 | 内容 |
| --- | --- |
| `employees.ts` | 四位员工：默认名字、每个状态几帧、头像裁哪里、电话第一句、自我介绍、闲聊。照抄[第一关细案](../../../../docs/plans/browser-only/level-01-redesign-spec.md)第五节 |
| `staff.ts` | 学习者选了谁、叫什么 |
| `lines.ts` | 公用台词的登记处，换名字，挑闲聊 |
| `pages.ts` | 一段剧情怎么分页 |
| `common.ts` | 哪一关都可能说的话 |
| `level-01.ts` | 第一关的台词，照抄[第一关细案](../../../../docs/plans/browser-only/level-01-redesign-spec.md) |
| `level-02.ts`–`level-05.ts` | 第 2–5 关的台词，照抄[细案](../../../../docs/plans/browser-only/levels-01-05-storyline-spec.md)第五节 |
| `level-06.ts`–`level-09.ts` | 第 6–9 关的台词，照抄各关的细案 |
| `EmployeePortrait.tsx` | 人物：播放帧、换动作时等新图到齐、缺图退回、剪影 |
| `preload.ts` | 提前下载选人窗口要用的图 |
| `EmployeeCard.tsx`、`EmployeeFace.tsx`、`StaffPicker.tsx`、`StoryDialog.tsx`、`LevelScenes.tsx`、`seen.ts`、`story.css` | 员工卡、选人的窗口、对话框、一关的开场和收尾、看过的记录、样式 |
| `preview/` | 预览页，入口是 `apps/web/story-preview.html` |

## 台词和模型回复必须分得开

- 组件只收登记过的键（`ReactionKey`、`SceneKey`），不收文字。所以模型的回复没法从员工嘴里说出来。
- `index.ts` 不给出台词文字，别处拿不到，也就放不进发给模型的消息。员工的名字也只用在这里。
- `tests/architecture/story-boundary.test.ts` 守着：运行引擎、关卡包、本地后端、演示脚本，直接和间接都不导入这里；这里也只导入 React 和 `ui/`。

## 加一个员工

1. 在 `employees.ts` 的 `PROFILES` 里补一项。顺序就是选人窗口里的顺序，第一位也是没选过时顶上的那位。
2. 图放进 `apps/web/public/characters/<id>/`，文件名 `<id>-<状态>-<帧号>.webp`，帧号从 1 开始。
3. 在 `apps/web/public/characters/manifest.json` 里登记每张图的来源、大小和 SHA-256。没登记或超过限额，测试会报。

## 动态帧

四位员工的待机、说话、干活、高兴、困惑都有 4 帧，每帧 260 毫秒，循环播放。**桌子满了**和**整理**还没有帧：放待机的 4 帧，再加整体的抖动和摇摆。

补一个动作：

1. 放图，文件名同上。
2. 在 `employees.ts` 里给这位员工的 `frames` 加一项，例如 `full: 4`。
3. 在素材清单里登记。
4. 打开预览页看头像。`face` 是头像裁哪里，一位员工的所有动作共用一个，头偏了就调它。

换动作时，新图到齐以前先放原来的动作。头一次出现、图还没到齐，先放到了的那一张，不轮播；一张都没到，放剪影。第一关还没选人时，一进来就把选人窗口要用的图下载好（`preload.ts`）。“减少动态效果”只加载并显示第 1 帧。

图的要求：560×560 透明底，人物高约 536px，脚底在 552px 处，同一状态的几帧位置和大小一致。一个状态不超过 300 KB，一个员工不超过 2 MB。画法见[员工形象提示词](../../../../docs/plans/learner-experience/character-art-prompts.md)。

## 加一关的台词

仿照 `level-06.ts` 写一个文件，导出反应和剧情，在 `lines.ts` 的 `REACTIONS` 和 `SCENES` 里各加一行。键以关卡名开头，例如 `level-07/start`。

台词一句一句照顺序写就行，**不用管分页**：对话框把它们排在一页上，遇到 `choose` 才换页。`done` 是最后一页按钮上的字，开场写“开工”这类，收尾写“收工”。一页太长要滚动时，`apps/web/tests/story-pages.test.tsx` 会报，把台词写短一点。
