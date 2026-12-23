// 第五关的页面：文字在 copy.ts，作品（练习卷、自测卷）怎么显示在 Artifact.tsx。
import { parseSessionArtifact, sessionArtifactFormat } from '../../../../../../packages/levels/src';
import { sessionControlDefinition, sessionOpenedPorts, sessionShelf } from '../../../../../../packages/levels/src/session-control';
import type { SessionRound } from '../../../../../../packages/levels/src/session-control';
import type { SessionArchive } from '@agent-learning/contracts';
import type { SessionLevelPage, SessionWork } from '../page';
import { sessionOutputs } from '../presentation';
import { SessionArtifact } from './Artifact';
import { FORMAT_SUMMARY, GENERAL_HELP, LOOKUP, REFERENCE_LABELS, ROUND_COPY } from './copy';
import { reaction } from './progress';

/** 认出每次运行做的是练习卷还是自测卷。格式不对、认不出来时，按它是当前任务还是排队的下一任务来分。 */
export function readArtifacts(archive: SessionArchive): SessionWork[] {
  return sessionOutputs(archive).map(output => {
    const artifact = parseSessionArtifact(output.raw), input = archive.inputs.find(item => item.consumedByRunId === output.runId);
    return { ...output, role: artifact.ok ? artifact.value.kind : input?.kind === 'followUp' ? 'self-test' : 'exercise' };
  });
}
export const levelFivePage: SessionLevelPage = {
  definition: sessionControlDefinition, number: 5,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP, referenceLabels: REFERENCE_LABELS,
  tutorialTopics: { 1: 'session-ab', 2: 'session-save-load', 3: 'session-save-load', 4: 'session-supplements', 5: 'session-next-task' },
  canvas: { from: '第四关', shelf: round => sessionShelf(round as SessionRound), opened: (solution, round) => sessionOpenedPorts(solution, round as SessionRound) },
  inherited: '这是你第四关通过的方案，没有带上第四关的对话。',
  format: { fromRound: 4, title: '小测的格式', summary: FORMAT_SUMMARY, detail: topic => sessionArtifactFormat(topic === 'timetable' ? 'timetable' : 'mailing') },
  works: { read: readArtifacts, View: SessionArtifact },
  rewards: ['会话与运行控制'],
  story: { opening: 'level-05/opening', closing: 'level-05/closing', reaction },
};
