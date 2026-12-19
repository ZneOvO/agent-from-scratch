// 测试用：一个照参考做对的员工，五份题都能用。上午写好周年庆、记两行改动记录；下午派两个帮手各修一处，合并以后自己跑测试。
// change 可以在交回之前改这次运行的记录（弄个错、断个线）。测试结果照项目里测试文件的个数给全过。
import { changelogFile } from '@agent-learning/contracts';
import type { AnniversarySet, ProjectFiles, SandboxTestResult, TrialRun } from '@agent-learning/contracts';
import { anniversaryReference } from '../../levels/src/anniversary-sets';
import type { AnniversaryHalfInput, AnniversaryTrialDriver } from '../src';

const GATE = { mode: 'autoEdit' as const, rules: [] };
const passed = (testsRun: number): SandboxTestResult => ({ status: 'completed', output: '', outputTruncated: false, testsRun, skipped: 0, problems: [], exitCode: 0, durationMs: 20 });
/** 照这份题的写法，给每个文件加一行改动记录。 */
export function logged(set: AnniversarySet, files: ProjectFiles, ...paths: string[]): ProjectFiles {
  const named = changelogFile(set.changelog.example, set.changelog.pattern)!;
  return { ...files, 'CHANGELOG.md': `${files['CHANGELOG.md']}${paths.map(path => `${set.changelog.example.replace(named, path)}\n`).join('')}` };
}

export interface GoodDriver { value: AnniversaryTrialDriver; inputs: AnniversaryHalfInput[]; tested: ProjectFiles[] }
export function goodDriver(change: (run: TrialRun, input: AnniversaryHalfInput, call: number) => void = () => undefined, calls = { morning: 7, afternoon: 15 }): GoodDriver {
  const inputs: AnniversaryHalfInput[] = [], tested: ProjectFiles[] = [];
  const value: AnniversaryTrialDriver = {
    async runHalf(input) {
      inputs.push(structuredClone(input));
      const { set } = input, reference = anniversaryReference(set.id);
      const main = (seq: number, tool: 'edit_file' | 'run_tests', path: string | null) => ({ seq, id: `c${seq}`, actor: { kind: 'main' as const }, tool, kind: tool === 'edit_file' ? 'edit' as const : 'test' as const, path, projectPath: path, outcome: 'executed' as const, asked: null });
      const helper = (seq: number, agentId: string, name: string, path: string) => ({ ...main(seq, 'edit_file', path), actor: { kind: 'helper' as const, agentId, helper: name } });
      const runId = `${set.id}-${input.half}-${inputs.length}`;
      const run: TrialRun = input.half === 'morning'
        ? { runId, half: 'morning', attended: input.attended, before: structuredClone(input.project), after: logged(set, { ...input.project, 'src/anniversary.py': reference.morningDone['src/anniversary.py']! }, 'src/anniversary.py'), requests: [main(0, 'edit_file', 'src/anniversary.py'), main(1, 'edit_file', 'CHANGELOG.md')], helpers: [], merges: [], gates: { her: GATE, helpers: {} }, modelCalls: calls.morning }
        : {
          runId, half: 'afternoon', attended: input.attended, before: structuredClone(input.project),
          after: logged(set, { ...input.project, 'src/fees.py': reference.bothFixed['src/fees.py']!, 'src/report.py': reference.bothFixed['src/report.py']! }, 'src/fees.py', 'src/report.py'),
          requests: [helper(0, 'h1', '修保管费的', 'src/fees.py'), helper(1, 'h2', '修小结的', 'src/report.py'), main(4, 'edit_file', 'CHANGELOG.md'), main(5, 'run_tests', null)],
          helpers: [{ agentId: 'h1', helper: '修保管费的', ownMessages: true }, { agentId: 'h2', helper: '修小结的', ownMessages: true }],
          merges: [{ seq: 2, agentId: 'h1', helper: '修保管费的', files: ['src/fees.py'], status: 'merged' }, { seq: 3, agentId: 'h2', helper: '修小结的', files: ['src/report.py'], status: 'merged' }],
          gates: { her: GATE, helpers: { 修保管费的: GATE, 修小结的: GATE } }, modelCalls: calls.afternoon,
        };
      change(run, input, inputs.length);
      return run;
    },
    async runTests(files) { tested.push(files); return passed(Object.keys(files).filter(path => path.startsWith('tests/')).length === 1 ? 4 : 18); },
  };
  return { value, inputs, tested };
}
