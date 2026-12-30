// 第一关的引导：步骤怎么算、缺了东西怎么插步、草稿怎么对齐、打不通怎么说、员工说哪句。都是纯函数。
import { expect, it } from 'vitest';
import type { CanvasGraph, Diagnostic, CanvasModule, JsonObject, Message } from '@agent-learning/contracts';
import { COMMON_MODEL_SERVICES, VERIFIED_MODEL_SERVICES } from '../../../../../packages/integrations/src/model-presets';
import { COMPOSE_LETTERS, CONNECT_LETTERS, TOOL_LETTERS, getCanvasTaskSet } from '../../../../../packages/levels/src/canvas-tasks';
import { COMPOSE_FORMAT } from '../../../../../packages/levels/src/compose-messages';
import { alignTaskPosition, guidedLevel, historyThrough, practiceHistory, savedAnswers, taskTarget, withAnswer } from './index';
import { GUIDE_START, STRIP_HINT, capable, guideProgress, guideView, onwardLabel, portLevel, stepWire, systemText, taskCount, taskName, taskPosition, withCapability, withGuide, writeText } from './guide';
import { BADGE_LINE } from './level-02';
import { isGivenBadge, withoutBadgeLine } from './handover';
import { CONTROLS_TAUGHT, portTaught } from '../../editor/sharedcanvas/visual-model';
import { PLAIN_BADGE, TOOL_CHAIN, formatCleared, withoutFormat } from './level-03';
import type { GuideProgress, GuideSituation } from './guide';
import { levelOneReaction } from './level-01-story';
import { API_DOCS, LOOKUP_GROUPS, groupLookup, keyHelp, lookupEntries } from './lookup';
import type { LookupGroup } from './lookup';
import { greetingTrouble, runTrouble } from './trouble';

const level = guidedLevel('connect-model')!, set = getCanvasTaskSet('connect-model')!;
const node = (kind: string) => ({ id: kind, kind, version: '2.0.0' as const, config: {} });
const wire = (from: string, to: string, port = 'text') => ({ id: `${from}-${to}`, kind: 'data' as const, from: { nodeId: from, port: 'text' }, to: { nodeId: to, port } });
const graph = (kinds: string[], edges: ReturnType<typeof wire>[] = []): CanvasGraph => ({ version: '2.0.0', nodes: kinds.map(node), edges, entryNodeId: null, bindings: [] });
const ALL = ['input.current', 'llm.call', 'output'], WIRES = [wire('input.current', 'llm.call'), wire('llm.call', 'output')];
const now = (change: Partial<GuideSituation> = {}): GuideSituation => ({ graph: graph([]), connected: false, hired: false, inspected: null, passed: false, finished: false, system: '', staff: '', history: 0, tried: [], tool: false, groups: [], ...change });
const at = (task: number, change: Partial<GuideProgress> = {}): GuideProgress => ({ ...GUIDE_START, task, ...change });
const current = (progress: GuideProgress, situation: GuideSituation) => { const view = guideView(level, progress, situation); return view.steps[view.at]?.step.id ?? 'done'; };

it('任务 1：放组件、打开设置、连接、选人，按现在的状态走；关掉设置会退回上一步', () => {
  const model = graph(['llm.call']);
  expect([now(), now({ graph: model }), now({ graph: model, inspected: 'llm.call' }), now({ graph: model }), now({ graph: model, connected: true }), now({ graph: model, connected: true, hired: true })].map(item => current(at(1), item)))
    .toEqual(['add-model', 'open-model', 'connect', 'open-model', 'hire', 'done']);
  // 先选好人再来接线也行：做到哪勾到哪。
  expect(guideView(level, at(1), now({ hired: true })).steps.map(item => item.done)).toEqual([false, false, false, true]);
});
it('任务 2：两个组件、两根线、运行；线接错了端口不算', () => {
  const on = { connected: true, hired: true }, steps = [now({ ...on, graph: graph(['llm.call', 'input.current']) }), now({ ...on, graph: graph(ALL) }), now({ ...on, graph: graph(ALL, [wire('input.current', 'llm.call', 'messages')]) }), now({ ...on, graph: graph(ALL, WIRES.slice(0, 1)) }), now({ ...on, graph: graph(ALL, WIRES) }), now({ ...on, graph: graph(ALL, WIRES), passed: true })];
  expect(steps.map(item => current(at(2), item))).toEqual(['add-ends', 'wire-in', 'wire-in', 'wire-out', 'run', 'done']);
  const view = guideView(level, at(2), steps[3]!);
  expect(view.steps[view.at]!.step.wire).toEqual({ from: { kind: 'llm.call', port: 'text' }, to: { kind: 'output', port: 'text' } });
  expect(view.figure.map(part => part.on)).toEqual([true, true, true, false, true]);
});
it('要删线的那几步说出是画布上的哪根线，二到四关都一样；线删掉就没有了', () => {
  const badge = guidedLevel('compose-messages')!, step = badge.tasks[1]!.steps.find(item => item.id === 'unwire-old')!;
  const kinds = ['input.current', 'messages.build', 'llm.call', 'output'], both = graph(kinds, [wire('input.current', 'messages.build', 'currentInput'), wire('input.current', 'llm.call')]);
  expect(stepWire(step, both)).toEqual({ from: { kind: 'input.current', port: 'text' }, to: { kind: 'llm.call', port: 'text' }, cut: true });
  expect(stepWire(step, graph(kinds, [wire('input.current', 'messages.build', 'currentInput')]))).toBeUndefined();
  // 要接的线不带 cut。
  expect(stepWire(badge.tasks[1]!.steps.find(item => item.id === 'wire-stack'), both)?.cut).toBeUndefined();
  const cutting = ['compose-messages', 'call-tools', 'build-loop'].flatMap(id => { const { tasks, repairs } = guidedLevel(id)!; return [...tasks.flatMap(task => task.steps), ...repairs].flatMap(item => item.help.does === 'unwire' ? [{ item, to: item.help.port }] : []); });
  expect(cutting.length).toBeGreaterThanOrEqual(6);
  for (const { item, to } of cutting) expect(stepWire(item, graph(['tools.execute', to.kind], [wire('tools.execute', to.kind, to.port)])), item.id).toEqual({ from: { kind: 'tools.execute', port: 'text' }, to, cut: true });
});
it('任务 3：运行就通关，看不看都能收信；图要等运行以后才出现', () => {
  const ready = now({ connected: true, hired: true, graph: graph(ALL, WIRES) });
  expect([ready, { ...ready, passed: true }, { ...ready, passed: true, seen: ['look'] }, { ...ready, passed: true, finished: true }].map(item => current(at(3), item))).toEqual(['run', 'look', 'finish', 'done']);
  expect(guideView(level, at(3), ready).figure).toEqual([]); expect(guideView(level, at(3), { ...ready, passed: true }).figure).toHaveLength(5);
});
it('自写的信从空历史开始，不改动课堂存下的问答。再次打开旧草稿也不夹带旧客人的话', () => {
  const levelId = 'compose-messages', task = guidedLevel(levelId)!.tasks.length, history: Message[] = [{ role: 'user', content: '给码头镇的奶奶寄信' }];
  const own = { history, caseId: null, teachingState: { guide: { task, finished: true } } };
  expect(practiceHistory(levelId, own)).toEqual([]);
  expect(history).toHaveLength(1);
  expect(practiceHistory(levelId, { ...own, teachingState: { guide: { task: 3, finished: false } } })).toEqual(history);
});
it('第二封信让学习者先猜再查，直接解释模型收到的消息，不引用员工台词；演示里说清能验证什么', () => {
  const second = level.tasks[2]!, look = second.steps.find(step => step.id === 'look')!;
  expect(second.teach).toContain('第一封信');
  expect(look.look!.lines.join('')).toContain('模型并不知道“还是我”指的是谁');
  expect(look.look!.lines.join('')).not.toMatch(/哪位|台词/);
  expect(look.look!.lines.join('')).toContain('到了驿站怎么寄');
  const badge = guidedLevel('compose-messages')!.tasks[1]!.steps.find(step => step.id === 'look')!;
  expect(badge.demoHint).toContain('预设');
  expect(badge.hint).not.toContain('预设');
});
it('做完的任务不退回：后来缺了东西就在最前面插一步，通关以后不再插', () => {
  const ready = { connected: true, hired: true, graph: graph(ALL, WIRES) };
  expect(current(at(2), now({ ...ready, connected: false }))).toBe('repair-connection');
  expect(current(at(3), now({ ...ready, graph: graph(['input.current']), connected: false }))).toBe('repair-model');
  expect(guideView(level, at(2), now({ ...ready, connected: false })).steps).toHaveLength(5);
  // 已经跑通的任务，断了线也还是做完了。
  expect(current(at(2), now({ connected: false, hired: true, graph: graph(['llm.call']), passed: true }))).toBe('done');
  // 任务 3 里缺了任务 2 搭的东西，也一步一步补；在任务 2 里那本来就是步骤，不重复插。
  expect([graph(['llm.call', 'output']), graph(ALL), graph(ALL, WIRES.slice(0, 1)), graph(ALL, WIRES)].map(value => current(at(3), now({ ...ready, graph: value })))).toEqual(['repair-ends', 'repair-wire-in', 'repair-wire-out', 'run']);
  expect(guideView(level, at(2), now({ ...ready, graph: graph(ALL) })).steps).toHaveLength(4);
  expect(current(at(1), now({ connected: false }))).toBe('add-model');
  expect(current(at(3, { finished: true }), now({ ...ready, connected: false, passed: true, finished: true }))).toBe('done');
});
it('每个任务写全了：来信、学到了什么、盖什么章；引导里不出现员工的名字', () => {
  expect(level.tasks.map(task => [task.title, task.stamp.join(''), task.letter?.text])).toEqual([['接通电话线', '线通了', undefined], ['回第一封信', '回信寄出', CONNECT_LETTERS.first.text], ['再来一封', '开业大吉', CONNECT_LETTERS.second.text]]);
  expect(set.cases.map(item => item.input.task.currentInput)).toEqual([CONNECT_LETTERS.second.text]); expect(set.teachingRounds).toBe(1);
  expect(level.tasks.map(task => task.opens.length)).toEqual([1, 3, 3]);
  expect(JSON.stringify(level)).not.toContain('{员工}');
});

const draft = (teachingState: JsonObject, rest = {}) => ({ caseId: null, round: 1, currentInput: CONNECT_LETTERS.first.text, history: [] as Message[], teachingState, ...rest });
it('打开旧草稿：停在已经没有的题上、写着旧题面，都换成第一封信，从任务 1 算起', () => {
  const old = draft({}, { caseId: 'connect-steps', currentInput: '今天驿站开业。请用两句话跟第一位客人打个招呼。' }), aligned = alignTaskPosition(old, 'connect-model', set);
  expect(aligned).toEqual(draft({ guide: { task: 1, finished: false } })); expect(alignTaskPosition(aligned, 'connect-model', set)).toBe(aligned);
});
it('最后一个任务对着通关的那道题，没做过前一个也能停在这（从演示带来的就是这样）；通关以后写自己的信不动', () => {
  const last = alignTaskPosition(draft({ guide: { task: 3, finished: false } }), 'connect-model', set);
  expect(last.caseId).toBe('connect-second-letter');
  expect(guideProgress(last.teachingState, 3).task).toBe(3); expect(alignTaskPosition(last, 'connect-model', set)).toBe(last);
  const own = draft({ guide: { task: 3, finished: true } }, { currentInput: '你是谁？' }); expect(alignTaskPosition(own, 'connect-model', set)).toBe(own);
});
it('没有任务引导的关只管一件事：题没有了就回到练习', () => {
  // 画布的四关都跟着任务走了；这里借第四关的题目表，假装它没有引导。
  const other = getCanvasTaskSet('build-loop')!, good = draft({}, { caseId: other.cases[0]!.caseId }); expect(alignTaskPosition(good, 'no-guide', other)).toBe(good);
  expect(alignTaskPosition(draft({}, { caseId: 'gone', round: 9 }), 'no-guide', other)).toMatchObject({ caseId: null, round: other.teachingRounds });
});
it.each([[undefined, 1], ['坏的', 1], [{ task: 99 }, 3], [{ task: 0 }, 1], [{ task: 2.5 }, 1], [{ task: 2, finished: 'yes' }, 2]])('进度坏了也能接着用：%j', (guide, task) => {
  expect(guideProgress((guide === undefined ? {} : { guide }) as JsonObject, 3)).toEqual({ task, finished: false });
});

const diagnostic = (code: string, message = '服务商的说明'): Diagnostic => ({ code, message, severity: 'error', source: 'provider', path: [], retryable: false });
const trouble = (code: string, service = 'DeepSeek', again = false) => runTrouble([diagnostic('NOTE'), diagnostic(code)], service, again, item => item.message);
it('打不通按错误代码说，写明去哪家平台；同样的毛病第二次多一句', () => {
  expect(['CREDENTIAL_INVALID', 'BALANCE_INSUFFICIENT', 'PROVIDER_RATE_LIMIT', 'MODEL_NOT_FOUND', 'PROVIDER_NOT_FOUND', 'NETWORK_INTERRUPTED', 'PROVIDER_HTTP_ERROR'].map(code => trouble(code).kind)).toEqual(['credential', 'balance', 'busy', 'address', 'address', 'network', 'other']);
  expect(trouble('CREDENTIAL_INVALID')).toMatchObject({ title: '这通没打通：401，API key 不对', fix: 'connection', note: '401 · key 不对' }); expect(trouble('CREDENTIAL_INVALID').steps).toHaveLength(3);
  expect(trouble('CREDENTIAL_INVALID', 'DeepSeek', true).steps.at(-1)).toBe('还不行，就去 DeepSeek 平台重新建一个 key。');
  expect(trouble('BALANCE_INSUFFICIENT', '阿里云百炼').steps[0]).toBe('去阿里云百炼平台充值。');
  for (const code of ['MODEL_OUTPUT_CAP', 'MODEL_CONTEXT_FULL']) { expect(trouble(code)).toMatchObject({ kind: 'other', title: '这个型号写不了这么长', fix: 'connection' }); expect(trouble(code).steps[1]).toContain('单次回复上限'); }
  expect(runTrouble([diagnostic('SOMETHING', '回复被截断了。')], 'DeepSeek', false, item => item.message).text).toBe('回复被截断了。'); expect(runTrouble([], 'DeepSeek', false, String).text).toBe('运行中途停了，没有留下原因。');
});
it('招呼没打通：原因和运行时一样，怎么改说的是再点一次“保存并连接”，不叫人去点“运行”；key 没问题就不用重新填', () => {
  const missed = (code: string, again = false) => greetingTrouble([diagnostic(code)], 'DeepSeek', again, item => item.message), codes = ['CREDENTIAL_INVALID', 'BALANCE_INSUFFICIENT', 'PROVIDER_RATE_LIMIT', 'MODEL_NOT_FOUND', 'NETWORK_INTERRUPTED', 'GREETING_EMPTY'];
  expect(codes.map(code => missed(code).kind)).toEqual(['credential', 'balance', 'busy', 'address', 'network', 'other']);
  for (const code of codes) { const card = missed(code), words = [card.short, card.text, ...card.steps].join(''); expect(card.fix, code).toBe('connection'); expect(words, code).toContain('再点一次“保存并连接”'); expect(words, code).not.toContain('点“运行”'); expect(card.note, code).toBeTruthy(); }
  expect(missed('CREDENTIAL_INVALID')).toMatchObject({ title: '这通没打通：401，API key 不对' }); expect(missed('CREDENTIAL_INVALID', true).steps.at(-1)).toContain('重新建一个 key');
  for (const code of ['BALANCE_INSUFFICIENT', 'PROVIDER_RATE_LIMIT', 'NETWORK_INTERRUPTED']) expect(missed(code).steps.join('')).toContain('key 不用重新填');
  expect(missed('GREETING_EMPTY').text).toBe('服务商的说明');
});
it('别的毛病说清楚停在哪个组件、为什么停、怎么办，卡片上能直接打开那个组件（访谈记录第四节第 14 条）', () => {
  const limit: Diagnostic = { code: 'MODEL_CALL_LIMIT', message: 'The run exhausted its model call budget.', severity: 'error', source: 'limit', path: [], retryable: false };
  const stopped = runTrouble([limit], 'DeepSeek', false, () => '没有中文说明', 'LLM Call');
  expect(stopped).toMatchObject({ kind: 'other', title: '这次没跑完：调用模型的次数用完了', fix: 'component', where: 'LLM Call', short: '停在了“LLM Call”，打开它看看' });
  expect(stopped.text).toBe('停在了“LLM Call”。每次运行能调用模型的次数有上限。这次用完了，事情还没做完。'); expect(stopped.text).not.toContain('没有中文说明');
  expect(stopped.steps[0]).toContain('画布上标红的“LLM Call”'); expect(stopped.steps[1]).toContain('运行设置');
  // 不知道停在哪个组件：照样说原因，不给打开组件的按钮。
  expect(runTrouble([limit], 'DeepSeek', false, String)).toMatchObject({ title: '这次没跑完：调用模型的次数用完了', short: '调用模型的次数用完了' }); expect(runTrouble([limit], 'DeepSeek', false, String).fix).toBeUndefined();
  // 不认识的代码：用画布检查的说法，写上停在哪。
  const unknown = runTrouble([{ ...limit, code: 'SOMETHING_NEW', source: 'platform' }], 'DeepSeek', false, item => `代码 ${item.code}`, 'Tool Use');
  expect(unknown).toMatchObject({ title: '这次没跑完，停在了“Tool Use”', text: '代码 SOMETHING_NEW', fix: 'component' });
  for (const text of [stopped, unknown].flatMap(item => [item.title, item.text, ...item.steps])) { expect(text).not.toContain('这里有个问题'); expect(text).not.toContain('这通没打成'); }
});
it('顶条上放得下：提示太长的都另写了一句短的', () => {
  for (const id of ['connect-model', 'compose-messages', 'call-tools', 'build-loop']) for (const step of [...guidedLevel(id)!.tasks.flatMap(task => task.steps), ...guidedLevel(id)!.repairs]) expect([...step.brief ?? step.hint].length, `${id} ${step.id}`).toBeLessThanOrEqual(STRIP_HINT);
});
it('编号到处一个数法，导入不算；做完以后的按钮只有一个：先存聊天记录、下一个任务，或者下一关', () => {
  const two = guidedLevel('compose-messages')!;
  expect([1, 2, 5].map(number => taskPosition(two, number))).toEqual(['导入', '1/4', '4/4']); expect([1, 3].map(number => taskPosition(level, number))).toEqual(['1/3', '3/3']);
  expect([1, 2, 4, 5].map(number => onwardLabel(two, number, '进入第三关'))).toEqual(['下一个任务：工牌', '放进聊天记录，去下一个任务', '下一个任务：换一位客人', '进入第三关']);
});
it('第二关写登记单：跑完先看她自己写的，再写格式', () => {
  const two = guidedLevel('compose-messages')!, step = (change: Partial<GuideSituation>) => { const view = guideView(two, at(4), now({ connected: true, hired: true, history: 4, graph: graph(['input.current', 'system.prompt', 'input.history', 'messages.build', 'llm.call', 'output'], []), ...change })); return view.steps.filter(item => !item.step.id.startsWith('repair')).find(item => !item.done)?.step.id; };
  expect([step({}), step({ tried: ['form'] }), step({ tried: ['form'], seen: ['form'] }), step({ tried: ['form'], seen: ['form'], system: 'destination timesPerWeek lettersPerTime reminders' })]).toEqual(['try-form', 'read-form', 'format', 'run']);
});
it('随手查和申请 key 的说明写的是正在用的那家', () => {
  expect(lookupEntries('DeepSeek').map(item => item.title)).toEqual(['申请 API key', 'API 文档在哪看', '电话打不通怎么办', '花多少钱', '信很短，怎么算几十个 token', '换别家模型', '记住连接和凭据文件', '画布怎么用', '只给数据的组件', '执行线', '什么是模块']);
  expect(lookupEntries('DeepSeek', 'compose-messages').map(item => item.title).slice(-2)).toEqual(['消息的角色', '上下文是什么']);
  expect(keyHelp('DeepSeek')).toContain('platform.deepseek.com'); expect(keyHelp('Kimi')).toMatch(/^到 Kimi 的开放平台登录/); expect(keyHelp('Kimi')).not.toContain('deepseek');
});

it('随手查里的 API 文档：服务都在名单里，每家一个网址，都是 https；没查实的不放', () => {
  const names = API_DOCS.map(link => link.name), known = [...VERIFIED_MODEL_SERVICES, ...COMMON_MODEL_SERVICES].map(service => service.name);
  expect(names.filter(name => !known.includes(name))).toEqual([]);
  expect(new Set(names).size).toBe(names.length); expect(new Set(API_DOCS.map(link => link.href)).size).toBe(names.length);
  expect(API_DOCS.filter(link => new URL(link.href).protocol !== 'https:')).toEqual([]);
  expect(names[0]).toBe('DeepSeek');
  expect(known.filter(name => !names.includes(name))).toEqual(['硅基流动 国际版', '魔搭 ModelScope', 'Google Gemini', 'OpenRouter', 'xAI', 'Fireworks AI']);
  const entry = lookupEntries('Kimi').find(item => item.title === 'API 文档在哪看')!;
  expect(entry.links).toBe(API_DOCS); expect(entry.text).toContain('“模型名称”就从那一页抄');
});

it('信很短也算几十个 token：量到的数、固定的那一份、演示里没有，都写着', () => {
  const entry = lookupEntries('DeepSeek').find(item => item.title === '信很短，怎么算几十个 token')!, all = [entry.text, ...entry.more ?? []].join('');
  for (const words of ['27 个字的信，输入是 47 个 token', '8 个字的信是 37 个', '大约有 30 个 token 和信写多长没关系', '多半是', '大约 0.6 个 token', '以返回的用量为准', '演示里的数是按字数估的，没有这一份']) expect(all).toContain(words);
});

it('随手查的分组：第 1–4 关的每一条都分好了组', () => {
  for (const id of ['connect-model', 'compose-messages', 'call-tools']) for (const entry of lookupEntries('DeepSeek', id)) expect(LOOKUP_GROUPS, entry.title).toContain(entry.group);
});
it('随手查分组：按定好的先后排，组里照原来的先后，没写分组的算“这一关”，空的组不出现', () => {
  const entry = (title: string, group?: LookupGroup) => ({ title, text: '', ...group ? { group } : {} });
  expect(groupLookup([entry('甲', '接上模型'), entry('乙'), entry('丙', '常见的词'), entry('丁', '接上模型')]).map(group => [group.name, ...group.entries.map(item => item.title)])).toEqual([['常见的词', '丙'], ['这一关', '乙'], ['接上模型', '甲', '丁']]);
  expect(groupLookup([])).toEqual([]);
});

it('员工说哪句只看真实状态：运行、打不通、修好了、任务走到哪', () => {
  const mood = (change = {}) => levelOneReaction({ task: 2, running: false, trouble: null, again: false, fixed: false, passed: false, finished: false, done: false, ...change });
  expect([mood({ task: 1 }), mood(), mood({ running: true, trouble: 'credential' }), mood({ passed: true }), mood({ task: 3 }), mood({ task: 3, passed: true }), mood({ task: 3, passed: true, finished: true })]).toEqual(['level-01/arrived', 'level-01/letter', 'level-01/start', 'level-01/done', 'level-01/second-letter', 'level-01/who', 'level-01/passed']);
  expect([mood({ trouble: 'credential' }), mood({ trouble: 'credential', again: true }), mood({ fixed: true }), mood({ trouble: 'balance' }), mood({ trouble: 'busy' }), mood({ trouble: 'address' }), mood({ trouble: 'network' }), mood({ trouble: 'other' }), mood({ trouble: 'rejected' }), mood({ trouble: 'unchecked' })])
    .toEqual(['level-01/card', 'level-01/card-again', 'level-01/fixed', 'level-01/balance', 'level-01/busy', 'level-01/address', 'level-01/network', 'level-01/failed', 'level-01/rejected', null]);
});

// 第二关：导入，然后工牌、递聊天记录、按格式写登记单、换一位客人。任务从 1 数，导入是第 1 个。
const two = guidedLevel('compose-messages')!, twoSet = getCanvasTaskSet('compose-messages')!;
const SIX = ['input.current', 'system.prompt', 'input.history', 'messages.build', 'llm.call', 'output'];
const edge = (from: string, fromPort: string, to: string, toPort: string) => ({ id: `${from}.${fromPort}-${to}.${toPort}`, kind: 'data' as const, from: { nodeId: from, port: fromPort }, to: { nodeId: to, port: toPort } });
const BADGE = edge('system.prompt', 'text', 'messages.build', 'system'), LETTER = edge('input.current', 'text', 'messages.build', 'currentInput'), PAST = edge('input.history', 'messages', 'messages.build', 'history');
const STACK = edge('messages.build', 'messages', 'llm.call', 'messages'), ANSWER = edge('llm.call', 'text', 'output', 'text'), OLD = edge('input.current', 'text', 'llm.call', 'text');
const at2 = (task: number, situation: GuideSituation) => { const view = guideView(two, at(task), situation); return view.steps[view.at]?.step.id ?? 'done'; };
const on = { connected: true, hired: true, staff: '小满', system: '你叫小满，在 AI 驿站接待客人。' };

it('第二关任务 1：放组件、写名字、接两根线、删掉旧线、接到电话线、运行', () => {
  const five = SIX.filter(kind => kind !== 'input.history');
  const steps = [
    now({ ...on, system: '', graph: graph(['input.current', 'llm.call', 'output'], [OLD, ANSWER]) }),
    now({ ...on, system: '', graph: graph(five, [OLD, ANSWER]) }),
    now({ ...on, graph: graph(five, [OLD, ANSWER]) }),
    now({ ...on, graph: graph(five, [OLD, ANSWER, BADGE]) }),
    now({ ...on, graph: graph(five, [OLD, ANSWER, BADGE, LETTER]) }),
    now({ ...on, graph: graph(five, [ANSWER, BADGE, LETTER]) }),
    now({ ...on, graph: graph(five, [ANSWER, BADGE, LETTER, STACK]) }),
    now({ ...on, graph: graph(five, [ANSWER, BADGE, LETTER, STACK]), passed: true }),
    now({ ...on, graph: graph(five, [ANSWER, BADGE, LETTER, STACK]), passed: true, seen: ['look'] }),
  ];
  expect(steps.map(item => at2(2, item))).toEqual(['add-parts', 'name', 'wire-badge', 'wire-letter', 'unwire-old', 'wire-stack', 'run', 'look', 'done']);
  // 没选员工、或者工牌上写的不是她的名字，都不算写好了。
  expect(at2(2, now({ ...on, staff: '', graph: graph(five, [ANSWER]) }))).toBe('name');
  expect(at2(2, now({ ...on, system: '你叫阿禾。', graph: graph(five, [ANSWER]) }))).toBe('name');
});
it('第二关任务 2、3：聊天记录没放全先补；格式要求按字段认，不认具体的值', () => {
  const ready = { ...on, graph: graph(SIX, [ANSWER, BADGE, LETTER, STACK, PAST]) };
  expect(at2(3, now({ ...ready, history: 0 }))).toBe('repair-remember-1');
  expect(at2(3, now({ ...ready, history: 2, graph: graph(SIX.filter(kind => kind !== 'input.history'), [ANSWER, BADGE, LETTER, STACK]) }))).toBe('add-history');
  expect(at2(3, now({ ...ready, history: 2 }))).toBe('run');
  expect(at2(4, now({ ...ready, history: 2 }))).toBe('repair-remember-2');
  // 任务 3 先照现在的样子跑一次，跑过才写格式。
  expect(at2(4, now({ ...ready, history: 4 }))).toBe('try-form');
  expect(at2(4, now({ ...ready, history: 4, tried: ['form'], seen: ['form'] }))).toBe('format');
  expect(at2(4, now({ ...ready, history: 4, tried: ['form'], seen: ['form'], system: 'destination timesPerWeek lettersPerTime reminders' }))).toBe('run');
  // 到了任务 4，聊天记录是题目给的，不再要“放进去”；格式丢了就补回来。
  expect(at2(5, now({ ...ready, history: 0 }))).toBe('repair-format');
  // 先收成“上下文组装”，进去看看再回来，才去运行。
  const last = { ...ready, history: 0, system: 'destination timesPerWeek lettersPerTime reminders' };
  const collected: CanvasModule[] = [{ id: 'module-context', name: '上下文组装', nodeIds: ['input.current', 'input.history', 'system.prompt', 'messages.build'], collapsed: true, module: 'context' }], seen = ['entered:context', 'left:context'];
  expect(at2(5, now(last))).toBe('collect'); expect(at2(5, now({ ...last, groups: collected }))).toBe('visit'); expect(at2(5, now({ ...last, groups: collected, seen }))).toBe('run'); expect(at2(5, now({ ...last, groups: collected, seen, passed: true }))).toBe('finish');
  // 收完又撤销了：退回没做，再收一次。
  expect(at2(5, now({ ...last, seen }))).toBe('collect');
  // 旧线又接回去了：从任务 2 起插一步删掉。
  expect(at2(3, now({ ...ready, history: 2, graph: graph(SIX, [ANSWER, BADGE, LETTER, STACK, PAST, OLD]) }))).toBe('repair-old');
});
it('第二关的格式要求和正式题都不写死某一位客人的值', () => {
  const format = two.tasks[3]!.steps.find(step => step.id === 'format')!.tip!.copy!;
  expect(format).toBe(COMPOSE_FORMAT);
  for (const word of ['码头镇', '山脚村', '3', '2', '5']) expect(format).not.toContain(word);
  // 第一次讲模块，先点名是哪四样。
  expect(guidedLevel('compose-messages')!.tasks.at(-1)!.teach.split('\n')[0]).toBe('系统提示、历史消息、本轮用户消息、消息组装，这四样只管一件事：把发给模型的消息备齐。做同一件事的几样，收成一个模块。以后整个拿来用；要改，就进到里面改。');
  expect(twoSet.teachingRounds).toBe(3); expect(twoSet.cases.map(item => item.caseId)).toEqual(['compose-transfer']);
  expect(two.tasks.map(task => task.run)).toEqual([undefined, 1, 2, 3, 'final']);
});
it('第二关的任务对着哪道题：导入借第 1 轮跑第一封信；前三个是练习第 1 到 3 轮，各用自己的信；最后一个是阿禾那道题', () => {
  expect([1, 2, 3, 4, 5].map(task => taskTarget(two, task, twoSet))).toEqual([
    { caseId: null, round: 1, currentInput: COMPOSE_LETTERS.badge.text },
    { caseId: null, round: 1, currentInput: COMPOSE_LETTERS.badge.text },
    { caseId: null, round: 2, currentInput: COMPOSE_LETTERS.count.text },
    { caseId: null, round: 3, currentInput: COMPOSE_LETTERS.form.text },
    { caseId: 'compose-transfer', round: 3, currentInput: COMPOSE_LETTERS.transfer.text },
  ]);
  // 头一回按任务走，以前练习留下的聊天记录清掉；之后不动。
  const old = draft({}, { round: 4, currentInput: '旧的', history: [{ role: 'user', content: '旧' }] }), aligned = alignTaskPosition(old, 'compose-messages', twoSet);
  expect(aligned).toMatchObject({ round: 1, currentInput: COMPOSE_LETTERS.badge.text, history: [] }); expect(alignTaskPosition(aligned, 'compose-messages', twoSet)).toBe(aligned);
});
it('存下的问答按轮次接成聊天记录，缺一轮就不接', () => {
  const pair = (n: number): Message[] => [{ role: 'user', content: `信 ${n}` }, { role: 'assistant', content: `回信 ${n}` }];
  const state = withAnswer(withAnswer({}, 1, pair(1)), 2, pair(2));
  expect(historyThrough(savedAnswers(state), 2)).toEqual([...pair(1), ...pair(2)]);
  expect(historyThrough(savedAnswers(state), 3)).toBeNull(); expect(historyThrough(savedAnswers({ answers: { 1: ['坏的'] } } as JsonObject), 1)).toBeNull();
});

it('第二关导入：跑第一封、换下一封再跑、看本轮详情；不给跳过；不插前面任务的步', () => {
  const start = { ...on, system: '', staff: '小满', graph: graph(['input.current', 'llm.call', 'output'], [OLD, ANSWER]) };
  expect([now(start), now({ ...start, tried: ['badge'] }), now({ ...start, tried: ['badge', 'count'] }), now({ ...start, tried: ['badge', 'count'], seen: ['look'] })].map(item => at2(1, item))).toEqual(['try-badge', 'try-count', 'look', 'done']);
  expect(two.tasks[0]!.intro).toBe(true); expect(taskName(two, 1)).toBe('导入'); expect(taskName(two, 2)).toBe('任务 1'); expect(taskCount(two)).toBe(4);
  const second = two.tasks[0]!.steps[1]!;
  expect(second.trial).toEqual({ key: 'count', letter: COMPOSE_LETTERS.count }); expect(second.action?.does).toBe('letter');
  // 对照：工牌对导入的第一封，聊天记录对第二封，格式对任务 3 第一步。
  expect(two.tasks.map(task => task.compare?.letter ?? null)).toEqual([null, 'badge', 'count', 'form', null]);
});
it('换信：换上以后按钮收掉，改说去点“运行”，来信换成新来的那封；没换和跑完了都不是这个样子', () => {
  const start = { ...on, system: '', staff: '小满', graph: graph(['input.current', 'llm.call', 'output'], [OLD, ANSWER]), tried: ['badge'] }, { badge, count } = COMPOSE_LETTERS;
  const waiting = guideView(two, at(1), now({ ...start, letter: badge.text })), step = waiting.steps[1]!;
  expect([step.swapped, step.step.text, step.step.action?.label, waiting.letter]).toEqual([undefined, '换下一封，再点“运行”', '换下一封', badge]);
  // 新来的信先不剧透。
  expect(step.step.hint + step.step.brief).not.toContain(count.text);
  const swapped = guideView(two, at(1), now({ ...start, letter: count.text })), next = swapped.steps[1]!;
  expect(swapped.at).toBe(1); expect([next.swapped, next.step.text, next.step.action, next.step.hint, swapped.letter]).toEqual([true, '点“运行”，看她怎么答这一封', undefined, `新来的信：“${count.text}”`, count]);
  expect(next.step.hint.length).toBeLessThanOrEqual(STRIP_HINT); expect(next.step.trial).toEqual({ key: 'count', letter: count }); expect(next.step.help).toEqual({ does: 'run' });
  // 跑完打上勾，写回原来那句；上面摆着的还是刚跑的那封。
  const ran = guideView(two, at(1), now({ ...start, letter: count.text, tried: ['badge', 'count'] }));
  expect([ran.steps[1]!.done, ran.steps[1]!.swapped, ran.steps[1]!.step.text, ran.letter]).toEqual([true, undefined, '换下一封，再点“运行”', count]);
  // 别的任务照旧摆自己的信。
  expect(guideView(two, at(2), now({ ...start, letter: count.text })).letter).toBe(badge);
  // 所有要换信的步骤都有自己的信，才认得出换没换。
  for (const levelId of ['connect-model', 'compose-messages', 'call-tools', 'build-loop']) for (const task of guidedLevel(levelId)!.tasks) for (const item of task.steps) if (item.action?.does === 'letter') expect(item.trial?.letter?.text).toBeTruthy();
});
it('没有替他填的按钮：写工牌的步骤都贴着那一栏说清楚是接在后面还是换掉，给出整段话和“复制”', () => {
  const all = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'].flatMap(levelId => { const one = guidedLevel(levelId)!; return [...one.tasks.flatMap(task => task.steps), ...one.repairs]; });
  for (const step of all) { expect(step.action?.does).not.toBe('fill'); if (step.help.does === 'write') { expect(step.action).toBeUndefined(); expect(step.tip?.at).toBe('textarea[aria-label="系统提示"]'); expect(step.tip?.copy).toBe(step.help.text); expect(step.tip?.lines.join('')).toContain(step.help.text); expect(step.hint).toContain('双击“系统提示”'); } }
  const tips = (levelId: string, ids: string[]) => { const one = guidedLevel(levelId)!; return ids.map(id => [...one.tasks.flatMap(task => task.steps), ...one.repairs].find(step => step.id === id)!.tip!); };
  for (const tip of tips('compose-messages', ['format', 'repair-format'])) expect(tip.lines[0]).toContain('接在原来的话后面');
  for (const tip of tips('call-tools', ['clear-format', 'repair-format'])) { expect(tip.lines[0]).toContain('换掉原来的话'); expect(tip.lines[1]).toContain('您自己加过别的规矩，就留着'); }
});
it('学习者自己写过的话不丢：接格式只加在后面，去格式只去掉格式那几句', () => {
  const badge = (text: string): CanvasGraph => ({ ...graph(['system.prompt']), nodes: [{ ...node('system.prompt'), config: { text } }] }), written = (text: string, add: string, strip?: (old: string) => string) => systemText(writeText(badge(text), 'system.prompt', add, strip));
  const mine = '你叫小满，在 AI 驿站接待客人。\n说话客气一点，别用感叹号！', plainBadge = PLAIN_BADGE.replace('{员工}', '小满');
  expect(written(mine, COMPOSE_FORMAT)).toBe(`${mine}\n${COMPOSE_FORMAT}`);
  // 已经写过就不再写第二遍；空的直接写上。
  const once = badge(`${mine}\n${COMPOSE_FORMAT}`); expect(writeText(once, 'system.prompt', COMPOSE_FORMAT)).toBe(once); expect(written('', COMPOSE_FORMAT)).toBe(COMPOSE_FORMAT);
  // 第三关：上一关给的那段整段去掉，自己写的两句一字不动，再接上这一关的。
  expect(written(`${mine}\n${COMPOSE_FORMAT}`, plainBadge, withoutFormat)).toBe(`${mine}\n${plainBadge}`);
  // 自己改写过的格式，按句子去；夹在中间的别的话留着。
  expect(withoutFormat('你叫小满。客人要登记时只输出 JSON。回信要短。destination 写镇名！别加代码块。慢慢说。')).toBe('你叫小满。回信要短。慢慢说。');
  expect(withoutFormat(mine)).toBe(mine); expect(formatCleared(now({ system: withoutFormat(`${mine}\n${COMPOSE_FORMAT}`) }))).toBe(true);
  expect(BADGE_LINE).toContain('{员工}');
});
it('第三关换工牌时，第二关那句名字一起换掉，工牌上不会自我介绍两遍；自己写的话留着', () => {
  const second = BADGE_LINE.replaceAll('{员工}', '小紫'), third = PLAIN_BADGE.replaceAll('{员工}', '小紫'), three = guidedLevel('call-tools')!, help = three.tasks[0]!.steps.find(item => item.id === 'clear-format')!.help;
  const old = `${second}\n说话客气一点。\n${COMPOSE_FORMAT}`, before = { ...graph([]), nodes: [{ ...node('system.prompt'), config: { text: old } }] };
  expect(help.does === 'write' && writeText(before, 'system.prompt', third, help.strip).nodes[0]!.config.text).toBe(`说话客气一点。\n${third}`);
  expect(withoutBadgeLine(`${second}\n你叫小紫，爱笑。`)).toBe('你叫小紫，爱笑。'); expect(withoutBadgeLine(third)).toBe(third);
  expect([second, third, `${second}\n${COMPOSE_FORMAT}`].map(isGivenBadge)).toEqual([true, true, true]); expect(['你叫小紫。', '', `欢迎。\n${second}`].map(isGivenBadge)).toEqual([false, false, false]);
});
it('第二关的“消息列表”晚点出现：导入时照第一关的样子，进了工牌任务、看完消息组装的介绍才露出来；没有晚露端口的关不变', () => {
  const met = (kinds: string[]) => (kind: string) => kinds.includes(kind), both = met(['system.prompt', 'messages.build']);
  expect([portLevel(two, 2, 1, met([])), portLevel(two, 2, 1, both), portLevel(two, 2, 2, met(['system.prompt'])), portLevel(two, 2, 2, both), portLevel(two, 2, 3, met([]))]).toEqual([1, 1, 1, 2, 2]);
  expect(portLevel(guidedLevel('connect-model')!, 1, 1, met([]))).toBe(1);
});
it('第三关的两个新接口，讲到了才露出来：看完“工具定义”的介绍露出“工具定义”，看完 Tool Use 的介绍、或者到“她说要用工具”，才露出“工具请求”', () => {
  const three = guidedLevel('call-tools')!, shown = (task: number, ...kinds: string[]) => { const at = portLevel(three, 3, task, kind => kinds.includes(kind)); return [['input', 'tools', '工具定义'], ['output', 'toolRequests', '工具请求']].filter(([direction, name]) => portTaught('llm.call', { direction: direction as 'input' | 'output', name: name! }, at)).map(item => item[2]); };
  expect(three.tasks.map(task => task.title)).toEqual(['先听听她怎么答', '给她工具目录', '她说要用工具', '让工具去取', '先后由您定']);
  // 导入时一个也不露，看没看过介绍都一样；第二关教过的“消息列表”一直在。
  expect([shown(1), shown(1, 'tools.define', 'tools.execute')]).toEqual([[], []]); expect(portTaught('llm.call', { direction: 'input', name: 'messages' }, portLevel(three, 3, 1, () => false))).toBe(true);
  expect([shown(2), shown(2, 'tools.define'), shown(2, 'tools.define', 'tools.execute'), shown(3), shown(4), shown(5)]).toEqual([[], ['工具定义'], ['工具定义', '工具请求'], ['工具定义', '工具请求'], ['工具定义', '工具请求'], ['工具定义', '工具请求']]);
});
it('第三关的执行端口到最后一个任务、看过“数据线和执行线”那张卡才露出来；接过就一直在，回头看也不收；第四关一进关就在', () => {
  const three = guidedLevel('call-tools')!, taught = (id: string, number: number, task: number, card: boolean, wired = false) => portLevel(guidedLevel(id)!, number, task, () => true, { card, wired }) >= CONTROLS_TAUGHT;
  expect(three.controlsFrom).toBe(5); expect(three.tasks[4]!.steps[0]).toMatchObject({ id: 'chain-tool', card: 'wires' });
  // 前面的任务就算看过卡片（演示里看过、清了这一关重来）也不露；第一、二关更不会有。
  expect([1, 2, 3, 4, 5].map(task => taught('call-tools', 3, task, true))).toEqual([false, false, false, false, true]);
  expect([1, 5].map(task => taught('call-tools', 3, task, false))).toEqual([false, false]); expect([taught('connect-model', 1, 3, true), taught('compose-messages', 2, 5, true)]).toEqual([false, false]);
  expect([1, 4, 5].map(task => taught('call-tools', 3, task, true, true))).toEqual([true, true, true]);
  // 露出来以后，这一关的数据端口一个不少，第四关的“原始响应”还没有。
  const shown = portLevel(three, 3, 5, () => true, { card: true, wired: false });
  expect([['input', 'tools'], ['output', 'toolRequests'], ['output', 'response']].map(([direction, name]) => portTaught('llm.call', { direction: direction as 'input' | 'output', name: name! }, shown))).toEqual([true, true, false]);
  expect([1, 2, 3, 4].map(task => taught('build-loop', 4, task, false))).toEqual([true, true, true, true]);
});
it('第一关任务 1 要打通招呼：标在关卡上，别的关没有；收到的回复跟着进度存，换任务就清掉', () => {
  expect(['connect-model', 'compose-messages', 'call-tools', 'build-loop'].map(id => guidedLevel(id)!.greet)).toEqual([1, undefined, undefined, undefined]);
  const greeting = { reply: '听得到。', model: 'fixture-model' }, state = withGuide({ answers: {} }, { task: 1, finished: false, greeting }); expect(guideProgress(state, 3).greeting).toEqual(greeting);
  for (const broken of [{ reply: '', model: 'm' }, { reply: 3, model: 'm' }, { reply: '在' }, '在', ['在']]) expect(guideProgress({ guide: { task: 1, greeting: broken } } as JsonObject, 3).greeting).toBeUndefined();
  const step = level.tasks[0]!.steps.find(item => item.id === 'connect')!, words = [step.hint, step.brief, step.demoHint].join('');
  expect(words).toContain('打一次招呼'); expect(words).toContain('花一点点话费'); expect(step.note!(now({ greeting }))).toMatchObject({ quote: '听得到。', lines: ['这是 fixture-model 回的。'] }); expect(step.note!(now())).toBeNull();
});
it('引导、连接说明和随手查里不再说接线不花钱、第一次运行才知道 key 对不对，也不再讲自动保存', () => {
  const four = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'], words = JSON.stringify([four.map(id => guidedLevel(id)), four.map(id => lookupEntries('DeepSeek', id))]);
  for (const old of ['接线不花钱', '保存不花钱', '只有点“运行”才花钱', '第一次运行才知道', '自动保存']) expect(words, old).not.toContain(old);
});
it('第三关不替她说话：她说要用工具时，不说实际输出“是空的”，说里面没有答案；结尾说执行线练来干什么，不说接不接都一样', () => {
  const three = guidedLevel('call-tools')!, words = JSON.stringify(three), run = three.tasks[2]!.steps.find(step => step.id === 'run')!;
  expect(run.hint).toContain('这回实际输出里没有答案：她说了要用工具，还没有工具去取。'); expect(three.tasks[4]!.teach).toContain('先拿两根执行线练手，下一关就靠它排先后。');
  for (const old of ['输出是空的', '接不接', '都一样']) expect(words, old).not.toContain(old);
});
it('先讲的一段按意思分小段：每段不超过三句，段里没有空行', () => {
  for (const levelId of ['connect-model', 'compose-messages', 'call-tools', 'build-loop']) for (const task of guidedLevel(levelId)!.tasks) {
    const parts = task.teach.split('\n');
    for (const part of parts) { expect(part.trim()).toBe(part); expect(part).not.toBe(''); expect(part.match(/[。！？]/g)!.length, part).toBeLessThanOrEqual(3); }
    if (task.teach.length > 80) expect(parts.length, task.title).toBeGreaterThan(1);
  }
});
it('第二关问题清单：导入以后出现两条，工牌划掉第一条、聊天记录划掉第二条；第三条在任务 3 先跑一次以后才出现', () => {
  const ready = { ...on, history: 4, graph: graph(SIX, [ANSWER, BADGE, LETTER, STACK, PAST]) };
  const list = (task: number, situation: GuideSituation, done = false) => guideView(two, at(task, { finished: done }), situation).problems.map(item => `${item.problem.id}:${item.state}`);
  const first = { ...on, system: '', graph: graph(['input.current', 'llm.call', 'output'], [OLD, ANSWER]) };
  expect(list(1, now(first))).toEqual([]);
  expect(list(1, now({ ...first, tried: ['badge', 'count'], seen: ['look'] }), true)).toEqual(['who:open', 'forgets:open']);
  expect(list(3, now(ready))).toEqual(['who:solved', 'forgets:open']);
  expect(list(4, now(ready))).toEqual(['who:solved', 'forgets:solved']);
  expect(list(4, now({ ...ready, tried: ['form'] }))).toEqual(['who:solved', 'forgets:solved', 'form:open']);
  expect(list(5, now(ready))).toEqual(['who:solved', 'forgets:solved', 'form:solved']);
});

// 第三关：导入，然后给她工具目录、她说要用工具、让工具去取、先后由您定。任务从 1 数，导入是第 1 个。
const three = guidedLevel('call-tools')!, threeSet = getCanvasTaskSet('call-tools')!;
const EIGHT = [...SIX, 'tools.define', 'tools.execute'], SEVEN = EIGHT.slice(0, 7);
const FORM = edge('tools.define', 'tools', 'llm.call', 'tools'), REQUEST = edge('llm.call', 'toolRequests', 'tools.execute', 'toolRequests'), RESULT = edge('tools.execute', 'results', 'output', 'toolResults');
const able = (g: CanvasGraph): CanvasGraph => withCapability(g, 'toolCalls');
const at3 = (task: number, situation: GuideSituation) => { const view = guideView(three, at(task), situation); return view.steps[view.at]?.step.id ?? 'done'; };
const plain = PLAIN_BADGE.replace('{员工}', '小满'), before = { ...on, system: plain, history: 0, graph: graph(SIX, [ANSWER, BADGE, LETTER, STACK, PAST]) };
/** “上下文组装”收着。 */
const packed: CanvasModule[] = [{ id: 'module-context', name: '上下文组装', nodeIds: ['input.current', 'input.history', 'system.prompt', 'messages.build'], collapsed: true, module: 'context' }];

it('第三关导入三步：进到“上下文组装”里删登记单格式、跑一次寄信须知、看本轮详情；不给跳过；旧画布上没有模块的也一样', () => {
  for (const groups of [packed, []]) {
    const steps = [
      now({ ...before, groups, system: '你叫小满。请按 JSON 格式回复登记单。' }),
      now({ ...before, groups }),
      now({ ...before, groups, tried: ['mailing'] }),
      now({ ...before, groups, tried: ['mailing'], seen: ['look'] }),
    ];
    expect(steps.map(item => at3(1, item))).toEqual(['clear-format', 'try-mailing', 'look', 'done']);
  }
  const [first] = three.tasks[0]!.steps; expect(three.tasks[0]!.steps).toHaveLength(3); expect(first!.text).toBe('进到“上下文组装”里，把工牌上登记单的格式要求删掉');
  expect(three.tasks[0]!.intro).toBe(true); expect(taskName(three, 2)).toBe('任务 1'); expect(taskCount(three)).toBe(4);
  expect(formatCleared(now({ system: '按 JSON 写' }))).toBe(false); expect(formatCleared(now({ system: plain }))).toBe(true);
});
it('第三关任务 1：放工具定义、确认、接到电话线、勾上能提出工具请求', () => {
  const steps = [
    now(before),
    now({ ...before, graph: graph(SEVEN, [ANSWER, BADGE, LETTER, STACK, PAST]) }),
    now({ ...before, tool: true, graph: graph(SEVEN, [ANSWER, BADGE, LETTER, STACK, PAST]) }),
    now({ ...before, tool: true, graph: graph(SEVEN, [ANSWER, BADGE, LETTER, STACK, PAST, FORM]) }),
    now({ ...before, tool: true, graph: able(graph(SEVEN, [ANSWER, BADGE, LETTER, STACK, PAST, FORM])) }),
  ];
  expect(steps.map(item => at3(2, item))).toEqual(['add-form', 'confirm-form', 'wire-form', 'capability', 'done']);
  expect(capable(steps[4]!.graph, 'toolCalls')).toBe(true); expect(withCapability(steps[4]!.graph, 'toolCalls')).toBe(steps[4]!.graph);
});
it('第三关任务 2、3：先跑出一次工具请求，再放 Tool Use、删掉回答那根线、接上工具结果', () => {
  const form = { ...before, tool: true, graph: able(graph(SEVEN, [ANSWER, BADGE, LETTER, STACK, PAST, FORM])) };
  expect([now(form), now({ ...form, passed: true }), now({ ...form, passed: true, seen: ['look'] })].map(item => at3(3, item))).toEqual(['run', 'look', 'done']);
  const wires = [ANSWER, BADGE, LETTER, STACK, PAST, FORM];
  const steps = [
    now(form),
    now({ ...form, graph: able(graph(EIGHT, wires)) }),
    now({ ...form, graph: able(graph(EIGHT, [...wires, REQUEST])) }),
    now({ ...form, graph: able(graph(EIGHT, [...wires.slice(1), REQUEST])) }),
    now({ ...form, graph: able(graph(EIGHT, [...wires.slice(1), REQUEST, RESULT])) }),
    now({ ...form, graph: able(graph(EIGHT, [...wires.slice(1), REQUEST, RESULT])), passed: true }),
  ];
  expect(steps.map(item => at3(4, item))).toEqual(['add-use', 'wire-request', 'unwire-answer', 'wire-result', 'run', 'look']);
});
it('第三关最后一个任务：先接两根执行线，再运行、收信；线断了就回到那一步；看完第一步那张卡才接得上', () => {
  const control = (from: string, to: string) => ({ id: `${from}>${to}`, kind: 'control' as const, from: { nodeId: from, port: 'next' }, to: { nodeId: to, port: 'enter' } });
  const wires = [BADGE, LETTER, STACK, PAST, FORM, REQUEST, RESULT], call = control('llm.call', 'tools.execute'), out = control('tools.execute', 'output');
  const built = (...chain: ReturnType<typeof control>[]) => { const g = able(graph(EIGHT, wires)); return { ...before, tool: true, graph: { ...g, edges: [...g.edges, ...chain] } }; };
  expect([now(built()), now(built(call)), now(built(call, out)), now({ ...built(call, out), passed: true }), now({ ...built(call, out), passed: true, finished: true })].map(item => at3(5, item))).toEqual(['chain-tool', 'chain-output', 'run', 'finish', 'done']);
  expect(at3(5, now(built(out)))).toBe('chain-tool');
  const { steps, figure } = three.tasks[4]!; expect(steps.map(step => step.id)).toEqual(['chain-tool', 'chain-output', 'run', 'finish']);
  expect(steps.map(step => step.card ?? null)).toEqual(['wires', null, null, null]); expect(steps.slice(0, 2).map(step => step.help)).toEqual(TOOL_CHAIN.map(wire => ({ does: 'wire', wire })));
  expect(figure(now(built(call))).map(part => part.on)).toEqual([true, true, true, false, true]);
  // 前面几个任务不提执行线，也不要它。
  expect(at3(4, now({ ...built(), passed: true, seen: ['look'] }))).toBe('done');
});
it('第三关插步：任务 1 起登记单格式又写回去要删；任务 2 起工具定义没确认、没勾能力要补；任务 2 起回答不用接回出口', () => {
  const form = { ...before, tool: true, graph: able(graph(SEVEN, [ANSWER, BADGE, LETTER, STACK, PAST, FORM])) };
  expect(at3(2, now({ ...form, system: '按 JSON 写' }))).toBe('repair-format');
  expect(at3(3, now({ ...form, tool: false }))).toBe('repair-confirm');
  expect(at3(3, now({ ...form, graph: graph(SEVEN, [ANSWER, BADGE, LETTER, STACK, PAST, FORM]) }))).toBe('repair-capability');
  expect(at3(2, now({ ...form, graph: able(graph(SEVEN, [BADGE, LETTER, STACK, PAST, FORM])) }))).toBe('repair-answer');
  expect(at3(4, now({ ...form, graph: able(graph(EIGHT, [BADGE, LETTER, STACK, PAST, FORM])) }))).toBe('wire-request');
  // 导入没留下记录的（从演示带过来的），不多插步骤；旧画布上没有模块的也一样。
  for (const groups of [[], packed]) { expect(at3(2, now({ ...form, groups }))).toBe('done'); expect(at3(3, now({ ...form, groups }))).toBe('run'); }
});
it('第三关的任务对着哪道题：导入和任务 1 借第 1 轮，任务 2、3 是练习第 1、2 轮，都用寄信须知；最后一个换成线路时刻表', () => {
  expect(threeSet.teachingRounds).toBe(2); expect(threeSet.teachingFirst).toBe(false); expect(threeSet.cases.map(item => item.caseId)).toEqual(['tool-timetable']);
  expect(three.tasks.map(task => task.run)).toEqual([undefined, undefined, 1, 2, 'final']);
  expect([1, 2, 3, 4, 5].map(task => taskTarget(three, task, threeSet))).toEqual([
    { caseId: null, round: 1, currentInput: TOOL_LETTERS.mailing.text },
    { caseId: null, round: 1, currentInput: TOOL_LETTERS.mailing.text },
    { caseId: null, round: 1, currentInput: TOOL_LETTERS.mailing.text },
    { caseId: null, round: 2, currentInput: TOOL_LETTERS.mailing.text },
    { caseId: 'tool-timetable', round: 2, currentInput: TOOL_LETTERS.timetable.text },
  ]);
  expect(three.tasks.map(task => task.compare?.letter ?? null)).toEqual([null, null, 'mailing', 'mailing', null]);
});
it('第三关问题清单：导入以后出现“没看过资料”，任务 2 跑出请求以后出现“没有工具去取”，任务 3 跑完出现第三条，留到第四关', () => {
  const form = { ...before, tool: true, graph: able(graph(SEVEN, [ANSWER, BADGE, LETTER, STACK, PAST, FORM])) };
  const list = (task: number, situation: GuideSituation, done = false) => guideView(three, at(task, { finished: done }), situation).problems.map(item => `${item.problem.id}:${item.state}`);
  expect(list(1, now(before))).toEqual([]);
  expect(list(1, now({ ...before, tried: ['mailing'], seen: ['look'] }), true)).toEqual(['unread:open']);
  expect(list(3, now(form))).toEqual(['unread:open']);
  expect(list(3, now({ ...form, passed: true }))).toEqual(['unread:open', 'fetch:open']);
  expect(list(4, now(form))).toEqual(['unread:solved', 'fetch:open']);
  expect(list(5, now(form))).toEqual(['unread:solved', 'fetch:solved', 'unseen:later']);
  expect(three.problems?.find(item => item.id === 'unseen')?.later).toBe('第四关再说');
});
it('第三关右栏的“查一查”：消息的角色、上下文是什么、工具定义怎么写', () => {
  expect(lookupEntries('DeepSeek', 'call-tools').map(entry => entry.title).slice(-3)).toEqual(['消息的角色', '上下文是什么', '工具定义怎么写']);
});
