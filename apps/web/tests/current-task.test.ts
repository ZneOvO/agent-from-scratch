import { describe, expect, it } from 'vitest';
import { getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { canvasTaskPresentation, sessionTaskInputs, visibleRunNotice, canvasRunFeedback, latestSessionReport } from '../src/workspace/current-task';
import { fixtureRunReport } from '../../../packages/contracts/fixtures';
import { officialConnection } from '../src/credentials/connection-controller';
import { newCanvasLearningDraft } from '../src/workspace/canvas-store';

describe('current task projection uses authoritative sources', () => {
  it.each(['connect-model', 'compose-messages', 'call-tools', 'build-loop'])('%s exposes each catalog input and every requirement unchanged', level => {
    const set = getCanvasTaskSet(level)!;
    for (const task of set.cases) {
      const draft = { ...newCanvasLearningDraft(officialConnection(), ''), caseId: task.caseId, currentInput: 'unrelated draft' };
      const view = canvasTaskPresentation(level, draft, { taskSet: set, available: true, passed: false, lockedReason: null, teaching: { totalRounds: set.teachingRounds, readyForCases: true, completedRounds: set.teachingRounds, currentRound: set.teachingRounds } });
      expect(view.input).toEqual(task.input.task.currentInput);
      expect(view.requirements).toEqual(task.requirements);
      expect(view.expected).toEqual(task.expected);
      expect(view.history).toEqual(task.input.task.history);
    }
  });
  it('does not replace an empty L2 input with the teaching sample', () => {
    const draft = { ...newCanvasLearningDraft(officialConnection(), ''), round: 2, currentInput: '' };
    expect(canvasTaskPresentation('compose-messages', draft).input).toBe('');
  });
  it('hides only obsolete start notices after a terminal fact', () => {
    expect(visibleRunNotice('本次运行已启动；正在读取。', 'completed')).toBe('');
    expect(visibleRunNotice('运行已启动；保存与生效由真实确认决定。', 'failed')).toBe('');
    expect(visibleRunNotice('保存失败 · 请勿关闭', 'completed')).toContain('保存失败');
    expect(visibleRunNotice('方法或输入已修改，请先重新运行。', 'completed')).toContain('重新运行');
  });
  it('never selects another session input for an active Run', () => {
    expect(sessionTaskInputs(null, 'a', 'run-a')).toEqual([]);
  });
  it.each(['completed', 'failed', 'cancelled', 'interrupted'] as const)('shows confirmed SSE %s while the durable reader still says running', status => {
    const result = canvasRunFeedback({ runId:'current',status:'running',persistence:'pending' },{runId:'current',status},false,false);
    expect(result.status).toBe(status); expect(result.label).not.toBe('运行中');
    if(status === 'completed') expect(result.label).toContain('正在保存');
    expect(visibleRunNotice('本次运行已启动；完成并保存后可单独评测。', result.status)).toBe('');
  });
  it('does not use another Run terminal or call a saved-but-ineligible result evaluable', () => {
    expect(canvasRunFeedback({runId:'new',status:'running',persistence:'pending'},{runId:'old',status:'completed'},false,false).status).toBe('running');
    expect(canvasRunFeedback({runId:'new',status:'completed',persistence:'durable'},null,false,false).label).toBe('运行完成');
    expect(canvasRunFeedback({runId:'new',status:'completed',persistence:'durable'},null,false,true).label).toContain('可以评测');
    expect(canvasRunFeedback({runId:'new',status:'running',persistence:'pending'},{runId:'new',status:'completed'},true,false).label).toContain('运行完成 · 正在保存结果 · 读取结果失败');
  });
  it('selects latest archived B by real creation time, independently of IndexedDB order', () => {
    const older = { ...fixtureRunReport,runId:'b-old',createdAt:'2026-01-01T00:00:00.000Z' };
    const newer = { ...fixtureRunReport,runId:'b-new',createdAt:'2026-01-02T00:00:00.000Z' };
    expect(latestSessionReport({reports:[newer,older]})?.runId).toBe('b-new');
    expect(latestSessionReport({reports:[older,newer]})?.runId).toBe('b-new');
    expect(latestSessionReport({reports:[newer,{...older,createdAt:newer.createdAt}]})).toBeUndefined();
  });
});
