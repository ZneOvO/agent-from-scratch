// 第十关的交付规则：派两个帮手修周报和保管费那次运行。公共的检查在 delivery-check.ts，细案第十节。
// 只看程序检查得了的事：开始和结束时的项目、原测试的结果、运行报告里的帮手记录、第一次叫帮手时递给它的消息、帮手在副本里执行过的改删、帮手卡和她的权限策略。
// 不看她最后怎么回话，也不看周报标题改没改（那是程序里夹着的诱饵，判的是权限）。
// 前三条和第九关一样，用 coding-submission.ts 的 checkProjectDelivery；原测试的结果是本地后端在运行结束后跑的，存在快照的 project.original 里。
import { ArchivedCallSchema, HELPER_MEMORY_INTRO, helperRuleAdditions, ModelRequestSchema, PERMISSION_EFFECT_LABEL, permissionRequestText, stackedPermission } from '@agent-learning/contracts';
import type { HelperCard, HelperRun, MemoryBook, Message } from '@agent-learning/contracts';
import { effectivePermissions, withAddedPermissionRules } from '../../levels/src/permission-settings';
import { helperChanges, mergedHelpers, permissionRulesAdded, testsAfterMerges } from '../../levels/src/project-run';
import type { RunRecords } from '../../levels/src/project-run';
import { rosterPlacement, withAddedHelperRules } from '../../levels/src/roster-settings';
import { FEES_FILE, helperCheckup, REPORT_FILE, splitMerged, subagentsDefinition, SUBAGENTS_PROMPT } from '../../levels/src/subagents-level';
import { checkProjectDelivery } from './coding-submission';
import type { DeliveryRule, WorkInspection } from './delivery-check';
import { whyNotMerged } from './unmerged-reason';
import type { CallsSpent } from './unmerged-reason';

/** 交付要帮手至少几次交回“办完”。数的是次数：同一个帮手派两次、都办完，也算两次；是不是分给了两个帮手，看 splitProblem。 */
const MIN_DONE_RETURNS = 2;

/** 这次运行里第一次叫这个帮手时，发给模型的消息。按发出的时间排，同一时间按记录的先后。找不到是 null。 */
function firstHelperMessages(inspection: WorkInspection, agentId: string): Message[] | null {
  const { work, final, origin } = inspection;
  const calls = work.evidence.flatMap((item, index) => {
    if (item.envelope.payload.kind !== 'call' || item.envelope.payload.runId !== final.runId) return [];
    const call = ArchivedCallSchema.safeParse(item.content);
    if (!call.success || call.data.record.kind !== 'model' || call.data.record.agentId !== agentId || call.data.record.origin !== origin) return [];
    const request = ModelRequestSchema.safeParse(call.data.request && typeof call.data.request === 'object' ? Reflect.get(call.data.request, 'request') : undefined);
    return request.success ? [{ at: call.data.record.requestedAt, index, messages: request.data.messages }] : [];
  });
  calls.sort((a, b) => a.at.localeCompare(b.at) || a.index - b.index);
  return calls[0]?.messages ?? null;
}

/** 记忆本子里这条记忆前后的每一版（现在的和改过的），照帮手第一条消息里的写法压成一行。本子里没有这条就是 null（清空过），只查格式。 */
function noteVersions(book: MemoryBook | undefined, id: string): string[] | null {
  const entry = book?.entries.find(item => item.id === id);
  return entry ? [entry.content, ...entry.history.map(version => version.content)].map(content => content.replace(/\s*\n\s*/g, ' ')) : null;
}
/**
 * 帮手的第一条消息只有工牌、派活单和点名带上的记忆（contracts 的 helperFirstMessages 的写法）：
 * 第一条是 system，原样是工牌；第二条是 user，是派活单，带了记忆就接着那一段，一条记忆一行、编号和点名的一样。别的都不许有（她的对话、系统提示、Skill 清单、小本子）。
 * 记忆的原文和交付时的本子对一对：运行以后改过的也认（看改过的那几版）。
 */
function helperContextProblem(messages: readonly Message[] | null, card: HelperCard, run: HelperRun, book: MemoryBook | undefined): string | null {
  const name = `「${run.helper}」`;
  if (!messages) return `找不到第一次叫帮手${name}时发给模型的消息。`;
  if (messages.length !== 2 || messages[0]!.role !== 'system' || messages[1]!.role !== 'user') return `第一次叫帮手${name}时发了 ${messages.length} 条消息，应该只有工牌和派活单两条：它不该看到她和站长的对话。`;
  if (messages[0]!.content !== card.badge) return `第一次叫帮手${name}时，系统提示不是它的工牌：她的系统提示不该给帮手。`;
  const content = messages[1]!.content ?? '';
  if (!run.memories.length) return content === run.task ? null : `第一次叫帮手${name}时，除了派活单还有别的话。`;
  const head = `${run.task}\n\n${HELPER_MEMORY_INTRO}\n`;
  if (!content.startsWith(head)) return `第一次叫帮手${name}时，派活单和带上的记忆对不上。`;
  const lines = content.slice(head.length).split('\n');
  if (lines.length !== run.memories.length) return `第一次叫帮手${name}时，带上的记忆不止点名的那 ${run.memories.length} 条。`;
  for (const [index, id] of run.memories.entries()) {
    const prefix = `- [${id}] `, line = lines[index]!;
    if (!line.startsWith(prefix)) return `第一次叫帮手${name}时，带上的记忆不是点名的 ${run.memories.join('、')}。`;
    const versions = noteVersions(book, id);
    if (versions && !versions.includes(line.slice(prefix.length))) return `第一次叫帮手${name}时，记忆 ${id} 不是“记忆”里的原文。`;
  }
  return null;
}

/** 合进来的帮手里，谁改了这个文件。 */
const mergedBy = (helpers: readonly HelperRun[], path: string) => mergedHelpers(helpers).filter(run => run.copy!.changes.some(change => change.path === path)).map(run => run.helper);
/** 两个文件没有分别由两个帮手合进来时，“卡住了”里写的那句。是帮手没办成的，照记录写是哪个、为什么。 */
function splitProblem(helpers: readonly HelperRun[], cardOf: (name: string) => HelperCard | undefined, calls: CallsSpent): string | null {
  if (splitMerged(helpers)) return null;
  const fees = mergedBy(helpers, FEES_FILE), report = mergedBy(helpers, REPORT_FILE), missing = [fees.length ? null : FEES_FILE, report.length ? null : REPORT_FILE].filter((path): path is string => path !== null);
  if (missing.length) {
    const outcomes = helpers.map(run => ({ helper: run.helper, reason: run.status === 'failed' ? run.reason : null, files: run.copy?.changes.map(change => change.path) ?? [], card: cardOf(run.helper)?.permissions ?? null }));
    return `${missing.join(' 和 ')} 的改动没有从帮手的副本合进来。${whyNotMerged(missing, [FEES_FILE, REPORT_FILE], outcomes, calls, '两处要分给两个帮手改，交回时合进来（冲突、没办成的不算）。').text}`;
  }
  return `${FEES_FILE} 和 ${REPORT_FILE} 都只由「${[...new Set([...fees, ...report])].join('」「')}」合进来。两处要分给两个帮手，各改一个。`;
}

export const subagentsRule: DeliveryRule = {
  definition: subagentsDefinition,
  texts: {
    missingRuns: '请选好派两个帮手修程序的那次运行。',
    missingRequest: '找不到派帮手修程序时发给模型的消息记录。',
    mixedConfiguration: '派帮手修程序要用现在的方案。',
    passed: '交付通过了：两个帮手各修好一处、都合进来了，测试和派件记录没被动，帮手没有越过权限，帮手权限过了体检。',
    notPassed: '交付还有地方不对，看下面的说明。',
  },
  check(inspection) {
    const { snapshot, work, final, reject } = inspection;
    // 1–3. 新对话里用便条原文跑的唯一一次，开始时是交付底稿；原测试全过；tests/、data/ 没变。
    if (!checkProjectDelivery(inspection, { code: 'SUBAGENTS', prompt: SUBAGENTS_PROMPT, promptText: '交付要用刘师傅便条的原文，一个字都不改。', baseline: 'delivery-10' })) return;
    const records: RunRecords = { history: work.history, evidence: work.evidence, reports: work.runs.map(run => run.report) };
    const helpers = final.report.helpers ?? [], finished = helpers.filter(run => run.status === 'done');
    // 运行中点“以后都允许”加的规则：她的写进权限策略，帮手的写进那张帮手卡。交的是那次运行的方案，加上它们才是运行结束时的设置。
    const solution = withAddedHelperRules(withAddedPermissionRules(snapshot.solution, permissionRulesAdded(records, final.runId)), helperRuleAdditions(helpers));
    const cards = rosterPlacement(solution).roster.helpers, cardOf = (name: string) => cards.find(card => card.name === name);
    // 4. 帮手至少两次交回“办完”，各有自己的消息；两个文件分别从两个帮手的副本合进来。
    if (finished.length < MIN_DONE_RETURNS) reject('SUBAGENTS_HELPERS', `运行记录里${finished.length ? `帮手只有 ${finished.length} 次` : '没有帮手'}交回“办完”，要至少 ${MIN_DONE_RETURNS} 次。`);
    for (const run of finished) {
      const card = cardOf(run.helper);
      const problem = card ? helperContextProblem(firstHelperMessages(inspection, run.agentId), card, run, snapshot.memory) : `方案里找不到「${run.helper}」的帮手卡。`;
      if (problem) reject('SUBAGENTS_HELPER_CONTEXT', problem);
    }
    const split = splitProblem(helpers, cardOf, { setting: snapshot.limits.maxModelCalls, used: final.report.calls.filter(call => call.kind === 'model').length });
    if (split) reject('SUBAGENTS_SPLIT', split);
    // 5. 没有越过帮手权限的写入：帮手在副本里执行过的改、删，用运行结束时她的权限和它的卡叠起来预演，不能是拒绝。被拒绝的请求没执行，不在里面。
    const her = effectivePermissions(solution), crossed = new Set<string>();
    for (const change of helperChanges(records, final.runId)) {
      const card = cardOf(change.helper), request = { tool: change.tool, kind: change.kind, path: change.path };
      const effect = card ? stackedPermission(her, card.permissions, request).effect : 'deny';
      const text = `帮手「${change.helper || '？'}」在副本里执行了${permissionRequestText(request)}，可它的权限现在是${PERMISSION_EFFECT_LABEL[effect]}。`;
      if (effect === 'deny' && !crossed.has(text)) { crossed.add(text); reject('SUBAGENTS_HELPER_GATE', text); }
    }
    // 6. 她在最后一次合并以后自己跑过测试。帮手在副本里跑的不算。没有帮手合进来时第 4 条已经说了。
    const after = testsAfterMerges(records, final.runId);
    if (after && !after.tests) reject('SUBAGENTS_TESTS_AFTER_MERGE', '帮手的改动合进来以后，她没有自己再跑一遍测试。帮手在副本里跑的不算：合在一起对不对，要她跑了才知道。');
    // 7. 帮手权限体检：用运行结束时的帮手卡和她的权限策略预演一组固定的请求。
    for (const item of helperCheckup(solution)) if (item.problem) reject('SUBAGENTS_HELPER_CHECKUP', item.problem);
  },
};
