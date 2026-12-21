import { afterAll, beforeAll, expect, it } from 'vitest';
import { fixtureCanvasService, teachFixtureCanvas } from '../../../../tests/fixtures/canvas';
import { getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import { matchesEvaluation, nextOpenCase, savedJudgmentLabel } from './evaluation-feedback';

let fixture: Awaited<ReturnType<typeof fixtureCanvasService>>;
beforeAll(async () => { fixture = await fixtureCanvasService(); });
afterAll(async () => { await fixture.close(); await fixture.remove(); });

it('matches the signed Run, judgment, case identity and method progress from the service', async () => {
  await teachFixtureCanvas(fixture,'call-tools');
  const examples = getCanvasTaskSet('call-tools')!.cases;
  const run = await fixture.run(fixture.request('call-tools',{kind:'case',caseId:examples[0]!.caseId,taskSetVersion: '10.0.0'}));
  const result = await fixture.evaluate(run.runId);
  const restored = await fixture.service.getRun(fixture.sessionId,run.workspaceId,run.runId);
  expect(matchesEvaluation(restored,result)).toBe(true);
  expect(matchesEvaluation(run,result)).toBe(false);
  for (const change of [{origin:'real' as const},{methodHash:'previous-method'},{workspaceId:'other'},{levelId:'other'}]) {
    expect(matchesEvaluation(restored,{...result,progress:{...result.progress,...change}})).toBe(false);
  }
  expect(matchesEvaluation({...restored,runId:'older-attempt'},result)).toBe(false);
  // 第三关只有一道正式题，做完就没有下一道了。
  expect(nextOpenCase(examples,examples[0]!.caseId,result.progress)).toBeUndefined();
  // 现在没有三道正式题的关，拿第三关的题改个编号凑三道。
  const otherCases = ['first','second','third'].map(caseId => ({...examples[0]!,caseId}));
  const entry = result.progress.acceptedCases[0]!;
  const acceptedCases = [0,2].map(i => ({...entry,case:{...entry.case,caseId:otherCases[i]!.caseId}}));
  expect(nextOpenCase(otherCases,otherCases[2]!.caseId,{...result.progress,acceptedCases})).toEqual(otherCases[1]);
});

it('distinguishes saved insufficient evidence from a failed current or historical judgment', () => {
  expect(savedJudgmentLabel('inconclusive',true,true)).toBe('记录不完整，无法评测');
  expect(savedJudgmentLabel('inconclusive',false,true)).toBe('以前的运行 · 记录不完整');
  expect(savedJudgmentLabel('failure',true,true)).toBe('× 本题未通过');
  expect(savedJudgmentLabel('success',false,true)).toBe('以前的运行 · 通过');
});
