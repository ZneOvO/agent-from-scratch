# story：员工和剧情

“AI 驿站”里员工的形象、气泡、剧情对话框和全部台词。设定见[主线设定](../../../../docs/plans/browser-only/storyline.md)，写台词的规矩见[学习体验规范](../../../../docs/plans/learner-experience/standards.md)第十二节，样子见[视觉与交互规范](../../../../docs/plans/ui-refresh-b/visual-spec.md)第 7 节。

第 1–6 关都接上了。第 1–4 关在画布左上角的引导上方（`workspace/CanvasWorkbench.tsx`，什么时候说哪句在 `workspace/canvas-story.ts`）；第 5、6 关在右侧任务卡上方（`levels/session/level-05/progress.ts`、`level-06/progress.ts`）。

## 先看一眼

```
corepack pnpm dev
```

打开 `http://127.0.0.1:5173/story-preview.html`。能换模型、换状态、看完整的对话框和每一句台词。预览页不进正式构建。

## 怎么用

只从 `index.ts` 导入：

```tsx
const seen = createStorySeen();

<EmployeeCard model={modelName} reaction="level-06/overflow" />

const opening = useScene('level-06/opening', { model: modelName, seen, ready });
<button onClick={opening.replay}>重看开场</button>
{opening.open && <StoryDialog scene="level-06/opening" model={modelName} onClose={opening.close} />}
```

| 名字 | 做什么 |
| --- | --- |
| `EmployeeCard` | 任务卡上方的员工。`model` 是当前连接的模型名称，没连接传 `null`；`reaction` 是该说的那句 |
| `StoryDialog` | 一段剧情。需要时才挂载；看完、跳过、按 Esc 都调用 `onClose` |
| `useScene` | 该不该开着：`ready` 以后没看过就自动打开，关掉就记住，`replay` 重看 |
| `LevelScenes`、`useLevelScenes` | 一关的开场和收尾：开场先放，收尾在通过以后放一次。后者还告诉页面现在有没有剧情开着，别的弹窗可以等一等 |
| `createStorySeen` | “看没看过”的记录，存在 `localStorage`。演示里传它自己的名字（`agent-learning-demo-` 开头） |
| `employeeFor` | 按模型名称找员工 |

- “减少动态效果”默认跟着系统设置和页面的勾选（`ui/motion.ts`），不用传。只有预览页这样要单独控制的地方才传 `reduceMotion`。
- 开场要等教学页关掉再放，用 `ready` 控制，免得两个弹窗叠在一起。

## 文件

| 文件 | 内容 |
| --- | --- |
| `employees.ts` | 员工表：关键词、每个状态几帧、头像裁哪里、自我介绍、闲聊 |
| `lines.ts` | 公用台词的登记处，换名字，挑闲聊 |
| `level-01.ts`–`level-05.ts` | 第 1–5 关的台词，照抄[细案](../../../../docs/plans/browser-only/levels-01-05-storyline-spec.md)第五节 |
| `level-06.ts` | 第六关的台词，照抄[细案](../../../../docs/plans/browser-only/level-06-spec.md)第九节 |
| `EmployeePortrait.tsx` | 人物：播放帧、缺图退回、剪影 |
| `EmployeeCard.tsx`、`StoryDialog.tsx`、`LevelScenes.tsx`、`seen.ts`、`story.css` | 员工卡、对话框、一关的开场和收尾、看过的记录、样式 |
| `preview/` | 预览页，入口是 `apps/web/story-preview.html` |

## 台词和模型回复必须分得开

- 组件只收登记过的键（`ReactionKey`、`SceneKey`），不收文字。所以模型的回复没法从员工嘴里说出来。
- `index.ts` 不给出台词文字，别处拿不到，也就放不进发给模型的消息。
- `tests/architecture/story-boundary.test.ts` 守着：运行引擎、关卡包、本地后端、演示脚本，直接和间接都不导入这里；这里也只导入 React 和 `ui/`。

## 加一个员工

1. 在 `employees.ts` 的 `PROFILES` 里补一行。表里的顺序就是匹配的顺序。
2. 图放进 `apps/web/public/characters/<id>/`，文件名 `<id>-<状态>-<帧号>.webp`，帧号从 1 开始。
3. 在 `apps/web/public/characters/manifest.json` 里登记每张图的来源、大小和 SHA-256。没登记或超过限额，测试会报。

给已有的员工加动态帧，同样是放图、改 `frames` 里的帧数、登记。例如 `frames: { idle: 4, work: 4 }`。

图的要求：560×560 透明底，人物高约 536px，脚底在 552px 处，同一状态的几帧位置和大小一致。

## 加一关的台词

仿照 `level-06.ts` 写一个文件，导出反应和剧情，在 `lines.ts` 的 `REACTIONS` 和 `SCENES` 里各加一行。键以关卡名开头，例如 `level-07/start`。
