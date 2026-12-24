// 第六关“暴雨夜”的页面：文字在 copy.ts，下一步和员工的反应在 progress.ts，公告怎么显示在 Notice.tsx。
import type { SessionArchive } from '@agent-learning/contracts';
import { COMPACTION_TRIALS, contextManagementDefinition, contextShelf, isContextCard, keptRequirements, unreadPieces } from '../../../../../../packages/levels/src/context-management';
import { parseRainNotice, RAIN_NOTICE_PROMPT } from '../../../../../../packages/levels/src/rain-notice';
import type { SessionLevelPage, SessionWork } from '../page';
import { cutAt } from '../page/chat-items';
import { sessionOutputs } from '../presentation';
import { GENERAL_HELP, LOOKUP, NOTICE_FORMAT, ROUND_COPY } from './copy';
import { NoticeBody, noticeTitle, NoticeView } from './Notice';
import { nextStep, reaction } from './progress';
import { readLabel, runSentence } from './record';

/** 哪些回答算公告：用给定原文要来的，或者写成了公告格式的。前面几轮的笔记和提纲不算。 */
export function readNotices(archive: SessionArchive): SessionWork[] {
  return sessionOutputs(archive).filter(output => parseRainNotice(output.raw).ok || archive.inputs.some(input => input.consumedByRunId === output.runId && input.text.trim() === RAIN_NOTICE_PROMPT)).map(output => ({ ...output, role: 'notice' }));
}
export const levelSixPage: SessionLevelPage = {
  definition: contextManagementDefinition, number: 6,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP, referenceLabels: {},
  tutorialTopics: { 1: 'context-parts', 2: 'context-compact', 3: 'context-tradeoff', 4: 'context-auto', 5: 'context-notice' },
  // 卡都是从组件箱自己拿的；放不下以前，组件箱里没有写摘要的那几样。
  canvas: { from: '第五关', shelf: contextShelf, opened: () => [], owns: isContextCard },
  inherited: '这是您第五关通过的方案，没有带上第五关的对话。',
  format: { fromRound: 5, title: '公告的格式', summary: NOTICE_FORMAT, detail: () => RAIN_NOTICE_PROMPT },
  works: { read: readNotices, View: NoticeView },
  chat: { formatOf: cutAt('只输出一个 JSON 对象'), work: { name: '公告', parses: raw => parseRainNotice(raw).ok }, card: { title: noticeTitle, Body: NoticeBody } },
  side: ['context'],
  context: { compactFromRound: 2, compareRound: 3, thresholdFromRound: 4, trials: COMPACTION_TRIALS, checklist: (messages, archive) => keptRequirements(messages, archive ? unreadPieces(archive)[0] ?? null : undefined), readLabel, runSentence },
  story: { opening: 'level-06/opening', closing: 'level-06/closing', reaction },
  nextStep,
  rewards: ['上下文管理'], madeIn: '任务 5',
};
