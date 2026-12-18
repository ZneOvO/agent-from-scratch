// 第五关“两位客人同时来”的六个任务。文字照抄 docs/plans/browser-only/levels-05-08-redesign-spec.md 第四节，要改先改那里。
// 任务 1–5 对着后端第 1–5 轮，判定不改；任务 6 “交付小测”由页面判断：评测通过、收好信。
// 任务 2–5 的第一步先在 A 上照现在的样子跑一次（trial），任务 3、4 的“对照”拿它和接好以后的一次并排放。
// help 是演示里“帮我做这一步”替做什么；接线和先跑的那一次不用写，照步骤推断（../help.ts）。
import type { SessionArchive } from '@agent-learning/contracts';
import type { SessionGuidedLevel, SessionGuideNow, SessionGuideStep } from '../guide';
import { lastRun, practisedIn, sessionOfTopic, trialRun } from '../guide';

const A = 'mailing', B = 'timetable';
const a = (now: SessionGuideNow) => sessionOfTopic(now, A), b = (now: SessionGuideNow) => sessionOfTopic(now, B);
/** 存了输入、还没运行过：第 1 轮的样子。 */
const prepared = (archive: SessionArchive | null) => !!archive && archive.history.groups.length === 0 && archive.inputs.some(input => input.acceptedAt !== null);
/** “在 A 上再跑一次”“再对 B 做一遍”：这个会话用这一轮的接法跑完过，判定和后端一样。 */
const ranOn = (round: number, topic: 'A' | 'B', id: string, text: string, hint: string): SessionGuideStep => ({ id, text, hint, go: 'sessions', help: { does: 'run', topic: topic === 'A' ? A : B }, done: now => practisedIn(now, round, topic === 'A' ? a(now) : b(now)) });
/** 先在 A 上照现在的样子跑一次。key 是记在谁名下，对照拿它当“之前”。 */
const trial = (key: string, text: string, hint: string): SessionGuideStep => ({ id: 'trial', text, hint, go: 'sessions', trial: { key, topic: A } });
/** 对照：A 上先跑的那次，和 A 用这一轮的接法跑完的最近一次。 */
const onA = (round: number, key: string, before: string) => ({ before, after: '接好以后', runs: (now: SessionGuideNow) => ({ before: trialRun(now, key), after: lastRun(now, (archive: SessionArchive) => archive.session.agentSessionId === a(now)?.session.agentSessionId && practisedIn(now, round, archive)) }) });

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
      teach: '两位客人的事记在一张纸上会串。给每位客人一本登记簿，叫会话。一个会话记着自己的对话、输入和作品，别的会话看不到。这个任务只准备输入，先不运行。',
      learned: '没有会话，两位客人的事混在一起；一个会话一本登记簿，各记各的。',
      steps: [
        { id: 'new-a', text: '新建会话 A，主题选“A · 寄信”', hint: '到“会话”点“新建会话”，名称写 A。', go: 'sessions', help: { does: 'create', topic: A }, done: now => !!a(now) },
        { id: 'save-a', text: '给 A 存一条输入，先不运行', hint: '在“当前任务”里写要做的事，或点“使用示例文字”，再点“保存输入，先不运行”。', go: 'sessions', trouble: 'A 和 B 都要有一条已保存的输入，而且都还没运行过。输入写错了，可以在“已发送的输入”里修改或撤回。', help: { does: 'save', topic: A }, done: now => prepared(a(now)) },
        { id: 'new-b', text: '新建会话 B，主题选“B · 线路”，也存一条', hint: '', go: 'sessions', help: { does: 'save', topic: B }, done: now => prepared(b(now)) },
        { id: 'back-a', text: '切回 A，看看 B 的输入在不在', hint: 'A 的输入还在，B 的不在这里。', go: 'sessions', help: { does: 'select', topic: A }, done: now => now.archive?.session.topic === A && prepared(b(now)) },
      ],
    },
    {
      title: '记进登记簿', stamp: '记下了', round: 2, opens: ['session.save'], page: 'sessions',
      teach: '先在 A 上跑一次，看看办完以后 A 的登记簿里有什么。',
      seen: 'A 的对话里还是“这里还没有保存的对话”。',
      after: '运行一结束，她的回答就没了，登记簿里什么都没留下。把这次的问答存进会话的组件叫保存会话。读了网页的话，工具请求和读到的内容一起存。循环里有两处要存：还要用工具的那一圈，和给出最终回答的时候，所以有两个。',
      learned: '不保存，运行一结束回答就没了；保存会话把问题、读网页和回答记进登记簿。',
      steps: [
        trial('save', '先在 A 上跑一次，看看登记簿里留下什么', '到“会话”选 A，用示例文字点“开始运行”。可以跳过。'),
        { id: 'wire-tool', text: '接上“保存会话 · 工具这一圈”', hint: '“历史回传”的“继续”→ 它的“进入”，它的“继续”→“循环历史 · 存入更新历史”；“原始响应”接 LLM Call 的“原始响应”，“工具结果”接 Tool Use 的“工具结果”。', go: 'kernel', wire: ['session-save-tool'], trouble: '运行完成了，对话里却没有内容？检查两个“保存会话”的“进入”和“继续”是不是都接上了。' },
        { id: 'wire-answer', text: '接上“保存会话 · 最终回答”', hint: '“是否有工具请求”的“无请求”→ 它的“进入”，它的“继续”→“实际输出”；“原始响应”接 LLM Call 的“原始响应”。', go: 'kernel', wire: ['session-save-answer'], trouble: '运行完成了，对话里却没有内容？检查两个“保存会话”的“进入”和“继续”是不是都接上了。' },
        ranOn(2, 'A', 'run-a', '在 A 上再跑一次，和第一次比一比', '这回 A 的对话里有您的问题、读网页的请求、读到的内容和回答。'),
        ranOn(2, 'B', 'run-b', '再对 B 做一遍', ''),
      ],
    },
    {
      title: '接着上次办', stamp: '接上了', round: 3, opens: ['session.load'], page: 'sessions', compare: onA(3, 'load', '接载入会话之前'),
      teach: '先在 A 上跑一次，让她把上一轮的笔记整理成速查版。跑完看看发给她的消息。',
      seen: '页面上 A 的对话里有上一轮的问答，可发给她的消息里没有，系统提示后面紧接着就是这次的任务。',
      after: '登记簿里记着，她不会自己去看。每次调用，模型只看到递给它的那些消息。运行一开始把这个会话存的对话取出来递给她的组件叫载入会话，接到消息组装的“历史消息”。页面上看得到，不等于她收到了。',
      learned: '会话里存着，模型不会自己看；载入会话每次开头把它递过去，才接得上。',
      steps: [
        trial('load', '先在 A 上跑一次，看看她收到了什么', '用示例文字运行，跑完打开“查看每次发给模型的消息”。可以跳过。'),
        { id: 'wire-start', text: '把“载入会话”定成起点', hint: '它的“继续”接到原来最先运行的组件，就是第四关勾了“从这里开始运行”的那个。', go: 'kernel', wire: ['session-load'] },
        { id: 'wire-history', text: '把存下的对话递给组装', hint: '它的“会话历史”→ 消息组装的“历史消息”。', go: 'kernel', wire: [{ kind: 'messages.build', port: 'history' }], trouble: '模型没提到上一轮的笔记？打开“查看每次发给模型的消息”，看第二条起有没有上一轮的对话；没有的话，检查“会话历史”有没有接到“历史消息”。' },
        ranOn(3, 'A', 'run-a', '在 A 上再跑一次，和第一次比一比', '点“对照”：这回系统提示后面先是上一轮存下的对话，再是这次的任务。'),
        ranOn(3, 'B', 'run-b', '再对 B 做一遍', ''),
      ],
    },
    {
      title: '客人补一句', stamp: '听到了', round: 4, opens: ['session.takeSupplements'], page: 'sessions', compare: onA(4, 'supplement', '接读取补充之前'),
      teach: '先在 A 上跑一次练习卷，运行中发一条补充：给第一次接触的人用，只保留 4 道题。',
      seen: '这条补充一直是“已接受”，没变成“已生效”；发给她的消息里一次也没出现这句。那条补充可以在“已发送的输入”里撤回。',
      after: '补充送到了，没人递给她。模型说完一整段，或者一批工具用完以后，去看有没有新补充的组件叫读取补充；有补充时，写回消息把它接在消息后面，让她带着补充再想一次。它不会打断说到一半的话。补充算在同一次运行里，用同一份运行上限。',
      learned: '没人读补充，客人中途说的话就落空；读取补充在每段话说完时看一眼，有就带上。',
      steps: [
        trial('supplement', '先在 A 上跑一次，运行中发一条补充', '怕来不及，开始前勾上“自动帮我发送”。可以跳过。'),
        { id: 'wire-tool', text: '接上“读取补充 · 工具这一圈”', hint: '“保存会话 · 工具这一圈”的“继续”接到“读取补充 · 工具这一圈”。它左边的“消息列表”接“历史回传”的“消息列表”，“原始响应”接 LLM Call 的“原始响应”。它的“有补充”和“无补充”都接到“循环历史 · 存入更新历史”，右边的“消息列表”接到“循环历史 · 存入更新历史”的“数据”。', go: 'kernel', wire: ['session-take-tool', { kind: 'state.write', except: ['session-write-supplements'], port: 'value' }] },
        { id: 'wire-answer', text: '接上“读取补充 · 最终回答”和“写回消息”', hint: '“保存会话 · 最终回答”的“继续”接到“读取补充 · 最终回答”。它的“消息列表”接“循环历史”的“消息列表”，“原始响应”接 LLM Call 的“原始响应”。它的“无补充”接到“实际输出”；“有补充”接到“写回消息”。“写回消息”的“数据”接它右边的“消息列表”，“继续”接回“循环历史”。', go: 'kernel', wire: ['session-take-answer', 'session-write-supplements'] },
        { ...ranOn(4, 'A', 'run-a', '在 A 上再跑一次，再发这条补充', '跑完在“已发送的输入”里看：这回是“已生效”。点“对照”看是哪一次请求带上的。'), trouble: '补充一直显示“已接受”，没有“已生效”？要在运行还没结束时发送。也可以在开始前勾上“自动帮我发送”。' },
        ranOn(4, 'B', 'run-b', '再对 B 做一遍', ''),
      ],
    },
    {
      title: '再排一件', stamp: '接着办', round: 5, opens: ['session.nextTask'], page: 'sessions',
      teach: '先在 A 上跑一次练习卷，运行中把做自测卷的要求加入下一任务。',
      seen: '练习卷那次运行结束了，自测卷没开始，还在“下一任务”里等着。排着的那件可以先撤回，接好线再排。',
      after: '排着的事没人去看。一次运行正常结束时，去看还有没有排着的事的组件叫检查下一任务：有就在同一个会话里开始新的一次运行，带着刚存下的练习卷接着做。新的一次运行有自己的运行上限。点了停止、出错或刷新页面时，排着的会暂停，要您手动继续。',
      learned: '没有检查下一任务，做完一件就停；有了它，一件做完自动接下一件。',
      steps: [
        trial('next', '先在 A 上跑一次练习卷，运行中排上自测卷', '可以跳过。'),
        { id: 'wire-next', text: '接上“检查下一任务”', hint: '“读取补充 · 最终回答”的“无补充”→ 它；“原始响应”接 LLM Call 的“原始响应”；“有下一任务”“没有下一任务”都接“实际输出”。', go: 'kernel', wire: ['session-next'] },
        { ...ranOn(5, 'A', 'run-a', '在 A 上再跑一次练习卷，再排一次自测卷', '练习卷一结束，同一个会话里马上开始新的一次运行。'), trouble: '自测卷没有自动开始？“下一任务”要在练习卷那次运行还没结束时加入。运行被停止或出错时，到“已发送的输入”里点“查看并继续运行”。' },
        ranOn(5, 'B', 'run-b', '再对 B 做一遍', ''),
      ],
    },
    {
      title: '交付小测', stamp: '各办各的', round: 5, opens: [], page: 'delivery',
      teach: 'A、B 各挑一份练习卷和一份自测卷。卷子的格式和评测看什么，随手查里有。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  repairs: [
    { id: 'rebuild-a', from: 2, text: '把会话 A 建回来', hint: '到“会话”点“新建会话”，主题选“A · 寄信”。', go: 'sessions', help: { does: 'create', topic: A }, needed: now => !a(now) },
    { id: 'rebuild-b', from: 2, text: '把会话 B 建回来', hint: '到“会话”点“新建会话”，主题选“B · 线路”。', go: 'sessions', help: { does: 'create', topic: B }, needed: now => !b(now) },
  ],
};
