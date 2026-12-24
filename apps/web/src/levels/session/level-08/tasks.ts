// 第八关 长期记忆的五个任务。文字照抄 docs/plans/browser-only/levels-05-08-redesign-spec.md 第七节，要改先改那里。
// 任务 1–3 对着后端第 1–3 轮；后端第 4 轮拆成两个：任务 4 “改主意”由页面看本子判断，任务 5 交付用第 4 轮的判定，再加评测和收信。
import type { MemoryEntry, SessionArchive } from '@agent-learning/contracts';
import { MEMORY_INPUTS, MEMORY_NODE, MEMORY_PROMPT, memoryToolDeclaration, memoryToolEnabled, notesOfRun } from '../../../../../../packages/levels/src/memory-level';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import type { SessionGuidedLevel, SessionGuideNow } from '../guide';
import { lastRun, practisedByAll, trialRun, usedLetter } from '../guide';
import { ROUND_COPY } from './copy';

/** 主流程的消息组装。第四关带来的标识不固定；第六关的摘要组里也有一个，不算。 */
const MAIN_SYSTEM = { kind: 'messages.build', except: ['compact-messages'], port: 'system' } as const;
/** 演示里“帮我做这一步”：开一个还没跑过的新会话，用这一步写的那封信跑一次。 */
const FRESH = { does: 'run', fresh: true } as const;
const toolReady = (now: SessionGuideNow, tool: 'remember' | 'revise' | 'forget') => !!now.solution && !!memoryToolDeclaration(now.solution, tool) && memoryToolEnabled(now.solution, tool);
/** 用这封信跑完过一次，哪个会话都行。 */
const ranWith = (now: SessionGuideNow, text: string) => now.archives.some(archive => completedRuns(archive).some(({ report }) => usedLetter(archive, report.runId, text)));
/** 任务 3 第 1 步那次记在这个名下：本子上记着，还没递给她。 */
const NOTEBOOK = 'notebook';
/** 第一次请求里带着记录的那次（任务 3 接好以后）。 */
const withNotes = (archive: SessionArchive, runId: string) => notesOfRun(archive, runId).length > 0;
/** 交付那次：新对话里用给定原文只跑了这一次。 */
const delivered = (archive: SessionArchive, runId: string) => usedLetter(archive, runId, MEMORY_PROMPT) && archive.history.groups.every(group => group.runId === runId);
/** 本子上有一条改过（还有效、留着旧版本），也有一条划掉了。谁改的都算：她用工具改，或者在记忆页自己改。 */
const edited = (notes: readonly MemoryEntry[] | null | undefined) => !!notes && notes.some(entry => entry.status === 'active' && entry.history.length > 0) && notes.some(entry => entry.status === 'forgotten');

export const levelEightGuide: SessionGuidedLevel = {
  levelId: 'long-term-memory',
  problems: [
    // 任务 1 第二个对话跑完才冒出来；任务 2 记下了还不划，任务 3 带进新对话才划。
    { id: 'forgot', text: '换个新对话，您说过的规矩她全不知道', appears: { task: 1, step: 'glove' }, notes: [{ after: 2, text: '记下了，还没带进新对话' }], solvedBy: 3 },
    // 任务 4 开始时添。
    { id: 'stale', text: '您改了主意，本子上还是旧的', appears: { after: 3 }, solvedBy: 4 },
  ],
  tasks: [
    {
      title: '新对话里她全忘了', stamp: '看见缺口', round: 1, opens: [], page: 'sessions',
      // 任务 1 本身就是对比：第一个对话说了习惯，第二个对话回王大爷的信。
      compare: {
        before: '第一个对话', after: '第二个对话',
        runs: now => {
          const first = lastRun(now, (archive, runId) => usedLetter(archive, runId, MEMORY_INPUTS.habits));
          return { before: first, after: lastRun(now, (archive, runId) => usedLetter(archive, runId, MEMORY_INPUTS.glove) && archive.session.agentSessionId !== first?.agentSessionId) };
        },
      },
      teach: '先照现在的样子：在一个对话里把回信的习惯告诉她，再换一个新对话让她回信。',
      learned: '会话历史只属于一个对话；换一个对话，就从空白开始。',
      steps: [
        { id: 'habits', text: '新建一个会话，用示例文字跑一次', hint: '把您回信的习惯告诉她。', go: 'sessions', letter: MEMORY_INPUTS.habits, help: FRESH, done: now => ranWith(now, MEMORY_INPUTS.habits) || practisedByAll(now, 1) },
        { id: 'glove', text: '再新建一个会话，用新的示例文字跑一次', hint: '王大爷的来信。', go: 'sessions', letter: MEMORY_INPUTS.glove, help: FRESH, trouble: ROUND_COPY[1].help, said: '第二个对话的请求里，没有第一个对话说过的任何一句。回信合不合规矩都行，这个任务只看缺了什么。', done: now => practisedByAll(now, 1) },
        { id: 'compare', text: '看看第二个对话递给她的消息里有没有您的习惯', hint: '点“对照”。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '记下来', stamp: '记下了', round: 2, opens: [], page: 'kernel',
      teach: '您交代的规矩要一直照着做，不该每个新对话都再说一遍。给她一个工具 remember，要两样：记什么，和您的原话。原话要真的出现在您这次的消息里；对不上的、像密码或 key 的，都不记。本子存在浏览器里，和会话历史是两样东西，删掉对话，本子还在。',
      learned: '记下的东西要说得清是哪来的；小本子和会话历史是两样。',
      steps: [
        { id: 'declare', text: '在“工具定义：remember”里点“填入示例”，再点“保存工具定义”', hint: '', go: 'kernel', help: { does: 'declare', tool: 'remember' }, done: now => !!now.solution && !!memoryToolDeclaration(now.solution, 'remember') },
        { id: 'enable', text: '勾上“在执行工具里勾上 remember”', hint: '', go: 'kernel', help: { does: 'enable', tools: ['remember'] }, done: now => toolReady(now, 'remember') },
        { id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '4 条都记下来，次数够用。', go: 'sessions', letter: MEMORY_INPUTS.habits, help: FRESH, trouble: ROUND_COPY[2].help, done: now => practisedByAll(now, 2) },
        { id: 'memory', text: '到“记忆”页，看记下了哪几条，每条的来源是哪一句', hint: '', go: 'memory', look: 'memory', bubble: { at: 'source', title: '这条是从哪句话记下来的', lines: ['每条底下都写着您当时的原话。', '记错了，照着来源就能查。'] } },
      ],
    },
    {
      title: '先念本子', stamp: '先念本子', round: 3, opens: ['memory.notes'], page: 'sessions',
      compare: { before: '接记忆之前', after: '接好以后', runs: now => ({ before: trialRun(now, NOTEBOOK), after: lastRun(now, withNotes) }) },
      teach: '先开一个新对话，让她给王大爷回信。',
      seen: '记忆页上有记录，可这次递给她的第一条消息里没有。',
      after: '本子上记着，她不一定看得到，要有东西把它递进去。每次运行开始时读一次本子、把有效的记录接在系统提示后面的组件叫记忆，每条带着编号。运行中刚记、刚改的，要到下一次运行才带上。',
      learned: '本子上记着，不等于她看得到；记忆组件每次开头把本子念给她。',
      steps: [
        { id: 'trial', text: '先新建一个会话，用示例文字跑一次', hint: '王大爷那封。可以跳过。', go: 'sessions', help: FRESH, trial: { key: NOTEBOOK, letter: MEMORY_INPUTS.glove } },
        { id: 'wire', text: '把“记忆”接在“Skill 清单”和消息组装中间', hint: '“Skill 清单”的“系统提示”→“记忆”的“系统提示”；勾上“更换已有连接”，把“消息组装”的“系统提示”改接“记忆”的“系统提示”。', go: 'kernel', wire: [MEMORY_NODE, MAIN_SYSTEM] },
        { id: 'run', text: '再新建一个会话，用示例文字跑一次', hint: '', go: 'sessions', letter: MEMORY_INPUTS.glove, help: FRESH, trouble: ROUND_COPY[3].help, done: now => practisedByAll(now, 3) },
        { id: 'compare', text: '和第 1 步那次比一比', hint: '点“对照”：这回第一次请求里就有“站长的习惯”。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '改主意', stamp: '改过来了', round: 4, opens: [], page: 'kernel',
      teach: '记下的会过时。改的时候旧的那一版留着，不再递给她；划掉的收进“已作废”。可以让她用 revise 和 forget 改，也可以在“记忆”页自己改，来源会分别记下。',
      learned: '记忆会过时；改了留着旧版但不再递，划掉的进“已作废”。',
      // 页面判断：本子上有一条改过、一条划掉。以前已经交付过的，也算做完。
      complete: now => edited(now.notes) || now.passed,
      steps: [
        { id: 'tools', text: '在设置里加上 revise 和 forget，都勾上', hint: '想自己在“记忆”页改，这一步可以跳过。', go: 'kernel', skippable: true, help: { does: 'enable', tools: ['revise', 'forget'] }, done: now => toolReady(now, 'revise') && toolReady(now, 'forget') },
        { id: 'change', text: '用示例文字跑一次，把开头那条改掉、钱的那条划掉', hint: '也可以到“记忆”页自己改。', go: 'sessions', letter: MEMORY_INPUTS.change, help: { does: 'run' }, done: now => edited(now.notes) },
        { id: 'memory', text: '到“记忆”页，看旧版本和“已作废”', hint: '', go: 'memory', look: 'memory', bubble: { at: 'voided', title: '划掉的还留着', lines: ['点开能看到它，可是不会再递给她。', '改过的那条，旧的几版收在那一条里面。'] } },
      ],
    },
    {
      title: '交付回信', stamp: '照现在的规矩', round: 4, opens: [], page: 'sessions',
      compare: { before: '任务 3 那次', after: '这次', runs: now => ({ before: lastRun(now, (archive, runId) => withNotes(archive, runId) && !delivered(archive, runId)), after: lastRun(now, delivered) }) },
      teach: '交付要开一个新对话，用给定的原文，一个字都不能改。您的习惯在记忆里，不在任务里。记忆每次运行开始时才读，改完要开新对话。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'run', text: '新建一个会话，点“使用示例文字”，不要改，开始运行', hint: '', go: 'sessions', help: { does: 'run', fresh: true, letter: MEMORY_PROMPT }, trouble: ROUND_COPY[4].help, done: now => practisedByAll(now, 4) },
        { id: 'compare', text: '看看这次带了哪几条', hint: '点“对照”：任务 3 那次带的习惯和这次的，开头那条换了新的，钱的那条没了。', go: 'sessions', look: 'compare' },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', trouble: ROUND_COPY[4].help, done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  // 任务 4 起要用记忆组件：线被拆了就先接回去。
  repairs: [
    { id: 'rewire-memory', text: '“记忆”的线断了，先接回去', hint: '“Skill 清单”的“系统提示”→“记忆”的“系统提示”；“消息组装”的“系统提示”接“记忆”的“系统提示”。', go: 'kernel', wire: [MEMORY_NODE, MAIN_SYSTEM], from: 4, needed: now => now.pending.some(port => port.nodeId === MEMORY_NODE || port.port === 'system') },
  ],
};
