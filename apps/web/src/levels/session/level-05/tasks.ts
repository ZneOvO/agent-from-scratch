// 第五关“两位客人同时来”的六个任务。文字照 docs/plans/learner-experience/session-canvas-spec.md 附录一；
// 和模块有关的几步照 modules-tasks.md 第五节“第五关”，两份不一样的以它为准。
// 任务 1–5 对着后端第 1–5 轮，判定不改；任务 1、2 要两位客人都做过，任务 3–5 只看 A。任务 6 “交付小测”由页面判断：评测通过、收好信。
// 任务 2–5 的第一步先在 A 上照现在的样子跑一次（trial），任务 3、4 的“对照”拿它和接好以后的一次并排放。
// 接线的步骤只说要做到什么，不说谁接到谁；接出效果就打勾，用的是哪一张卡不管（../wiring-help.ts）。
// “上下文组装”“工具执行”带进来时一定收着，不能拆开，提示只说进到哪个模块里。回信那条路在外面接；提前收了“答复处理”的，换成叫他进去（early）。
// help 是演示里“帮我做这一步”替做什么；接线和先跑的那一次不用写，照步骤推断（../help.ts）。
import type { SessionArchive } from '@agent-learning/contracts';
import type { SessionGuidedLevel, SessionGuideNow, SessionGuideStep } from '../guide';
import { lastRun, moduleSight, moduleStep, practisedByAll, practisedIn, sessionOfTopic, trialRun, wiredWell } from '../guide';
import { brokenWire } from '../wiring-help';
import type { SessionConnect } from '../wiring-help';
import { papersMade, papersReady } from './works';
import { keptModule } from '../../../editor/modules';
import type { HintEnd } from '../../../editor/sharedcanvas/TeachingCanvas';
import { moduleCardId } from '../../../../../../packages/levels/src/modules';
import type { SessionStep } from '../../../../../../packages/levels/src/session-roles';

const A = 'mailing', B = 'timetable';
const a = (now: SessionGuideNow) => sessionOfTopic(now, A), b = (now: SessionGuideNow) => sessionOfTopic(now, B);
/** 存了输入、还没运行过：第 1 轮的样子。 */
const prepared = (archive: SessionArchive | null) => !!archive && archive.history.groups.length === 0 && archive.inputs.some(input => input.acceptedAt !== null);
/** “再在 A 上跑一次”“B 也跑一次”：这个会话用这一轮的接法跑完过，判定和后端一样。 */
const ranOn = (round: number, topic: 'A' | 'B', id: string, text: string, hint: string): SessionGuideStep => ({ id, text, hint, go: 'sessions', help: { does: 'run', topic: topic === 'A' ? A : B }, done: now => practisedIn(now, round, topic === 'A' ? a(now) : b(now)) });
/** 任务 3、4、5 只看 A：A 照这一轮的接法跑成了，就做完了。B 在任务 2 跑过一次，看两本登记簿不串；它的卷子挪到任务 6 做（负责人 2026-12-26 定的）。 */
const doneOnA = (round: number) => (now: SessionGuideNow): boolean => now.round > round || now.archives.some(archive => archive.session.topic === A && practisedIn(now, round, archive));
/** 先在 A 上照现在的样子跑一次。key 是记在谁名下，对照拿它当“之前”。 */
const trial = (key: string, text: string, hint: string): SessionGuideStep => ({ id: 'trial', text, hint, go: 'sessions', trial: { key, topic: A } });
/** 对照：A 上先跑的那次，和 A 用这一轮的接法跑完的最近一次。先跑的那次跳过了，就没有可比的，不给“对照”。 */
const onA = (round: number, key: string, before: string) => ({ before, after: '接好以后', trial: key, runs: (now: SessionGuideNow) => ({ before: trialRun(now, key), after: lastRun(now, (archive: SessionArchive) => archive.session.agentSessionId === a(now)?.session.agentSessionId && practisedIn(now, round, archive)) }) });

/** 回信以后的几样收成“答复处理”没有。 */
const answered = (now: SessionGuideNow) => !!keptModule(moduleSight(now).groups, 'answer');
/** 接线的一步。trouble 能照现在接到哪了说。 */
const wire = (step: SessionStep, text: string, hint: string, trouble: string | ((now: SessionGuideNow) => string)): SessionGuideStep => ({ id: `wire-${step}`, text, hint, go: 'kernel', connect: step, ...typeof trouble === 'string' ? { trouble } : { troubleNow: trouble } });
/** 回信那条路上的一步：平时在外面接；提前收了“答复处理”，就在它里面，提示和“卡住了”换成这两句。 */
const early = (step: SessionGuideStep, hint: string, trouble: string): SessionGuideStep => ({ ...step, hintNow: now => answered(now) ? hint : null, troubleNow: now => answered(now) ? trouble : null });
const OUTSIDE_CARD = '“保存会话”拿在了外面。取回来的资料在“工具执行”里面，外面拿不到：先把它收进去，再进去接。';
/** 拿出来了、还没有执行线走到的“保存会话”。先接了数据线的也算：照着亮的口，先接的就是“原始响应”。 */
const idleSaves = (now: SessionGuideNow) => { const flow = now.solution?.agents[0]?.flow; return flow?.nodes.filter(node => node.kind === 'session.save' && !flow.edges.some(edge => edge.to === node.id)) ?? []; };
/** “记进登记簿”第一次里外各接一段：接到哪了，“卡住了”就说还差的那一样。取资料那条路上的“保存会话”，是从“工具执行”里走到的那张。 */
function savingTrouble(now: SessionGuideNow): string {
  const flow = now.solution?.agents[0]?.flow, inside = keptModule(moduleSight(now).groups, 'tools')?.nodeIds ?? [], fromOutside = '它要记的“原始响应”，从外面接到模块上，再在里面接给它。';
  const save = flow?.nodes.find(node => node.kind === 'session.save' && flow.edges.some(edge => edge.to === node.id && inside.includes(edge.from)));
  if (!save) {
    // 已经拿出来、还没接的，不再叫他拿一张。
    const taken = idleSaves(now), here = taken.find(node => inside.includes(node.id)); if (taken.length && !here) return OUTSIDE_CARD;
    return `里面那张“更新本轮上下文”做完，现在直接去“再转一圈”。${here ? '让它先经过“保存会话”，再去。' : '拿一张“保存会话”，让它先经过这张。'}${here?.inputs.response ? '' : fromOutside}`;
  }
  if (!inside.includes(save.id)) return OUTSIDE_CARD;
  if (!save.inputs.response) return fromOutside;
  return save.inputs.results ? '记好了，还要去“再转一圈”。' : '取回来的资料也要记：Tool Use 的“工具结果”，在里面接给它。';
}

/** 第一次里外各接一段的那一步，和这时候该亮的两个口。只有这一步亮，后面的都不亮（负责人 2026-12-26 定的）。先亮外面那一段，接上了，等他在里面拿好“保存会话”，再亮里面那一段。都接上了就是 null。 */
export const FIRST_THROUGH = 'wire-save-tool';
export function firstThrough(now: SessionGuideNow): { readonly from: HintEnd; readonly to: HintEnd } | null {
  const nodes = now.solution?.agents[0]?.flow.nodes ?? [], call = nodes.find(node => node.kind === 'llm.call'), tools = keptModule(moduleSight(now).groups, 'tools'); if (!call || !tools) return null;
  const from: HintEnd = { kind: 'llm.call', port: 'response', nodeId: call.id }, save = nodes.find(node => node.kind === 'session.save' && tools.nodeIds.includes(node.id)), port = { nodeId: moduleCardId('tools'), port: 'response' };
  if (save) return save.inputs.response ? null : { from, to: { kind: 'session.save', port: 'response', nodeId: save.id } };
  return tools.segments?.some(({ to }) => to.nodeId === port.nodeId && to.port === port.port) ? null : { from, to: { kind: 'module', ...port } };
}
/** 先跑的那次发出去、没人看的那条，还留在输入框上面：接线以前先撤回，不然接好以后它和新发的一起算。那次以后又开过新的一次，不再催：跑完的看记录，正在跑的还没有记录，看它用掉了哪条输入。不然刚排上的自测卷，会叫他撤回。 */
const leftover = (now: SessionGuideNow, key: string, kind: 'supplement' | 'followUp'): boolean => {
  const run = trialRun(now, key), archive = run && now.archives.find(item => item.session.agentSessionId === run.agentSessionId); if (!archive || archive.reports.at(-1)?.runId !== run.runId) return false;
  if (archive.inputs.some(input => input.consumedByRunId !== null && !archive.reports.some(report => report.runId === input.consumedByRunId))) return false;
  return archive.inputs.some(input => input.kind === kind && ['pendingSubmit', 'pending', 'paused'].includes(input.state) && (kind === 'followUp' || input.runId === run.runId));
};
const withdraw = (key: string, kind: 'supplement' | 'followUp', text: string, hint: string): SessionGuideStep => ({ id: 'withdraw', text, hint, go: 'sessions', help: { does: 'withdraw', topic: A, kind }, done: now => key in now.trials && !leftover(now, key, kind) });
/** 前面做好的又断了，插在当前任务前面的一步。只断了一根的，就说是哪一根。both 是两条路上都有的：说清一处在里面，一处在哪。 */
const mend = (connect: SessionConnect, from: number, text: string, hint: string, both = false): SessionGuidedLevel['repairs'][number] => ({ id: `mend-${from}`, from, text, hint, go: 'kernel', connect, needed: now => !wiredWell(now, connect),
  hintNow: now => brokenWire(now.solution, connect, moduleSight(now).groups) ?? (both ? `${hint}前一处在“工具执行”里，后一处在${answered(now) ? '“答复处理”里' : '外面'}。` : null) });
const AUTO_QUEUE = '要在练习卷还没做完的时候排。来不及，就先把下一件写好，勾上“自动排队”。停止过、出过错的，点它旁边的“开始运行”。';
/** 收成“答复处理”：必须收，没收进不了下一个任务。别的都做完了，就说清只差它。撤销了就退回没做，所以只看现在收着没有。 */
const COLLECTING = '存下、看补充、看排队的，都是她说完以后的事。它叫“答复处理”。';
const collecting: SessionGuideStep = { id: 'collect-answer', text: '把回信以后的几样收成一个模块', hint: COLLECTING, trouble: '画布上圈着的几样，按住 Shift 一张一张点。都点上了，再点底下的“收成模块”。',
  ...moduleStep({ does: 'collect', module: 'answer' }), done: answered, hintNow: now => doneOnA(5)(now) ? `周老师的办好了，只差这一步，收好才能进下一个任务。${COLLECTING}` : null };

export const levelFiveGuide: SessionGuidedLevel = {
  levelId: 'session-control',
  // 开场结束，五条一起列出来；一个任务划掉一条。
  problems: [
    { id: 'mixed', text: '两位客人的事会串', appears: { after: 0 }, solvedBy: 1 },
    { id: 'unsaved', text: '办完的事没记下', appears: { after: 0 }, solvedBy: 2 },
    { id: 'unloaded', text: '下次翻开接不上', appears: { after: 0 }, solvedBy: 3 },
    { id: 'unheard', text: '客人中途补的话她听不到', appears: { after: 0 }, solvedBy: 4 },
    { id: 'waiting', text: '再加一件，得等您再喊一声', appears: { after: 0 }, solvedBy: 5 },
  ],
  tasks: [
    {
      title: '两本登记簿', stamp: '一人一本', round: 1, opens: [], page: 'sessions',
      teach: '一位客人一本登记簿，叫会话。各记各的，互相看不到。先把两位客人要办的事存好，不运行。\n您搭的接线没动，在“接线”那一页。',
      learned: '没有会话，两位客人的事混在一起；一个会话一本登记簿，各记各的。',
      // 两边都存好了还不算完：要真的翻回过 A。只有引导管，后端第 1 轮的判定没改。
      complete: now => now.round > 1 || practisedByAll(now, 1) && now.looked.includes('switched'),
      steps: [
        { id: 'new-a', text: '给周老师建会话 A，主题选“A · 寄信”', hint: '', go: 'sessions', help: { does: 'create', topic: A }, done: now => !!a(now) },
        { id: 'save-a', text: '把周老师要办的事存进 A，先不运行', hint: '可以用示例文字。', go: 'sessions', trouble: 'A 和 B 各要有一条存好、还没跑过的。写错了，在输入框上面改，或者撤回。', help: { does: 'save', topic: A }, done: now => prepared(a(now)) },
        { id: 'new-b', text: '给糖糖建会话 B，主题选“B · 线路”，也存一条', hint: '', go: 'sessions', help: { does: 'save', topic: B }, done: now => prepared(b(now)) },
        { id: 'back-a', text: '切回 A，看看糖糖那条在不在', hint: '', go: 'sessions', help: { does: 'select', topic: A }, look: 'switched', done: now => prepared(b(now)) },
      ],
    },
    {
      title: '记进登记簿', stamp: '记下了', round: 2, opens: ['session.save'], page: 'sessions',
      teach: '先照现在的样子办一次，看看登记簿里留下什么。',
      seen: '先跑的那一次，她的回答没有存进 A。',
      after: '办完没人记，回答就没了。记的事交给“保存会话”，组件箱里有。\n每圈有两条路：去取资料，或者去回信。哪条路上都要记一笔。',
      learned: '不保存，运行一结束回答就没了；保存会话把问题、读网页和回答记进登记簿。',
      steps: [
        trial('save', '先在 A 上跑一次，看看登记簿里留下什么', '存好的那条直接跑就行。'),
        wire('save-tool', '资料取回来，先记一笔，再转下一圈', '进到“工具执行”里改。她说的话和取回来的资料，都要记。她说的话在外面：从外面接到模块上，再在里面接一段。', savingTrouble),
        wire('save-answer', '回信寄出去之前，也记一笔', '这条路在外面接。', now => `“无请求”现在是直接寄出去的。${idleSaves(now).length ? '让它先经过已经拿出来的那张“保存会话”，再寄。' : '再拿一张“保存会话”，先经过它，再寄。'}`),
        ranOn(2, 'A', 'run-a', '再在 A 上跑一次，看看登记簿', ''),
        ranOn(2, 'B', 'run-b', 'B 也跑一次', ''),
      ],
    },
    {
      title: '接着上次办', stamp: '接上了', round: 3, opens: ['session.load'], page: 'sessions', compare: onA(3, 'load', '接载入会话之前'), complete: doneOnA(3),
      teach: '登记簿里有字了。让她照上次的笔记整理一份速查版，看看接不接得上。',
      seen: '页面上 A 里有上次的问答，发给她的消息里没有。',
      after: '登记簿里记着，她不会自己去翻。翻的事交给“载入会话”：把存下的对话取出来。\n取出来还得递到她手上。页面上看得到，不等于她收到了。',
      learned: '会话里存着，模型不会自己看；载入会话每次开头把它递过去，才接得上。',
      steps: [
        trial('load', '先在 A 上跑一次', ''),
        { id: 'look-load', text: '看看她收到了什么', hint: '点对话底下那行小字里的“看每次递给她什么”。看完关上。', go: 'sessions', look: 'requests', ofTrial: 'load' },
        wire('load', '把登记簿里的对话递给她', '进到“上下文组装”里改。和第二关递聊天记录是同一个地方。', '聊天记录是交给“消息组装”的。它收在“上下文组装”里面，接它的“历史消息”。'),
        { ...ranOn(3, 'A', 'run-a', '再在 A 上跑一次', '跑完点标题下面的“对照”，和刚才比一比。'), hintNow: now => 'skipped' in (now.trials.load ?? {}) ? '' : null },
      ],
    },
    {
      title: '客人补一句', stamp: '听到了', round: 4, opens: ['session.readSupplements'], page: 'sessions', compare: onA(4, 'supplement', '接读取补充之前'), complete: doneOnA(4),
      teach: '她正办着，客人又补一句，她听得到吗？跑的时候发一条试试。',
      seen: '发给她的消息里，一次也没有您补的这句。',
      after: '补充送到了，没人递给她。“读取补充”管看一眼：客人刚补了什么。\n看到了，还要加进本轮新增上下文，她下一圈才看得到。\n两个时候要看：资料取回来以后，回信写好以后。',
      learned: '没人读补充，客人中途说的话就落空；读取补充在每段话说完时看一眼，有就带上。',
      steps: [
        trial('supplement', '先在 A 上跑一次，运行中发一条补充', '来不及，就先把补充写好，勾上“自动补充”。'),
        withdraw('supplement', 'supplement', '把没人看的那句补充撤回', '它还在输入框上面，点它旁边的“撤回”。接好线再补。'),
        wire('take-tool', '资料记好以后，看看客人有没有补一句', '进到“工具执行”里改。有就加进本轮新增上下文，再转下一圈。没有就照常转。', '里面那张“保存会话”记完，先经过“读取补充”。它看到的补充，再用一张“更新本轮上下文”加进去。加完的、没有补充的，都去“再转一圈”。'),
        early(wire('take-answer', '回信记好以后，也看一眼', '这条路在外面接。没有就寄出去。有就先别寄，加进去，再转一圈。', '和上一步一样，再拿一张“读取补充”、一张“更新本轮上下文”，加完的转回循环历史。不一样的是“无补充”：回信已经写好了，寄出去。'),
          '进到“答复处理”里改。没有就寄出去。有就先别寄，加进去，再转一圈。', '和上一步一样，再拿一张“读取补充”、一张“更新本轮上下文”，加完的去“再转一圈”。不一样的是“无补充”：回信已经写好了，去“办完”。'),
        { ...ranOn(4, 'A', 'run-a', '再在 A 上跑一次，再补一句', '跑完看对话里有没有您补充的那句。'), trouble: '要在她还没办完的时候发。来不及，就先把补充写好，勾上“自动补充”。' },
      ],
    },
    {
      title: '再排一件', stamp: '接着办', round: 5, opens: ['session.nextTask'], page: 'sessions', complete: doneOnA(5),
      teach: '练习卷做完，客人还要一份自测卷。先排上，看她会不会接着做。',
      seen: '练习卷做完就停了，自测卷还在排队。',
      after: '排队的事没人去看。看的事交给“检查下一任务”：这件办完，还有在排队的，就在同一本登记簿里接着开下一件。\n下一件是新的一次运行，上限重新算。',
      learned: '没有检查下一任务，做完一件就停；有了它，一件做完自动接下一件。',
      steps: [
        trial('next', '先在 A 上跑一次练习卷，运行中排上自测卷', ''),
        withdraw('next', 'followUp', '把还在排队的自测卷撤回', '它还在输入框上面，点它旁边的“撤回”。接好线再排。'),
        early(wire('next', '寄出去之前，看看还有没有在排队的事', '有没有，这一封都照样寄出去。', '先看补充，再看排队的：放在“无补充”那条路上。它要看她最后的回答。'),
          '进到“答复处理”里改。有没有，这一封都照样寄出去。', '先看补充，再看排队的：放在“无补充”那条路上。它要看她最后的回答。有没有排队的，都去“办完”。'),
        collecting,
        { ...ranOn(5, 'A', 'run-a', '再在 A 上跑一次练习卷，再排一次自测卷', ''), trouble: AUTO_QUEUE },
      ],
    },
    {
      title: '交付小测', stamp: '各办各的', round: 5, opens: [], page: 'sessions',
      teach: '两位客人的卷子要一起交。周老师的在任务 5 做了，糖糖的也要做一趟。\n做完，A、B 各挑一份练习卷和一份自测卷。卷子的格式和评测看什么，随手查里有。',
      learned: '有了会话，几位客人的事分开存，下次能接着办。中途补的话她看得到，排着的事做完一件接着做下一件。',
      complete: now => now.passed && now.finished,
      steps: [
        // 评测要两位客人的卷子都用现在的方案做（packages/evaluation/src/delivery-check.ts），B 前面只跑过任务 2 那一次。已经做好两份的，不叫他重跑。
        { ...ranOn(5, 'B', 'run-b', '在 B 上做糖糖的两份：练习卷，再排一次自测卷', '切到 B，和刚才在 A 上一样。'), trouble: AUTO_QUEUE, done: now => now.passed || papersReady(now, B),
          hintNow: now => papersMade(now.archives, B) ? '改过方案或者运行设置，B 以前那两份不能交了。再做一趟。' : null },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  repairs: [
    // 带来的那一圈拆断了，或者前面任务要用的卡删了、拆了：先接回去。
    mend('loop', 2, '把第四关的那一圈接回去', '她说的话、取回来的资料，都要加进本轮新增上下文，再转回循环历史。取资料那条路在“工具执行”里。'),
    mend(['save-tool', 'save-answer'], 3, '把“保存会话”接回去', '两条路上都要记一笔：资料取回来以后，回信寄出去之前。', true),
    mend('load', 4, '把“载入会话”接回去', '进到“上下文组装”里接。登记簿里的对话，要递到“历史消息”。'),
    mend(['take-tool', 'take-answer'], 5, '把“读取补充”接回去', '资料记好以后、回信记好以后，都看一眼客人有没有补一句。', true),
    mend('next', 6, '把“检查下一任务”接回去', '进到“答复处理”里接。没有补充了，寄出去之前看一眼。'),
    { id: 'rebuild-a', from: 2, text: '把会话 A 建回来', hint: '到“会话”点“新建会话”，主题选“A · 寄信”。', go: 'sessions', help: { does: 'create', topic: A }, needed: now => !a(now) },
    { id: 'rebuild-b', from: 2, text: '把会话 B 建回来', hint: '到“会话”点“新建会话”，主题选“B · 线路”。', go: 'sessions', help: { does: 'create', topic: B }, needed: now => !b(now) },
    // 任务 6：周老师的两份本来有了。改过方案、改过运行上限，它们也旧了，B 那一步前面先插一步 A 的；A 的还能交，就不插。
    { ...ranOn(5, 'A', 'redo-a', '在 A 上做周老师的两份：练习卷，再排一次自测卷', '两位客人的都要交，A 里还没有能交的卷子。'), trouble: AUTO_QUEUE, from: 6, needed: now => !now.passed && !papersReady(now, A),
      hintNow: now => !papersMade(now.archives, A) ? null : papersReady(now, B) ? '改过方案或者运行设置，A 以前那两份不能交了。再做一趟。' : '改过方案或者运行设置，以前的卷子都不能交了，A、B 都要重做。先做 A 的。' },
  ],
};
