import { afterEach, expect, it } from 'vitest';
import { DraftSchema, MAX_MODEL_OUTPUT_TOKENS, SESSION_CURRENT_BUDGET, SolutionSpecSchema } from '@agent-learning/contracts';
import { evidenceConfiguration } from '../../packages/authoring/src';
import { advanceSessionSolution, importBuildLoopToSession, sessionControlLevel, sessionRoundReference } from '../../packages/levels/src';
import { planBudgetMigration } from '../../apps/web/src/workspace/output-budget-migration';
import { IndexedWorkspace } from '../../apps/web/src/workspace/store';
import { buildLoopCompletion } from '../fixtures/level04/completion';
import { sessionPage, sessionWire } from '../fixtures/level05/page';

const closes: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of closes.splice(0).reverse()) await close(); });
async function open() { const wire = sessionWire(), page = await sessionPage({ wire }); closes.push(page.close); return { page, wire }; }
const call = (solution: ReturnType<typeof sessionRoundReference>) => solution.agents[0]!.flow.nodes.find(node => node.kind === 'llm.call')!;

it('第五关的方案从第四关通过的那一份开始，只带一次；没做完的方案留着，会话是空的', async () => {
  const workspace = new IndexedWorkspace(crypto.randomUUID()); closes.push(() => workspace.close());
  const completion = buildLoopCompletion(), initial = await workspace.openDraft(sessionControlLevel, [completion]);
  expect(initial.baseSnapshotId).toBe(completion.snapshotId); expect(initial.solution).toEqual(importBuildLoopToSession(completion)); expect(initial.solution.bindings).toEqual(completion.evaluationSnapshot.bindings);
  expect(await (await workspace.db).getAll('agentSessions')).toEqual([]);
  initial.solution = advanceSessionSolution(importBuildLoopToSession(completion), 2); await workspace.saveDraft(initial, initial.revision);
  expect((await workspace.openDraft(sessionControlLevel, [completion])).solution).toEqual(initial.solution);
  // 进任务 2，不替学习者放组件，也不拆线。
  expect(initial.solution).toEqual(importBuildLoopToSession(completion));
});

it.each([32768, 512])('回复上限换成现行的预算以后，实际发出去的是选定的 %i，别的上限不变', async tokens => {
  const { page, wire } = await open();
  const draft = DraftSchema.parse({ storageVersion: '1.0.0', draftId: 'wire-draft', levelId: 'session-control', levelVersion: sessionControlLevel.version, solution: page.solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: '2026-11-03T00:00:00Z', editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionBudget: 6, sessionRound: 5 } } });
  const solution = SolutionSpecSchema.parse(planBudgetMigration(draft, 'workspace/session-control/wire-draft', 'session-control')!.solution);
  expect(solution.agents[0]!.flow.nodes.filter(node => node.kind === 'llm.call').every(node => node.config.maxOutputTokens === 32768)).toBe(true);
  call(solution).config.maxOutputTokens = tokens;
  const policy = { budgetPolicy: SESSION_CURRENT_BUDGET }, before = await page.control.compile(page.request()), after = await page.control.compile(page.request(solution, policy));
  expect(after.configuration!.limits).toEqual({ ...before.configuration!.limits, maxOutputTokens: MAX_MODEL_OUTPUT_TOKENS });
  await page.control.create('A', 'mailing'); await page.runTask(await page.configure(solution, policy), '任务');
  expect(wire.bodies.map(body => body.max_tokens)).toEqual([tokens]);
  const invalid = structuredClone(solution); call(invalid).config.maxOutputTokens = MAX_MODEL_OUTPUT_TOKENS + 1; expect((await page.control.compile(page.request(invalid, policy))).result.ok).toBe(false);
});

it.each([2, 6, 8])('预检不产生运行，也不发请求；启动用的就是预检算出来的那份配置（每次最多 %i 次模型）', async maxModelCalls => {
  const { page, wire } = await open(), a = await page.control.create('A', 'mailing'), b = await page.control.create('B', 'timetable');
  const other = await page.control.compile(page.request(page.solution, { maxModelCalls, currentInput: '另一个会话完全不同的任务' })); await page.control.select(a.agentSessionId);
  const result = await page.control.compile(page.request(page.solution, { maxModelCalls }));
  if (!result.result.ok || !result.configuration) throw Error('Expected actual successful compilation');
  expect(other.configurationFingerprint).toBe(result.configurationFingerprint); expect(result.configuration.limits.maxModelCalls).toBe(maxModelCalls);
  expect(result.result.code.length).toBeGreaterThan(0); expect(result.result.sourceMap.entries.length).toBeGreaterThan(0); expect(result.result.program.dependencies.some(item => item.id === 'execution-profile/session-control')).toBe(true);
  expect(page.backend.active()).toBe(false); expect(page.archive(b.agentSessionId).inputs).toEqual([]); expect(wire.requests).toEqual([]);
  await page.runTask(await page.configure(page.solution, { maxModelCalls }), '实际启动的文字不影响指纹', a.agentSessionId);
  const archive = await page.stored(a.agentSessionId); expect(evidenceConfiguration(archive, archive.evidence.find(item => item.envelope.payload.kind === 'report')!)).toEqual(result.configuration);
  // 存下来的是精简形式：配置只列一次，不在每条记录里重复。
  expect(archive.configurations?.map(entry => entry.configurationFingerprint)).toEqual([result.configurationFingerprint]); expect(archive.evidence.every(item => item.envelope.payload.program === undefined && !('configuration' in item.content))).toBe(true);
});

it('接线没接完、连接没填完：指出哪里不对，不给可用的指纹', async () => {
  const { page, wire } = await open(), half = sessionRoundReference(importBuildLoopToSession(buildLoopCompletion()), 2);
  // 拿出来接了一半：接着线了，就照样要查。
  delete half.agents[0]!.flow.nodes.find(node => node.id === 'session-save-tool')!.inputs.response;
  const missing = await page.control.compile(page.request(half, { budgetPolicy: SESSION_CURRENT_BUDGET })); expect(missing).toMatchObject({ result: { ok: false }, configurationFingerprint: null, configuration: null }); expect(missing.result.diagnostics.some(item => item.nodeId === 'session-save-tool')).toBe(true);
  const unfinished = structuredClone(page.solution), model = unfinished.bindings.find(binding => binding.kind === 'model')!; if (model.kind !== 'model') throw Error('model'); model.endpoint = 'https://';
  const invalid = await page.control.compile(page.request(unfinished)); expect(invalid.result.ok).toBe(false); expect(invalid.result.diagnostics.some(item => item.path.includes('endpoint'))).toBe(true); expect(invalid.configurationFingerprint).toBeNull();
  // 没试过的型号不拦，能不能用由服务商说了算。
  const unknown = structuredClone(page.solution), other = unknown.bindings.find(binding => binding.kind === 'model')!; if (other.kind !== 'model') throw Error('model'); other.model = 'unverified-model';
  expect((await page.control.compile(page.request(unknown))).result.ok).toBe(true); await expect(page.control.compile(page.request(page.solution, { bindingRefs: [] }))).rejects.toMatchObject({ code: 'SESSION_SCOPE' });
  // 每次运行调用模型几次，范围由这一关自己定：第五关是 2–8。
  for (const maxModelCalls of [1, 9]) await expect(page.control.compile(page.request(page.solution, { maxModelCalls })).then(value => { if (!value.result.ok) throw Error('refused'); })).rejects.toThrow(); expect(wire.requests).toEqual([]);
});

it('方案改了指纹就变；拿旧指纹或换过的连接启动会被拒绝，不发请求', async () => {
  const { page, wire } = await open(); await page.control.create('A', 'mailing'); const configuration = await page.configure(), input = await page.control.submit('任务');
  const changed = structuredClone(page.solution); call(changed).config.maxOutputTokens = 4095; expect((await page.control.compile(page.request(changed))).configurationFingerprint).not.toBe(configuration.configurationFingerprint);
  await expect(page.control.start({ ...configuration, solution: changed }, input.inputId)).rejects.toThrow('fingerprint'); expect(page.control.getSnapshot().canStart).toBe(true);
  const { generation } = await page.connect(2);
  await expect(page.control.compile(page.request())).rejects.toThrow('generation'); await expect(page.control.start(configuration, input.inputId)).rejects.toThrow('generation'); expect(page.control.getSnapshot().errorFeedback?.action).toBe('rebind');
  const current = await page.control.compile(page.request(page.solution, { bindingRefs: page.bindingRefs.map(ref => ref.bindingId === 'model' ? { ...ref, generation } : ref) })); expect(current.configurationFingerprint).toBe(configuration.configurationFingerprint); expect(wire.requests).toEqual([]);
});
