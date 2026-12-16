import { afterAll, beforeAll, expect, it } from 'vitest';
import { fixtureCanvasService, teachFixtureCanvas } from '../../../../tests/fixtures/canvas';
import { getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import { matchesEvaluation, nextOpenCase, savedJudgmentLabel } from './evaluation-feedback';

let fixture: Awaited<ReturnType<typeof fixtureCanvasService>>;
beforeAll(async () => { fixture = await fixtureCanvasService(); });
afterAll(async () => { await fixture.close(); await fixture.remove(); });

it('matches the signed Run, judgment, case identity and method progress from the service', async () => {
  await teachFixtureCanvas(fixture,'connect-model');
  const examples = getCanvasTaskSet('connect-model')!.cases;
  const run = await fixture.run(fixture.request('connect-model',{kind:'case',caseId:examples[1]!.caseId,taskSetVersion:'3.0.0'}));
  const result = await fixture.evaluate(run.runId);
  const restored = await fixture.service.getRun(fixture.sessionId,run.workspaceId,run.runId);
  expect(matchesEvaluation(restored,result)).toBe(true);
  expect(matchesEvaluation(run,result)).toBe(false);
  for (const change of [{origin:'real' as const},{methodHash:'previous-method'},{workspaceId:'other'},{levelId:'other'}]) {
    expect(matchesEvaluation(restored,{...result,progress:{...result.progress,...change}})).toBe(false);
  }
  expect(matchesEvaluation({...restored,runId:'older-attempt'},result)).toBe(false);
  expect(nextOpenCase(examples,examples[1]!.caseId,result.progress)).toEqual(examples[0]);
  const otherCases = getCanvasTaskSet('compose-messages')!.cases;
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
