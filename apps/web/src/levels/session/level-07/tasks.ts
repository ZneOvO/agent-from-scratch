// 第七关 Skills：导入一段，加三个任务。安排见 docs/plans/learner-experience/later-levels-spec.md 第二节“第七关”。
// 导入是任务列表的第一个（页面上叫“导入”，后面从任务 1 数）：用第 2 轮那封糖糖的信先跑一次，不算第 1 轮（请求里没有清单）。
// 任务 1–3 对着后端第 1–3 轮，判定不改，任务 3 再加评测和收信。
import type { SessionArchive } from '@agent-learning/contracts';
import { PARCELS_FAQ_PROMPT } from '../../../../../../packages/levels/src/parcels-faq';
import { readSkillReady, SKILLS_INPUTS, skillsInContext } from '../../../../../../packages/levels/src/skills-level';
import type { SessionGuidedLevel, SessionGuideNow, SessionRunRef } from '../guide';
import { lastRun, practisedByAll, tried, trialRun } from '../guide';
import { carriedRepairs, mend, wire } from '../wiring-steps';
import { faqReadRun, faqRun, faqUnread } from './faq-read';

/** 导入那次记在这个名下，任务 2 的对照拿它当“之前”。 */
const NOTICE = 'notice';
const canRead = (now: SessionGuideNow) => !!now.solution && readSkillReady(now.solution);
const readBody = (archive: SessionArchive, runId: string) => skillsInContext(archive, runId).length > 0;
/** 任务 2 那次：读过正文，又不是交付那次。 */
const noticeRun = (now: SessionGuideNow) => lastRun(now, (archive, runId) => readBody(archive, runId) && !faqRun(archive, runId));
/** 任务 3 第 2 步照读取记录写：读的是哪一份，就写哪一份，不说她一定读对。说的和“对照”里放的是同两次。 */
function whichRead(now: SessionGuideNow): string | null {
  const names = (run: SessionRunRef) => skillsInContext(now.archives.find(archive => archive.session.agentSessionId === run.agentSessionId)!, run.runId).map(item => item.name).join('、');
  const before = noticeRun(now), after = faqReadRun(now);
  if (!before || !after) return null;
  const a = names(before), b = names(after);
  return a === b ? `任务 2 和这次读的都是 ${a}。` : `任务 2 读的是 ${a}，这次读的是 ${b}。`;
}

export const levelSevenGuide: SessionGuidedLevel = {
  levelId: 'skills-resources',
  // 任务从 1 数，导入也算：导入是 1，任务 1 是 2。
  problems: [
    { id: 'no-list', text: '她不知道有哪些手册可以照着写', appears: { after: 1 }, solvedBy: 2 },
    // 任务 1 跑完才冒出来。
    { id: 'no-body', text: '知道有哪本，可里面写了什么她没听过', appears: { task: 2, step: 'run' }, solvedBy: 3 },
  ],
  tasks: [
    {
      title: '先听听她怎么写', stamp: '', round: 1, opens: [], page: 'sessions', intro: true,
      teach: '方案是上一关的。先让她照平常那样写一张告示。',
      seen: '她查了包裹怎么收费，告示的写法却是自己定的。',
      // 跑过就算完。导入那次的请求里没有清单，第 1 轮的判定不会把它算上。
      complete: now => tried(now, NOTICE) || now.round > 1 || practisedByAll(now, 1),
      steps: [
        { id: 'new', text: '到“会话”新建一个会话', hint: '', go: 'sessions', help: { does: 'create' }, done: now => now.archives.length > 0 },
        { id: 'trial', text: '用这封信跑一次', hint: '点“示例文字”，填上的就是糖糖那封。', go: 'sessions', trial: { key: NOTICE, letter: SKILLS_INPUTS.notice } },
        { id: 'context', text: '看看她收到了什么', hint: '在右边的“上下文”里。', go: 'sessions', look: 'context', bubble: { at: 'parts', title: '她这次收到的全在这里', lines: ['《代收包裹须知》告诉她收多少钱。写告示的手册会教她怎样排版，找找这次带上了吗？'] } },
      ],
    },
    {
      title: '只念目录', stamp: '有目录了', round: 1, opens: ['skills.list'], page: 'skills',
      teach: '她不知道有哪些手册。手册叫 Skill，写的是遇到哪种事、按什么步骤做、交出什么样的东西。\n手册多了，全塞进系统提示放不下。所以开始时只递一份目录，里面是每份的名称和用途，她靠它挑。\n递目录的组件叫 Skill 清单。',
      learned: '不递目录，她不知道有手册。目录只放名称和用途，省地方，她靠它挑。',
      steps: [
        { id: 'add', text: '到“Skill”，预览两份示例，都加入可用列表', hint: '', go: 'skills', help: { does: 'skills' }, done: now => (now.skills ?? 0) >= 2 },
        wire('list', 'wire', '把目录递给她，和系统提示放在一起', '进到“上下文组装”里，找到系统提示和消息组装。拿一张“Skill 清单”，放在空的地方，接在它俩中间。', '这几样都在“上下文组装”里面。原来系统提示直接接着消息组装。删掉那根线，换成两根：系统提示先到“Skill 清单”，再到消息组装。'),
        { id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '这封信只问她有哪些 Skill、该用哪一份，先不动手写。', go: 'sessions', help: { does: 'run', fresh: true, letter: SKILLS_INPUTS.list }, trouble: '她说没有 Skill？到“Skill”看两份示例加进可用列表没有，再新建一个会话跑一次。', done: now => practisedByAll(now, 1) },
        { id: 'context', text: '看“上下文”里的“Skill 清单”，找找有没有正文', hint: '', go: 'sessions', look: 'context', bubble: { at: 'skillList', title: '清单里写了什么', lines: ['点开“Skill 清单”，找找每份手册叫什么、什么时候用。', '写告示的具体步骤也在里面吗？'] } },
      ],
    },
    {
      title: '要正文', stamp: '照手册办', round: 2, opens: [], page: 'kernel',
      compare: { before: '导入那次', after: '这次', runs: now => ({ before: trialRun(now, NOTICE), after: noticeRun(now) }) },
      teach: '驿站已经备好了读手册的工具 read_skill。把名称和用途告诉她，她就能按名称要那本手册。Tool Use 负责取回正文。\n正文和别的工具结果一样，下一次叫她的时候才看得到。循环不用动。',
      learned: '只有目录，她只知道有哪本。用到哪本读哪本的正文，才照得着做。',
      steps: [
        { id: 'tool', text: '在“工具定义”里，写出 read_skill 的名称和用途', hint: '双击“工具定义”，里面有能照着写的。', go: 'kernel', help: { does: 'enable', tools: ['read_skill'] }, trouble: '名称只能写 read_skill。用途是写给她看的：什么时候用，名称从哪来。写好了点“加进来”。', done: canRead },
        { id: 'run', text: '回“会话”，用示例文字跑一次', hint: '还是糖糖那封。', go: 'sessions', help: { does: 'run', letter: SKILLS_INPUTS.notice }, trouble: '她没读？双击“工具定义”，看用途写清楚没有。读错了名称也没关系，工具会告诉她有哪些，她可以再读一次。', done: now => practisedByAll(now, 2) },
        { id: 'browse', text: '在“上下文”里翻到头一次，再一次一次往后看，找到正文从哪一次进来', hint: '', go: 'sessions', look: 'browse', bubble: { at: 'turns', title: '找“Skill 正文”那一行', lines: ['还没看到正文，就点“下一次”往后看。', '看到了，就点开这一行读两句。'], needs: 'turned', without: 'skillBody', first: '点“上一次”，翻到头一次。那时她还没读手册。' } },
        { id: 'compare', text: '和导入那次比一比', hint: '比的是递给她的东西：这次多了目录和手册的正文，所以她照着手册的格式写。两张告示在各自的会话里。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '交问答', stamp: '各用各的', round: 3, opens: [], page: 'sessions',
      compare: { before: '任务 2 那次', after: '这次', align: 'skill-task', runs: now => ({ before: noticeRun(now), after: faqReadRun(now) ?? lastRun(now, faqRun) }) },
      teach: '同样的目录、同样的工具，这次周老师要的是问答。\n要开一个新会话：旧会话里还留着告示的正文，看不出她会不会自己去找。\n用给定的原文，一个字都不能改。格式写在 Skill 里，不在任务里。',
      learned: '目录一直带着，正文用到才读。换一件事，她自己换一份手册。',
      complete: now => now.passed && now.finished,
      steps: [
        // 读过问答那份的正文才打勾，不然第 2 步比的是没有的东西。评测已经过了的不拦：评测不看读了哪一份。
        { id: 'run', text: '新建一个会话，用示例文字跑一次，不要改', hint: '', hintNow: now => { const unread = faqUnread(now); return unread && `${unread.why}${unread.fix}再新建一个会话跑一次。`; }, go: 'sessions', help: { does: 'run', fresh: true, letter: PARCELS_FAQ_PROMPT }, trouble: '交出来的是告示？看她读的是哪一份 Skill。也可以改一改两份的用途，让她分得更清楚。', done: now => practisedByAll(now, 3) && (now.passed || !!faqReadRun(now)) },
        { id: 'compare', text: '看两次读的是不是不同的两份', hint: '比的是递给她的东西：看两次读回来的是哪一份的正文。', go: 'sessions', look: 'compare', hintNow: whichRead },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  // 后面的任务要用的东西被拆了：清单没接上，或者 read_skill 没了。from 从 1 数，导入也算：任务 2 起要清单，任务 3 起要 read_skill。
  repairs: [
    ...carriedRepairs(7),
    mend('list', 'mend-list', 3, '把“Skill 清单”接回去', '目录要和系统提示放在一起，每次一起递给她。'),
    { id: 'mend-tool', text: '把 read_skill 加回来', hint: '双击“工具定义”，再写一次。', go: 'kernel', help: { does: 'enable', tools: ['read_skill'] }, from: 4, needed: now => !!now.solution && !canRead(now), done: canRead },
    // 任务 3 跑过了，那次的目录里没有问答那份，可用列表里也还没多出来。
    { id: 'mend-faq', text: '把 faq-card 加进可用列表', hint: '', hintNow: now => { const unread = faqUnread(now); return unread && `${unread.why}加好了，再新建一个会话跑一次。`; }, go: 'skills', help: { does: 'skills' }, from: 4, needed: now => { const unread = faqUnread(now); return !!unread && !unread.listed && typeof now.skills === 'number' && now.skills <= unread.size; } },
  ],
};
