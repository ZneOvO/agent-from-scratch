// 第五关的页面：文字在 copy.ts，作品（练习卷、自测卷）怎么显示在 Artifact.tsx。
import { parseSessionArtifact, sessionArtifactFormat } from '../../../../../../packages/levels/src';
import { sessionControlDefinition, sessionOpenedPorts, sessionShelf } from '../../../../../../packages/levels/src/session-control';
import type { SessionRound } from '../../../../../../packages/levels/src/session-control';
import type { SessionLevelPage } from '../page';
import { cutAt } from '../page/chat-items';
import { ArtifactBody, artifactTitle, quizFormatHint, SessionArtifact } from './Artifact';
import { CHECKED, FORMAT_SUMMARY, GENERAL_HELP, LOOKUP, ROUND_COPY } from './copy';
import { reaction } from './progress';
import { readArtifacts } from './works';

export { readArtifacts };

export const levelFivePage: SessionLevelPage = {
  definition: sessionControlDefinition, number: 5,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP,
  tutorialTopics: { 1: 'session-ab', 2: 'session-save-load', 3: 'session-save-load', 4: 'session-supplements', 5: 'session-next-task' },
  canvas: { from: '第四关', shelf: round => sessionShelf(round as SessionRound), opened: (solution, round) => sessionOpenedPorts(solution, round as SessionRound) },
  format: { fromRound: 4, title: '小测的格式', summary: FORMAT_SUMMARY, detail: topic => sessionArtifactFormat(topic === 'timetable' ? 'timetable' : 'mailing') },
  works: { read: readArtifacts, View: SessionArtifact },
  chat: {
    formatOf: cutAt('最终交付 kind="exercise"', 'kind="self-test"', '输出完整纯 JSON 对象'), countsUnsaved: true,
    formatHint: quizFormatHint,
    work: { name: '卷子', parses: raw => parseSessionArtifact(raw).ok }, card: { title: artifactTitle, Body: ArtifactBody },
  },
  rewards: ['会话与运行控制'], madeIn: '任务 5', checked: CHECKED,
  story: { opening: 'level-05/opening', closing: 'level-05/closing', reaction },
};
