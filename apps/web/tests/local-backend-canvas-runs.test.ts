import { afterEach, describe, expect, it } from 'vitest';
import { openDB } from 'idb';
import { fixtureAskedUrls, fixtureCards, fixtureCanvasService, fixtureCanvas, fixtureUnrolledGraph, fixtureEditor, canvasNode, canvasEdge, FIXTURE_WORKSPACE, teachFixtureCanvas, unlockFixturePrerequisites } from '../../../tests/fixtures/canvas';
import type { CanvasStartRequest } from '@agent-learning/contracts';
import { CANVAS_LEVEL_IDS, LOOP_CHAIN_TWO, TOOL_LETTERS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { FORWARDING, FORWARDING_CHAIN } from '../../../packages/levels/src/forwarding-chain';
import { STATION_CABINET } from '../../../packages/levels/src/station-cabinet';
import { gradeCanvasRun } from '../../../packages/evaluation/src/canvas';
import type { FixtureBehavior } from '../../../tests/fixtures/canvas';

type Harness = Awaited<ReturnType<typeof fixtureCanvasService>>;
const fixtures: Harness[] = [];
afterEach(async () => { for (const h of fixtures.splice(0)) { await h.close(); await h.remove(); } });
async function setup(options: Parameters<typeof fixtureCanvasService>[0] = {}) { const h = await fixtureCanvasService(options); fixtures.push(h); return h; }
const teach = teachFixtureCanvas;
const caseRequest = (h: Harness, levelId: string, caseId: string, value = fixtureCanvas(levelId)) => h.request(levelId, { kind: 'case', taskSetVersion: '11.0.0', caseId }, value);

describe('trusted persistent canvas Run and four public tasks', () => {
  it('runs all 1/1/1/1 tasks, accumulates only this method and evaluates with zero external calls', async () => {
    const h = await setup();
    for (const levelId of CANVAS_LEVEL_IDS) {
      await teach(h, levelId);
      const set = getCanvasTaskSet(levelId)!;
      for (const [index, task] of set.cases.entries()) {
        const run = await h.run(caseRequest(h, levelId, task.caseId));
        expect(run.status, JSON.stringify(run.report?.diagnostics)).toBe('completed');
        expect(run.persistence).toBe('durable');
        const before = h.counts(), result = await h.evaluate(run.runId);
        expect(h.counts()).toEqual(before);
        expect(result.judgment.outcome, JSON.stringify(result.judgment)).toBe('success');
        expect(result.progress.passed).toBe(index + 1);
        expect(result.progress.methodCompleted).toBe(index + 1 === set.cases.length);
        expect(result.progress.levelCompleted).toBe(false); // explicit fixture origin never grants production unlock
        expect(result.judgment.externalCalls).toEqual({ model: 0, tool: 0 });
        const [a, b] = await Promise.all([h.evaluate(run.runId), h.evaluate(run.runId)]);
        expect(a.judgment).toEqual(result.judgment); expect(b.judgment).toEqual(result.judgment); expect(h.counts()).toEqual(before);
        if (index + 1 < set.cases.length) expect((await h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, levelId)).completion).toBeNull();
      }
      const { completion } = await h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, levelId);
      expect(completion?.acceptedCases).toHaveLength(set.cases.length);
      expect(new Set(completion?.acceptedCases.map(c => c.methodHash)).size).toBe(1);
    }
    const db = await openDB(h.databaseName);
    expect(await db.count('accepted')).toBe(4); expect(await db.count('completions')).toBe(4); db.close();
  });
  it('unlocks practice rounds one by one, lets the final task go first, and never unlocks on the final teaching round', async () => {
    // 第四关也不用先做完练习；但两轮练习还是一轮一轮来。
    const h = await setup(); await unlockFixturePrerequisites(h, 'build-loop');
    expect((await h.service.teachingProgress('build-loop')).readyForCases).toBe(true);
    await expect(h.service.start(h.sessionId, h.request('build-loop', { kind: 'teaching', round: 2, currentInput: String(LOOP_CHAIN_TWO.input.task.currentInput), history: [] }))).rejects.toMatchObject({ code: 'TEACHING_ROUND_LOCKED' });
    await teach(h, 'build-loop');
    expect((await h.service.teachingProgress('build-loop')).readyForCases).toBe(true);
    expect((await h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, 'build-loop')).completion).toBeNull();
    expect((await h.service.levelState(h.sessionId, FIXTURE_WORKSPACE, 'build-loop')).passed).toBe(false);
  });
  it('lets a level of the new form go straight to its final task, as a solution carried back from the demo does', async () => {
    const h = await setup();
    expect(await h.service.levelState(h.sessionId, FIXTURE_WORKSPACE, 'connect-model')).toMatchObject({ passed: false, teaching: { completedRounds: 0, readyForCases: true } });
    const result = await h.evaluate((await h.run(caseRequest(h, 'connect-model', 'connect-second-letter'))).runId);
    expect(result.judgment.methodCompleted).toBe(true); expect(result.completion).toBeTruthy();
    expect((await h.service.levelState(h.sessionId, FIXTURE_WORKSPACE, 'connect-model')).passed).toBe(true);
    expect((await h.service.levelState(h.sessionId, FIXTURE_WORKSPACE, 'compose-messages')).available).toBe(true);
  });
  it('keeps accepted cases on failure, separates methods, and restores the exact old method progress', async () => {
    const behavior: { answer?: (body: unknown) => string } = {};
    const h = await setup({ behavior }); await teach(h, 'compose-messages');
    const a = await h.run(caseRequest(h, 'compose-messages', 'compose-transfer')); expect((await h.evaluate(a.runId)).progress.passed).toBe(1);
    behavior.answer = () => JSON.stringify({ destination: '码头镇', timesPerWeek: 3, lettersPerTime: 2, reminders: ['a', 'b', 'c'] });
    const bad = await h.run(caseRequest(h, 'compose-messages', 'compose-transfer')); const failure = await h.evaluate(bad.runId);
    expect(failure.judgment.outcome).toBe('failure'); expect(failure.judgment.diagnostics.some(d => d.code === 'PLAN_VALUE')).toBe(true); expect(failure.progress.passed).toBe(1);
    const failedPassedTask = await h.run(caseRequest(h, 'compose-messages', 'compose-transfer'));
    behavior.answer = () => 'not JSON';
    const retry = await h.run(caseRequest(h, 'compose-messages', 'compose-transfer')); expect((await h.evaluate(retry.runId)).progress.passed).toBe(1);
    const changed = fixtureCanvas('compose-messages'); changed.nodes.find(n => n.kind === 'system.prompt')!.config.text = 'a changed method';
    const compiled = await h.service.compile(h.sessionId, caseRequest(h, 'compose-messages', 'compose-transfer', changed));
    if (!compiled.ok) throw Error('compile');
    expect((await h.service.progress(h.sessionId, FIXTURE_WORKSPACE, 'compose-messages', compiled.method.methodHash)).passed).toBe(0);
    expect((await h.service.progress(h.sessionId, FIXTURE_WORKSPACE, 'compose-messages', a.method.methodHash)).passed).toBe(1);
    expect(failedPassedTask.input).toEqual(a.input);
    delete behavior.answer;
  });
  it('runs multiple LLMs for exploration but rejects formal single-call bypass and unwired history', async () => {
    const h = await setup(); await teach(h, 'connect-model'); await teach(h, 'compose-messages');
    const multiple = fixtureCanvas('connect-model'); multiple.nodes.push(canvasNode('second', 'llm.call', structuredClone(multiple.nodes.find(n => n.id === 'call')!.config)));
    multiple.edges = multiple.edges.filter(e => e.id !== 'answer'); multiple.edges.push(canvasEdge('serial', 'call', 'text', 'second', 'text'), canvasEdge('second-output', 'second', 'text', 'output', 'text'));
    const run = await h.run(caseRequest(h, 'connect-model', 'connect-second-letter', multiple)); expect(run.report?.calls.filter(c => c.kind === 'model')).toHaveLength(2);
    expect((await h.evaluate(run.runId)).judgment.diagnostics.map(d => d.code)).toContain('SINGLE_MODEL_REQUIRED');
    const ignored = fixtureCanvas('compose-messages'); ignored.edges = ignored.edges.filter(e => e.id !== 'history-compose');
    const ignoredRun = await h.run(caseRequest(h, 'compose-messages', 'compose-transfer', ignored));
    expect((await h.evaluate(ignoredRun.runId)).judgment.diagnostics.map(d => d.code)).toContain('HISTORY_ASSEMBLY_PATH');
  });
  it('makes start idempotent, checks expected identities, and keeps layout and task selection outside method identity', async () => {
    const h = await setup(); await teach(h, 'build-loop');
    // 第 2 轮练习（两份资料）和正式题（三份资料）用同一张图：方案相同，输入不同。
    const body = h.request('build-loop', { kind: 'teaching', round: 2, currentInput: String(LOOP_CHAIN_TWO.input.task.currentInput), history: [] }), before = h.counts();
    const [a, b] = await Promise.all([h.service.start(h.sessionId, body), h.service.start(h.sessionId, body)]); await h.service.drain();
    expect(a.handle.runId).toBe(b.handle.runId);
    const run = await h.service.getRun(h.sessionId, FIXTURE_WORKSPACE, a.handle.runId);
    // 两次开始只跑了一次：模型调用的次数就是这一次运行自己的。
    expect(h.counts().model - before.model).toBe(run.report!.calls.filter(call => call.kind === 'model').length);
    await expect(h.service.evaluate(h.sessionId, run.runId, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: `sha256:${'0'.repeat(64)}`, input: run.input, requestId: crypto.randomUUID(), editorState: fixtureEditor })).rejects.toMatchObject({ code: 'METHOD_MISMATCH' });
    const second = await h.service.compile(h.sessionId, caseRequest(h, 'build-loop', 'loop-chain-three'));
    if (!second.ok) throw Error('compile'); expect(second.method.methodHash).toBe(run.method.methodHash); expect(second.inputIdentity).not.toEqual(run.input);
    expect((await h.service.latest(h.sessionId, FIXTURE_WORKSPACE, caseRequest(h, 'build-loop', 'loop-chain-three'))).run).toBeNull();
    expect((await h.service.latest(h.sessionId, FIXTURE_WORKSPACE, body)).run?.runId).toBe(run.runId);
    await expect(h.service.evaluate(h.sessionId, run.runId, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: run.method.methodHash, input: second.inputIdentity, requestId: crypto.randomUUID(), editorState: fixtureEditor })).rejects.toMatchObject({ code: 'INPUT_MISMATCH' });
    const editor = { ...fixtureEditor, positions: { current: { x: 100, y: 200 } } };
    expect((await h.evaluate(run.runId, editor)).judgment.outcome).toBe('success');
    const secondRun = await h.run(caseRequest(h, 'build-loop', 'loop-chain-three')); const completed = await h.evaluate(secondRun.runId, editor);
    expect(completed.completion?.editorState).toEqual(editor);
    const stale = { ...body, target: { kind: 'case', taskSetVersion: '1.0.0', caseId: 'loop-chain-three' } } satisfies CanvasStartRequest;
    await expect(h.service.start(h.sessionId, stale)).rejects.toMatchObject({ code: 'TASK_VERSION_MISMATCH' });
  });
  it('rejects wrong answers or missing mechanisms in each of the four public cases without evaluation calls', async () => {
    const behavior: FixtureBehavior = {};
    const h = await setup({ behavior });
    for (const levelId of CANVAS_LEVEL_IDS) {
      behavior.answer = undefined; delete behavior.toolUrl; await teach(h, levelId);
      for (const task of getCanvasTaskSet(levelId)!.cases) {
        let value = fixtureCanvas(levelId);
        if (levelId === 'build-loop') value = fixtureUnrolledGraph();
        else if (levelId === 'call-tools') behavior.toolUrl = STATION_CABINET.mailing.url;
        else behavior.answer = () => levelId === 'connect-model' ? '' : JSON.stringify({ destination: '河湾', timesPerWeek: 3, lettersPerTime: 2, reminders: ['a', 'b', 'c'] });
        const run = await h.run(caseRequest(h, levelId, task.caseId, value));
        expect(run.status, JSON.stringify(run.report?.diagnostics)).toBe('completed');
        const before = h.counts(), result = await h.evaluate(run.runId); expect(result.judgment.outcome).toBe('failure'); expect(result.progress.passed).toBe(0); expect(h.counts()).toEqual(before);
        if (levelId === 'build-loop') { expect(result.judgment.diagnostics.map(d => d.code)).toContain('LOOP_BACKEDGE_REQUIRED'); expect(run.report?.outputs.result).toContain('cards'); }
      }
    }
  });
  it('checks only the filled-in request in the third level\'s first practice round, where nobody fetches yet', async () => {
    // 第三关任务 2：工具定义接上了，还没有 Tool Use，回答照旧接到出口。
    const behavior: FixtureBehavior = {};
    const h = await setup({ behavior }); await unlockFixturePrerequisites(h, 'call-tools');
    const formOnly = fixtureCanvas('call-tools');
    formOnly.nodes = formOnly.nodes.filter(node => node.kind !== 'tools.execute');
    formOnly.edges = [...formOnly.edges.filter(edge => edge.from.nodeId !== 'tool' && edge.to.nodeId !== 'tool'), canvasEdge('call-output', 'call', 'text', 'output', 'text')];
    const practice = (graph = formOnly) => h.request('call-tools', { kind: 'teaching', round: 1, currentInput: TOOL_LETTERS.mailing.text, history: [] }, graph);
    const codes = async (graph = formOnly) => { const run = await h.run(practice(graph)); return (await h.evaluate(run.runId)).judgment; };
    behavior.toolUrl = 'https://example.com/elsewhere';
    expect((await codes()).diagnostics.map(d => d.code)).toContain('TOOL_TARGET_URL');
    const plain = structuredClone(formOnly); plain.edges = plain.edges.filter(edge => edge.from.nodeId !== 'definitions');
    delete behavior.toolUrl;
    expect((await codes(plain)).diagnostics.map(d => d.code)).toContain('TOOL_REQUEST_REQUIRED');
    const passed = await codes();
    expect(passed.outcome, JSON.stringify(passed.diagnostics)).toBe('success'); expect(passed.teachingPassed).toBe(true);
  });
  it('detects forged call associations and absent transport proof, while persistent authentication rejects uploaded edits', async () => {
    const h = await setup(); await teach(h, 'build-loop');
    const run = await h.run(caseRequest(h, 'build-loop', 'loop-chain-three'));
    const saved = await h.store.get(run.runId); if (!saved?.payload) throw Error('payload');
    const forged = structuredClone(saved.payload); forged.evidence.toolCalls[0]!.result.tool_call_id = 'invented-tool-call';
    expect(gradeCanvasRun(forged, getCanvasTaskSet('build-loop')!.cases[0]!).diagnostics.map(d => d.code)).toContain('TOOL_SOURCE_INVALID');
    const missing = structuredClone(saved.payload); missing.calls = missing.calls.filter(c => c.record.kind !== 'tool');
    expect(gradeCanvasRun(missing, getCanvasTaskSet('build-loop')!.cases[0]!).outcome).toBe('inconclusive');
    expect((await h.evaluate(run.runId)).judgment.outcome).toBe('success');
  });
  it('第四关看完再回：取回来、绕回去、写了回信就过；差在哪一步，就只说哪一步', async () => {
    const behavior: FixtureBehavior = {}, h = await setup({ behavior }); await unlockFixturePrerequisites(h, 'build-loop');
    const { url } = STATION_CABINET.mailing;
    const judge = async (graph = fixtureCanvas('build-loop')) => {
      const run = await h.run(h.request('build-loop', { kind: 'teaching', round: 1, currentInput: TOOL_LETTERS.mailing.text, history: [] }, graph)); expect(run.status, JSON.stringify(run.report?.diagnostics)).toBe('completed');
      const before = h.counts(), { judgment } = await h.evaluate(run.runId); expect(h.counts()).toEqual(before);
      return { outcome: judgment.outcome, passed: judgment.teachingPassed, summary: judgment.summary, codes: judgment.diagnostics.map(d => d.code), calls: run.report!.calls.map(call => call.kind) };
    };
    // 没去取就回了信。
    behavior.toolPlan = () => [];
    expect(await judge()).toMatchObject({ outcome: 'failure', codes: ['REPLY_WITHOUT_READING'], summary: '这一次她没去取《寄信须知》就回了信。再点“运行”试一次；还是这样，看看“工具定义”接到 LLM Call 没有。' });
    delete behavior.toolPlan;
    // 取了，可还是第三关的接法：没有循环历史，Tool Use 做完就结束了。（有循环历史、只是“继续”没接，开跑前就拦下了。）
    const once = fixtureCanvas('call-tools'); once.edges = [...once.edges.filter(edge => edge.id !== 'tool-output'), canvasEdge('call-output', 'call', 'text', 'output', 'text'), canvasEdge('fetch', 'call', 'next', 'tool', 'enter', 'control'), canvasEdge('end', 'tool', 'next', 'output', 'enter', 'control')];
    expect(await judge(once)).toMatchObject({ outcome: 'failure', codes: ['REPLY_NOT_CALLED_AGAIN'], summary: '资料取回来了，可没人再叫她一次。看看收工具结果的那张“更新本轮上下文”，“继续”接到循环历史的“再次执行”没有。', calls: ['model', 'tool'] });
    // 绕回去了，可“新增上下文”接的是别的消息，取回的资料她没看到。
    const blind = fixtureCanvas('build-loop'); blind.edges = blind.edges.map(edge => edge.id === 'append-history' ? canvasEdge('append-history', 'compose', 'messages', 'history', 'update') : edge);
    behavior.toolPlan = body => body.messages.filter(message => message.role === 'user').length > 1 ? [] : [url];
    expect(await judge(blind)).toMatchObject({ outcome: 'failure', codes: ['REPLY_NOT_SHOWN'], summary: '她又被叫了一次，可消息里没有取回的资料。看看“新增上下文”那根线接上没有。' });
    // 两张“更新”都没放：转回去了，本轮新增上下文里是空的，她看到的还是原来那几条。说的是同一句。
    const bare = fixtureCanvas('build-loop'), gone = new Set(['said', 'got']); bare.nodes = bare.nodes.filter(node => !gone.has(node.id));
    bare.edges = [...bare.edges.filter(edge => !gone.has(edge.from.nodeId) && !gone.has(edge.to.nodeId)), canvasEdge('judge', 'call', 'next', 'predicate', 'enter', 'control'), canvasEdge('back', 'tool', 'next', 'history', 'repeat', 'control')];
    let asked = 0; behavior.toolPlan = () => asked++ ? [] : [url];
    expect(await judge(bare)).toMatchObject({ outcome: 'failure', codes: ['REPLY_NOT_SHOWN'] });
    // 取的是别的，《寄信须知》没读到。
    behavior.toolPlan = body => fixtureAskedUrls(body).length ? [] : [STATION_CABINET.parcels.url];
    expect(await judge()).toMatchObject({ outcome: 'failure', codes: ['CHAIN_PAGE_MISSING'], summary: '《寄信须知》这次没有读到。它的网址就在信里。' });
    // 多猜了一个不存在的网址，不挡。回信里没写“20 克”，也算过：数字对不对不核对。
    behavior.toolPlan = body => fixtureAskedUrls(body).length ? [] : [url, 'https://yizhan.example/notice/guess0000'];
    expect(await judge()).toMatchObject({ outcome: 'success', passed: true, codes: [], calls: ['model', 'tool', 'tool', 'model'] });
    // 同一份读了两遍，不扣。
    behavior.toolPlan = body => fixtureAskedUrls(body).length >= 2 ? [] : [url];
    expect(await judge()).toMatchObject({ outcome: 'success', codes: [], calls: ['model', 'tool', 'model', 'tool', 'model'] });
    // 最后那次回复是空的，不算回了信。
    behavior.toolPlan = undefined; behavior.answer = body => fixtureAskedUrls(body).length ? '' : null;
    expect((await judge()).outcome).toBe('failure');
  }, 120_000);
  it('第四关顺着查：猜错一个网址不挡，卡上多写不扣；一次要齐、少读一份、卡写错都不过', async () => {
    const behavior: FixtureBehavior = {}, h = await setup({ behavior }); await teach(h, 'build-loop');
    const urls = FORWARDING_CHAIN.map(page => page.url), all = Object.fromEntries(FORWARDING_CHAIN.flatMap(page => page.facts.map(fact => [fact.field, fact.answer])));
    const judge = async () => {
      const run = await h.run(caseRequest(h, 'build-loop', 'loop-chain-three')); expect(run.status, JSON.stringify(run.report?.diagnostics)).toBe('completed');
      const before = h.counts(), result = await h.evaluate(run.runId); expect(h.counts()).toEqual(before);
      return { outcome: result.judgment.outcome, codes: result.judgment.diagnostics.map(d => d.code), messages: result.judgment.diagnostics.map(d => d.message), run };
    };
    const written = (cards: (asked: string[]) => unknown) => (body: Parameters<NonNullable<FixtureBehavior['answer']>>[0]) => { const asked = fixtureAskedUrls(body); return urls.every(url => asked.includes(url)) ? JSON.stringify({ cards: cards(asked) }) : null; };

    // 一次就把三份一起要了（后两份是猜的）：三份都读到了，卡也对，可不是顺着查的。第 1 次回复 3 条请求，以前会被“每次最多两条”拦下，现在照样执行。
    behavior.toolPlan = body => fixtureAskedUrls(body).length ? [] : urls;
    const guessed = await judge(); expect(guessed.outcome).toBe('failure'); expect(guessed.codes).toEqual(['CHAIN_FOLLOW_REQUIRED', 'CHAIN_FOLLOW_REQUIRED']);
    expect(guessed.messages[0]).toContain('《转寄单填写说明》的网址信里没有，要先读到《搬家转寄办法》才知道');
    // 读了两份就回信：第三份没读到，卡也少一张。
    behavior.toolPlan = body => fixtureAskedUrls(body).length >= 2 ? [] : null;
    const short = await judge(); expect(short.outcome).toBe('failure'); expect(short.codes).toContain('CHAIN_PAGE_MISSING');
    expect(short.messages.find(message => message.includes('《转寄续办办法》这次没有读到'))).toContain('它的网址写在《转寄单填写说明》里');
    // 第一次除了信里那一份，还猜了一个不存在的网址：那一条读不到，运行不作废，后面照样顺着查，能过。4 次工具调用正好用完。
    behavior.toolPlan = body => fixtureAskedUrls(body).length ? null : [urls[0]!, 'https://yizhan.example/notice/guess0000'];
    const tolerant = await judge(); expect(tolerant.outcome, JSON.stringify(tolerant.messages)).toBe('success');
    const saved = await h.store.get(tolerant.run.runId); expect(saved?.payload?.evidence.toolCalls.map(call => call.result.status)).toEqual(['success', 'error', 'success', 'success']);
    delete behavior.toolPlan;
    // 每张卡把六项都抄上：多写不扣，只核对这份资料自己的两项。
    behavior.answer = written(asked => fixtureCards(asked).map(card => ({ ...card, answers: all })));
    expect((await judge()).outcome).toBe('success');
    // 第三份的卡把钱数写错。
    behavior.answer = written(asked => fixtureCards(asked).map(card => card.sourceUrl === FORWARDING.renewal.url ? { ...card, answers: { ...card.answers, renewalFee: 3 } } : card));
    const wrong = await judge(); expect(wrong.outcome).toBe('failure'); expect(wrong.codes).toEqual(['CARD_ANSWER']); expect(wrong.messages[0]).toContain('《转寄续办办法》这张卡的 answers.renewalFee 现在是 3，应该是 2');
    // 卡片外面包了代码块：不是纯 JSON。
    behavior.answer = written(asked => fixtureCards(asked)); const plain = behavior.answer;
    behavior.answer = body => { const text = plain(body); return text === null ? null : '```json\n' + text + '\n```'; };
    expect((await judge()).codes).toEqual(['CARDS_JSON']);
  }, 120_000);
  it('retains complete long tool bodies through both practice rounds and the three-page chain', async () => {
    const h = await setup({ behavior: { pageTextCharacters: 45_000 } }); await teach(h, 'build-loop');
    const run = await h.run(caseRequest(h, 'build-loop', 'loop-chain-three'));
    expect(run.status, JSON.stringify(run.report?.diagnostics)).toBe('completed'); expect((await h.evaluate(run.runId)).judgment.outcome).toBe('success');
    const bodySizes = h.requests.filter(r => r.body).map(r => Buffer.byteLength(JSON.stringify(r.body)));
    expect(Math.max(...bodySizes)).toBeGreaterThan(130_000); expect(Math.max(...bodySizes)).toBeLessThan(512 * 1024);
    const saved = await h.store.get(run.runId); expect(saved?.payload?.evidence.toolCalls).toHaveLength(3);
    for (const call of saved!.payload!.evidence.toolCalls) if (call.result.status === 'success') expect(JSON.stringify(call.result.value).length).toBeGreaterThan(45_000);
  });
});
