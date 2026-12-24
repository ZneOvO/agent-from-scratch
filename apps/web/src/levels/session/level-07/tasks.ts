// 第七关 Skills：导入一段，加三个任务。文字照抄 docs/plans/browser-only/levels-05-08-redesign-spec.md 第六节，要改先改那里。
// 导入是任务列表的第一个（页面上叫“导入”，后面从任务 1 数）：用第 2 轮那封糖糖的信先跑一次，不算第 1 轮（请求里没有清单）。
// 任务 1–3 对着后端第 1–3 轮，判定不改，任务 3 再加评测和收信。
import type { SessionArchive } from '@agent-learning/contracts';
import { PARCELS_FAQ_PROMPT } from '../../../../../../packages/levels/src/parcels-faq';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { onlyRun, readSkillDeclaration, readSkillEnabled, SKILL_LIST_NODE, SKILLS_INPUTS, skillsInContext } from '../../../../../../packages/levels/src/skills-level';
import type { SessionGuidedLevel, SessionGuideNow } from '../guide';
import { lastRun, practisedByAll, tried, trialRun, usedLetter } from '../guide';
import { ROUND_COPY } from './copy';

/** 导入那次记在这个名下，任务 2 的对照拿它当“之前”。 */
const NOTICE = 'notice';
/** 主流程的消息组装。第四关带来的标识不固定；第六关的摘要组里也有一个，不算。 */
const MAIN_SYSTEM = { kind: 'messages.build', except: ['compact-messages'], port: 'system' } as const;
/** 交付那次：新对话里用给定原文只跑了这一次。 */
const faqRun = (archive: SessionArchive, runId: string) => usedLetter(archive, runId, PARCELS_FAQ_PROMPT) && onlyRun(archive, runId);
const readBody = (archive: SessionArchive, runId: string) => skillsInContext(archive, runId).length > 0;
/** 正文进了上下文的几次运行，按会话和运行的先后排，读了哪几份。 */
function bodyRuns(now: SessionGuideNow): { faq: boolean; names: string[] }[] {
  return now.archives.flatMap(archive => completedRuns(archive).flatMap(({ report }) => {
    const names = skillsInContext(archive, report.runId).map(item => item.name);
    return names.length ? [{ faq: faqRun(archive, report.runId), names }] : [];
  }));
}
/** 任务 3 第 3 步照读取记录写：读的是哪一份，就写哪一份，不说她一定读对。 */
function whichRead(now: SessionGuideNow): string | null {
  const runs = bodyRuns(now), before = runs.filter(run => !run.faq).at(-1), after = runs.filter(run => run.faq).at(-1);
  if (!before || !after) return null;
  const a = before.names.join('、'), b = after.names.join('、');
  return a === b ? `点“对照”：任务 2 和这次读的都是 ${a}。` : `点“对照”：任务 2 读的是 ${a}，这次读的是 ${b}。`;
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
      title: '先听听她怎么写', stamp: '', round: 1, opens: [], page: 'sessions', intro: { skip: '跳过导入' },
      teach: '方案是上一关的。先让她照平常那样写一张告示。',
      seen: '告示的写法是她自己想的，递给她的东西里没有任何一份手册。',
      // 跑过或者跳过就算完。导入那次的请求里没有清单，第 1 轮的判定不会把它算上。
      complete: now => tried(now, NOTICE) || now.round > 1 || practisedByAll(now, 1),
      steps: [
        { id: 'new', text: '到“会话”新建一个会话', hint: '', go: 'sessions', help: { does: 'create' }, done: now => now.archives.length > 0 },
        { id: 'trial', text: '用这封信跑一次', hint: '点“使用示例文字”，选糖糖那封。', go: 'sessions', trial: { key: NOTICE, letter: SKILLS_INPUTS.notice } },
        { id: 'context', text: '看看她收到了什么', hint: '看右边的“上下文”：里面没有任何一份手册。', go: 'sessions', look: 'context', bubble: { at: 'parts', title: '她这次收到的全在这里', lines: ['系统提示、您的话、工具。没有手册。'] } },
      ],
    },
    {
      title: '只念目录', stamp: '有目录了', round: 1, opens: ['skills.list'], page: 'skills',
      teach: '她不知道有哪些手册。手册叫 Skill：写给模型的岗位手册，遇到哪种事、按什么步骤做、交出什么样的东西。手册多了全塞进系统提示放不下，所以开始时只递一份目录，叫 Skill 清单，里面只有每份的名称和用途，她靠它判断该用哪一份。',
      learned: '不递目录，她不知道有手册；目录只放名称和用途，省地方，她靠它挑。',
      steps: [
        { id: 'add', text: '到“Skill”，预览两份示例，都加入可用列表', hint: '', go: 'skills', help: { does: 'skills' }, done: now => (now.skills ?? 0) >= 2 },
        { id: 'wire', text: '把清单接在系统提示和消息组装中间', hint: '“系统提示”的“文本”→“Skill 清单”的“系统提示”；勾上“更换已有连接”，把“消息组装”的“系统提示”改接“Skill 清单”的“系统提示”。', go: 'kernel', wire: [SKILL_LIST_NODE, MAIN_SYSTEM] },
        { id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '这封信只问她有哪些 Skill、该用哪一份，先不动手写。', go: 'sessions', help: { does: 'run', fresh: true, letter: SKILLS_INPUTS.list }, trouble: ROUND_COPY[1].help, done: now => practisedByAll(now, 1) },
        { id: 'context', text: '看“上下文”里的“Skill 清单”，找找有没有正文', hint: '只有名称和用途。', go: 'sessions', look: 'context', bubble: { at: 'skillList', title: '清单里只有两样', lines: ['每份手册一行：叫什么，什么时候用。', '点开看看，没有正文。'] } },
      ],
    },
    {
      title: '要正文', stamp: '照手册办', round: 2, opens: [], page: 'kernel',
      compare: { before: '导入那次', after: '这次', missing: '导入时没试', runs: now => ({ before: trialRun(now, NOTICE), after: lastRun(now, (archive, runId) => readBody(archive, runId) && !faqRun(archive, runId)) }) },
      teach: '知道该用哪本，还得拿到正文。给她一个工具 read_skill，按名称读一份正文。这是第三、四关学过的两处：工具定义里写上它，执行工具里勾上它。第四关接好的循环不用动。正文作为工具结果递回去，从下一次请求起，她才看得到步骤和格式。',
      learned: '只有目录，她只知道有哪本；用到哪本读哪本的正文，才照得着做。',
      steps: [
        { id: 'declare', text: '在“工具定义：read_skill”里点“填入示例”，再点“保存工具定义”', hint: '', go: 'kernel', help: { does: 'declare', tool: 'read_skill' }, done: now => !!now.solution && !!readSkillDeclaration(now.solution) },
        { id: 'enable', text: '勾上“在执行工具里勾上 read_skill”', hint: '', go: 'kernel', help: { does: 'enable', tools: ['read_skill'] }, done: now => !!now.solution && readSkillEnabled(now.solution) },
        { id: 'run', text: '回“会话”，用示例文字跑一次', hint: '还是糖糖那封。', go: 'sessions', help: { does: 'run', letter: SKILLS_INPUTS.notice }, trouble: ROUND_COPY[2].help, done: now => practisedByAll(now, 2) },
        { id: 'browse', text: '在“上下文”里一次一次往后翻，找到正文从哪一次进来', hint: '', go: 'sessions', look: 'browse', bubble: { at: 'turns', title: '找“Skill 正文”那一行', lines: ['她读过手册以后，才多出这一行。'], needs: 'turned', first: '点“上一次”，翻回她还没读手册的那次。' } },
        { id: 'compare', text: '和导入那次比一比', hint: '点“对照”：导入那次的告示，和这次照手册格式写的告示。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '交问答', stamp: '各用各的', round: 3, opens: [], page: 'sessions',
      compare: { before: '任务 2 那次', after: '这次', runs: now => ({ before: lastRun(now, (archive, runId) => readBody(archive, runId) && !faqRun(archive, runId)), after: lastRun(now, faqRun) }) },
      teach: '同样的目录、同样的工具，周老师要的是问答。要开一个新对话：旧对话里还留着告示的正文，看不出她会不会自己去找。任务用给定的原文，一个字都不能改。格式写在 Skill 里，不在任务里。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'new', text: '到“会话”新建一个会话', hint: '', go: 'sessions', help: { does: 'create' }, done: now => now.archives.some(archive => archive.reports.length === 0) || practisedByAll(now, 3) },
        { id: 'run', text: '点“使用示例文字”，不要改，开始运行', hint: '', go: 'sessions', help: { does: 'run', fresh: true, letter: PARCELS_FAQ_PROMPT }, trouble: ROUND_COPY[3].help, done: now => practisedByAll(now, 3) },
        { id: 'compare', text: '看两次读的是不是不同的两份', hint: '点“对照”：任务 2 读的是告示那份，这次读的是问答那份。', go: 'sessions', look: 'compare', hintNow: whichRead },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  // 后面的任务要用的东西被拆了：清单没接上，或者 read_skill 没了。from 从 1 数，导入也算：任务 2 起要清单，任务 3 起要 read_skill。
  repairs: [
    { id: 'rewire-list', text: '“Skill 清单”的线断了，先接回去', hint: '“系统提示”的“文本”→“Skill 清单”的“系统提示”；“消息组装”的“系统提示”接“Skill 清单”的“系统提示”。', go: 'kernel', wire: [SKILL_LIST_NODE, MAIN_SYSTEM], from: 3, needed: now => now.pending.some(port => port.nodeId === SKILL_LIST_NODE || port.port === 'system') },
    { id: 'reenable', text: 'read_skill 没了，先在执行工具里勾回来', hint: '工具定义要保存着，执行工具里也要勾上。', go: 'kernel', help: { does: 'enable', tools: ['read_skill'] }, from: 4, needed: now => !!now.solution && !(readSkillDeclaration(now.solution) && readSkillEnabled(now.solution)), done: now => !!now.solution && !!readSkillDeclaration(now.solution) && readSkillEnabled(now.solution) },
  ],
};
