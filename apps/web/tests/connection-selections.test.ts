// 一个页面会话里，每个文档（关卡）的每个绑定各选各的连接。换关时相同的连接带过去一次，别的都要重新连接。
import { afterEach, expect, it } from 'vitest';
import type { CanvasGraph, CanvasRunView, CanvasStartRequest, ConnectionScope, ConnectionTarget, CredentialBindingStatus } from '@agent-learning/contracts';
import { canvasEdge, canvasNode, fixtureCanvas, fixtureModel } from '../../../tests/fixtures/canvas';
import { localBackendFixture } from './local-backend-fixture';

const open: { close(): Promise<void> }[] = [];
afterEach(async () => { for (const item of open.splice(0)) await item.close(); });
const connection = (id: string, patch: object = {}) => ({ id, provider: 'deepseek', endpoint: fixtureModel.endpoint, model: fixtureModel.model, options: { ...fixtureModel.options }, ...patch });
type Connection = ReturnType<typeof connection>;

async function setup() {
  const h = await localBackendFixture(); open.push(h);
  const activate = (documentKey: string) => h.ok<ConnectionScope>('/canvas/connection-scope', { workspaceId: h.workspaceId, sessionId: h.session.sessionId, documentKey });
  const at = (scope: ConnectionScope, bindingId: string, selectionVersion = 1): ConnectionTarget => ({ ...scope, bindingId, selectionVersion });
  const select = async (target: ConnectionTarget, value: Connection) => (await h.ok<{ binding: CredentialBindingStatus | null }>('/canvas/connection', { target, connection: value })).binding;
  const bind = async (target: ConnectionTarget, value: Connection, secret: string) => (await h.ok<{ binding: CredentialBindingStatus }>('/canvas/connection-bind', { target, connection: value, secret })).binding;
  const refused = async (target: ConnectionTarget, value: Connection) => { const response = await h.send('/canvas/connection-bind', { target, connection: value, secret: 'dummy-refused' }); expect(response.status).toBe(403); expect(JSON.stringify(response.body)).toContain('CONNECTION_SCOPE'); };
  const status = async (target: ConnectionTarget) => (await h.ok<{ binding: CredentialBindingStatus | null }>('/canvas/connection-status', target)).binding;
  const request = (bindings: CredentialBindingStatus[], graph: CanvasGraph = fixtureCanvas('connect-model')): CanvasStartRequest => ({ ...h.request('connect-model', { kind: 'teaching', round: 1, currentInput: '解释 Agent', history: [] }, graph), bindingRefs: bindings.map(item => ({ bindingId: item.bindingId, generation: item.generation })) });
  const run = (bindings: CredentialBindingStatus[], graph?: CanvasGraph): Promise<CanvasRunView> => h.run(request(bindings, graph));
  return { ...h, activate, at, select, bind, refused, status, startRequest: request, runWith: run };
}

it.each(['same', 'different'] as const)('two model components keep their own account and generation (%s settings)', async settings => {
  const h = await setup(), a = connection('account-a'), b = connection('account-b', settings === 'same' ? {} : { endpoint: 'https://second.example/v1', model: 'second-fixture', options: { temperature: 0.2 } });
  const scope = await h.activate('L1'), first = h.at(scope, 'model'), second = h.at(scope, 'second');
  await h.select(first, a); await h.select(second, b);
  await h.refused(first, b);
  // 先连 B 再连 A：结果只跟目标走，和设置是否相同无关。
  const boundB = await h.bind(second, b, 'dummy-account-B'), boundA = await h.bind(first, a, 'dummy-account-A');
  expect(h.counts()).toEqual({ model: 0, tool: 0 });
  const graph = fixtureCanvas('connect-model');
  graph.bindings.push({ ...fixtureModel, bindingId: 'second', endpoint: b.endpoint, model: b.model, options: b.options });
  graph.nodes.push(canvasNode('second', 'llm.call', { ...graph.nodes.find(node => node.id === 'call')!.config, bindingId: 'second' }));
  graph.edges = graph.edges.filter(edge => edge.id !== 'answer');
  graph.edges.push(canvasEdge('serial', 'call', 'text', 'second', 'text'), canvasEdge('last', 'second', 'text', 'output', 'text'));
  expect((await h.runWith([boundA, boundB], graph)).report?.status).toBe('completed');
  expect(h.requests.map(item => item.url)).toEqual([`${a.endpoint}/chat/completions`, `${b.endpoint}/chat/completions`]);
  expect(h.requests[0]!.body).toMatchObject({ model: a.model }); expect(h.requests[1]!.body).toMatchObject({ model: b.model });
  // B 改用 A 的账号：A 不受影响，旧的 B 授权不能再用。
  const again = h.at(scope, 'second', 2); await h.select(again, a);
  expect((await h.bind(again, a, 'dummy-account-A')).bindingId).toBe('second');
  expect(await h.status(first)).toEqual(boundA);
  expect((await h.send('/runs', h.startRequest([boundA, boundB], graph))).status).not.toBe(200);
  expect(h.counts().model).toBe(2);
});

it('refuses a bind for another scope, an old selection or changed settings, and leaves other targets alone', async () => {
  const h = await setup(), one = connection('one'), scope = await h.activate('L1'), target = h.at(scope, 'model');
  expect((await h.send('/canvas/connection', { connection: one })).status).toBe(400);
  await h.select(target, one);
  for (const patch of [{ workspaceId: crypto.randomUUID() }, { sessionId: crypto.randomUUID() }, { documentKey: 'L2' }, { scopeId: crypto.randomUUID() }, { bindingId: 'other' }]) await h.refused({ ...target, ...patch }, one);
  // 改成别的再改回来，也算换过了：旧版本号不能再用。
  await h.select({ ...target, selectionVersion: 2 }, { ...one, model: 'changed' });
  await h.select({ ...target, selectionVersion: 3 }, one);
  await h.refused(target, one);
  expect((await h.send('/canvas/connection', { target, connection: one })).status).toBe(403);
  const current = h.at(scope, 'model', 3); await h.bind(current, one, 'dummy-account-A');
  const next = h.at(await h.activate('L2'), 'model'); await h.select(next, connection('other-account'));
  expect(await h.status(next)).toBeNull();
  await h.refused(current, one);
  expect(h.counts()).toEqual({ model: 0, tool: 0 });
});

it('carries an identical bound connection into the next level once, and revokes what the next level does not take', async () => {
  const h = await setup(), model = connection('model'), spare = connection('account-spare');
  const first = await h.activate('L1');
  expect(await h.select(h.at(first, 'model'), model)).toBeNull(); await h.select(h.at(first, 'spare'), spare);
  const binding = await h.bind(h.at(first, 'model'), model, 'dummy-carry-A'); await h.bind(h.at(first, 'spare'), spare, 'dummy-carry-B');
  // 第二关用同一个绑定、同样的设置：授权直接接过来，key 不经过页面。
  const second = h.at(await h.activate('L2'), 'model'), taken = await h.send('/canvas/connection', { target: second, connection: model });
  expect(taken.body.binding).toEqual(binding); expect(JSON.stringify(taken.body)).not.toContain('dummy-carry');
  expect(await h.status(second)).toEqual(binding);
  expect((await h.runWith([binding])).report?.status).toBe('completed');
  // 第二关没有用 spare，再换一关它就作废了。设置改过的也不接。
  const third = await h.activate('L3');
  expect(await h.select(h.at(third, 'spare'), spare)).toBeNull();
  expect(await h.select(h.at(third, 'model'), { ...model, model: 'changed-model' })).toBeNull();
  expect((await h.send('/runs', h.startRequest([binding]))).status).not.toBe(200);
});

it('copies a carried fresh connection to a rebuilt component, but never across accounts or when it is ambiguous', async () => {
  const h = await setup(), first = await h.activate('L1');
  await h.select(h.at(first, 'model'), connection('model')); await h.bind(h.at(first, 'model'), connection('model'), 'dummy-copy-A');
  // 第二关重新放了一个 LLM Call：绑定是新的，设置一样，授权复制过去。
  const second = await h.activate('L2'), copied = await h.select(h.at(second, 'rebuilt'), connection('rebuilt'));
  expect(copied).toMatchObject({ bindingId: 'rebuilt', state: 'bound' });
  const graph = fixtureCanvas('connect-model');
  graph.bindings = graph.bindings.map(binding => ({ ...binding, bindingId: 'rebuilt' }));
  graph.nodes = graph.nodes.map(node => node.kind === 'llm.call' ? { ...node, config: { ...node.config, bindingId: 'rebuilt' } } : node);
  expect((await h.runWith([copied!], graph)).report?.status).toBe('completed');
  // 保存过的连接是另一个账号，设置相同也不复制。
  expect(await h.select(h.at(second, 'saved'), connection('account-b'))).toBeNull();
  const third = await h.activate('L3');
  expect(await h.select(h.at(third, 'another'), connection('another'))).toMatchObject({ bindingId: 'another', state: 'bound' });
  // 带过来两个都合适时分不清该用哪个，就都不复制。
  await h.select(h.at(third, 'rebuilt'), connection('rebuilt'));
  const fourth = await h.activate('L4');
  expect(await h.select(h.at(fourth, 'brand-new'), connection('brand-new'))).toBeNull();
  expect(await h.select(h.at(fourth, 'another'), connection('another'))).toMatchObject({ bindingId: 'another', state: 'bound' });
});
