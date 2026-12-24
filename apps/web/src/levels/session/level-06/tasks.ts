// 第六关“暴雨夜”的六个任务。文字照抄 docs/plans/browser-only/level-06-redesign-spec.md 第七节（没提到的照 levels-05-08-redesign-spec.md 第五节），要改先改那里。
// 任务 1、3、4、5、6 对着后端第 1–5 轮；任务 2 “装满了”由页面判断：有一次运行因为超出窗口停下。
// 资料是十三小份，读到第几份满每个模型不一样，所以带数字的话都照记录写，不写死。
import { sessionContextView, thresholdTokens, usedTokens } from '@agent-learning/contracts';
import type { SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { isDataOnlyKind } from '../../../../../../packages/capabilities/src';
import { automaticThreshold, compactionOptionsOf } from '../../../../../../packages/authoring/src/component-group';
import { GROUP, keptRequirements, mainStart, nextPiece, nextToReread, piecesRead, piecesReadIn, RAIN_NIGHT_INPUTS, TEACHING_WINDOW_TOKENS, unreadPieces } from '../../../../../../packages/levels/src/context-management';
import { RAIN_NIGHT_PIECES } from '../../../../../../packages/levels/src/rain-night';
import { RAIN_NOTICE_PROMPT } from '../../../../../../packages/levels/src/rain-notice';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { formatTokens } from '../../../context/context-usage';
import type { SessionGuidedLevel, SessionGuideNow, SessionPortRef } from '../guide';
import { lastRun, practisedByAll, practisedIn } from '../guide';
import { runSteps } from '../run-steps';
import type { RunCallStep } from '../run-steps';
import { pieceOf } from './record';

const OVERFLOW = 'CONTEXT_WINDOW_EXCEEDED';
const here = (now: SessionGuideNow) => now.archive;
/** 这个会话里，因为超出窗口停下的那次运行。 */
const overflowOf = (archive: SessionArchive | null) => archive?.reports.find(report => report.diagnostics.some(item => item.code === OVERFLOW)) ?? null;
export const overflowed = (now: SessionGuideNow): boolean => now.archives.some(archive => overflowOf(archive) !== null);
const compactions = (archive: SessionArchive | null, trigger: 'manual' | 'trial' | 'automatic') => archive?.context?.compactions.filter(record => record.trigger === trigger) ?? [];
/** 用这段示例文字跑完过。 */
const ranWith = (archive: SessionArchive | null, text: string) => !!archive && completedRuns(archive).some(({ report }) => archive.inputs.some(input => input.consumedByRunId === report.runId && input.text.trim() === text.trim()));
/** 这次运行用的是不是这条示例文字。页面会在末尾补一句“下一份是……”，所以只看开头。 */
const began = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim().startsWith(text));
const reportsWith = (archive: SessionArchive | null, ...texts: string[]) => archive?.reports.filter(report => texts.some(text => began(archive, report.runId, text))) ?? [];
const calls = (archive: SessionArchive, runId: string) => runSteps(archive, runId, TEACHING_WINDOW_TOKENS).filter((step): step is RunCallStep => step.kind === 'call');
/** 读到第几份满的：停下那次运行为止，最后读的是哪一份；again 是说这一份以前就读过，这是重读的那一遍。 */
export function fullAt(archive: SessionArchive | null): { index: number; again: boolean } | null {
  const report = overflowOf(archive);
  if (!archive || !report) return null;
  const read = piecesReadIn(archive.history.groups.slice(0, archive.history.groups.findLastIndex(group => group.runId === report.runId) + 1)), last = read.at(-1);
  return last ? { index: last.index, again: read.filter(piece => piece.index === last.index).length > 1 } : null;
}
/** 第一份资料在上下文里占了多少：读到它以后的那次调用里，工具结果分到的 token。 */
function firstPieceTokens(archive: SessionArchive | null): number | null {
  for (const report of archive?.reports ?? []) { const step = calls(archive!, report.runId).find(call => call.readUrls.some(url => pieceOf(url)?.index === 1)); if (step) return step.parts.toolResult ?? null; }
  return null;
}
/** 任务 5 那次自动收桌子的运行：读到第几份收的、收了几次、这一趟读了几份。 */
function tidiedRun(archive: SessionArchive | null): { at: number | null; times: number; read: number } | null {
  const record = compactions(archive, 'automatic').at(-1);
  if (!archive || !record) return null;
  const steps = runSteps(archive, record.runId, TEACHING_WINDOW_TOKENS), first = steps.findIndex(step => step.kind === 'compaction');
  const indexes = (from: number, to: number) => steps.slice(from, to).flatMap(step => step.readUrls.flatMap(url => pieceOf(url)?.index ?? []));
  return { at: indexes(0, first < 0 ? 0 : first + 1).at(-1) ?? null, times: steps.filter(step => step.kind === 'compaction').length, read: new Set(indexes(0, steps.length)).size };
}
const times = (count: number) => count === 1 ? '一次' : ` ${count} 次`;
const room = (now: SessionGuideNow) => { const percent = now.solution ? automaticThreshold(now.solution) : null; return percent === null ? null : { percent, tokens: thresholdTokens(TEACHING_WINDOW_TOKENS, percent) }; };
/** 最后一次运行，和它是不是任务 5 的重读（或者调低阈值以后从头再读的那次）。 */
const lastReread = (archive: SessionArchive | null) => { const last = archive?.reports.at(-1); return archive && last && (began(archive, last.runId, RAIN_NIGHT_INPUTS.reread) || began(archive, last.runId, RAIN_NIGHT_INPUTS.readAgain) && (archive.context?.applied.length || reportsWith(archive, RAIN_NIGHT_INPUTS.reread).length > 0)) ? last : null; };
const overflowedAt = (report: { diagnostics: readonly { code: string }[] }) => report.diagnostics.some(item => item.code === OVERFLOW);
/** 现在的上下文里有没有该读的下一份的地址。都读完了也算有。 */
const knowsNext = (archive: SessionArchive, round: number) => { const next = nextPiece(round, archive); return !next || sessionContextView(archive).messages.some(message => message.content?.includes(next.url)); };
const MAIN_HISTORY = { kind: 'messages.build', except: ['compact-messages'], port: 'history' } as const;
/** 演示里“帮我做这一步”：在选中的会话上，用“示例文字”那封跑一次。 */
const RUN = { does: 'run' } as const;

/**
 * 写便签开头要合的“工具循环”（组件接线细案第六节）：从“循环历史 · 存入历史上下文”沿执行线走一圈，到“检查下一任务”再回来，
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
  // 任务 5 接进来的“检查用量”不算这一圈的：它是后来加的，留在组外面也算合好了。
  return [...ring].filter(id => kinds.get(id) !== 'context.check');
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
  hint: '这一圈先收起来，任务 5 还要打开它接一处。勾上从“循环历史 · 存入历史上下文”到“检查下一任务”那一圈，实际输出留在外面，点“合成一组”，名字用“工具循环”。',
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
      teach: '她只看得到这一次递给她的东西，这些合起来叫上下文，就是她那头的桌子。这一关把桌子设小了：一次最多 12,000 token。模型真实的窗口大得多，设小一点才看得见摆满的过程。token 是模型数字的单位，同样的字，不同的模型数出来不一样多，这里用的是您连的这个模型自己报的数。',
      learned: '模型每次只看这一次递过去的；读过的资料下次照样整个再递一遍，桌子越摆越满。',
      steps: [
        { id: 'new', text: '到“会话”新建一个会话', hint: '', go: 'sessions', help: { does: 'create' }, done: now => now.archives.length > 0 },
        { id: 'read-log', text: '用示例文字跑一次，让她读第一份资料', hint: '', go: 'sessions', help: RUN, done: now => { const archive = here(now); return !!archive && completedRuns(archive).length > 0 && piecesRead(archive).some(piece => piece.index === 1); } },
        { id: 'look', text: '看看“上下文”里这一份占了多少', hint: '', hintNow: now => { const tokens = firstPieceTokens(here(now)); return tokens === null ? null : `这一份占了 ${formatTokens(tokens)}，桌子一共 ${formatTokens(TEACHING_WINDOW_TOKENS)}。`; }, go: 'sessions', look: 'context', bubble: { at: 'parts', title: '她手里有什么，各占多少', lines: ['“工具结果”就是刚读回来的那一份。', '点开一行，能看原文。'] } },
        { id: 'again', text: '用新的示例文字再跑一次，这次不读资料', hint: '', go: 'sessions', help: RUN, done: now => { const archive = here(now); return !!archive && completedRuns(archive).length >= 2; } },
        { id: 'browse', text: '用“上一次”“下一次”翻看，找找那一份还在不在', hint: '资料没再读，照样又递了一遍。', go: 'sessions', look: 'browse', bubble: { at: 'turns', title: '再看一眼“工具结果”', lines: ['换了一次，那一份还在里面。'], needs: 'turned', first: '点“上一次”，翻到前面那次看看。' } },
      ],
    },
    {
      title: '装满了', stamp: '装满了', round: 2, opens: [], page: 'sessions',
      teach: '先照现在的样子，让她顺着往下读，看能读到第几份。',
      learned: '上下文有上限，满了就停；再试也没用，旧东西都还在。',
      complete: now => now.round > 2 || overflowed(now) || practisedByAll(now, 2),
      steps: [
        {
          id: 'fill', text: '用示例文字让她顺着往下读', hint: '看“最近一次运行，每次递给她多少”：每读一份，涨一截。', go: 'sessions', help: RUN, done: overflowed,
          said: '放不下了，这次运行停下，那次回答没有保存。读到的资料已经存进会话，所以再试一次还是放不下。',
          saidNow: now => { const full = fullAt(here(now)); return full ? `她${full.again ? '重读' : '读'}到第 ${full.index} 份，桌子满了，这次运行停下，那次回答没有保存。读到的资料已经存进会话，所以再试一次还是放不下。` : null; },
        },
        { id: 'retry', text: '再点一次“开始运行”，看是不是还放不下', hint: '可以跳过。', go: 'sessions', skippable: true, help: RUN, done: now => { const archive = here(now), full = overflowOf(archive); return !!full && archive!.reports.some(report => report.createdAt > full.createdAt); } },
        {
          id: 'look', text: '看看“上下文”里谁占得最多', hint: '', go: 'sessions', look: 'context', bubble: { at: 'parts', title: '哪一行最多', lines: ['看右边那几个数，最大的那行就是占得最多的。'] },
          // 收尾那句照记录写的话：读到第几份满，换一个模型会不一样。
          saidNow: now => { const full = fullAt(here(now)); return full ? `${full.again ? `这个模型把十三份都摆下了，重读到第 ${full.index} 份才满` : `这个模型读了 ${full.index} 份就满了`}。换一个模型，这个数会不一样。` : null; },
        },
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
        { id: 'compact', text: '在“上下文”里点“压缩”，看前后差多少', hint: '', go: 'sessions', help: { does: 'compact' }, trouble: '点“压缩”说没接好？看接线页右边的“需要修改”。', done: now => compactions(here(now), 'manual').length > 0,
          // 便签上有没有下一份的地址：照记录写。十三份都读完了就不用说。
          saidNow: now => { const archive = here(now), record = compactions(archive, 'manual').at(-1), next = archive && unreadPieces(archive)[0]; if (!archive || !record || !next) return null; return record.summary.includes(next.url) ? `她读到第 ${next.index - 1} 份，便签上留着下一份的地址。` : knowsNext(archive, 2) ? '便签上没写下一份的地址，好在最后读的那一份原文还留着。' : '便签上没写下一份的地址，留下的内容里也没有。接着读的时候，示例文字会替您补上。'; } },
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
        { id: 'compare', text: '比一比大小，看要求清单各丢了哪几条', hint: '甲、乙并排放着。', go: 'sessions', look: 'context', bubble: { at: 'trials', title: '哪几条丢了', lines: ['大小在上面，打叉的是摘要里没留下的。'], needs: 'both', first: '甲、乙各点一次“试一次”。' } },
        { id: 'use', text: '挑一份，点“用这份”', hint: '选了哪份，以后自动压缩也照它来。甲没留下一份的地址，读到一半收了桌子，她就接不上了。', go: 'sessions', help: { does: 'choose' }, done: now => practisedIn(now, 3, here(now)) },
      ],
    },
    {
      title: '自动压缩', stamp: '自己收桌子', round: 4, opens: ['context.check'], page: 'kernel',
      // 对照：任务 2 那次读到一半满了就停，这次快满时她自己收桌子，接着读完。
      compare: {
        before: '任务 2 那次', after: '这次', missing: '任务 2 那次的记录没有了',
        runs: now => {
          const full = now.archives.flatMap(archive => { const report = overflowOf(archive); return report ? [{ agentSessionId: archive.session.agentSessionId, runId: report.runId, at: report.createdAt }] : []; }).sort((x, y) => x.at.localeCompare(y.at))[0];
          return { before: full ? { agentSessionId: full.agentSessionId, runId: full.runId } : null, after: lastRun(now, (archive, runId) => compactions(archive, 'automatic').some(record => record.runId === runId)) };
        },
      },
      teach: '真实的产品都留一段余地，用量超过阈值就自动压缩。每次叫她之前，看上一次真实用量的组件叫检查用量：没超过就照常叫她，超过就先写便签，再拿整理后的内容接着干。它要放在循环里面，因为桌子是在一趟里面一点一点摆满的。',
      learned: '靠人盯着会忘；检查用量在每次叫模型之前看一眼，快满时自动压缩；阈值要留得下最大的一步。',
      steps: [
        { id: 'wire-loop', text: '让循环每转一圈都先过检查用量', hint: '勾上“更换已有连接”，把“循环历史”的“继续”改接“检查用量”。要接的端口在“工具循环”组里，先替您展开了。', go: 'kernel', wire: [{ kind: 'history.read', port: 'next' }] },
        { id: 'wire-under', text: '没超过，照常叫她', hint: '“检查用量”的“没超过”→“LLM Call”。', go: 'kernel', wire: [{ kind: 'context.check', port: 'under' }] },
        { id: 'wire-over', text: '超过，先写便签', hint: '“检查用量”的“超过”→“LLM Call · 压缩”。', go: 'kernel', wire: [{ kind: 'context.check', port: 'over' }] },
        { id: 'wire-update', text: '便签写好，重新开工', hint: '“更新上下文”的“继续”→“循环历史 · 存入历史上下文”。', go: 'kernel', wire: [{ node: 'compact-update', port: 'next' }] },
        { id: 'reread', text: '用示例文字让她把十三份重读一遍，核对原文', hint: '摘要里没有细节，只好把资料再查一遍。这就是压缩的代价。看“最近一次运行，每次递给她多少”。', go: 'sessions', help: RUN, trouble: '一直没有自动压缩？看“上下文”里离阈值还差多少，差一点就到“接线”把“自动压缩阈值”调低一些。', done: now => { const archive = here(now); return !!archive && completedRuns(archive).some(({ report }) => began(archive, report.runId, RAIN_NIGHT_INPUTS.reread)); } },
        {
          id: 'compare', text: '点“对照”，看任务 2 那次', hint: '同样是顺着读：那次读到一半放不下，停了；这次快满时她自己收了桌子。', go: 'sessions', look: 'compare',
          hintNow: now => {
            const full = now.archives.map(fullAt).find(Boolean), tidy = now.archives.map(tidiedRun).find(Boolean);
            if (!full || !tidy) return null;
            return `同样是顺着读：那次${full.again ? '重读' : '读'}到第 ${full.index} 份放不下，停了；这次${tidy.at === null ? '' : `读到第 ${tidy.at} 份快满，`}她自己收了${times(tidy.times)}桌子，${tidy.read >= RAIN_NIGHT_PIECES.length ? '十三份都读完了' : `读了 ${tidy.read} 份`}。`;
          },
        },
      ],
    },
    {
      title: '交付公告', stamp: '一条没落', round: 5, opens: [], page: 'sessions',
      teach: '这次的任务用给定的原文，一个字都不能改。前面交代的要求，有的早就换成摘要了。公告的格式和评测看什么，随手查里有。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'notice', text: '点“示例文字”，不要改，开始运行', hint: '', go: 'sessions', help: { does: 'run', letter: RAIN_NOTICE_PROMPT }, done: now => ranWith(here(now), RAIN_NOTICE_PROMPT) },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', trouble: '没通过？先看现在用的摘要里有没有那条要求，没有就换一份留得多的设置，或者在会话里再说一遍。', troubleNow: now => missingNote(here(now)), done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  repairs: [
    // 任务 2：没满就停了。十三份都读完了（数得特别省的模型），就从头再读一遍；没读完，就接着读。示例文字由后端按记录给。
    {
      id: 'read-again', from: 2, until: 2, text: '让她从头再读一遍，核对时间', hint: '十三份都摆下了，桌子还没满。真实的活儿不会正好停在十三份：再读一遍，看它什么时候满。', go: 'sessions', help: RUN,
      hintNow: now => { const archive = here(now), used = archive && usedTokens(sessionContextView(archive).usage); return used ? `这个模型数得省，十三份都摆下了，用了 ${formatTokens(used)}。真实的活儿不会正好停在十三份：再读一遍，看它什么时候满。` : null; },
      needed: now => { const archive = here(now); return !overflowed(now) && reportsWith(archive, RAIN_NIGHT_INPUTS.readOn, RAIN_NIGHT_INPUTS.readAgain).length > 0 && unreadPieces(archive!).length === 0; },
    },
    {
      id: 'read-more', from: 2, until: 2, text: '再跑一次，让她接着读', hint: '她还没读完，桌子也没满。示例文字里写着该读的下一份。', go: 'sessions', help: RUN,
      needed: now => { const archive = here(now); return !overflowed(now) && reportsWith(archive, RAIN_NIGHT_INPUTS.readOn).length > 0 && unreadPieces(archive!).length > 0; },
    },
    // 任务 5：重读那次以后还差什么。先看最要紧的。
    {
      // 检查过了还是放不下：检查看的是上一次的用量，这一步读进来的比留的余地还大。
      id: 'lower-threshold', from: 5, until: 5, text: '把自动压缩阈值调低', hint: '检查看的是上一次的用量。这一步读进来的比留的余地还多，所以检查过了还是放不下。到“接线”的“压缩设置”里把阈值调低，再用示例文字接着读。', go: 'kernel',
      hintNow: now => {
        const archive = here(now), last = lastReread(archive), limit = room(now), steps = archive && last ? calls(archive, last.runId) : [], grew = steps.length > 1 ? steps.at(-1)!.tokens - steps.at(-2)!.tokens : null;
        return limit && grew !== null && grew > 0 ? `这一步涨了 ${formatTokens(grew)}，${grew > TEACHING_WINDOW_TOKENS - limit.tokens ? `比留的余地 ${formatTokens(TEACHING_WINDOW_TOKENS - limit.tokens)} 还多` : `留的余地是 ${formatTokens(TEACHING_WINDOW_TOKENS - limit.tokens)}`}。阈值要留得下最大的一步。到“接线”的“压缩设置”里调低，再用示例文字接着读。` : null;
      },
      needed: now => { const last = lastReread(here(now)); return !!last && overflowedAt(last); },
    },
    {
      // 读完了却没收桌子：数得特别省的模型，十三份读完还没到阈值。
      id: 'lower-threshold-idle', from: 5, until: 5, text: '把自动压缩阈值调低一些，再读一遍', hint: '这次她没收桌子：用量一直没到阈值。到“接线”的“压缩设置”里调低一些，再用示例文字读一遍。', go: 'kernel',
      hintNow: now => {
        const archive = here(now), last = lastReread(archive), limit = room(now), most = archive && last ? Math.max(0, ...calls(archive, last.runId).map(step => step.tokens)) : 0;
        if (!limit || !most) return null;
        const fits = Math.floor(most / TEACHING_WINDOW_TOKENS * 20) * 5, lower = Math.max(50, fits < limit.percent ? fits : limit.percent - 5);
        return `这次最多用到 ${formatTokens(most)}，阈值是 ${formatTokens(limit.tokens)}，她没收桌子。调到 ${lower}% 再试。`;
      },
      needed: now => { const archive = here(now), last = lastReread(archive); return !!last && last.status === 'completed' && compactions(archive, 'automatic').length === 0 && !nextToReread(archive!); },
    },
    {
      // 读到一半接不上了：挑的是甲，或者便签没留地址。
      id: 'lost-way', from: 5, until: 5, text: '换一份留得多的设置，再跑一次', hint: '便签上没留下一份的地址。到“试两种设置”换一份留得多的，再跑一次；示例文字里已经替您补上了下一份的地址。', go: 'sessions',
      needed: now => { const archive = here(now), last = lastReread(archive); return !!last && !overflowedAt(last) && compactions(archive, 'automatic').length > 0 && !!nextToReread(archive!) && !knowsNext(archive!, 4); },
    },
    {
      // 她读了几份就回话了，或者一趟的次数用完了。
      id: 'read-rest', from: 5, until: 5, text: '让她接着读完', hint: '她还没读完。示例文字里写着该读的下一份，再跑一次。', go: 'sessions', help: RUN,
      needed: now => { const archive = here(now), last = lastReread(archive); return !!last && !overflowedAt(last) && (!!nextToReread(archive!) || unreadPieces(archive!).length > 0); },
    },
  ],
};
/** 交付没通过时：现在的上下文里少了哪几条要求（清单前 6 条；“下一份资料的地址”和交付无关，不查）。都在就是 null。 */
export function missingNote(archive: SessionArchive | null): string | null {
  if (!archive || !archive.history.groups.length) return null;
  const missing = keptRequirements(sessionContextView(archive).messages).filter(item => !item.kept).map(item => item.label);
  return missing.length ? `现在的桌上没有这几条：${missing.join('、')}。她不知道的，公告里就不会有。在“试两种设置”里换一份留得多的，或者在会话里把这几条再说一遍，然后重新交付。` : null;
}
