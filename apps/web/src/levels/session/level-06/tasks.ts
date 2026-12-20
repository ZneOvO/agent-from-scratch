// 第六关“暴雨夜”的六个任务。文字照抄 docs/plans/browser-only/levels-05-08-redesign-spec.md 第五节，要改先改那里。
// 任务 1、3、4、5、6 对着后端第 1–5 轮，判定不改；任务 2 “装满了”由页面判断：有一次运行因为超出窗口停下。
import type { SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { isDataOnlyKind } from '../../../../../../packages/capabilities/src';
import { compactionOptionsOf } from '../../../../../../packages/authoring/src/component-group';
import { GROUP, mainStart, materialReads, RAIN_NIGHT_INPUTS } from '../../../../../../packages/levels/src/context-management';
import { RAIN_NOTICE_PROMPT } from '../../../../../../packages/levels/src/rain-notice';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import type { SessionGuidedLevel, SessionGuideNow, SessionPortRef } from '../guide';
import { lastRun, practisedByAll, practisedIn } from '../guide';

const OVERFLOW = 'CONTEXT_WINDOW_EXCEEDED';
const here = (now: SessionGuideNow) => now.archive;
/** 这个会话里，因为超出窗口停下的那次运行。 */
const overflowOf = (archive: SessionArchive | null) => archive?.reports.find(report => report.diagnostics.some(item => item.code === OVERFLOW)) ?? null;
export const overflowed = (now: SessionGuideNow): boolean => now.archives.some(archive => overflowOf(archive) !== null);
const compactions = (archive: SessionArchive | null, trigger: 'manual' | 'trial' | 'automatic') => archive?.context?.compactions.filter(record => record.trigger === trigger) ?? [];
/** 用这段示例文字跑完过。 */
const ranWith = (archive: SessionArchive | null, text: string) => !!archive && completedRuns(archive).some(({ report }) => archive.inputs.some(input => input.consumedByRunId === report.runId && input.text.trim() === text.trim()));
const MAIN_HISTORY = { kind: 'messages.build', except: ['compact-messages'], port: 'history' } as const;
/** 演示里“帮我做这一步”：在选中的会话上，用“使用示例文字”那封跑一次。 */
const RUN = { does: 'run' } as const;

/**
 * 写便签开头要合的“工具循环”（组件接线细案第六节）：从“循环历史 · 存入初始历史”沿执行线走一圈，到“检查下一任务”再回来，
 * 不走进实际输出和压缩那几样；再加上只给这一圈用的只给数据的组件。消息组装还有没接上的“历史消息”，用它的又在圈里，所以留在外面。
 */
function toolLoopRing(solution: SolutionSpec | null): readonly string[] {
  const flow = solution?.agents[0]?.flow;
  if (!flow) return [];
  let start: string;
  try { start = mainStart(flow); } catch { return []; }
  const kinds = new Map(flow.nodes.map(node => [node.id, node.kind])), ring = new Set([start]), queue = [start];
  while (queue.length) {
    const id = queue.shift()!;
    for (const edge of flow.edges) if (edge.from === id && !ring.has(edge.to) && !GROUP.includes(edge.to) && kinds.get(edge.to) !== 'finish') { ring.add(edge.to); queue.push(edge.to); }
  }
  return [...ring];
}
export function toolLoopMembers(solution: SolutionSpec | null, pending: readonly SessionPortRef[]): readonly string[] {
  const flow = solution?.agents[0]?.flow, ring = new Set(toolLoopRing(solution));
  if (!flow || !ring.size) return [];
  const waiting = new Set(pending.map(port => port.nodeId));
  for (let grew = true; grew;) {
    grew = false;
    for (const node of flow.nodes) {
      if (ring.has(node.id) || GROUP.includes(node.id) || waiting.has(node.id) || !isDataOnlyKind(node.kind)) continue;
      const users = flow.nodes.filter(user => Object.values(user.inputs).some(ref => ref.kind === 'output' && ref.nodeId === node.id));
      if (users.length && users.every(user => ring.has(user.id))) { ring.add(node.id); grew = true; }
    }
  }
  return flow.nodes.map(node => node.id).filter(id => ring.has(id));
}
/** 有一组把这一圈全包进去了，没混进实际输出和压缩那几样。 */
function loopGrouped(now: SessionGuideNow): boolean {
  const ring = toolLoopRing(now.solution), kinds = new Map(now.solution?.agents[0]?.flow.nodes.map(node => [node.id, node.kind]) ?? []);
  return ring.length > 1 && (now.groups ?? []).some(group => ring.every(id => group.nodeIds.includes(id)) && !group.nodeIds.some(id => GROUP.includes(id) || kinds.get(id) === 'finish'));
}
const GROUP_LOOP = {
  id: 'group-loop', text: '把工具循环合成一组', go: 'kernel', done: loopGrouped,
  hint: '从第五关起这一圈就不用再改了。勾上从“循环历史 · 存入初始历史”到“检查下一任务”那一圈，实际输出留在外面，点“合成一组”，名字用“工具循环”。',
  help: { does: 'group', name: '工具循环', members: toolLoopMembers },
} as const;

export const levelSixGuide: SessionGuidedLevel = {
  levelId: 'context-management',
  problems: [
    { id: 'full', text: '桌子摆满了，就放不下新的', appears: { after: 0 }, notes: [{ after: 1, text: '每跑一次，旧东西都整个再递一遍。' }], solvedBy: 3 },
    // 试完甲才冒出来。
    { id: 'short', text: '便签写太短，嘱咐会丢', appears: { task: 4, step: 'trial-a' }, solvedBy: 4 },
    // 任务 5 开始时添。
    { id: 'watch', text: '每次都要您盯着收桌子', appears: { after: 4 }, solvedBy: 5 },
  ],
  tasks: [
    {
      title: '看懂上下文', stamp: '看清桌面', round: 1, opens: [], page: 'sessions',
      teach: '她只看得到这一次递给她的东西，这些合起来叫上下文，就是她那头的桌子。这一关把桌子设小了：一次最多 14,000 token。模型真实的窗口大得多，设小一点才看得见摆满的过程。',
      learned: '模型每次只看这一次递过去的；读过的资料下次照样整个再递一遍，桌子越摆越满。',
      steps: [
        { id: 'new', text: '到“会话”新建一个会话', hint: '', go: 'sessions', help: { does: 'create' }, done: now => now.archives.length > 0 },
        { id: 'read-log', text: '用示例文字跑一次，让她读《值班日志》', hint: '', go: 'sessions', help: RUN, done: now => { const archive = here(now); return !!archive && completedRuns(archive).length > 0 && materialReads(archive).log > 0; } },
        { id: 'look', text: '看看“上下文”里日志占了多少', hint: '', go: 'sessions', look: 'context' },
        { id: 'again', text: '用新的示例文字再跑一次，这次不读资料', hint: '', go: 'sessions', help: RUN, done: now => { const archive = here(now); return !!archive && completedRuns(archive).length >= 2; } },
        { id: 'browse', text: '用“上一次”“下一次”翻看，找找日志还在不在', hint: '日志没再读，照样又递了一遍。', go: 'sessions', look: 'browse' },
      ],
    },
    {
      title: '装满了', stamp: '装满了', round: 2, opens: [], page: 'sessions',
      teach: '先照现在的样子，让她再读两份资料，看会怎么样。',
      learned: '上下文有上限，满了就停；再试也没用，旧东西都还在。',
      complete: now => now.round > 2 || overflowed(now) || practisedByAll(now, 2),
      steps: [
        { id: 'fill', text: '用示例文字让她再读两份资料', hint: '', go: 'sessions', help: RUN, said: '放不下了，这次运行停下，那次回答没有保存。读到的资料已经存进会话，所以再试一次还是放不下。', done: overflowed },
        { id: 'retry', text: '再点一次“开始运行”，看是不是还放不下', hint: '可以跳过。', go: 'sessions', skippable: true, help: RUN, done: now => { const archive = here(now), full = overflowOf(archive); return !!full && archive!.reports.some(report => report.createdAt > full.createdAt); } },
        { id: 'look', text: '看看“上下文”里谁占得最多', hint: '', go: 'sessions', look: 'context' },
      ],
    },
    {
      title: '写便签', stamp: '写成便签', round: 2, opens: ['context.read', 'context.split', 'context.update'], page: 'kernel',
      teach: '桌子满了，就把旧内容写成一页摘要，以后带着摘要接着干，这叫压缩。用的还是学过的消息组装和 LLM Call，加三个新组件：“划分历史”分出旧内容和近期内容，“更新上下文”存下摘要，“读取上下文”拿到整理后的内容。',
      learned: '没有压缩，桌子满了只能停；压缩把旧内容写成摘要，原文还在会话里。',
      steps: [
        GROUP_LOOP,
        { id: 'wire-split', text: '把上下文交给“划分历史”', hint: '“读取上下文 · 压缩”的“上下文”→“划分历史”的“上下文”。', go: 'kernel', wire: [{ node: 'compact-split', port: 'context' }] },
        { id: 'wire-old', text: '把旧内容交给压缩用的组装', hint: '“划分历史”的“旧内容”→“消息组装 · 压缩”的“历史消息”；“系统提示 · 压缩”的“文本”→ 它的“本轮输入”。', go: 'kernel', wire: [{ node: 'compact-messages', port: 'history' }, { node: 'compact-messages', port: 'currentInput' }] },
        { id: 'wire-summary', text: '让压缩用的电话线写摘要', hint: '“消息组装 · 压缩”的“消息列表”→“LLM Call · 压缩”；它的“文本”→“更新上下文”的“摘要”。', go: 'kernel', wire: [{ node: 'compact-call', port: 'messages' }, { node: 'compact-update', port: 'summary' }] },
        { id: 'wire-recent', text: '把近期内容留下', hint: '“划分历史”的“近期内容”→“更新上下文”的“近期内容”。', go: 'kernel', wire: [{ node: 'compact-update', port: 'recent' }] },
        { id: 'wire-main', text: '主流程改读整理后的内容', hint: '勾上“更换已有连接”，把“消息组装”的“历史消息”改接“读取上下文”的“上下文”。', go: 'kernel', wire: [MAIN_HISTORY], trouble: '压缩成功了却还是放不下，多半是主流程的“历史消息”还接着“载入会话”。' },
        { id: 'compact', text: '在“上下文”里点“压缩”，看前后差多少', hint: '', go: 'sessions', help: { does: 'compact' }, trouble: '点“压缩”说没接好？看接线页右边的“需要修改”。', done: now => compactions(here(now), 'manual').length > 0 },
        { id: 'go-on', text: '用新的示例文字接着干', hint: '', go: 'sessions', help: RUN, done: now => practisedIn(now, 2, here(now)) },
      ],
    },
    {
      title: '取舍', stamp: '留下要紧的', round: 3, opens: [], page: 'sessions',
      teach: '摘要越短，省得越多，丢得也越多。丢了的要求，她就不知道了。原文一直在会话里，所以可以撤销，换一种设置重来。有的产品留最近一段原文，有的留你说过的原话。',
      learned: '摘要短了会丢东西；要紧的要求要留下原话。',
      steps: [
        { id: 'undo', text: '在“上下文”里点“撤销这次压缩”', hint: '', go: 'sessions', help: { does: 'undo' }, done: now => { const archive = here(now); return compactions(archive, 'trial').length > 0 || !!archive?.context && !compactions(archive, 'manual').some(record => archive.context!.applied.includes(record.compactionId)); } },
        { id: 'trial-a', text: '在“试两种设置”里把甲试一次', hint: '', go: 'sessions', help: { does: 'try', index: 0 }, done: now => compactions(here(now), 'trial').length > 0 },
        { id: 'trial-b', text: '再把乙试一次', hint: '', go: 'sessions', help: { does: 'try', index: 1 }, done: now => new Set(compactions(here(now), 'trial').map(record => JSON.stringify(compactionOptionsOf(record)))).size >= 2 },
        { id: 'compare', text: '比一比大小，看要求清单各丢了哪几条', hint: '甲、乙并排放着。', go: 'sessions', look: 'context' },
        { id: 'use', text: '挑一份，点“用这份”', hint: '选了哪份，以后自动压缩也照它来。', go: 'sessions', help: { does: 'choose' }, done: now => practisedIn(now, 3, here(now)) },
      ],
    },
    {
      title: '自动压缩', stamp: '自己收桌子', round: 4, opens: ['context.check'], page: 'kernel',
      // 对照：任务 2 那次满了就停，这次先自动收桌子再开工。
      compare: {
        before: '任务 2 那次', after: '这次', missing: '任务 2 那次的记录没有了',
        runs: now => {
          const full = now.archives.flatMap(archive => { const report = overflowOf(archive); return report ? [{ agentSessionId: archive.session.agentSessionId, runId: report.runId, at: report.createdAt }] : []; }).sort((x, y) => x.at.localeCompare(y.at))[0];
          return { before: full ? { agentSessionId: full.agentSessionId, runId: full.runId } : null, after: lastRun(now, (archive, runId) => compactions(archive, 'automatic').some(record => record.runId === runId)) };
        },
      },
      teach: '真实的产品都留一段余地，用量超过阈值就自动压缩。每次运行开始时看上一次真实用量的组件叫检查用量：没超过就直接开工，超过就先写便签再开工。',
      learned: '靠人盯着会忘；检查用量在快满时自动压缩。',
      steps: [
        { id: 'wire-under', text: '“检查用量”的“没超过”→“循环历史 · 存入初始历史”', hint: '没超过就直接开工。“检查用量”没人接进来，它就是起点。', go: 'kernel', wire: [{ node: 'context-check', port: 'under' }] },
        { id: 'wire-over', text: '“检查用量”的“超过”→“LLM Call · 压缩”', hint: '超过就先写便签。', go: 'kernel', wire: [{ node: 'context-check', port: 'over' }] },
        { id: 'wire-update', text: '“更新上下文”的“继续”→“循环历史 · 存入初始历史”', hint: '便签写好再开工。', go: 'kernel', wire: [{ node: 'compact-update', port: 'next' }] },
        { id: 'reread', text: '用示例文字让她重读两份资料，核对原文', hint: '摘要里没有细节，只好把资料再借一遍。这就是压缩的代价。', go: 'sessions', help: { does: 'run', letter: RAIN_NIGHT_INPUTS.reread }, done: now => ranWith(here(now), RAIN_NIGHT_INPUTS.reread) },
        { id: 'look', text: '看“上下文”里写着下次会不会自动压缩', hint: '', go: 'sessions', look: 'context' },
        { id: 'auto', text: '用新的示例文字再跑一次', hint: '这次先自动收桌子再开工。点“对照”看任务 2 那次：满了就停。', go: 'sessions', help: RUN, trouble: '一直没有自动压缩？看“上下文”里离阈值还差多少，差一点就到“接线”把“自动压缩阈值”调低一些。', done: now => practisedIn(now, 4, here(now)) },
      ],
    },
    {
      title: '交付公告', stamp: '一条没落', round: 5, opens: [], page: 'sessions',
      teach: '这次的任务用给定的原文，一个字都不能改。前面交代的要求，有的早就换成摘要了。公告的格式和评测看什么，随手查里有。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'notice', text: '点“使用示例文字”，不要改，开始运行', hint: '', go: 'sessions', help: { does: 'run', letter: RAIN_NOTICE_PROMPT }, done: now => ranWith(here(now), RAIN_NOTICE_PROMPT) },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', trouble: '没通过？先看现在用的摘要里有没有那条要求，没有就换一份留得多的设置，或者在会话里再说一遍。', done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  repairs: [
    // 跑完却没停下，多半是她这次没把资料读全。
    { id: 'read-both', from: 2, until: 2, text: '再跑一次，让她两份都读', hint: '用示例文字，让她一次读完《客人来信》和《线路记录》。', go: 'sessions', help: RUN, needed: now => { const archive = here(now), last = archive?.reports.at(-1); return !overflowed(now) && !!archive && last?.status === 'completed' && completedRuns(archive).length >= 3; } },
  ],
};
