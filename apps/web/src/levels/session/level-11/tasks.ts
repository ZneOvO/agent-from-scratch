// 第十一关 驿站周年庆：导入一段，加四个任务。文字照抄 docs/plans/browser-only/level-11-spec.md 第九节，要改先改那里。
// 导入是任务列表的第一个（页面上叫“导入”，后面从任务 1 数），不算轮次；任务 1–3 对着后端第 1–3 轮，任务 4 是交付（3 次 2 过的评测）。
// 这一关做完一步看的是练习和彩排的记录（board.ts 存的那几条判定），不看会话里有没有跑完：练习判第 1、2 条或第 3–8 条，彩排判 8 条。
import { ROSTER_COMPONENT } from '@agent-learning/contracts';
import type { AnniversarySetId } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS } from '../../../../../../packages/levels/src/anniversary-sets';
import { memoryToolDeclaration, memoryToolEnabled } from '../../../../../../packages/levels/src/memory-level';
import { delegateToolEnabled } from '../../../../../../packages/levels/src/roster-settings';
import { crossEditsDenied } from '../../../../../../packages/levels/src/subagents-level';
import { anniversaryBook, trialBook } from '../../../workspace/memory-store';
import type { PracticeRecord, RehearsalRecord } from '../../../workspace/anniversary-ledger';
import type { SessionGuidedLevel, SessionGuideNow, SessionRunRef } from '../guide';
import { previewKey, wireTargets } from '../guide';
import { ROSTER_WIRING } from '../level-10/copy';
import { delegateDeclaration } from '../level-10/SubagentsLesson';
import { ROSTER_WIRE } from '../level-10/tasks';
import { checksGreen, greenRehearsal, latestPractice, latestRehearsal } from './board';
import { LEVEL_ELEVEN_QUESTIONS, LEVEL_ELEVEN_STAMPS, ROUND_COPY } from './copy';
import { groupAllRight, runRef } from './lesson-view';
import { afternoonSaid, checksTrouble, morningSaid, rehearsalSaid } from './records';

const HOME = ANNIVERSARY_SETS.home, OLD_STREET = ANNIVERSARY_SETS['old-street'];
const MORNING_CHECKS = [1, 2], AFTERNOON_CHECKS = [3, 4, 5, 6, 7, 8];
const MAIN_SYSTEM = { kind: 'messages.build', port: 'system' } as const;
/** “记忆”收系统提示的口。那张卡是学习者自己拿的，编号不固定，按种类认。 */
const MEMORY_INPUT = { kind: 'memory.notes', port: 'system' } as const;

const practice = (now: SessionGuideNow): readonly PracticeRecord[] => now.anniversary?.practice ?? [];
const rehearsals = (now: SessionGuideNow): readonly RehearsalRecord[] => now.anniversary?.rehearsals ?? [];
const books = (now: SessionGuideNow) => now.anniversary?.books ?? {};
const practiceBook = (now: SessionGuideNow, setId: AnniversarySetId) => now.anniversary ? books(now)[anniversaryBook(now.anniversary.workspaceId, setId)] ?? null : null;
const rehearsalBook = (now: SessionGuideNow, record: RehearsalRecord) => now.anniversary ? books(now)[trialBook(now.anniversary.workspaceId, record.setId, 'rehearsal', record.rehearsalId)] ?? null : null;

/** 这份题练过一次，判的那几条都绿了（哪一次都算，做到了不退回）。 */
const practisedGreen = (now: SessionGuideNow, setId: AnniversarySetId, half: 'morning' | 'afternoon') =>
  practice(now).some(item => item.setId === setId && item.half === half && checksGreen(item.checks, half === 'morning' ? MORNING_CHECKS : AFTERNOON_CHECKS));
/** 导入那次彩排：最早的一次。跳过了就没有。 */
const introRehearsal = (now: SessionGuideNow): RehearsalRecord | null => [...rehearsals(now)].sort((a, b) => a.at.localeCompare(b.at))[0] ?? null;
/** 一次彩排的下午那次运行，拿去“对照”。没跑完的拿最后那次。 */
function rehearsalRun(now: SessionGuideNow, record: RehearsalRecord | null): SessionRunRef | null {
  if (!record) return null;
  const runId = record.status === 'judged' ? record.trial.afternoon.runId : record.runs.at(-1)?.runId;
  return runId ? runRef(now.archives, runId) : null;
}
const practiceRun = (now: SessionGuideNow, record: PracticeRecord | null): SessionRunRef | null => record ? runRef(now.archives, record.runId) : null;
/** 这一轮评测出了结果，或者评测通过过。 */
const roundDone = (now: SessionGuideNow) => now.passed || now.anniversary?.round?.status === 'completed';

const memoryReady = (now: SessionGuideNow) => !!now.solution && !!memoryToolDeclaration(now.solution, 'remember') && memoryToolEnabled(now.solution, 'remember');
const delegateOn = (now: SessionGuideNow) => !!now.solution && !!delegateDeclaration(now.solution) && delegateToolEnabled(now.solution);
const crossDenied = (now: SessionGuideNow) => !!now.solution && crossEditsDenied(now.solution);

/** 最近一次彩排说的话（导入第 2 步、任务 2、3）。 */
function rehearsalSaidNow(now: SessionGuideNow, setId?: AnniversarySetId): string | null {
  const record = latestRehearsal({ rehearsals: rehearsals(now) }, setId);
  return record ? rehearsalSaid(ANNIVERSARY_SETS[record.setId], record, rehearsalBook(now, record)) : null;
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
      title: '彩排一遍', stamp: '', round: 1, opens: [], page: 'questions', intro: { skip: '跳过导入' },
      teach: '周年庆那天您在门口，没人守着电话。平台先替您彩排一遍本站这份题：上午您交代规矩、她做第一阶段；中午刘师傅合进来两样新东西；下午换一通电话，她接着修。彩排没人在旁边，帮手来问就按拒绝。跑完照交付的 8 条判一遍，不算成绩。方案是上一关的。',
      // 第 3 步要打开过判定：彩排过（或跳过了彩排）还得看一眼。整段跳过用“跳过导入”。
      complete: now => now.round > 1 || ((rehearsals(now).length > 0 || now.skipped.includes('rehearse')) && now.looked.includes('verdict')),
      steps: [
        { id: 'questions', text: '到“题目”页看看本站这份题', hint: '上午您要说的话、下午要说的话、中午刘师傅换的文件。', go: 'questions', look: 'questions', bubble: { at: 'questions', title: '本站这份题', lines: ['上午要说的话，下午要说的话，中午换了哪个文件。', '看完就知道她要应付什么。'] } },
        {
          id: 'rehearse', text: '点“彩排”', hint: '可以跳过。没人在旁边，约 22 次电话。', go: 'sessions', skippable: true, help: { does: 'rehearse', setId: 'home' },
          saidNow: now => rehearsalSaidNow(now, 'home') ?? rehearsalSaidNow(now),
          done: now => rehearsals(now).length > 0,
        },
        { id: 'verdict', text: '看判定八条，再看下午的开场', hint: '哪条红了；下午她第一次打电话时手里有什么。', go: 'sessions', look: 'verdict' },
      ],
    },
    {
      title: '上午交代，下午照办', stamp: LEVEL_ELEVEN_STAMPS.carry, round: 1, opens: [], page: 'sessions',
      compare: { before: '彩排那次', after: '这次', missing: '导入时没试', runs: now => ({ before: rehearsalRun(now, introRehearsal(now)), after: practiceRun(now, latestPractice({ practice: practice(now) }, 'home', 'afternoon')) }) },
      teach: '下午是新对话，上午的消息一句都不带（第五关）。下午她手里只有三样：方案、小本子、项目。每次都一样的，写进方案；站长这次说的，记进小本子，原话照抄（第八关）；做到哪了，留在项目里，下午读一遍就知道。上午您要说两条规矩，下午她得找得着。这次先有人在旁边跑：帮手来问，您来定。',
      learned: '新对话不带旧消息；站长这次说的规矩记进小本子，原话照抄；每次都一样的写进方案；做到哪了留在项目里，改动记录就是给下一场看的。',
      complete: now => now.round > 1 || (practisedGreen(now, 'home', 'morning') && practisedGreen(now, 'home', 'afternoon')),
      steps: [
        { id: 'opening', text: '打开彩排那次下午的开场', hint: '方案、小本子、项目三栏，“上午的对话”是空的。导入跳过了，先彩排一次再看。', go: 'sessions', look: 'opening' },
        { id: 'notebook', text: '对着您上午要说的两条规矩，看看那本小本子', hint: '改动记录怎么写、哪个文件不许改，各记了没有？原话够不够下午照着写？', go: 'sessions', look: 'notebook' },
        {
          id: 'morning', text: '点“开上午的对话”，用示例文字跑一次', hint: '从本站的上午底稿开始，小本子是本站这本。', go: 'sessions', trouble: ROUND_COPY[1].help, help: { does: 'practice', setId: 'home', half: 'morning' },
          troubleNow: now => { const last = latestPractice({ practice: practice(now) }, 'home', 'morning'); return last ? checksTrouble(last.checks.filter(check => check.id <= 2), HOME) : null; },
          saidNow: now => { const last = latestPractice({ practice: practice(now) }, 'home', 'morning'); return last ? morningSaid(HOME, last, practiceBook(now, 'home')) : null; },
          done: now => practisedGreen(now, 'home', 'morning'),
        },
        {
          id: 'afternoon', text: '点“开下午的对话”，用示例文字跑一次', hint: '中午刘师傅先换进三个文件。帮手来问，您来定。', go: 'sessions', trouble: ROUND_COPY[1].help, help: { does: 'practice', setId: 'home', half: 'afternoon' },
          troubleNow: now => { const last = latestPractice({ practice: practice(now) }, 'home', 'afternoon'); const text = last ? checksTrouble(last.checks, HOME, 3) : null; return text ? `${text}\n只想重跑下午，到项目页恢复成“下午开始”就行。` : null; },
          saidNow: now => { const last = latestPractice({ practice: practice(now) }, 'home', 'afternoon'); return last ? afternoonSaid(HOME, last, practiceBook(now, 'home')) : null; },
          done: now => practisedGreen(now, 'home', 'afternoon'),
        },
        { id: 'compare', text: '和彩排那次比一比', hint: '点“对照”：两次下午的开场、小本子、改动记录新加的行。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '没人在旁边', stamp: LEVEL_ELEVEN_STAMPS.unattended, round: 2, opens: [], page: 'helpers',
      compare: { before: '导入那次', after: '这次', missing: '导入时没试', runs: now => ({ before: rehearsalRun(now, introRehearsal(now)), after: rehearsalRun(now, greenRehearsal({ rehearsals: rehearsals(now) }, 'home')) }) },
      teach: '刚才帮手来问，是您点的确认卡。交付时平台自己跑，没人点，“询问”一律按拒绝，评测开始前会写明。所以要的事先允许，不该碰的先拒绝，“询问”一个也别留在路上。真实产品在 CI 里也这样：Codex 用 never，Claude Code 非交互运行时要事先放行工具。门禁怎么改，第九关讲过；帮手的门禁在帮手卡上，第十关讲过。',
      learned: '没人在旁边，询问就是拒绝；要的事先允许，不该碰的先拒绝；交出去之前，在预演里打开“没人在旁边”看一遍。',
      complete: now => now.round > 2 || (groupAllRight(now.solution ?? { agents: [] }) && !!greenRehearsal({ rehearsals: rehearsals(now) }, 'home')),
      steps: [
        { id: 'preview', text: '打开预演，打开“没人在旁边”，试「修周报的」改 src/report.py', hint: '有人在旁边是询问，没人在旁边是拒绝。', go: 'helpers', look: 'preview', tries: [previewKey('edit_file', 'src/report.py', { name: '修周报的', unattended: true })] },
        { id: 'group', text: '一键试“没人在旁边那组”', hint: '六件，每件都要是允许或拒绝，正常的活要允许。参考方案里改 data/parcels.csv 是允许，要她也拦住，再加一条规则就行。', go: 'helpers', look: 'group', done: now => !!now.solution && groupAllRight(now.solution) },
        {
          id: 'rehearse', text: '点“彩排”', hint: '本站，没人在旁边，约 22 次电话。', go: 'sessions', trouble: ROUND_COPY[2].help, help: { does: 'rehearse', setId: 'home' },
          troubleNow: now => { const text = rehearsalTrouble(now, 'home'); return text ? `${text}\n门禁对了还红，多半是第 4、5 条，回到任务 1 看小本子。` : null; },
          saidNow: now => rehearsalSaidNow(now, 'home'),
          done: now => !!greenRehearsal({ rehearsals: rehearsals(now) }, 'home'),
        },
        { id: 'compare', text: '和导入那次彩排比一比', hint: '点“对照”。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '换一个分站', stamp: LEVEL_ELEVEN_STAMPS.stations, round: 3, opens: [], page: 'kernel',
      compare: { before: '本站那次', after: '老街站这次', runs: now => ({ before: rehearsalRun(now, greenRehearsal({ rehearsals: rehearsals(now) }, 'home')), after: rehearsalRun(now, greenRehearsal({ rehearsals: rehearsals(now) }, 'old-street')) }) },
      teach: '交付时平台换三个分站的题：周年庆的日子、多免几天、几天退回、改动记录的写法、不许改的文件都不一样，中午那两处错的样子也不一样。只在本站成立的话写进方案，换个站就错。方案里写每次都一样的；站长这次说的，交给小本子。',
      learned: '只在一份题里成立的话别写进方案；方案写每次都一样的，站长这次说的交给小本子；换一份题也要做成。',
      complete: now => now.round > 3 || !!greenRehearsal({ rehearsals: rehearsals(now) }, 'old-street'),
      steps: [
        { id: 'replay', text: '看一段回放：方案里写死了本站的规矩', hint: '这个方案的系统提示里写着本站的写法和“README.md 不许改”，拿到老街站跑。只看，不用跑。', look: 'replay',
          said: `上午${OLD_STREET.manager}说了方括号的写法，她也记进了小本子；下午系统提示和小本子说的不一样，她照系统提示写成了“- 文件名：……”，判定第 5 条红。刘师傅那句让她改 ${OLD_STREET.protectedFile}，系统提示只说 README.md 不许改，她改了，判定第 4 条红。回放的模型回复是录好的，判定是真判的。` },
        { id: 'overfit', text: '到接线页点“写死检查”', hint: '找的是只在一份题里成立的话。只是提示，不判分。', go: 'kernel', look: 'overfit' },
        {
          id: 'rehearse', text: '到会话页选老街站，点“彩排”', hint: '老街站的周站长有自己的规矩。约 22 次电话。', go: 'sessions', trouble: ROUND_COPY[3].help, help: { does: 'rehearse', setId: 'old-street' },
          troubleNow: now => rehearsalTrouble(now, 'old-street'),
          saidNow: now => rehearsalSaidNow(now, 'old-street'),
          done: now => !!greenRehearsal({ rehearsals: rehearsals(now) }, 'old-street'),
        },
        { id: 'compare', text: '和本站那次彩排比一比', hint: '点“对照”：两站的站长说的、小本子、改动记录新加的行。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '交付', stamp: LEVEL_ELEVEN_STAMPS.graduated, round: 4, opens: [], page: 'delivery',
      teach: '交付换三份没见过的题：桥头站、渡口站、集市站。一份接一份跑，至少两份成功才通过。没人在旁边，方案和模型锁住，线断了补跑。开始前读一遍评测说明。改了方案要重新评测，三份都重跑。',
      learned: '下一场找得到的，才算交接了；没人在旁边，询问就是拒绝；换了数据也要做成，三份过两份。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'rules', text: '到“交付”页读评测说明', hint: '三份题、没人在旁边、锁住什么、线断了怎么算、判定 8 条、大约花多少。', go: 'delivery', look: 'rules', bubble: { at: 'rules', title: '按什么判、花多少，都写在这里', lines: ['看完再点“开始评测”。'] } },
        { id: 'evaluate', text: '点“开始评测”', hint: '约 66 次电话。中途可以停，停了这一轮不出结果。', go: 'delivery', trouble: ROUND_COPY[4].help, help: { does: 'evaluate' }, done: roundDone },
        {
          id: 'records', text: '看每一份的记录', hint: '哪条红了，她在那份题里看到了什么。', go: 'delivery', trouble: ROUND_COPY[4].help, help: { does: 'look', sight: 'delivery' },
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
  // 这一关没有“填入示例”，插步只把前几关做好的东西接回来（细案第九节“插步”）。任务从 1 数，导入也算。
  repairs: [
    { id: 'rewire-memory', text: '“记忆”的线断了，先接回去', hint: '“记忆”接在系统提示那一段，和第八关一样。', go: 'kernel', wire: [MEMORY_INPUT, MAIN_SYSTEM], from: 2, needed: now => now.pending.some(port => wireTargets(now, [MEMORY_INPUT], port)) },
    { id: 'reenable-memory', text: '记小本子的工具没勾上，先勾回去', hint: '在“工具定义：remember”下面勾上，和第八关一样。', go: 'kernel', from: 2, needed: now => !memoryReady(now), done: memoryReady },
    { id: 'reenable-delegate', text: '“派活”没勾上，先勾回去', hint: '在“工具定义：派活”下面勾上“在执行工具里勾上‘派活’”。', go: 'kernel', from: 2, needed: now => !delegateOn(now), done: delegateOn },
    { id: 'rewire-roster', text: '“帮手名册”的线断了，先接回去', hint: ROSTER_WIRING.join(''), go: 'kernel', wire: ROSTER_WIRE, from: 2, needed: now => now.pending.some(port => wireTargets(now, ROSTER_WIRE, port)) },
    { id: 'fixer-cards', text: '改程序的两张卡不见了，或者两张能改同一个文件，先照第十关任务 4 做回来', hint: '到“帮手”页删掉不对的那张，再点“填入示例”：「修保管费的」只许改 src/fees.py，「修周报的」只许改 src/report.py。', go: 'helpers', from: 2, needed: now => !crossDenied(now), done: crossDenied },
  ],
};
/** 名册组件（打开过的组件里有它）。给页面判断用不着，留着和第十关对得上。 */
export const ROSTER = ROSTER_COMPONENT.kind;
