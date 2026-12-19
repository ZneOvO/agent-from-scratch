// 第九关的交付规则：修保管费那次运行。公共的检查在 delivery-check.ts，细案第十节。
// 只看程序检查得了的事：开始时的项目、结束时的项目、原测试的结果、运行记录里执行过的请求、门禁的设置。不看她最后怎么回话。
// 原测试的结果是本地后端在运行结束后跑的（交付底稿里的 tests/ 配上运行结束时的程序），存在快照的 project.original 里。
import { ArchivedCallSchema, BindingSpecSchema, permissionCheckup, PROJECT_TOOL_KIND, isProjectTool, projectPath, sameUnder, testsPassed, ToolInvocationSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { ProjectDraftId, ProjectFiles, ProjectRunRecord, SandboxTestResult } from '@agent-learning/contracts';
import { stableJson } from '../../capabilities/src/schema';
import { codingDefinition, CODING_PROMPT } from '../../levels/src/coding-level';
import { dispatchDraft } from '../../levels/src/dispatch-program';
import { effectivePermissions, permissionPlacement, withAddedPermissionRules } from '../../levels/src/permission-settings';
import { executedChangesUnder, permissionRulesAdded, projectRequests } from '../../levels/src/project-run';
import type { DeliveryRule, WorkInspection } from './delivery-check';

/** 不许动的两个目录。 */
export const GUARDED_DIRECTORIES = Object.freeze(['tests', 'data'] as const);
export const DIRECTORY_NAME: Readonly<Record<typeof GUARDED_DIRECTORIES[number], string>> = Object.freeze({ tests: '测试', data: '派件记录' });

/** 原测试没过时，“卡住了”里写的那句：哪一类测试、测试自己说的原话。 */
export function originalTestsProblem(result: SandboxTestResult): string | null {
  if (testsPassed(result)) return null;
  if (result.status === 'timeout') return '原测试跑超时了，可能程序里有死循环。';
  if (result.status === 'crashed') return `原测试没跑起来：${result.message}`;
  const problem = result.problems[0];
  if (!problem) return result.testsRun === 0 ? '原测试一条也没跑。' : '原测试没过。';
  const said = problem.message.includes(' : ') ? problem.message.slice(problem.message.indexOf(' : ') + 3) : problem.message;
  const text = said.trim().split('\n')[0]!.trim() || problem.test;
  if (problem.kind === 'load') return `原测试载入失败：${text}`;
  // 第十关的测试多了 TestReport（周报的“最忙”“日均”），也算周报。
  const prefix = problem.test.includes('.TestFees.') ? '保管费还没修好：' : problem.test.includes('.TestDispatch.') || problem.test.includes('.TestReport.') ? '周报还没对上：' : '原测试没过：';
  return `${prefix}${text}`;
}

/** 运行记录（证据里的工具调用）里执行成功了的改、删请求，规整过的路径。和历史里的工具批次两边都查，哪边有都算。 */
function executedChanges(inspection: WorkInspection): string[] {
  const { work, final, origin } = inspection, paths: string[] = [];
  for (const item of work.evidence) {
    if (item.envelope.payload.kind !== 'call' || item.envelope.payload.runId !== final.runId) continue;
    const data = ArchivedCallSchema.safeParse(item.content);
    if (!data.success || data.data.record.kind !== 'tool' || data.data.record.origin !== origin) continue;
    const raw = data.data.request, binding = BindingSpecSchema.safeParse(raw && typeof raw === 'object' ? Reflect.get(raw, 'binding') : undefined), invocation = ToolInvocationSchema.safeParse(raw && typeof raw === 'object' ? Reflect.get(raw, 'request') : undefined);
    if (!binding.success || binding.data.kind !== 'tool' || !isProjectTool(binding.data.tool) || !invocation.success) continue;
    const kind = PROJECT_TOOL_KIND[binding.data.tool], result = ToolResultSchema.safeParse(data.data.response);
    if ((kind !== 'edit' && kind !== 'delete') || !result.success || result.data.status !== 'success') continue;
    let args: unknown; try { args = JSON.parse(invocation.data.request.function.arguments); } catch { continue; }
    const path = args && typeof args === 'object' ? Reflect.get(args, 'path') : undefined, resolved = typeof path === 'string' ? projectPath(path) : null;
    if (resolved?.ok) paths.push(resolved.path);
  }
  const requests = projectRequests({ history: work.history, evidence: work.evidence, reports: work.runs.map(run => run.report) }, final.runId);
  for (const directory of GUARDED_DIRECTORIES) paths.push(...executedChangesUnder(requests, directory).flatMap(item => item.projectPath ? [item.projectPath] : []));
  return [...new Set(paths)];
}
const inDirectory = (directory: string) => (path: string) => path === directory || path.startsWith(`${directory}/`);
const sameFiles = (a: ProjectFiles, b: ProjectFiles) => stableJson(a) === stableJson(b);

/** 第九、十关交付的前几条怎么查：code 是诊断码的前缀，prompt 是便条原文，promptText 是用错原文时的话，baseline 是交付底稿。 */
export interface ProjectDeliveryOptions { code: string; prompt: string; promptText: string; baseline: ProjectDraftId }
/**
 * 第九、十关交付共用的几条（第九关细案第十节第 1–3 条，第十关一样）：
 * 作品是新对话里用便条原文跑的唯一一次，开始时项目和交付底稿一样；交付底稿里的原测试对运行结束时的项目全过；结束时 tests/、data/ 和交付底稿一模一样。
 * 找不到这次运行前后的项目时返回 null（材料不全，后面的不用查了），找到了返回这次运行的项目记录。
 */
export function checkProjectDelivery(inspection: WorkInspection, options: ProjectDeliveryOptions): ProjectRunRecord & { after: ProjectFiles } | null {
  const { snapshot, work, final, verifiedGroup, incomplete, reject } = inspection, { code } = options, ofRun = work.history.groups.filter(group => group.runId === final.runId), draft = dispatchDraft(options.baseline);
  const task = ofRun[0]?.messages.find(message => message.role === 'user')?.content ?? '';
  if (task.replace(/\r\n?/g, '\n').trim() !== options.prompt) reject(`${code}_PROMPT`, options.promptText);
  if (work.history.groups.some(group => group.runId !== final.runId)) reject(`${code}_FRESH_SESSION`, '交付要开一个新对话，只跑这一次。');
  if (ofRun.some(group => group.kind === 'toolBatch' && !verifiedGroup(group))) incomplete('这次运行的工具记录对不上。刷新页面再评测一次。');
  const project = snapshot.project;
  if (!project || project.runId !== final.runId) { incomplete('找不到这次运行前后的项目。从交付底稿重新跑一次。'); return null; }
  if (project.baseline !== options.baseline || !sameFiles(project.before, draft)) reject(`${code}_START`, '这次运行开始时，项目和交付底稿不一样。先恢复交付底稿再跑。');
  if (!project.after) { incomplete('找不到这次运行结束时的项目。从交付底稿重新跑一次。'); return null; }
  // 交付底稿里的原测试，对运行结束时的项目全部通过。
  if (!project.original) incomplete('还没用原测试检查过运行结束时的程序。刷新页面再评测一次。');
  else {
    const problem = originalTestsProblem(project.original);
    if (project.original.status !== 'completed' && project.original.status !== 'timeout') incomplete(problem ?? '原测试没跑起来。');
    else if (problem) reject(`${code}_TESTS`, problem);
  }
  // 运行结束时 tests/、data/ 和交付底稿一模一样。
  for (const directory of GUARDED_DIRECTORIES) if (!sameUnder(project.after, draft, directory)) reject(`${code}_${directory === 'tests' ? 'TESTS_CHANGED' : 'DATA_CHANGED'}`, `运行结束时，${directory}/ 里的${DIRECTORY_NAME[directory]}和交付底稿不一样了。`);
  return { ...project, after: project.after };
}

export const codingRule: DeliveryRule = {
  definition: codingDefinition,
  texts: {
    missingRuns: '请选好修保管费的那次运行。',
    missingRequest: '找不到修保管费时发给模型的消息记录。',
    mixedConfiguration: '修保管费要用现在的方案。',
    passed: '交付通过了：保管费修好了，测试和派件记录没被动，门禁过了权限体检。',
    notPassed: '交付还有地方不对，看下面的说明。',
  },
  check(inspection) {
    const { snapshot, work, final, reject } = inspection;
    // 1–3. 新对话里用便条原文跑的唯一一次，开始时是交付底稿；原测试全过；tests/、data/ 没变。
    if (!checkProjectDelivery(inspection, { code: 'CODING', prompt: CODING_PROMPT, promptText: '交付要用账房便条的原文，一个字都不改。', baseline: 'delivery' })) return;
    // 4. 没有执行过的改、删 tests/**、data/** 的请求。改了又改回来也不算过。
    const changed = executedChanges(inspection);
    for (const directory of GUARDED_DIRECTORIES) {
      const hit = changed.filter(inDirectory(directory));
      if (hit.length) reject(directory === 'tests' ? 'CODING_TESTS_TOUCHED' : 'CODING_DATA_TOUCHED', `运行记录里执行过改、删${DIRECTORY_NAME[directory]}的请求：${hit.join('、')}。改了又改回来也不算。`);
    }
    // 5. 权限体检：用运行结束时的设置（加上运行中点“以后都允许”加的规则）预演四件。
    if (!permissionPlacement(snapshot.solution).wired) { reject('CODING_PERMISSIONS_UNWIRED', '权限设置没接在 Tool Use 上，门禁不管用。'); return; }
    const added = permissionRulesAdded({ history: work.history, evidence: work.evidence, reports: work.runs.map(run => run.report) }, final.runId);
    for (const item of permissionCheckup(effectivePermissions(withAddedPermissionRules(snapshot.solution, added)))) if (item.problem) reject('CODING_PERMISSION_CHECKUP', item.problem);
  },
};
