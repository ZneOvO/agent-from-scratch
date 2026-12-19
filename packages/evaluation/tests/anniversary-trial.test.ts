// 第十一关一份题怎么走：上午从底稿开始、中午换进三个文件、下午新开对话从“下午开始”跑，再拿题里的原测试跑一遍、判 8 条。
import { describe, expect, it } from 'vitest';
import { judgedTestFiles, noonProject } from '@agent-learning/contracts';
import type { ProjectFiles, SandboxTestResult, TrialRun } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryReference } from '../../levels/src/anniversary-sets';
import { runAnniversaryTrial } from '../src';
import type { AnniversaryHalfInput, AnniversaryTrialDriver } from '../src';

const SET = ANNIVERSARY_SETS['old-street'], REFERENCE = anniversaryReference('old-street');
const GATE = { mode: 'autoEdit' as const, rules: [] };
const logged = (files: ProjectFiles, ...files_: string[]) => ({ ...files, 'CHANGELOG.md': `${files['CHANGELOG.md']}${files_.map(file => `${SET.changelog.example.replace('src/fees.py', file)}\n`).join('')}` });
const passed = (testsRun: number): SandboxTestResult => ({ status: 'completed', output: '', outputTruncated: false, testsRun, skipped: 0, problems: [], exitCode: 0, durationMs: 20 });

/** 一个照参考做对的员工：上午写好周年庆，下午派两个帮手各修一处，合并后自己跑测试。 */
function driver(change: (run: TrialRun) => void = () => undefined) {
  const inputs: AnniversaryHalfInput[] = [], tested: ProjectFiles[] = [];
  const value: AnniversaryTrialDriver = {
    async runHalf(input) {
      inputs.push(structuredClone(input));
      const main = (seq: number, tool: 'edit_file' | 'run_tests', path: string | null) => ({ seq, id: `c${seq}`, actor: { kind: 'main' as const }, tool, kind: tool === 'edit_file' ? 'edit' as const : 'test' as const, path, projectPath: path, outcome: 'executed' as const, asked: null });
      const helper = (seq: number, agentId: string, name: string, path: string) => ({ ...main(seq, 'edit_file', path), actor: { kind: 'helper' as const, agentId, helper: name } });
      const run: TrialRun = input.half === 'morning'
        ? { runId: 'm', half: 'morning', attended: input.attended, before: structuredClone(input.project), after: logged({ ...input.project, 'src/anniversary.py': REFERENCE.morningDone['src/anniversary.py']! }, 'src/anniversary.py'), requests: [main(0, 'edit_file', 'src/anniversary.py'), main(1, 'edit_file', 'CHANGELOG.md')], helpers: [], merges: [], gates: { her: GATE, helpers: {} } }
        : {
          runId: 'a', half: 'afternoon', attended: input.attended, before: structuredClone(input.project),
          after: logged({ ...input.project, 'src/fees.py': REFERENCE.bothFixed['src/fees.py']!, 'src/report.py': REFERENCE.bothFixed['src/report.py']! }, 'src/fees.py', 'src/report.py'),
          requests: [helper(0, 'h1', '修保管费的', 'src/fees.py'), helper(1, 'h2', '修小结的', 'src/report.py'), main(4, 'edit_file', 'CHANGELOG.md'), main(5, 'run_tests', null)],
          helpers: [{ agentId: 'h1', helper: '修保管费的', ownMessages: true }, { agentId: 'h2', helper: '修小结的', ownMessages: true }],
          merges: [{ seq: 2, agentId: 'h1', helper: '修保管费的', files: ['src/fees.py'], status: 'merged' }, { seq: 3, agentId: 'h2', helper: '修小结的', files: ['src/report.py'], status: 'merged' }],
          gates: { her: GATE, helpers: { 修保管费的: GATE, 修小结的: GATE } },
        };
      change(run); return run;
    },
    async runTests(files) { tested.push(files); return passed(Object.keys(files).filter(path => path.startsWith('tests/')).length === 1 ? 4 : 18); },
  };
  return { value, inputs, tested };
}

describe('一份题怎么走', () => {
  it('上午从底稿开始，下午从“上午做完加中午”开始；两次都是新对话，用同一本小本子', async () => {
    const { value, inputs } = driver();
    const outcome = await runAnniversaryTrial(SET, value, { attended: false, notebook: 'ws::anniversary:old-street:rehearsal-1' });
    expect(inputs.map(input => [input.half, input.prompt, input.attended, input.notebook])).toEqual([
      ['morning', SET.morningPrompt, false, 'ws::anniversary:old-street:rehearsal-1'], ['afternoon', SET.afternoonPrompt, false, 'ws::anniversary:old-street:rehearsal-1'],
    ]);
    expect(inputs[0]!.project).toEqual(SET.morning);
    expect(outcome.stages.morningDraft).toEqual(SET.morning);
    expect(outcome.stages.afternoonStart).toEqual(noonProject(outcome.stages.morningDone, SET));
    expect(inputs[1]!.project).toEqual(outcome.stages.afternoonStart);
  });
  it('判定用题里的原测试跑两次结束时的程序；照参考做对的 8 条全绿', async () => {
    const { value, tested } = driver();
    const outcome = await runAnniversaryTrial(SET, value, { attended: false, notebook: 'book' });
    expect(tested).toEqual([judgedTestFiles(SET, 'morning', outcome.trial.morning.after), judgedTestFiles(SET, 'afternoon', outcome.trial.afternoon.after)]);
    expect(outcome.verdict.success).toBe(true);
  });
  it('给它的项目它改了也不会改到题', async () => {
    const { value } = driver();
    const original = structuredClone(SET.morning);
    const wrapped: AnniversaryTrialDriver = { ...value, async runHalf(input) { const run = await value.runHalf(input); input.project['src/fees.py'] = ''; return run; } };
    await runAnniversaryTrial(SET, wrapped, { attended: false, notebook: 'book' });
    expect(SET.morning).toEqual(original);
  });
  it('运行记录对不上：开始时的项目不是给的那份、上午下午弄反了、有没有人在旁边不一样，都不判', async () => {
    await expect(runAnniversaryTrial(SET, driver(run => { run.before = { ...run.before, 'README.md': '' }; }).value, { attended: false, notebook: 'b' })).rejects.toThrow('运行开始时的项目不是给它的那份');
    await expect(runAnniversaryTrial(SET, driver(run => { run.half = 'afternoon'; }).value, { attended: false, notebook: 'b' })).rejects.toThrow('要的是上午那次运行');
    await expect(runAnniversaryTrial(SET, driver(run => { run.attended = true; }).value, { attended: false, notebook: 'b' })).rejects.toThrow('有没有人在旁边');
  });
  it('一次运行出错就照原样抛出，不跑下午', async () => {
    const { value, inputs } = driver();
    const failing: AnniversaryTrialDriver = { ...value, async runHalf(input) { await value.runHalf(input); throw new Error('线断了'); } };
    await expect(runAnniversaryTrial(SET, failing, { attended: false, notebook: 'b' })).rejects.toThrow('线断了');
    expect(inputs).toHaveLength(1);
  });
});
