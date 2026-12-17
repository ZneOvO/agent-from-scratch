import { BUILD_LOOP_PROMPTS } from '../../../../packages/levels/src';
import { TEACHING_COMPONENTS } from '../../../../packages/capabilities/src';
import type { CanvasTeachingContext, CanvasTeachingPlugin } from './CanvasWorkbench';

const lessons = [
  '第 1 轮：把读到的网页交回给模型。用“历史回传”把消息列表、LLM Call 的原始响应和 Tool Use 的工具结果合成新的消息列表，接到实际输出的“消息列表”；实际输出只接一根线，所以要删掉上一关 Tool Use 连到它“工具结果”的线。打开“显示执行端口”，在第一个组件上勾“从这里开始运行”，再按先后顺序把每个组件的“继续”连到下一个的“进入”。',
  '第 2 轮：接着上一轮的对话再问一次。历史消息会读出第 1 轮的完整对话，消息组装再加上这次的问题，交给 LLM Call。再加一个“是否有工具请求”：“无请求”接实际输出，结束这次运行；“有请求”仍接原来的 Tool Use 和历史回传。这一轮不用重新读网页。',
  '第 3 轮：让它自己转起来。循环历史的“初始历史”接最初的消息，“更新历史”接历史回传送出的消息；“是否有工具请求”看 LLM Call 的“工具请求”：有请求就执行工具、交回结果，再连回循环历史的“再次执行”；无请求就到实际输出。执行线和起点都由你来连。',
];
export function loopAdvance(context: CanvasTeachingContext) {
  const { draft, run } = context;
  if (context.locked || !run?.evaluation?.teachingPassed || run.persistence !== 'durable' || run.target.kind !== 'teaching' || run.target.round !== draft.round || draft.round >= 3) return;
  const round = draft.round + 1;
  context.update({ round, currentInput: BUILD_LOOP_PROMPTS[round as 2 | 3], history: [], teachingState: { ...draft.teachingState, ...(round === 2 ? { sourceRunId: run.runId } : {}) } });
}
export const loopTeaching: CanvasTeachingPlugin = {
  initialInput: BUILD_LOOP_PROMPTS[1],
  target: ({ draft }) => ({ kind: 'teaching', round: draft.round, currentInput: draft.currentInput, history: [], ...(draft.round === 2 && typeof draft.teachingState.sourceRunId === 'string' ? { sourceRunId: draft.teachingState.sourceRunId } : {}) }),
  unlockedKinds: ({ draft }) => TEACHING_COMPONENTS.filter(c => (c.kind !== 'history.loop' || draft.round >= 3) && (c.kind !== 'branch.tools' || draft.round >= 2)).map(c => c.kind),
  canRun: ({ draft }) => !draft.caseId && draft.round === 2 && !draft.teachingState.sourceRunId ? '先通过第 1 轮：第 2 轮要用它的对话接着问。' : undefined,
  hint: ({ draft }) => draft.caseId ? '两道正式题用同一个循环。运行后看看它绕了几圈：每一圈读了哪些网页，最后从“无请求”出口结束。' : lessons[draft.round - 1]!,
  render: context => <>
    <p>{lessons[context.draft.round - 1]}</p>
    <label>本轮用户消息<textarea aria-label="本轮用户消息" disabled={context.locked} value={context.draft.currentInput} onChange={e => context.update({ currentInput: e.target.value })} /></label>
    {context.draft.round === 2 && <p>{context.draft.teachingState.sourceRunId ? '第 2 轮会自动读入第 1 轮通过时的完整对话，不用复制网页内容，也不会重新读网页。运行后，双击历史消息就能看到读进来的对话。' : '还没有通过第 1 轮，所以没有可以接着问的对话。'}</p>}
    <p>进入下一轮时，只换问题和可用的组件，你的画布原样保留。每次运行最多调用工具 4 次，每次回复最多 2 条工具请求，最长 15 分钟，可以随时停止。</p>
    {context.draft.round < 3 && <button disabled={context.locked || !context.run?.evaluation?.teachingPassed || context.run.target.kind !== 'teaching' || context.run.target.round !== context.draft.round} onClick={() => loopAdvance(context)}>保留画布，进入第 {context.draft.round + 1} 轮</button>}
  </>,
};
