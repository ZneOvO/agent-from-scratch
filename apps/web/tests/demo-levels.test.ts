// 体验模式：第 1–4 关。参考方案配上回放脚本要真的能通过；准备工作区时不运行任何东西。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import type { CanvasRunView, Message } from '@agent-learning/contracts';
import { CANVAS_LEVEL_IDS, CANVAS_TASKSET_VERSION, COMPOSE_LETTERS, CONNECT_LETTERS, LOOP_LETTERS, TOOL_LETTERS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { FORWARDING_CHAIN } from '../../../packages/levels/src/forwarding-chain';
import { STATION_CABINET } from '../../../packages/levels/src/station-cabinet';
import { COMPOSE_FORMAT, COMPOSE_INPUTS, MailingFormSchema } from '../../../packages/levels/src/compose-messages';
import { SESSION_LEVELS } from '../../../packages/levels/src/session-levels';
import { GREETING } from '../src/credentials/greeting';
import { DEMO_READY_LEVELS, FIRST_NAME, demoDraft, demoOpening, prepareDemo } from '../src/demo/director';
import { demoSecret } from '../src/demo/entry';
import { DEMO_PLAN_SYSTEM, demoGraph } from '../src/demo/graphs';
import { demoScript } from '../src/demo/script';
import { guidedLevel } from '../src/levels/canvas';
import { readTrials, trialRun } from '../src/levels/guide/trials';
import { BADGE_LINE, PLAIN_BADGE } from '../src/levels/canvas/handover';
import { DEFAULT_STAFF, employeeFor } from '../src/story/employees';
import { getLevelTutorial } from '../src/tutorials/catalog';
import { IndexedDBTutorialBackend, TutorialProgressStore } from '../src/tutorials/progress-store';
import type { CanvasLearningDraft } from '../src/workspace/canvas-store';
import { passLevels } from '../../../tests/e2e/pass-levels';
import { demoBackend } from './demo-fixture';

let open: { close(): Promise<void> }[] = [];
afterEach(async () => { await Promise.all(open.map(item => item.close())); open = []; });
function demo() { const value = demoBackend(); open.push(value); return value; }
function stores() {
  const saved: string[] = [];
  return { saved, tutorials: new TutorialProgressStore(new IndexedDBTutorialBackend(`demo-tutorials-${crypto.randomUUID()}`)), saveConnection: async (connection: { id: string }, secret: string) => { expect(secret).toMatch(/^demo-/); saved.push(connection.id); } };
}

describe('演示回放：第 1–4 关', () => {
  it('参考方案配上回放脚本，四关的练习和正式题全部通过评测，回复认得出每一道题', async () => {
    const h = demo(); await h.connect();
    const { workspaceId } = await passLevels(h.ok, { secret: demoSecret() });
    for (const levelId of CANVAS_LEVEL_IDS) {
      expect((await h.ok(`/canvas/levels/${levelId}/tasks`)).passed, levelId).toBe(true);
      for (const task of getCanvasTaskSet(levelId)!.cases) {
        const { run } = await h.ok<{ run: CanvasRunView | null }>('/canvas/latest-attempt', { canvasVersion: '2.0.0', workspaceId, levelId, scope: { kind: 'case', taskSetVersion: CANVAS_TASKSET_VERSION, caseId: task.caseId } });
        expect(run?.evaluation?.outcome, `${levelId}/${task.caseId}`).toBe('success'); expect(String(run?.report?.outputs.result ?? '').length).toBeGreaterThan(0);
      }
    }
    // 每次模型请求都交给了脚本，没有一条落到“不在演示脚本里”。
    for (const request of h.requests) expect(demoScript(request), JSON.stringify(request.messages.at(-1))).toBeTruthy();
    expect((await h.ok('/canvas/workspace')).origin).toBe('test');
  }, 60_000);
  it('备好的画布顺着线从左往右摆：第二关的三样在一行，没有一根线往回绕', () => {
    const first = Object.values(demoDraft('w', 'compose-messages').editorState.positions); expect(new Set(first.map(p => p.y)).size).toBe(1); expect(new Set(first.map(p => p.x)).size).toBe(3);
    for (const levelId of DEMO_READY_LEVELS) { const { graph, editorState: { positions } } = demoDraft('w', levelId); for (const edge of graph.edges) expect(positions[edge.to.nodeId]!.x, `${levelId} ${edge.id}`).toBeGreaterThan(positions[edge.from.nodeId]!.x); }
  });
  it('每一关一进来就开着，不用先跑一遍；没做过的不算通关', async () => {
    const h = demo();
    for (const levelId of CANVAS_LEVEL_IDS) expect(await h.ok(`/canvas/levels/${levelId}/tasks`), levelId).toMatchObject({ available: true, passed: false, teaching: { completedRounds: 0, readyForCases: true } });
    expect(h.requests).toHaveLength(0);
  });
  it('准备时只存演示用的连接，不运行，也不替哪一关先摆好画布', async () => {
    const h = demo(), options = { transport: h.transport, ...stores() };
    const { workspaceId } = await prepareDemo(options);
    expect(h.requests).toHaveLength(0); expect(options.saved).toEqual(['model']); expect(workspaceId).toBeTruthy();
    // 哪一关都没有入场教学了：前四关用任务和速查，第五到第九关用右侧引导。
    for (const levelId of [...CANVAS_LEVEL_IDS, ...SESSION_LEVELS.map(item => item.level.id)]) expect(getLevelTutorial(levelId), levelId).toBeUndefined();
  }, 60_000);
  it('只认回放宿主：工作区来源不是 test 就停下，什么都不写', async () => {
    const options = { transport: async () => Response.json({ workspaceId: 'x', origin: 'real' }), ...stores() };
    await expect(prepareDemo(options)).rejects.toThrow('来源不是 test');
    expect(options.saved).toEqual([]);
  });
});

describe('演示里打开一关：带自己搭的，还是给备好的', () => {
  const badge = (draft: CanvasLearningDraft | undefined) => draft?.graph.nodes.find(node => node.kind === 'system.prompt')?.config.text;
  const open = (levelId: string, options: Partial<Parameters<typeof demoOpening>[0]> = {}) => demoOpening({ workspaceId: 'w', levelId, saved: undefined, passed: false, staff: '小紫', ...options });
  it('直接点进来：画布是上一关的方案，停在导入那封信上，工牌上是员工现在的名字，第三、四关的“上下文组装”已经收好', () => {
    const letters = { 'compose-messages': COMPOSE_LETTERS.badge.text, 'call-tools': TOOL_LETTERS.mailing.text, 'build-loop': LOOP_LETTERS.moving.text };
    for (const levelId of DEMO_READY_LEVELS) {
      const draft = open(levelId)!, previous = demoGraph(CANVAS_LEVEL_IDS[CANVAS_LEVEL_IDS.indexOf(levelId) - 1]!);
      expect(draft.graph.nodes.map(node => [node.id, node.kind]), levelId).toEqual(previous.nodes.map(node => [node.id, node.kind])); expect(draft.graph.edges, levelId).toEqual(previous.edges);
      expect(draft, levelId).toMatchObject({ caseId: null, round: 1, currentInput: letters[levelId], teachingState: { guide: { task: 1 } }, tool: { confirmed: levelId !== 'call-tools' } });
      // 输出上限已经检查过，模型用保存好的演示连接，打开就接上。
      expect(draft.outputBudgetMigration?.state, levelId).toBe('checked'); expect(draft.connectionSelections?.model?.preference, levelId).toEqual({ savedConnectionId: 'model', autoRestore: true });
      expect(Object.keys(draft.editorState.positions).sort(), levelId).toEqual(draft.graph.nodes.map(node => node.id).sort());
    }
    expect(badge(open('compose-messages'))).toBeUndefined();
    expect(badge(open('call-tools'))).toBe(`${BADGE_LINE.replaceAll('{员工}', '小紫')}\n${COMPOSE_FORMAT}`);
    expect(badge(open('build-loop'))).toBe(PLAIN_BADGE.replaceAll('{员工}', '小紫')); expect(badge(open('build-loop'))).toContain('小紫');
    // 第二关打开时还没有模块；第三、四关收着一个，里面是备消息的四样。
    expect(open('compose-messages')!.editorState.groups ?? []).toEqual([]);
    for (const levelId of ['call-tools', 'build-loop']) {
      const { graph, editorState } = open(levelId)!, [group, ...rest] = editorState.groups!, kinds = group!.nodeIds.map(id => graph.nodes.find(node => node.id === id)!.kind);
      expect(rest, levelId).toEqual([]); expect(group, levelId).toMatchObject({ module: 'context', name: '上下文组装', collapsed: true }); expect(kinds.sort(), levelId).toEqual(['input.current', 'input.history', 'messages.build', 'system.prompt']);
    }
  });
  it('刚做完上一关：不给备好的，由工作台把自己搭的画布带过来；第一关从来不备', () => {
    for (const levelId of DEMO_READY_LEVELS) { expect(open(levelId, { passed: true }), levelId).toBeUndefined(); expect(open(levelId, { passed: true, saved: demoDraft('w', levelId, '小紫') }), levelId).toBeUndefined(); }
    expect(open('connect-model')).toBeUndefined(); const mine = demoDraft('w', 'compose-messages'); expect(open('connect-model', { saved: mine, passed: true })).toBe(mine);
  });
  it('这一关自己动过的画布，不管怎么进来都接着用', () => {
    const start = demoDraft('w', 'call-tools', '小紫'), system = start.graph.nodes.find(node => node.kind === 'system.prompt')!;
    const reworded = { ...start, graph: { ...start.graph, nodes: start.graph.nodes.map(node => node === system ? { ...node, config: { ...node.config, text: '你叫小紫，说话客气一点。' } } : node) } };
    const unwired = { ...start, graph: { ...start.graph, edges: start.graph.edges.slice(1) } }, further = { ...start, teachingState: { ...start.teachingState, guide: { task: 2, finished: false } } };
    for (const saved of [reworded, unwired, further]) for (const passed of [true, false]) expect(open('call-tools', { saved, passed })).toBe(saved);
  });
  it('没说员工是谁，工牌上写第一位的名字：演示脚本不引用剧情，自己记着一份，两边要一样', () => { expect(FIRST_NAME).toBe(employeeFor(DEFAULT_STAFF).name); });
  it('备好的画布没动过：换了员工，工牌上的名字跟着换；以前存下的旧画布也换成新的', () => {
    const start = demoDraft('w', 'call-tools', '小紫'); expect(open('call-tools', { saved: start })).toBe(start);
    expect(badge(open('call-tools', { saved: start, staff: '阿岚' }))).toContain('你叫阿岚');
    const old = { ...start, graph: { ...start.graph, nodes: start.graph.nodes.map(node => node.kind === 'system.prompt' ? { ...node, config: { ...node.config, text: DEMO_PLAN_SYSTEM } } : node) } };
    expect(badge(open('call-tools', { saved: old }))).toContain('你叫小紫');
  });
});

describe('演示回放：打招呼和凭印象答的两封信', () => {
  const ask = (content: string, tools: unknown[] = []) => demoScript({ messages: [{ role: 'user', content }], tools } as unknown as Parameters<typeof demoScript>[0]);
  const tool = { type: 'function', function: { name: 'read_webpage', description: '', parameters: {} } };
  it('第一关接电话线时的招呼有预设好的回话', () => { expect(ask(GREETING)?.text).toBe('听得到，线路很清楚。您请说。'); });
  it('第一、二关她还没查过资料：预设回信里没有价钱、克数、钟点；登记单照样通过核对', () => {
    const chat = (system: string, ...letters: string[]) => demoScript({ messages: [{ role: 'system', content: system }, ...letters.map(content => ({ role: 'user', content }))], tools: [] } as unknown as Parameters<typeof demoScript>[0])!.text!;
    const badge = '你叫小满，在 AI 驿站接待客人。', letters = [COMPOSE_LETTERS.badge, COMPOSE_LETTERS.form].map(item => item.text), asked = [COMPOSE_INPUTS[0]!, COMPOSE_INPUTS[1]!, COMPOSE_LETTERS.form.text];
    const form = chat(`${badge}\n${COMPOSE_FORMAT}`, ...asked), replies = [...[CONNECT_LETTERS.first, CONNECT_LETTERS.second].map(item => ask(item.text)!.text!), ...letters.map(item => chat(badge, item)), chat(badge, ...asked), form];
    for (const reply of replies) expect(reply).not.toMatch(/\d+\s*(?:克|元)|[一二三四五六七八九十]+点/);
    for (const space of ['', ' ', '　']) expect(chat(`你叫${space}DeepSeek，在 AI 驿站接待客人。`, COMPOSE_LETTERS.badge.text)).toContain('我叫DeepSeek');
    expect(MailingFormSchema.safeParse(JSON.parse(form)).success).toBe(true); expect((JSON.parse(form) as { reminders: string[] }).reminders).toHaveLength(3);
  });
  it('没有工具目录时她凭印象答，而且答错了：平信说成 100 克以内，码头线说成一天一班', () => {
    const [mailing, timetable] = [ask(TOOL_LETTERS.mailing.text)!.text!, ask(TOOL_LETTERS.timetable.text)!.text!];
    expect(mailing).toContain('100 克以内'); expect(mailing).not.toContain('20 克'); expect(timetable).toContain('一天就一班'); expect(timetable).not.toContain('07:30');
  });
  it('有工具目录就去取信里那一页：信里没写工具的名字，也认得出来', () => {
    for (const letter of [TOOL_LETTERS.mailing, TOOL_LETTERS.timetable]) { expect(letter.text).not.toContain('read_webpage'); expect(ask(letter.text, [tool])?.toolCalls).toEqual([{ name: 'read_webpage', arguments: { url: letter.text.match(/https:\/\/[a-zA-Z0-9/._-]+/)![0] } }]); }
  });
});

describe('演示回放：第四关的三封信', () => {
  const user = { role: 'user' as const, content: LOOP_LETTERS.moving.text }, tool = { type: 'function', function: { name: 'read_webpage', description: '', parameters: {} } };
  const ask = (messages: Message[], tools: unknown[] = [tool]) => demoScript({ messages, tools } as unknown as Parameters<typeof demoScript>[0]);
  const wanted = (reply: ReturnType<typeof ask>) => (reply?.toolCalls ?? []).map(call => (call.arguments as { url: string }).url);
  const back = (id: string, page: (typeof FORWARDING_CHAIN)[number]): Message[] => [
    { role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url: page.url }) } }] },
    { role: 'tool', tool_call_id: id, content: JSON.stringify({ sourceUrl: page.url, title: page.name, textContent: `${page.facts.map(fact => fact.sentence).join('')}\n\n${page.reference ?? ''}` }) },
  ];
  it('每次只要一份：先要信里那一份，读回来才知道下一份；全读回来就写资料卡', () => {
    const [move, form, renewal] = FORWARDING_CHAIN as [typeof FORWARDING_CHAIN[number], typeof FORWARDING_CHAIN[number], typeof FORWARDING_CHAIN[number]];
    expect(wanted(ask([user]))).toEqual([move.url]);
    expect(wanted(ask([user, ...back('a', move)]))).toEqual([form.url]);
    expect(wanted(ask([user, ...back('a', move), ...back('b', form)]))).toEqual([renewal.url]);
    const done = ask([user, ...back('a', move), ...back('b', form), ...back('c', renewal)]);
    expect(done?.toolCalls ?? []).toEqual([]);
    const cards = (JSON.parse(done!.text!) as { cards: { title: string; sourceUrl: string; answers: Record<string, unknown> }[] }).cards;
    expect(cards.map(card => card.sourceUrl)).toEqual([move.url, form.url, renewal.url]);
    expect(cards.map(card => card.answers)).toEqual(FORWARDING_CHAIN.map(page => Object.fromEntries(page.facts.map(fact => [fact.field, fact.answer]))));
    // 续办的信从第二份查起，只做两张卡。
    const renew = { role: 'user' as const, content: LOOP_LETTERS.renewal.text };
    expect(wanted(ask([renew]))).toEqual([form.url]);
    expect((JSON.parse(ask([renew, ...back('a', form), ...back('b', renewal)])!.text!) as { cards: unknown[] }).cards).toHaveLength(2);
  });
  it('任务 1 的信：先要《寄信须知》，看到取回的原文才答，数都照资料里的写；没看到就一直要这一份', () => {
    const letter = { role: 'user' as const, content: LOOP_LETTERS.mailing.text }, page = STATION_CABINET.mailing, call = { role: 'assistant' as const, content: null, tool_calls: [{ id: 'a', type: 'function' as const, function: { name: 'read_webpage', arguments: JSON.stringify({ url: page.url }) } }] };
    expect(wanted(ask([letter]))).toEqual([page.url]);
    // “新增上下文”没接上：第二次收到的还是那封信，或者只有自己的工具请求。
    expect(wanted(ask([letter, { role: 'assistant', content: '我去取。' }]))).toEqual([page.url]);
    const answer = ask([letter, call, { role: 'tool', tool_call_id: 'a', content: JSON.stringify({ sourceUrl: page.url, title: '寄信须知', textContent: '一封平信最重 20 克。' }) }]);
    expect(answer).toEqual({ text: expect.stringMatching(/一封平信最重 20 克.*加 1 元.*超过 60 克.*按包裹寄/) });
    const material = readFileSync(new URL('../../../packages/levels/materials/cabinet/mailing-rules.md', import.meta.url), 'utf8');
    for (const fact of ['20 克', '四张信纸', '加 1 元']) expect(material).toContain(fact);
  });
  it('直接点进第四关，第三关没查那次的回答也备好了，任务 1 有得比', () => {
    const { compare } = guidedLevel('build-loop')!.tasks[1]!;
    expect(trialRun(demoDraft('canvas', 'build-loop').teachingState, compare!.letter)?.text).toBe(ask([{ role: 'user', content: LOOP_LETTERS.mailing.text }], [])!.text);
    for (const id of ['compose-messages', 'call-tools'] as const) expect(readTrials(demoDraft('canvas', id).teachingState)).toEqual({});
  });
  it('资料没接回来，她看不到第一份，只会一直要第一份；没声明工具就说读不了', () => {
    expect(wanted(ask([user, { role: 'assistant', content: '我去取。' }]))).toEqual([FORWARDING_CHAIN[0]!.url]);
    expect(ask([user], [])?.text).toContain('没有声明任何工具');
  });
});
