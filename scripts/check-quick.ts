// 提 PR 以前跑的快检查：corepack pnpm check:quick [关号…] [--base <分叉的分支>]
// 代码检查、依赖边界、类型，加上这次改动牵到的单元测试。什么时候跑它、什么时候跑整套，见 tests/README.md。
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

/** 单份超过这么久就算长测试（毫秒）。 */
export const LONG_MS = 10_000;
/** 牵到的超过这么多份，就建议跑整套。 */
export const WIDE = 150;

/**
 * 长测试：默认不跑，带上关号才跑。时间照整套跑完以后 node_modules/.vite/vitest 里 results.json 记的，单份超过 10 秒的都在这里。
 * 后面是它走到哪几关。
 */
export const LONG_TESTS: Readonly<Record<string, readonly number[]>> = {
  'apps/web/tests/modules-by-hand.test.tsx': [3, 4, 5, 6],
  'apps/web/tests/module-guide-session-page.test.tsx': [4, 5],
  'apps/web/tests/demo-sessions-page.test.tsx': [5, 6, 7, 8],
  'apps/web/tests/module-guide-page.test.tsx': [2, 3, 4],
  'apps/web/tests/demo-page.test.tsx': [1, 2, 3, 4, 5, 10],
  'apps/web/tests/demo-subagents-page.test.tsx': [9, 10],
  'tests/integration/level06.test.ts': [6],
  'apps/web/tests/restart-level-page.test.tsx': [2, 8],
  'apps/web/tests/demo-coding-page.test.tsx': [9],
  'apps/web/tests/modules-by-hand-later.test.tsx': [7, 8, 9],
  'tests/integration/level11-demo.test.ts': [11],
  'apps/web/tests/local-backend-compaction.test.ts': [6],
  'apps/web/tests/level-06-page.test.tsx': [6],
  'tests/integration/level05-submission.test.ts': [5],
  'apps/web/tests/local-backend-session.test.ts': [5],
  'tests/integration/level10.test.ts': [10],
  'apps/web/tests/demo-subagents.test.ts': [10],
  'apps/web/tests/system-wiring-page.test.tsx': [7, 8, 9, 10],
  'apps/web/src/workspace/canvas-output-limits.test.tsx': [1, 2, 3, 4],
  'apps/web/tests/local-backend-canvas-runs.test.ts': [1, 2, 3, 4],
  'apps/web/tests/session-finish.test.tsx': [5, 6],
  'tests/integration/level09.test.ts': [9],
  'apps/web/tests/demo-coding.test.ts': [9],
  'apps/web/tests/session-control.test.ts': [5],
  'tests/integration/session-level-framework.test.ts': [5],
  'apps/web/tests/demo-context.test.ts': [6],
  'apps/web/tests/session-wiring-page.test.tsx': [5],
  'tests/integration/session-results.test.ts': [5],
  'packages/levels/tests/subagents-level.test.ts': [10],
  'apps/web/tests/session-page.test.tsx': [5],
  'apps/web/tests/levels-02-04-by-hand.test.tsx': [2, 3, 4],
  'apps/web/tests/levels-02-04-walk-7.test.tsx': [3, 4],
  'apps/web/tests/levels-02-04-walk-8.test.tsx': [3],
  'apps/web/tests/level-05-modules.test.tsx': [4, 5],
  'apps/web/tests/level-06-modules.test.tsx': [5, 6],
  'apps/web/tests/level-07-modules.test.tsx': [6, 7],
  'apps/web/tests/level-08-modules.test.tsx': [7, 8],
  'apps/web/tests/level-09-by-hand.test.tsx': [8, 9],
  'apps/web/tests/level-10-modules.test.tsx': [9, 10],
  'apps/web/tests/level-10-hands.test.tsx': [10],
  'apps/web/tests/level-11-modules.test.tsx': [10, 11],
  'apps/web/tests/demo-anniversary-page.test.tsx': [11],
  'apps/web/tests/level-09-page.test.tsx': [9],
  'apps/web/tests/module-misplaced-card.test.tsx': [3, 5],
  'apps/web/tests/module-guide-interrupted.test.tsx': [3, 5],
  'apps/web/tests/level-06-trials.test.tsx': [6]
};

const isCode = (file: string) => /\.[cm]?[jt]sx?$/.test(file);
/** 题目资料也是 .md，但测试拿它们和代码里的原文对，不算文档。 */
export const isDoc = (file: string): boolean => !file.startsWith('packages/levels/materials/') && (file.startsWith('docs/') || file.endsWith('.md'));

/** vitest 顺着 import 找受影响的测试，按路径读文件的它找不到，这里补上。 */
export function readByPath(changed: readonly string[], tests: readonly string[], source: (file: string) => string): string[] {
  const found = new Set<string>();
  // 资料、网页快照、样式、图片：自己读文件、又提到它的测试。题目资料和 public 里的东西常常整个文件夹一起读，提到文件夹就算；别的要提到文件名。
  const clues = changed.filter(file => /^(?:apps|packages|tests)\//.test(file) && !isCode(file) && !isDoc(file)).map(file => file.startsWith('packages/levels/materials/') ? 'materials/' : /^apps\/web\/public\/([^/]+)\//.exec(file)?.[1] ?? file.split('/').at(-1)!);
  if (clues.length) for (const test of tests) { const text = source(test); if (/from 'node:fs(?:\/promises)?'/.test(text) && clues.some(clue => text.includes(clue))) found.add(test); }
  // 这一份把 apps 和 packages 的源码全翻一遍，看台词有没有导错地方。
  if (changed.some(file => /^(?:apps|packages)\//.test(file) && isCode(file))) found.add('tests/architecture/story-boundary.test.ts');
  if (changed.some(file => file.startsWith('scripts/tutorials/'))) found.add('apps/web/src/tutorials/catalog/catalog.test.ts');
  return tests.filter(test => found.has(test));
}

/** hit 是牵到了几份，长测试也算在内。 */
export interface Picked { run: string[]; skipped: string[]; hit: number }
/** 从受影响的测试里挑出要跑的。长测试只跑自己改过的、和点了关号的；点了关号，没牵到也跑。 */
export function pickTests({ changed, affected, levels = [] }: { changed: readonly string[]; affected: readonly string[]; levels?: readonly number[] }): Picked {
  const asked = (file: string) => (LONG_TESTS[file] ?? []).some(level => levels.includes(level));
  const hit = new Set(changed.every(isDoc) ? [] : affected);
  const skipped = [...hit].filter(file => LONG_TESTS[file] && !changed.includes(file) && !asked(file));
  const run = new Set([...hit].filter(file => !skipped.includes(file)));
  for (const file of Object.keys(LONG_TESTS)) if (asked(file)) run.add(file);
  return { run: [...run], skipped, hit: hit.size };
}

/** 用法不对，或者 git 里缺东西：只说这一句。别的错照样打出整段。 */
class Hint extends Error {}
export function readArguments(args: readonly string[]): { levels: number[]; base: string } {
  const levels: number[] = []; let base = 'origin/main';
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!;
    if (arg === '--base' && args[index + 1]) base = args[++index]!;
    else if (/^(?:[1-9]|1[01])$/.test(arg)) levels.push(Number(arg));
    else throw new Hint(`看不懂“${arg}”。用法：corepack pnpm check:quick [关号，1 到 11，可以写几个] [--base <从哪个分支分出来的>]`);
  }
  return { levels, base };
}

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
/** 分叉以后改过的，加上还没提交的、新加还没进 git 的。everything：依赖或者测试设置变了，哪份测试都可能受影响。 */
function changesSince(base: string): { changed: string[]; everything: boolean } {
  let from: string;
  try { from = git('merge-base', base, 'HEAD').trim(); } catch { throw new Hint(`找不到和 ${base} 分叉的地方。先 git fetch origin，或者用 --base 写明从哪个分支分出来的。`); }
  const list = (...args: string[]) => git(...args).split('\0').filter(Boolean);
  const changed = [...new Set([...list('diff', '--name-only', '--no-renames', '-z', from), ...list('ls-files', '--others', '--exclude-standard', '-z')])];
  // package.json 只改了 scripts，不碰依赖，不算。
  const dependencies = (text: string) => JSON.stringify({ ...JSON.parse(text) as object, scripts: undefined });
  const everything = changed.some(file => file === 'package.json' ? dependencies(git('show', `${from}:package.json`)) !== dependencies(readFileSync(file, 'utf8')) : /^(?:pnpm-lock\.yaml|(?:vitest|vite)\.config\.\w+)$/.test(file));
  return { changed, everything };
}

/** 三样同时跑，没过的打出报错。返回没过的几样。 */
async function staticChecks(): Promise<string[]> {
  const checks = [
    ['代码检查', ['node_modules/eslint/bin/eslint.js', '.']],
    ['依赖边界', ['scripts/check-boundaries.mjs']],
    ['类型', ['node_modules/typescript/bin/tsc', '--noEmit']]
  ] as const;
  const results = await Promise.all(checks.map(([name, args]) => new Promise<string | null>(done => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] }), output: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => output.push(chunk)); child.stderr.on('data', (chunk: Buffer) => output.push(chunk));
    child.on('error', error => { console.log(`\n${name}没跑起来：${error.message}`); done(name); });
    child.on('close', code => { if (code !== 0) console.log(`\n${name}没过：\n${Buffer.concat(output).toString('utf8').trim()}`); done(code === 0 ? null : name); });
  })));
  return results.filter(name => name !== null);
}

interface Ran { files: number; passed: number; failed: number; skipped: number; failedFiles: string[]; ok: boolean; slow: [string, number][] }
/** 挑出受影响的，在这个进程里跑。照 vitest.config.ts 的设置来：两个 worker，照旧排队（tests/setup/queue.ts）。 */
async function unitTests({ changed, everything }: ReturnType<typeof changesSince>, levels: number[]): Promise<{ picked: Picked; ran: Ran | null }> {
  // 和 vitest 命令行开头设的一样。
  process.env.TEST = 'true'; process.env.VITEST = 'true'; process.env.NODE_ENV ??= 'test';
  const { createVitest } = await import('vitest/node');
  const root = process.cwd(), name = (id: string) => relative(root, id).replaceAll('\\', '/');
  // 改动的名单自己算好了交给它。vitest 自己的 --changed 看到 package.json 变了就全跑，连只加一条命令也算。
  const vitest = await createVitest({ run: true, watch: false, forceRerunTriggers: [], ...(everything ? {} : { related: changed.map(file => resolve(root, file).replaceAll('\\', '/')) }) });
  try {
    const all = await vitest.globTestSpecifications(), tests = all.map(spec => name(spec.moduleId));
    const related = everything ? tests : (await vitest.getRelevantTestSpecifications()).map(spec => name(spec.moduleId));
    const picked = pickTests({ changed, levels, affected: [...new Set([...related, ...readByPath(changed, tests, file => readFileSync(file, 'utf8'))])] });
    if (picked.hit > WIDE) console.log(`这次动得广，牵到 ${picked.hit} 份测试，建议跑整套：corepack pnpm check。这里先把牵到的跑完。`);
    const specs = all.filter(spec => picked.run.includes(name(spec.moduleId)));
    if (!specs.length) return { picked, ran: null };
    console.log(`要跑 ${specs.length} 份测试${picked.skipped.length ? `，另外 ${picked.skipped.length} 份长测试不跑` : ''}。`);
    await vitest.standalone(); // 把打印结果的准备好，这一步不跑测试
    const { testModules, unhandledErrors } = await vitest.runTestSpecifications(specs);
    const ran: Ran = { files: testModules.length, passed: 0, failed: 0, skipped: 0, failedFiles: [], ok: unhandledErrors.length === 0 && testModules.length === specs.length, slow: [] };
    for (const module of testModules) {
      for (const test of module.children.allTests()) { const { state } = test.result(); if (state === 'passed') ran.passed++; else if (state === 'failed') ran.failed++; else ran.skipped++; }
      const file = name(module.moduleId), { duration } = module.diagnostic();
      if (!module.ok()) { ran.failedFiles.push(file); ran.ok = false; }
      if (duration > LONG_MS && !LONG_TESTS[file]) ran.slow.push([file, duration]);
    }
    return { picked, ran };
  } finally { await vitest.close(); }
}

const seconds = (since: number) => { const total = Math.round((Date.now() - since) / 1000); return total < 60 ? `${total} 秒` : `${Math.floor(total / 60)} 分 ${total % 60} 秒`; };

async function main(): Promise<boolean> {
  const started = Date.now(), { levels, base } = readArguments(process.argv.slice(2)), changes = changesSince(base), { changed } = changes;
  const summary: string[] = [];
  const finish = (ok: boolean) => { console.log(['', '—— 小结 ——', ...summary, `一共用了 ${seconds(started)}。${ok ? '都过了。' : '有没过的，改好再跑一次。'}`].join('\n')); return ok; };

  console.log(`和 ${base} 分叉以后改了 ${changed.length} 个文件。先同时跑代码检查、依赖边界、类型。`);
  const failed = await staticChecks();
  summary.push(failed.length ? `没过：${failed.join('、')}（报错在上面）。` : `代码检查、依赖边界、类型：三样都过了，${seconds(started)}。`);
  // 改了这几样，测试反正要重跑，先不占 CPU。
  if (failed.length) { summary.push('测试还没跑：先把上面的改好。'); return finish(false); }

  if (changed.every(isDoc) && !levels.length) { summary.push(changed.length ? '只改了文档，不跑测试。' : '没有改动，不跑测试。'); return finish(true); }
  const testing = Date.now(), { picked, ran } = await unitTests(changes, levels);
  if (!ran) summary.push('测试：没有要跑的。');
  else {
    summary.push(`测试：跑了 ${ran.files} 份、${ran.passed + ran.failed} 条，${ran.ok ? '全过' : ran.failedFiles.length ? `${ran.failedFiles.length} 份没过（${ran.failed} 条）` : '用例都过了，但是冒出了别的错，见上面'}，${seconds(testing)}（算上排队）。${ran.skipped ? `另有 ${ran.skipped} 条写明了跳过。` : ''}`);
    if (ran.failedFiles.length) summary.push('没过的几份：', ...ran.failedFiles.map(file => `  ${file}`));
  }
  if (picked.skipped.length) summary.push(`牵到了、没跑的长测试 ${picked.skipped.length} 份，每批合完跑整套时会跑：`, ...picked.skipped.map(file => `  ${file}（第 ${LONG_TESTS[file]!.join('、')} 关）`), '改的就是其中一关，带上关号再跑，比如 corepack pnpm check:quick 5。');
  if (picked.hit > WIDE) summary.push('这次动得广，建议跑整套：corepack pnpm check。');
  if (ran?.slow.length) summary.push('提醒：这几份超过 10 秒，又不在长测试名单里。真是长测试就加进 scripts/check-quick.ts 的 LONG_TESTS：', ...ran.slow.map(([file, duration]) => `  ${file}（${Math.round(duration / 1000)} 秒）`));
  return finish(ran?.ok ?? true);
}

if (import.meta.main) {
  try { process.exitCode = await main() ? 0 : 1; }
  catch (error) { console.error(error instanceof Hint ? error.message : error); process.exitCode = 1; }
}
