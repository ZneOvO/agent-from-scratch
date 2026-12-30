// 第六关“暴雨夜”的五个任务。文字照抄 docs/plans/learner-experience/level-06-canvas-spec.md 附录一，要改先改那里；
// 和模块“上下文压缩”有关的几句，照 modules-tasks.md 第五节。
// 任务 1–5 对着后端第 1–5 轮。任务 2 先照现在的样子读到放不下（trial，只认因为超出窗口停下的那次），再接写摘要的那一串。
// 接线的步骤只说要做到什么，不说谁接到谁；接出效果就打勾，用的是哪一张卡不管（../wiring-help.ts）。
// 资料是十三小份，读到第几份满每个模型不一样，所以带数字的话都照记录写，不写死。
import { sessionContextView, thresholdTokens, usedTokens } from '@agent-learning/contracts';
import type { SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { automaticThreshold } from '../../../../../../packages/authoring/src/component-group';
import { isRereadLetter, keptRequirements, nextPiece, nextToReread, piecesRead, piecesReadIn, RAIN_NIGHT_INPUTS, TEACHING_WINDOW_TOKENS, unreadPieces } from '../../../../../../packages/levels/src/context-management';
import { RAIN_NIGHT_PIECES } from '../../../../../../packages/levels/src/rain-night';
import { RAIN_NOTICE_PROMPT } from '../../../../../../packages/levels/src/rain-notice';
import { completedRuns, runSolution } from '../../../../../../packages/levels/src/session-level';
import { contextUsage, formatTokens, messageTokens } from '../../../context/context-usage';
import { keptModule } from '../../../editor/modules';
import type { SessionGuidedLevel, SessionGuideNow } from '../guide';
import { lastRun, moduleSight, moduleStep, practisedIn, wiredWell } from '../guide';
import { readUrlOf, runSteps } from '../run-steps';
import type { RunCallStep } from '../run-steps';
import { wiringGap } from '../wiring-help';
import { carriedRepairs, mend, wire } from '../wiring-steps';
import { triedRecord } from '../trial-columns';
import { contentNow } from './content-now';
import { compactedAt, pieceIndexes, pieceOf } from './record';

const OVERFLOW = 'CONTEXT_WINDOW_EXCEEDED';
const here = (now: SessionGuideNow) => now.archive;
/** 这个会话里，因为超出窗口停下的那次运行。 */
const overflowOf = (archive: SessionArchive | null) => archive?.reports.find(report => report.diagnostics.some(item => item.code === OVERFLOW)) ?? null;
/** 任务 2 先跑的那次记在这个名下。 */
const FULL = 'full';
export const overflowed = (now: SessionGuideNow): boolean => FULL in now.trials || now.archives.some(archive => overflowOf(archive) !== null);
const compactions = (archive: SessionArchive | null, trigger: 'manual' | 'trial' | 'automatic') => archive?.context?.compactions.filter(record => record.trigger === trigger) ?? [];
/** “试两种设置”里第几栏（设置 1 是 0，设置 2 是 1）试出来过。把设置 1 改一改再试，还是设置 1。 */
const triedColumn = (now: SessionGuideNow, index: number) => triedRecord(compactions(here(now), 'trial'), now.tried ?? [], index) !== null;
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
/** 第一份资料现在占了多少：和右边“现在”那一页是同一份、同一种算法，两处的数才一样。 */
function firstPieceTokens(archive: SessionArchive | null): number | null {
  if (!archive) return null;
  const view = sessionContextView(archive), content = contentNow(archive, { messages: view.messages, usedTokens: usedTokens(view.usage) }), part = contextUsage(content.request, content.usage).parts.find(item => item.id === 'toolResult');
  const at = part?.messages.findIndex(message => pieceOf(readUrlOf(message.content ?? '') ?? '')?.index === 1) ?? -1;
  return part && at >= 0 ? messageTokens(part)[at]! : null;
}
/** 任务 4 那次自动压缩的运行：读到第几份压缩的、压缩了几次、这一趟读了几份。 */
function tidiedRun(archive: SessionArchive | null): { at: number | null; times: number; read: number } | null {
  const record = compactions(archive, 'automatic').at(-1);
  if (!archive || !record) return null;
  const steps = runSteps(archive, record.runId, TEACHING_WINDOW_TOKENS);
  return { at: compactedAt(steps) ?? null, times: steps.filter(step => step.kind === 'compaction').length, read: new Set(pieceIndexes(steps)).size };
}
const times = (count: number) => count === 1 ? '一次' : ` ${count} 次`;
const room = (now: SessionGuideNow) => { const percent = now.solution ? automaticThreshold(now.solution) : null; return percent === null ? null : { percent, tokens: thresholdTokens(TEACHING_WINDOW_TOKENS, percent) }; };
/** 这次运行用的是不是重读的信：从第一份起的、接着读的都算。 */
const reread = (archive: SessionArchive, runId: string) => archive.inputs.some(input => input.consumedByRunId === runId && isRereadLetter(input.text));
/** 最后一次运行，如果它是任务 4 的重读。 */
const lastReread = (archive: SessionArchive | null) => { const last = archive?.reports.at(-1); return archive && last && reread(archive, last.runId) ? last : null; };
/** 任务 4 的两步接线都做到了。没做到以前，读到一半停了也先去接线，不叫人去调阈值、换设置。 */
const wiredTidy = (now: SessionGuideNow) => wiredWell(now, ['check', 'compact']);
/** 那次运行用的方案，这两步接对了没有。接错了的那次放不下、没压缩，是线的事，不是阈值的事。没想到的接法，真跑出了效果的也算接对。 */
const tidyThen = (now: SessionGuideNow, solution: SolutionSpec | null) => wiredWell({ solution, archives: now.archives }, ['check', 'compact']);
const overflowedAt = (report: { diagnostics: readonly { code: string }[] }) => report.diagnostics.some(item => item.code === OVERFLOW);
/** 现在的上下文里有没有该读的下一份的地址。都读完了也算有。 */
const knowsNext = (archive: SessionArchive, round: number) => { const next = nextPiece(round, archive); return !next || sessionContextView(archive).messages.some(message => message.content?.includes(next.url)); };
/** 叫人双击“检查用量”的话：收在模块里的，先说在哪。拿在外面接也行，那时照原样说。 */
const checkInside = (now: SessionGuideNow) => { const check = now.solution?.agents[0]!.flow.nodes.find(node => node.kind === 'context.check'); return !!check && !!keptModule(moduleSight(now).groups, 'compaction')?.nodeIds.includes(check.id); };
const reachCheck = (now: SessionGuideNow, text: string) => checkInside(now) ? text.replace('双击“检查用量”', '到“上下文压缩”里双击“检查用量”') : text;
/** “先看一眼用量”只检查“没超过”这一路。“超过”是下一步。 */
function onlyOutside(now: SessionGuideNow): boolean {
  if (!now.solution || wiredWell(now, 'check')) return false;
  const layers = wiringGap(now.solution, 'check', undefined, moduleSight(now).groups)?.layers; return !!layers && layers.outside && !layers.inside.length;
}
const LOW = '一直没有自动压缩？看右边离阈值还差多少。差一点，就双击“检查用量”调低一些。', TIGHT = '这一步读进来的比留的余地还多，所以看过了还是放不下。双击“检查用量”调低，再用示例文字接着读。', IDLE = '用量一直没到阈值，所以没压缩。双击“检查用量”调低一些，再用示例文字读一遍。';
/** 演示里“帮我做这一步”：在选中的会话上，用“示例文字”那封跑一次。 */
const RUN = { does: 'run' } as const;

export const levelSixGuide: SessionGuidedLevel = {
  levelId: 'context-management',
  problems: [
    { id: 'full', text: '上下文满了，就放不下新的', appears: { after: 0 }, notes: [{ after: 1, text: '每跑一次，旧的都整个再递一遍。' }], solvedBy: 2 },
    // 试完设置 1 才冒出来。
    { id: 'short', text: '摘要写太短，交代过的事会丢', appears: { task: 3, step: 'trial-a' }, solvedBy: 3 },
    // 任务 4 开始时添。
    { id: 'watch', text: '每次都要您盯着压缩', appears: { after: 3 }, solvedBy: 4 },
  ],
  tasks: [
    {
      title: '看懂上下文', stamp: '看清了', round: 1, opens: [], page: 'sessions',
      teach: '每次叫她，她只看得到这一次递过去的东西，合起来叫上下文。\n一次能递多少有上限，叫窗口。真的模型大得多，这一关设成 12,000 token，才看得见装满。\ntoken 是模型数字数的单位。同样的字，不同的模型数出来不一样多。',
      learned: '模型每次只看这一次递过去的。读过的资料，下次照样整个再递一遍，上下文越来越满。',
      steps: [
        { id: 'read-log', text: '新建一个会话，用示例文字让她读第一份资料', hint: '', go: 'sessions', help: RUN, done: now => { const archive = here(now); return !!archive && completedRuns(archive).length > 0 && piecesRead(archive).some(piece => piece.index === 1); } },
        { id: 'look', text: '看看这一份占了多少', hint: '在右边的“上下文”里。', hintNow: now => { const tokens = firstPieceTokens(here(now)); return tokens === null ? null : `这一份约占 ${formatTokens(tokens)}，窗口一共 ${formatTokens(TEACHING_WINDOW_TOKENS)}。`; }, go: 'sessions', look: 'context', bubble: { at: 'parts', title: '她手里有什么，各占多少', lines: ['“工具结果”就是刚读回来的那一份。', '点开一行，能看原文。'] } },
        { id: 'again', text: '用新的示例文字再跑一次，这次不读资料', hint: '', go: 'sessions', help: RUN, done: now => { const archive = here(now); return !!archive && completedRuns(archive).length >= 2; } },
        { id: 'browse', text: '用“上一次”“下一次”翻看，找找那一份还在不在', hint: '', said: '资料没再读，照样又递了一遍。', go: 'sessions', look: 'browse', bubble: { at: 'turns', title: '再看一眼“工具结果”', lines: ['换了一次，那一份还在里面。'], needs: 'turned', first: '点“上一次”，翻到前面那次看看。' } },
      ],
    },
    {
      title: '写成摘要', stamp: '写成摘要', round: 2, opens: ['context.split', 'context.update'], page: 'sessions',
      teach: '先照现在的样子，让她一份接一份往下读，看能读到第几份。',
      seen: '放不下了，运行停下。读到的都已经存进会话，再跑一次还是放不下。',
      seenNow: now => { const full = now.archives.map(fullAt).find(Boolean); return full ? `她${full.again ? '重读' : '读'}到第 ${full.index} 份，放不下了，运行停下。读到的都已经存进会话，再跑一次还是放不下。` : null; },
      after: '放不下了，就把旧的写成一份摘要，以后带着摘要接着干。这叫压缩。\n摘要也是模型写的：再叫一次 LLM Call，让它读旧的。\n先单独接成一串，不用接进循环。您点“压缩”，就从头走它一遍。',
      learned: '没有压缩，满了只能停。压缩就是再叫一次模型，把旧内容写成摘要。原文还在会话里。',
      steps: [
        { id: 'fill', text: '用示例文字让她顺着往下读', hint: '看右边：每读一份，涨一截。', go: 'sessions', trial: { key: FULL, only: 'overflow' } },
        wire('summary', 'wire-summary', '把旧内容写成摘要', '旧的交给模型写，最近的原样留下，写好了一起换上去。', '要三张：划分历史、再放一张 LLM Call、应用摘要。执行线从左到右走一遍，再看每张要什么。'),
        // 外面一根线都不用接：单独点“压缩”就能用。画布上有两张 LLM Call，说清收哪一张。
        { id: 'collect', text: '把这一串收成一个模块', hint: '划分、写摘要、换上去，是同一件事。它叫“上下文压缩”。', trouble: '要收三张：划分历史、写摘要的那张 LLM Call、应用摘要。叫她的那张 LLM Call 留在外面。', ...moduleStep({ does: 'collect', module: 'compaction' }) },
        { id: 'compact', text: '点“压缩”，看前后差多少', hint: '', go: 'sessions', help: { does: 'compact' }, trouble: '按钮是灰的？点它下面的“接线页”，标着“需检查”的卡，双击看是哪里不对。', done: now => compactions(here(now), 'manual').length > 0,
          // 摘要里有没有该接着读的那一份的地址：照记录写，说清是第几份。旧的只到前一份，摘要里写着的常常是最后读的那一份。十三份都读完了就不用说。
          saidNow: now => { const archive = here(now), record = compactions(archive, 'manual').at(-1), next = archive && unreadPieces(archive)[0]; if (!archive || !record || !next) return null; const last = next.index - 1; return `她读到第 ${last} 份。第 ${next.index} 份的地址，${record.summary.includes(next.url) ? '摘要里留着。' : knowsNext(archive, 2) ? `摘要里没写，好在第 ${last} 份的原文还留着，末尾就有。` : '摘要里没写，留下的内容里也没有。接着读的时候，示例文字会替您补上。'}`; } },
        { id: 'go-on', text: '用新的示例文字接着干', hint: '', go: 'sessions', help: RUN, done: now => practisedIn(now, 2, here(now)) },
      ],
    },
    {
      title: '取舍', stamp: '留下要紧的', round: 3, opens: [], page: 'sessions',
      teach: '先把两种设置各试一次，看看各留下了哪些要求。想知道哪一项起作用，可以只改那一项再试。\n原文一直在会话里，所以能撤销，换一种设置重来。\n有的产品留最近一段原文，有的留您说过的原话。',
      learned: '摘要短了会丢东西。要紧的要求，留下原话。',
      steps: [
        { id: 'undo', text: '点“撤销”，回到压缩以前', hint: '', go: 'sessions', help: { does: 'undo' }, done: now => { const archive = here(now); return !!archive?.context && !compactions(archive, 'manual').some(record => archive.context!.applied.includes(record.compactionId)); } },
        { id: 'trial-a', text: '点“试两种设置”，把设置 1 试一次', hint: '', go: 'sessions', help: { does: 'try', index: 0 }, done: now => triedColumn(now, 0) },
        { id: 'trial-b', text: '再把设置 2 试一次', hint: '', go: 'sessions', help: { does: 'try', index: 1 }, done: now => triedColumn(now, 1) },
        { id: 'compare', text: '比一比大小，看要求清单各丢了哪几条', hint: '', go: 'sessions', look: 'context', bubble: { at: 'trials', title: '哪几条丢了', lines: ['先看补偿天数，哪一次改过？再找下一份资料的地址。打叉的内容没留下。'], needs: 'both', first: '两种设置，各点一次“试一次”。' } },
        { id: 'use', text: '挑一份，点“用这份”', hint: '以后自动压缩也照它来。没留下一份地址的，读到一半压缩了，她就接不上。', go: 'sessions', help: { does: 'choose' }, done: now => practisedIn(now, 3, here(now)) },
      ],
    },
    {
      title: '自动压缩', stamp: '自己压缩', round: 4, opens: ['context.check'], page: 'kernel',
      // 对照：任务 2 那次读到一半满了就停，这次快满时她自己压缩，接着读完。
      compare: {
        before: '装满那次', after: '这次', missing: '装满那次的记录没有了',
        runs: now => {
          const full = now.archives.flatMap(archive => { const report = overflowOf(archive); return report ? [{ agentSessionId: archive.session.agentSessionId, runId: report.runId, at: report.createdAt }] : []; }).sort((x, y) => x.at.localeCompare(y.at))[0];
          return { before: full ? { agentSessionId: full.agentSessionId, runId: full.runId } : null, after: lastRun(now, (archive, runId) => compactions(archive, 'automatic').some(record => record.runId === runId)) ?? lastRun(now, (archive, runId) => compactions(archive, 'automatic').length > 0 && reread(archive, runId)) };
        },
      },
      teach: '靠人盯着会忘。真的产品都留一段余地，快满了就自己压缩。\n她一次运行里要叫好几次模型，哪一次都可能满。所以每次叫她之前，都要看一眼。',
      learned: '靠人盯着会忘。每次叫模型之前看一眼用量，快满了就先压缩，再接着转。留的余地，要放得下最大的一步。',
      steps: [
        // 任务 2 必须收成模块，所以“上下文压缩”一定在，只写进到里面这一种说法；要接的分里外两头。
        { ...wire('check', 'wire-check', '每次叫她之前，先看一眼用量', '进到“上下文压缩”里改。没超过，照常叫她。', '里面：拿一张“检查用量”，一进来先经过它，没超过就出去。里面那张 LLM Call 只写摘要，叫她的那张在外面。外面：循环历史现在是直接叫她的，让它先经过“上下文压缩”，没超过再去叫她。每一圈都从这里过，一张就够。'),
          hintNow: now => onlyOutside(now) ? '“没超过”这一路在里面接好了。回到外面，每次叫她之前，先经过“上下文压缩”。' : null },
        wire('compact', 'wire-compact', '超过了，先压缩，再接着转', '压缩的那一串已经搭好了，把它接进来。里面接好，外面也要接上。', '里面：超过了去“划分历史”，“应用摘要”换好以后到“压缩完”。外面：循环历史接到“进入”，“没超过”去叫她，“压缩完”再转一圈，和资料取回来以后去的是同一个地方。'),
        { id: 'reread', text: '用示例文字让她把十三份重读一遍', hint: '摘要里没有细节，只好再查一遍。这就是压缩的代价。', go: 'sessions', help: RUN, trouble: LOW, troubleNow: now => reachCheck(now, LOW), done: now => { const archive = here(now); return !!archive && completedRuns(archive).some(({ report, solution }) => reread(archive, report.runId) && tidyThen(now, solution)); } },
        {
          id: 'compare', text: '和装满那次比一比', hint: '比的是递给她的东西。那次读到一半放不下，停了。这次快满时，她自己压缩了。', go: 'sessions', look: 'compare',
          hintNow: now => {
            const full = now.archives.map(fullAt).find(Boolean), tidy = now.archives.map(tidiedRun).find(Boolean);
            if (!full || !tidy) return null;
            return `比的是递给她的东西。那次${full.again ? '重读' : '读'}到第 ${full.index} 份放不下，停了。这次${tidy.at === null ? '' : `读到第 ${tidy.at} 份快满，`}她自己压缩了${times(tidy.times)}，${tidy.read >= RAIN_NIGHT_PIECES.length ? '十三份都读完了' : `读了 ${tidy.read} 份`}。`;
          },
        },
      ],
    },
    {
      title: '交付公告', stamp: '一条没落', round: 5, opens: [], page: 'sessions',
      teach: '前面的要求有些已经换成了摘要。用“示例文字”原样写一次公告，看她还记不记得。\n没通过？可以在原会话里另发一条要求，等她回话，再用“示例文字”原样写一次。格式和评测要求见“随手查”。',
      learned: '活儿一长，上下文总会满。快满了就写成摘要，要紧的要求留下原话，她才能接着干，还不忘事。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'notice', text: '用示例文字跑一次，不要改', hint: '', go: 'sessions', help: { does: 'run', letter: RAIN_NOTICE_PROMPT }, done: now => ranWith(here(now), RAIN_NOTICE_PROMPT) },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', trouble: '先对照退回的原因，看她还记不记得那条要求。要补充，回原会话单独发一条。等她回话，再用“示例文字”写一次，选新公告评测。', troubleNow: now => missingNote(here(now)), done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  repairs: [
    ...carriedRepairs(6),
    // 任务 2：没满就停了。十三份都读完了（数得特别省的模型），就从头再读一遍；没读完，就接着读。示例文字由后端按记录给。
    {
      id: 'read-again', from: 2, until: 2, text: '让她从头再读一遍', hint: '这个模型数得省，十三份都放下了。再读一遍，看它什么时候满。', go: 'sessions', help: RUN,
      hintNow: now => { const archive = here(now), used = archive && usedTokens(sessionContextView(archive).usage); return used ? `这个模型数得省，十三份都放下了，用了 ${formatTokens(used)}。再读一遍，看它什么时候满。` : null; },
      needed: now => { const archive = here(now); return !overflowed(now) && reportsWith(archive, RAIN_NIGHT_INPUTS.readOn, RAIN_NIGHT_INPUTS.readAgain).length > 0 && unreadPieces(archive!).length === 0; },
    },
    {
      id: 'read-more', from: 2, until: 2, text: '再跑一次，让她接着读', hint: '她还没读完，也没满。示例文字里写着下一份。', go: 'sessions', help: RUN,
      needed: now => { const archive = here(now); return !overflowed(now) && reportsWith(archive, RAIN_NIGHT_INPUTS.readOn).length > 0 && unreadPieces(archive!).length > 0; },
    },
    mend('summary', 'mend-summary', 3, '把写摘要的那一串接回去', '划分历史、LLM Call、应用摘要，断了一处。'),
    mend(['check', 'compact'], 'mend-check', 5, '把“检查用量”接回去', '每次叫她之前先看用量，超过了先压缩。'),
    // 任务 4：重读那次以后还差什么。先看最要紧的。
    {
      // 看过了还是放不下：看的是上一次的用量，这一步读进来的比留的余地还大。
      id: 'lower-threshold', from: 4, until: 4, text: '把阈值调低', hint: TIGHT, go: 'kernel',
      hintNow: now => {
        const archive = here(now), last = lastReread(archive), limit = room(now), steps = archive && last ? calls(archive, last.runId) : [], grew = steps.length > 1 ? steps.at(-1)!.tokens - steps.at(-2)!.tokens : null;
        return reachCheck(now, limit && grew !== null && grew > 0 ? `这一步涨了 ${formatTokens(grew)}，${grew > TEACHING_WINDOW_TOKENS - limit.tokens ? `比留的余地 ${formatTokens(TEACHING_WINDOW_TOKENS - limit.tokens)} 还多` : `留的余地是 ${formatTokens(TEACHING_WINDOW_TOKENS - limit.tokens)}`}，所以看过了还是放不下。双击“检查用量”调低，再用示例文字接着读。` : TIGHT);
      },
      needed: now => { const archive = here(now), last = lastReread(archive); return !!last && overflowedAt(last) && wiredTidy(now) && tidyThen(now, runSolution(archive!, last)); },
    },
    {
      // 读完了却没压缩：数得特别省的模型，十三份读完还没到阈值。
      id: 'lower-threshold-idle', from: 4, until: 4, text: '把阈值调低一些，再读一遍', hint: IDLE, go: 'kernel',
      hintNow: now => {
        const archive = here(now), last = lastReread(archive), limit = room(now), most = archive && last ? Math.max(0, ...calls(archive, last.runId).map(step => step.tokens)) : 0;
        if (!limit || !most) return reachCheck(now, IDLE);
        const fits = Math.floor(most / TEACHING_WINDOW_TOKENS * 20) * 5, lower = Math.max(50, fits < limit.percent ? fits : limit.percent - 5);
        return `这次最多用到 ${formatTokens(most)}，阈值是 ${formatTokens(limit.tokens)}，所以没压缩。${checkInside(now) ? '到“上下文压缩”里双击“检查用量”，' : ''}调到 ${lower}% 再试。`;
      },
      needed: now => { const archive = here(now), last = lastReread(archive); return !!last && last.status === 'completed' && compactions(archive, 'automatic').length === 0 && !nextToReread(archive!) && wiredTidy(now) && tidyThen(now, runSolution(archive!, last)); },
    },
    {
      // 读到一半接不上了：挑的是设置 1，或者摘要没留地址。
      id: 'lost-way', from: 4, until: 4, text: '换一份留得多的设置，再跑一次', hint: '摘要里没留下一份的地址。点“试两种设置”换一份留得多的。示例文字里已经替您补上了地址。', go: 'sessions',
      needed: now => { const archive = here(now), last = lastReread(archive); return !!last && !overflowedAt(last) && compactions(archive, 'automatic').length > 0 && !!nextToReread(archive!) && !knowsNext(archive!, 4) && wiredTidy(now); },
    },
    {
      // 她读了几份就回话了，或者一趟的次数用完了。
      id: 'read-rest', from: 4, until: 4, text: '让她接着读完', hint: '她还没读完。示例文字里写着下一份，再跑一次。', go: 'sessions', help: RUN,
      needed: now => { const archive = here(now), last = lastReread(archive); return !!last && !overflowedAt(last) && (!!nextToReread(archive!) || unreadPieces(archive!).length > 0) && wiredTidy(now); },
    },
  ],
};
/** 交付没通过时：现在的上下文里少了哪几条要求（清单前 6 条；“下一份资料的地址”和交付无关，不查）。都在就是 null。 */
export function missingNote(archive: SessionArchive | null): string | null {
  if (!archive || !archive.history.groups.length) return null;
  const missing = keptRequirements(sessionContextView(archive).messages).filter(item => !item.kept).map(item => item.label);
  return missing.length ? `她现在看不到这几条：${missing.join('、')}。她不知道的，公告里就不会有。在“试两种设置”里换一份留得多的，或者在原会话里单独补充这几条。最后用原样的“示例文字”写公告，选新公告评测。` : null;
}
