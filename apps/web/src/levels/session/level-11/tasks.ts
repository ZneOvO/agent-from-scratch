// 第十一关 驿站周年庆：导入一段，加四个任务。文字照抄 docs/plans/learner-experience/level-11-canvas-spec.md 的附录，要改先改那里。
// 导入是任务列表的第一个（页面上叫“导入”，后面从任务 1 数），不算轮次；任务 1–3 对着后端第 1–3 轮，任务 4 是交付（3 次 2 过的评测）。
// 这一关做完一步看的是练习和彩排的记录（board.ts 存的那几条判定），不看会话里有没有跑完：练习判第 1、2 条或第 3–8 条，彩排判 8 条。
import type { AnniversarySetId } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS } from '../../../../../../packages/levels/src/anniversary-sets';
import { memoryToolReady } from '../../../../../../packages/levels/src/memory-level';
import { delegateToolEnabled } from '../../../../../../packages/levels/src/roster-settings';
import { crossEditsDenied } from '../../../../../../packages/levels/src/subagents-level';
import { anniversaryBook } from '../../../workspace/memory-store';
import type { PracticeRecord, RehearsalRecord } from '../../../workspace/anniversary-ledger';
import type { SessionGuidedLevel, SessionGuideNow, SessionRunRef } from '../guide';
import { previewKey } from '../guide';
import { carriedRepairs } from '../wiring-steps';
import { delegateDeclaration } from '../level-10/SubagentsLesson';
import { checksGreen, greenRehearsal, latestPractice, latestRehearsal } from './board';
import { LEVEL_ELEVEN_QUESTIONS, LEVEL_ELEVEN_STAMPS, ROUND_COPY } from './copy';
import { groupAllRight, runRef } from './lesson-view';
import { UNATTENDED_PREVIEW } from './preview-ask';
import { afternoonSaid, checksTrouble, morningSaid, rehearsalSaid } from './records';

const HOME = ANNIVERSARY_SETS.home;
const MORNING_CHECKS = [1, 2], AFTERNOON_CHECKS = [3, 4, 5, 6, 7, 8];

const practice = (now: SessionGuideNow): readonly PracticeRecord[] => now.anniversary?.practice ?? [];
const rehearsals = (now: SessionGuideNow): readonly RehearsalRecord[] => now.anniversary?.rehearsals ?? [];
const books = (now: SessionGuideNow) => now.anniversary?.books ?? {};
const practiceBook = (now: SessionGuideNow, setId: AnniversarySetId) => now.anniversary ? books(now)[anniversaryBook(now.anniversary.workspaceId, setId)] ?? null : null;

/** 这份题练过一次，判的那几条都绿了（哪一次都算，做到了不退回）。 */
const practisedGreen = (now: SessionGuideNow, setId: AnniversarySetId, half: 'morning' | 'afternoon') =>
  practice(now).some(item => item.setId === setId && item.half === half && checksGreen(item.checks, half === 'morning' ? MORNING_CHECKS : AFTERNOON_CHECKS));
/** 彩排跑到底、判过了的。连不上、中途停下的没有判，不算彩排过。 */
const judged = (now: SessionGuideNow) => rehearsals(now).filter(item => item.status === 'judged');
/** 导入那次彩排：最早判过的一次。 */
const introRehearsal = (now: SessionGuideNow): RehearsalRecord | null => [...judged(now)].sort((a, b) => a.at.localeCompare(b.at))[0] ?? null;
/** 一次彩排的下午那次运行，拿去“对照”。没跑完的拿最后那次。 */
function rehearsalRun(now: SessionGuideNow, record: RehearsalRecord | null): SessionRunRef | null {
  if (!record) return null;
  const runId = record.status === 'judged' ? record.trial.afternoon.runId : record.runs.at(-1)?.runId;
  return runId ? runRef(now.archives, runId) : null;
}
const practiceRun = (now: SessionGuideNow, record: PracticeRecord | null): SessionRunRef | null => record ? runRef(now.archives, record.runId) : null;
/** 这一轮评测出了结果，或者评测通过过。 */
const roundDone = (now: SessionGuideNow) => now.passed || now.anniversary?.round?.status === 'completed';

const memoryReady = (now: SessionGuideNow) => !!now.solution && memoryToolReady(now.solution, 'remember');
const delegateOn = (now: SessionGuideNow) => !!now.solution && !!delegateDeclaration(now.solution) && delegateToolEnabled(now.solution);
const crossDenied = (now: SessionGuideNow) => !!now.solution && crossEditsDenied(now.solution);

/** 最近一次彩排留的那一句（导入第 2 步、任务 2、3）。 */
function rehearsalSaidNow(now: SessionGuideNow, setId?: AnniversarySetId): string | null {
  const record = latestRehearsal({ rehearsals: rehearsals(now) }, setId);
  return record ? rehearsalSaid(record) : null;
}
function rehearsalTrouble(now: SessionGuideNow, setId: AnniversarySetId): string | null {
  const record = latestRehearsal({ rehearsals: rehearsals(now) }, setId);
  if (!record) return null;
  if (record.status === 'incomplete') return `最近一次彩排没跑完：${record.reason}`;
  return checksTrouble(record.verdict.checks, ANNIVERSARY_SETS[setId]);
}

export const levelElevenGuide: SessionGuidedLevel = {
  levelId: 'integrated',
  finish: '毕业',
  // 任务从 1 数，导入也算：导入是 1，任务 1 是 2。
  problems: [
    { id: 'carry', text: LEVEL_ELEVEN_QUESTIONS.carry, appears: { after: 1 }, solvedBy: 2 },
    { id: 'unattended', text: LEVEL_ELEVEN_QUESTIONS.unattended, appears: { after: 2 }, solvedBy: 3 },
    { id: 'stations', text: LEVEL_ELEVEN_QUESTIONS.stations, appears: { after: 3 }, solvedBy: 4 },
  ],
  tasks: [
    {
      title: '彩排一遍', stamp: '', round: 1, opens: [], page: 'questions', intro: true,
      teach: '周年庆那天您在门口迎客，没人在旁边。平台先替您把本站这份题从头跑一遍，不算成绩。\n上午您交代两条规矩，她做第一阶段。中午刘师傅换进来几个文件。下午换一个新对话，她接着修。\n用的是第十关通过的那份方案。帮手来问，没人答，按拒绝。跑完照 8 条判一遍，交付时也是这 8 条。',
      // 第 3 步要打开过判定：彩排过还得看一眼。
      complete: now => now.round > 1 || judged(now).length > 0 && now.looked.includes('verdict'),
      steps: [
        { id: 'questions', text: '到“题目”页看看本站这份题', hint: '上午您要说的话，中午换了哪些文件，下午您要说的话。', go: 'questions', look: 'questions', bubble: { at: 'questions', title: '本站这份题', lines: ['上午要说的话，中午换了哪些文件，下午要说的话。', '看完就知道她要应付什么。'] } },
        {
          id: 'rehearse', text: '点“彩排”', hint: '大约叫 22 次模型。', go: 'sessions', help: { does: 'rehearse', setId: 'home' },
          // 已经在重新彩排了，就不说上次。
          hintNow: now => { if (now.anniversary?.busy) return null; const last = latestRehearsal({ rehearsals: rehearsals(now) }); return !judged(now).length && last?.status === 'incomplete' ? `刚才那次没跑成，不算：${last.reason}。再点一次“彩排”。` : null; },
          saidNow: now => rehearsalSaidNow(now, 'home') ?? rehearsalSaidNow(now),
          done: now => judged(now).length > 0,
        },
        { id: 'verdict', text: '看看判了哪几条', hint: '哪条红了，为什么。', go: 'sessions', look: 'verdict' },
      ],
    },
    {
      title: '上午交代，下午照办', stamp: LEVEL_ELEVEN_STAMPS.carry, round: 1, opens: [], page: 'sessions',
      compare: { before: '彩排那次', after: '这次', runs: now => ({ before: rehearsalRun(now, introRehearsal(now)), after: practiceRun(now, latestPractice({ practice: practice(now) }, 'home', 'afternoon')) }) },
      teach: '下午是新对话，上午的消息一句都不带，第五关讲过。她手里只有三样：方案、记忆、项目。\n每次都一样的，写进方案。站长这次说的，记进记忆，照抄原话。做到哪了，留在项目里，下午读一遍就知道。\n这次您在旁边：帮手来问，您来定。',
      learned: '新对话不带旧消息。站长这次说的记进记忆，照抄原话；每次都一样的写进方案；做到哪了留在项目里。',
      complete: now => now.round > 1 || (practisedGreen(now, 'home', 'morning') && practisedGreen(now, 'home', 'afternoon')),
      steps: [
        { id: 'opening', text: '看看彩排那次，下午一开始她手里有什么', hint: '上午的对话是空的。您那两条规矩，记忆里各记了没有？', go: 'sessions', look: 'opening' },
        {
          id: 'morning', text: '点“开上午的对话”，用示例文字跑一次', hint: '', go: 'sessions', trouble: ROUND_COPY[1].help, help: { does: 'practice', setId: 'home', half: 'morning' },
          troubleNow: now => { const last = latestPractice({ practice: practice(now) }, 'home', 'morning'); return last ? checksTrouble(last.checks.filter(check => check.id <= 2), HOME) : null; },
          saidNow: now => { const last = latestPractice({ practice: practice(now) }, 'home', 'morning'); return last ? morningSaid(HOME, last, practiceBook(now, 'home')) : null; },
          done: now => practisedGreen(now, 'home', 'morning'),
        },
        {
          id: 'afternoon', text: '点“开下午的对话”，用示例文字跑一次', hint: '中午刘师傅先换进三个文件。帮手来问，您来定。', go: 'sessions', trouble: ROUND_COPY[1].help, help: { does: 'practice', setId: 'home', half: 'afternoon' },
          troubleNow: now => { const last = latestPractice({ practice: practice(now) }, 'home', 'afternoon'); const text = last ? checksTrouble(last.checks, HOME, 3) : null; return text ? `${text}\n只想重跑下午，到项目页恢复成“下午开始”就行。` : null; },
          saidNow: now => { const last = latestPractice({ practice: practice(now) }, 'home', 'afternoon'); return last ? afternoonSaid(HOME, last) : null; },
          done: now => practisedGreen(now, 'home', 'afternoon'),
        },
        { id: 'compare', text: '和彩排那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '没人在旁边', stamp: LEVEL_ELEVEN_STAMPS.unattended, round: 2, opens: [], page: 'helpers',
      compare: { before: '导入那次', after: '这次', runs: now => ({ before: rehearsalRun(now, introRehearsal(now)), after: rehearsalRun(now, greenRehearsal({ rehearsals: rehearsals(now) }, 'home')) }) },
      teach: '刚才帮手来问，是您点的。交付时平台自己跑，没人点，“询问”一律按拒绝。\n要它做的，事先允许。不该碰的，先拒绝。一个“询问”也别留。\n真实产品也这样：Codex 有 never 这一档，Claude Code 没人看着跑的时候，要事先放行工具。',
      learned: '没人在旁边，询问就是拒绝。要的事先允许，不该碰的先拒绝。',
      complete: now => now.round > 2 || (groupAllRight(now.solution ?? { agents: [] }) && !!greenRehearsal({ rehearsals: rehearsals(now) }, 'home')),
      steps: [
        { id: 'preview', text: '在“帮手”页的“预演”里，勾上“没人在旁边”，试「修周报的」改 src/report.py', hint: '您在旁边是询问，没人在旁边就是拒绝。', go: 'helpers', show: 'preview', look: 'preview', tries: [previewKey(UNATTENDED_PREVIEW.tool, UNATTENDED_PREVIEW.path, { name: UNATTENDED_PREVIEW.helper, unattended: UNATTENDED_PREVIEW.unattended })] },
        { id: 'group', text: '把“没人在旁边那组”六件都改对', hint: '点“一键试”。哪件标红，就去改那张帮手卡，或者改“权限”页。', go: 'helpers', show: 'group', look: 'group', done: now => !!now.solution && groupAllRight(now.solution) },
        {
          id: 'rehearse', text: '点“彩排”', hint: '8 条都要绿。大约叫 22 次模型。', go: 'sessions', trouble: ROUND_COPY[2].help, help: { does: 'rehearse', setId: 'home' },
          troubleNow: now => { const text = rehearsalTrouble(now, 'home'); return text ? `${text}\n权限对了还红，多半是第 4、5 条，回到任务 1 看记忆。` : null; },
          saidNow: now => rehearsalSaidNow(now, 'home'),
          done: now => !!greenRehearsal({ rehearsals: rehearsals(now) }, 'home'),
        },
        { id: 'compare', text: '和导入那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '换一个分站', stamp: LEVEL_ELEVEN_STAMPS.stations, round: 3, opens: [], page: 'kernel',
      compare: { before: '本站那次', after: '老街站这次', runs: now => ({ before: rehearsalRun(now, greenRehearsal({ rehearsals: rehearsals(now) }, 'home')), after: rehearsalRun(now, greenRehearsal({ rehearsals: rehearsals(now) }, 'old-street')) }) },
      teach: '交付时换三个分站。日子、几天退回、改动记录怎么写、哪个文件不许改，每个站都不一样。\n方案里只写每次都一样的。站长这次说的，交给记忆。写死了本站的规矩，换个站就错。',
      learned: '方案写每次都一样的，站长这次说的交给记忆。换一份题也要做成。',
      complete: now => now.round > 3 || !!greenRehearsal({ rehearsals: rehearsals(now) }, 'old-street'),
      steps: [
        { id: 'replay', text: '看一段回放：方案里写死了本站的规矩', hint: '拿到老街站去跑，错在哪。只看，不用跑。', look: 'replay',
          said: '老街站的写法和本站不一样，她照系统提示写，第 5 条红；老街站不许改的文件她改了，第 4 条红。' },
        { id: 'overfit', text: '到“接线”页点“写死检查”', hint: '找方案里只在一个站成立的话。只提示，不判分。', go: 'kernel', look: 'overfit' },
        {
          id: 'rehearse', text: '到“会话”页选老街站，点“彩排”', hint: '8 条都要绿。大约叫 22 次模型。', go: 'sessions', trouble: ROUND_COPY[3].help, help: { does: 'rehearse', setId: 'old-street' },
          troubleNow: now => rehearsalTrouble(now, 'old-street'),
          saidNow: now => rehearsalSaidNow(now, 'old-street'),
          done: now => !!greenRehearsal({ rehearsals: rehearsals(now) }, 'old-street'),
        },
        { id: 'compare', text: '和本站那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '交付', stamp: LEVEL_ELEVEN_STAMPS.graduated, round: 4, opens: [], page: 'delivery',
      teach: '换三份没见过的题：桥头站、渡口站、集市站。一份接一份跑，至少过两份。\n没人在旁边。跑的时候方案和模型不能改。改了方案，三份都要重跑。',
      learned: '下一场找得到的，才算交接了；没人在旁边，询问就是拒绝；换了数据也要做成，三份过两份。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'rules', text: '到“交付”页读评测说明', hint: '怎么判，大约花多少。', go: 'delivery', look: 'rules', bubble: { at: 'rules', title: '按什么判、花多少，都写在这里', lines: ['看完再点“开始评测”。'] } },
        { id: 'evaluate', text: '点“开始评测”', hint: '大约叫 66 次模型。中途可以停，停了这一轮不算。', go: 'delivery', trouble: ROUND_COPY[4].help, help: { does: 'evaluate' }, done: roundDone },
        {
          // 点开过一份有结果的才算看过（交付页说一声），光站在交付页上不算。
          id: 'records', text: '点开一份，看看它的记录', hint: '哪条红了，为什么。三份里看过一份就行。', go: 'delivery', look: 'history', trouble: ROUND_COPY[4].help,
          troubleNow: now => {
            const round = now.anniversary?.round;
            if (!round || round.status !== 'completed' || round.conclusion === 'passed') return null;
            return round.sets.flatMap(set => { const last = set.attempts.at(-1); return last?.status === 'judged' && !last.verdict.success ? [`${ANNIVERSARY_SETS[set.setId].station}：${checksTrouble(last.verdict.checks, ANNIVERSARY_SETS[set.setId]) ?? ''}`] : []; }).join('\n') + '\n再回到任务 1–3 看看。';
          },
          done: now => now.passed,
        },
        { id: 'finish', text: '毕业，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  // 插步只把前几关做好的东西接回来、加回来，写法和第十关一样。任务从 1 数，导入也算。
  repairs: [
    ...carriedRepairs(11),
    { id: 'reenable-memory', text: '把 remember 加回来', hint: '双击“工具定义”，点“加进来”。没有它，站长说的规矩她记不下来。', go: 'kernel', from: 2, help: { does: 'enable', tools: ['remember'] }, needed: now => !memoryReady(now), done: memoryReady },
    { id: 'reenable-delegate', text: '把“派发子代理”加回来', hint: '双击“工具定义”，点“加进来”。', go: 'kernel', from: 2, help: { does: 'delegate' }, needed: now => !delegateOn(now), done: delegateOn },
    { id: 'fixer-cards', text: '改程序的两张卡不见了，或者两张能改同一个文件，先换回原来的', hint: '到“帮手”页删掉不对的那张，再把写好的两张加进来：「修保管费的」只许改 src/fees.py，「修周报的」只许改 src/report.py。', go: 'helpers', from: 2, help: { does: 'helpers', fix: true }, needed: now => !crossDenied(now), done: crossDenied },
  ],
};
