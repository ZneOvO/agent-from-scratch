/* global indexedDB, window, document, fetch */
import { createNative, expect, assert, pause } from './common.mjs';
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';

const s = await createNative(process.argv[2], 'session');
const stored = table => s.readStore('agent-learning-workspace-v2', table);
const draft = async () => (await stored('drafts')).find(d => d.levelId === 'session-control');
const tab = name => s.page.getByRole('tab', { name, exact: true }).click();
const queueText = '原生恢复后保持暂停的队列项';
const generations = [];
const poll = { timeout: 30000, intervals: [250, 500, 1000] };
let generation, modelNodes, businessWorkspace, warmRuns, warmHistory;

async function launch() {
  await s.launch();
  const baseline = await s.get('/fixture-counts');
  assert.deepEqual(baseline, { fixture: { model: 0, tool: 0 }, external: { model: 0, webpage: 0 } });
  generation = { index: generations.length + 1, pid: s.child.pid, baseline, expected: { model: 0, tool: 0 }, checks: [] };
  generations.push(generation);
  await counts('service-launch');
}
async function counts(phase) {
  const actual = await s.get('/fixture-counts');
  generation.checks.push({ phase, at: new Date().toISOString(), expected: { ...generation.expected }, actual });
  await s.json('fixture-count-generations.json', generations);
  assert.deepEqual(actual.fixture, generation.expected, `unexpected dispatch at ${phase}, service generation ${generation.index}`);
  assert.deepEqual(actual.external, { model: 0, webpage: 0 });
  assert.deepEqual(s.external, []);
  return actual;
}
async function cooldown(label) {
  // Real wall-clock cooldown, never a server/rate-limit override. No active Run.
  console.log(`WAIT actual 61 s rate window before ${label}`);
  await pause(30000);
  console.log(`WAIT remaining 31 s before ${label}`);
  await pause(31000);
  await counts(`cooldown-${label}`);
}
async function select(name) {
  await tab('Session 会话');
  await s.page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click();
  await expect(s.page.locator('.session-main h3').first()).toHaveText(name);
}
async function create(name, topic) {
  await s.button('新建会话').click();
  const dialog = s.page.getByRole('dialog', { name: '新建独立会话' });
  await dialog.getByLabel('会话名称').fill(name);
  await dialog.getByLabel('主题').selectOption(topic);
  await dialog.getByRole('button', { name: '确认保存', exact: true }).click();
  await expect(dialog).not.toBeVisible();
}
async function modelEntries() {
  const entries = s.page.locator('.session-model-connections [data-configure-model]');
  await expect(entries).toHaveCount(modelNodes.length);
  assert.deepEqual((await entries.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-configure-model')))).sort(), modelNodes.map(node => node.id).sort());
}
async function bind() {
  await tab('内核编辑');
  await modelEntries();
  for (const node of modelNodes) {
    await s.page.locator(`[data-configure-model=${JSON.stringify(node.id)}]`).click();
    await expect(s.page.getByRole('dialog', { name: `LLM Call · ${node.id}`, exact: true })).toBeVisible();
    await s.button('新连接').click();
    await s.page.getByLabel('API key', { exact: true }).fill(`invalid-g01-native-${node.id}`);
    await s.page.locator('[data-action=save-component-connection]').click();
    await expect(s.page.locator('.connection-phase')).toHaveText('已绑定');
    await s.button('返回内核').click();
  }
  await tab('Session 会话');
  await counts('component-bind-no-dispatch');
}
async function recoveryFinished(activeRunId = null) {
  // Tutorial entry readiness precedes controller.recover(). These are actual
  // controller UI/lease barriers; SSE activity makes networkidle inappropriate.
  await expect(s.page.locator('.session-status')).toContainText(activeRunId ? '正在运行' : /空闲|已保存 \/ 暂停待办|运行完成|已停止|运行失败|运行中断/, { timeout: 30000 });
  await expect(s.page.locator('p[role="status"]').filter({ hasText: /^会话恢复：/ })).toHaveCount(0);
  await expect.poll(async () => {
    const leases = await stored('workspaceLeases');
    if (!activeRunId) return !leases.some(row => row.ownerId);
    return leases.some(row => row.ownerId && row.workspaceId === businessWorkspace && row.lease?.runId === activeRunId);
  }, poll).toBe(true);
  if (activeRunId) await expect(s.button('停止当前工作区任务')).toBeVisible();
}
function stableRun(row) {
  assert(row.request, `persisted start request missing for ${row.runId}`);
  const { connectionGeneration: _generation, ...identity } = row.response.state.connection;
  return { runId: row.runId, request: row.request, identity };
}
const stableRuns = rows => rows.map(stableRun).sort((a, b) => a.runId.localeCompare(b.runId));
const budget = row => {
  assert(row.response.report, `actual report missing for ${row.runId}`);
  return { modelCalls: row.response.report.budget.modelCalls, toolCalls: row.response.report.budget.toolCalls };
};
async function history(sessionIds) {
  const [sessions, heads, groups, blobs, evidence] = await Promise.all(['agentSessions', 'sessionHeads', 'sessionGroups', 'sessionBlobs', 'sessionEvidence'].map(stored));
  return sessionIds.map(id => {
    const session = sessions.find(row => row.agentSessionId === id), head = heads.find(row => row.agentSessionId === id);
    assert(session && head && head.groupIds.length > 0, `nonempty saved history required for ${id}`);
    const actualGroups = head.groupIds.map(groupId => {
      const group = groups.find(row => row.messageGroupId === groupId), blob = group && blobs.find(row => row.digest === group.digest);
      assert(group && blob, 'saved group must resolve to its actual persisted content');
      const content = blob.content;
      assert.equal(content.agentSessionId, id);
      assert.equal(content.workspaceId, businessWorkspace);
      assert(content.messages.length > 0 && content.runId && content.configurationFingerprint && content.contentDigest);
      return { group, content };
    });
    const runIds = new Set(actualGroups.map(group => group.content.runId));
    const provenance = evidence.filter(item => runIds.has(item.payload.runId)).map(envelope => {
      const blob = blobs.find(row => row.digest === envelope.payload.contentDigest);
      assert(blob, 'authenticated provenance content must be present');
      return { envelope, content: blob.content };
    });
    assert(provenance.length > 0, 'history provenance must be nonempty');
    return { agentSessionId: id, groups: actualGroups, provenance };
  });
}
async function assertWarmHistory() {
  const current = await history(warmHistory.map(item => item.agentSessionId));
  for (const before of warmHistory) {
    const after = current.find(item => item.agentSessionId === before.agentSessionId);
    for (const group of before.groups) assert.deepEqual(after.groups.find(item => item.group.messageGroupId === group.group.messageGroupId), group);
    for (const item of before.provenance) assert.deepEqual(after.provenance.find(value => value.envelope.payload.envelopeId === item.envelope.payload.envelopeId), item);
  }
  const rows = await stored('sessionRuns');
  for (const before of warmRuns) {
    const after = rows.find(row => row.runId === before.runId);
    assert(after);
    assert.deepEqual(stableRun(after), stableRun(before));
    assert.deepEqual(after.response.report, before.response.report, 'prior completed Run reports remain immutable');
  }
}
async function start(text, held = false) {
  await cooldown(held ? 'held A Run' : text);
  const prior = new Set((await stored('sessionRuns')).map(row => row.runId));
  await s.page.getByRole('textbox', { name: '当前任务文本', exact: true }).fill(text);
  if (held) await s.post('/fixture-hold');
  generation.expected.model += held ? 1 : modelNodes.length;
  await s.button('提交并启动当前任务').click();
  await expect.poll(async () => (await s.get('/fixture-counts')).fixture.model, poll).toBe(generation.expected.model);
  await expect.poll(async () => (await stored('sessionRuns')).filter(row => !prior.has(row.runId) && !row.runId.startsWith('starting-')).length, poll).toBe(1);
  let row;
  await expect.poll(async () => {
    row = (await stored('sessionRuns')).find(value => !prior.has(value.runId) && !value.runId.startsWith('starting-'));
    return held ? row?.response.state.status === 'running' && row.response.report?.budget.modelCalls === 1 : row?.response.state.status === 'completed' && Boolean(row.response.report);
  }, poll).toBe(true);
  assert.equal(row.request.maxModelCalls, 6);
  assert.equal(row.request.workspaceId, businessWorkspace);
  assert.equal(row.response.state.connection.workspaceId, businessWorkspace);
  assert.equal(row.request.agentSessionId, row.response.state.connection.agentSessionId);
  assert.equal(row.request.configurationFingerprint, row.response.state.connection.configurationFingerprint);
  assert.equal(budget(row).toolCalls, 0);
  await recoveryFinished(held ? row.runId : null);
  await counts(held ? 'explicit-held-model-call' : 'explicit-completed-model-call');
  return row;
}
async function clearReading() {
  // Deliberate unread-state fault, NOT evidence of revision-1 -> revision-2 migration.
  await s.page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('agent-learning-tutorial-progress-v1');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('progress', 'readwrite');
      tx.objectStore('progress').clear();
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  }));
}
async function queued(expected, state) {
  const rows = (await stored('sessionInputs')).filter(row => row.text === queueText);
  assert.equal(rows.length, 1);
  const input = rows[0];
  assert.deepEqual(input, { ...expected, state }, 'same accepted input, text, owner, source and acceptance time survive recovery');
  assert(input.acceptedAt && input.sequence > 0);
  assert.equal(input.state, state);
  assert.equal(input.consumedByRunId, null);
  assert.equal(input.effectiveCallId, null);
  return input;
}

try {
  await launch();
  await readTutorial(s.page, 'connect-model');
  await s.selectLevel('session-control');
  await recoveryFinished();
  await readTutorial(s.page, 'session-control');
  await expect(s.page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  const prepared = await draft();
  assert(prepared);
  prepared.solution = await s.post('/fixture-session-round-five', prepared.solution);
  prepared.editorState.fieldValues.sessionRound = 5;
  modelNodes = prepared.solution.agents.flatMap(agent => agent.flow.nodes.filter(node => node.kind === 'llm.call'));
  assert(modelNodes.length > 0 && new Set(modelNodes.map(node => node.id)).size === modelNodes.length);
  await s.page.evaluate(value => new Promise((resolve, reject) => {
    const request = indexedDB.open('agent-learning-workspace-v2');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('drafts', 'readwrite');
      tx.objectStore('drafts').put(value);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  }), prepared);
  await s.page.reload();
  await recoveryFinished();
  businessWorkspace = (await stored('workspaceIdentity')).find(row => row.key === 'primary')?.workspaceId;
  assert(businessWorkspace && businessWorkspace !== s.identity.workspaceId, 'business Session identity remains distinct from desktop connection scope');
  await bind();await s.resize(1440,900);
  if(!process.argv.includes('--after-minimum'))await s.step('final L5 native minimum kernel remains editable with high ports and fixed task card',async()=>{
    await tab('内核编辑');await s.resize(1008,661);const before=await draft(),flow=before.solution.agents[0].flow;
    const save=flow.nodes.find(node=>node.kind==='session.nextTask'&&node.inputs.response?.kind==='output');assert(save,'round five exposes nextTask.response for editing');const source=save.inputs.response;
    const targetCard=s.page.locator(`.loop-node[data-node-id="${save.id}"]`);await targetCard.locator('details>summary').click();await s.button(`断开 ${save.id}.response`).click();
    await expect.poll(async()=>Boolean((await draft()).solution.agents[0].flow.nodes.find(node=>node.id===save.id).inputs.response)).toBe(false);
    await s.button(`${source.nodeId} output ${source.port}`).focus();await s.page.keyboard.press('Enter');await s.button(`${save.id} input response`).focus();await s.page.keyboard.press('Space');
    await expect.poll(async()=>(await draft()).solution.agents[0].flow.nodes.find(node=>node.id===save.id).inputs.response).toEqual(source);
    const model=flow.nodes.find(node=>node.kind==='llm.call');await s.page.locator(`[data-configure-model="${model.id}"]`).click();await s.page.getByText('实例输出上限与请求能力',{exact:true}).click();await s.page.getByLabel('单次输出 token 上限',{exact:true}).fill(String(Number(model.config.maxOutputTokens)-1));await s.button('应用实例参数').click();await s.button('返回内核').click();await expect.poll(async()=>(await draft()).solution.agents[0].flow.nodes.find(node=>node.id===model.id).config.maxOutputTokens).toBe(Number(model.config.maxOutputTokens)-1);await s.button('撤销上次组件配置').click();await expect.poll(async()=>(await draft()).solution).toEqual(before.solution);
    const cards=[];for(const node of flow.nodes){const card=s.page.locator(`.loop-node[data-node-id="${node.id}"]`);await card.locator('header').scrollIntoViewIfNeeded();await s.capture(`l5-${node.id}-header-1008`);if(await card.locator('.loop-port').count()){await card.locator('.loop-port').last().scrollIntoViewIfNeeded();await s.capture(`l5-${node.id}-ports-1008`);}cards.push({id:node.id,kind:node.kind,box:await card.boundingBox(),text:await card.innerText()});}
    const geometry={task:await s.page.locator('.current-task-card').boundingBox(),area:await s.page.locator('.session-tab-content').boundingBox(),cards};assert(geometry.task.y+geometry.task.height<=661);await s.json('minimum-kernel.json',geometry);
    for(const[w,h]of[[1440,900],[1366,768],[1008,661]]){await s.resize(w,h);for(const name of['五轮教学','内核编辑','Session 会话','作品与交付']){await tab(name);await s.capture(`l5-${name}-${w}`);const box=await s.page.locator('.current-task-card').boundingBox();assert(box.x>0&&box.x+box.width<=w&&box.y+box.height<=h);}}
    await s.resize(1440,900);await tab('Session 会话');await counts('minimum-kernel-config-and-undo-no-dispatch');return{checks:['actual round-five nextTask.response disconnect','keyboard source/target reconnect','instance token edit','atomic undo','all actual L5 card ports accessible by internal scrolling','four tabs at three actual client sizes'],cards:cards.map(n=>({id:n.id,kind:n.kind}))};
  });
  await create('原生 A', 'arithmetic');
  await create('原生 B', 'conditionals');
  const sessions = await stored('agentSessions'), owner = sessions.find(row => row.name === '原生 A').agentSessionId, other = sessions.find(row => row.name === '原生 B').agentSessionId;

  await s.step('real UI Runs create nonempty A/B histories and immutable completed reports', async () => {
    await select('原生 A');
    const a = await start('我想学习 Python 算术。');
    await select('原生 B');
    const b = await start('我想学习 Python 条件分支。');
    assert.equal(a.response.state.connection.agentSessionId, owner);
    assert.equal(b.response.state.connection.agentSessionId, other);
    assert.notEqual(a.runId, b.runId);
    warmRuns = [a, b];
    warmHistory = await history([owner, other]);
    await s.json('nonempty-history-before.json', { warmRuns, warmHistory, modelNodeIds: modelNodes.map(node => node.id), businessWorkspace, connectionWorkspace: s.identity.workspaceId });
    return { runIds: warmRuns.map(row => row.runId), groupCounts: warmHistory.map(row => ({ agentSessionId: row.agentSessionId, groups: row.groups.length })) };
  });

  await select('原生 A');
  const active = await start('继续学习 Python 算术。', true);
  assert.equal(active.response.state.connection.agentSessionId, owner);
  await s.page.getByRole('textbox', { name: '后续任务文本', exact: true }).fill(queueText);
  await s.button('加入后续队列').click();
  const queueRow = s.page.locator('.session-pending').filter({ hasText: queueText });
  await expect(queueRow).toHaveCount(1);
  await expect(queueRow).toHaveAttribute('data-acceptance', 'accepted');
  await expect.poll(async () => (await stored('sessionInputs')).filter(row => row.text === queueText && row.acceptedAt && row.state === 'pending').length, poll).toBe(1);
  const queue = (await stored('sessionInputs')).find(row => row.text === queueText);
  assert.equal(queue.agentSessionId, owner);
  assert.equal(queue.workspaceId, businessWorkspace);
  const activeRuns = await stored('sessionRuns'), activeDraft = await draft(), activeInputs = await stored('sessionInputs');
  assert.equal(activeRuns.length, 3);
  const activeBudget = budget(active);
  assert.equal(activeBudget.modelCalls, 1, 'recovery must preserve an already consumed model-call budget');
  await s.json('active-before.json', { runs: activeRuns, draft: activeDraft, inputs: activeInputs, counts: await counts('accepted-follow-up') });

  async function unchangedActive(phase, recovered = false) {
    const rows = await stored('sessionRuns');
    assert.deepEqual(stableRuns(rows), stableRuns(activeRuns));
    assert.deepEqual(budget(rows.find(row => row.runId === active.runId)), activeBudget);
    assert.deepEqual((await draft()).solution, activeDraft.solution);
    // Reconnect deliberately pauses pending follow-ups. It must not consume,
    // replace, reassign or otherwise rewrite the already accepted input.
    const currentInputs = await stored('sessionInputs');
    assert.deepEqual(currentInputs.map(input => input.inputId), activeInputs.map(input => input.inputId));
    for (const before of activeInputs) {
      const after = currentInputs.find(input => input.inputId === before.inputId);
      assert.deepEqual(after, recovered && before.inputId === queue.inputId ? { ...before, state: 'paused' } : before);
    }
    await assertWarmHistory();
    await counts(phase);
  }

  await s.step('active A selected B More and course navigation preserve owner histories budget and mounted controller', async () => {
    await tab('内核编辑');
    await expect.poll(()=>s.page.locator('.loop-node[data-state="running"],.loop-node[data-state="receiving"]').count()).toBeGreaterThan(0);
    await expect(s.page.locator('.session-path-evidence')).toContainText('当前会话记录未提供精确路径证据，连线保持中性');
    const liveNodes=await s.page.locator('.loop-node').evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.nodeId,state:n.dataset.state,activations:n.dataset.activationIds})));
    const trace=(await stored('events')).find(row=>row.runId===active.runId);assert(trace);
    for(const node of liveNodes.filter(n=>['running','receiving'].includes(n.state)))for(const activationId of node.activations.split(' ').filter(Boolean))assert(trace.events.some(e=>e.activationId===activationId&&e.type==='node.started'&&e.runId===active.runId),'visible activity requires actual same-Run start');
    const wires=await s.page.locator('.loop-wires>path').evaluateAll(paths=>paths.map(p=>({className:p.getAttribute('class'),path:p.getAttribute('d')})));assert(wires.every(p=>p.className===''||p.className==='is-data'));
    await s.json('active-A-runtime-events.json',{runId:active.runId,liveNodes,trace,wires,pathEvidence:'unavailable; neutral fallback'});await s.capture('active-A-kernel-events');
    await select('原生 B');
    await expect(s.page.locator('.session-status')).toContainText('原生 A');
    await expect(s.button('提交并启动当前任务')).toBeDisabled();
    await s.page.evaluate(() => { window.__sessionNode = document.querySelector('.session-workspace'); });
    await s.button('更多教学').click();
    await expect(s.page.locator('.tutorial-player')).toBeVisible();
    await s.capture('active-A-selected-B-more');
    await s.page.keyboard.press('Escape');
    await expect(s.button('更多教学')).toBeFocused();
    assert(await s.page.evaluate(() => window.__sessionNode === document.querySelector('.session-workspace')));
    await unchangedActive('More-close');
    await tab('内核编辑');
    await expect(s.page.locator('.loop-node[data-state="running"],.loop-node[data-state="receiving"]')).toHaveCount(0);
    await s.json('selected-B-runtime-neutral.json',await s.page.locator('.loop-node').evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.nodeId,state:n.dataset.state,activations:n.dataset.activationIds}))));
    await expect(s.page.getByLabel('本次模型调用上限')).toHaveValue('6');
    await expect(s.page.getByLabel('本次模型调用上限')).toBeDisabled();
    await modelEntries();
    for (const node of modelNodes) {
      await s.page.locator(`[data-configure-model=${JSON.stringify(node.id)}]`).click();
      await expect(s.page.getByRole('dialog', { name: `LLM Call · ${node.id}`, exact: true })).toBeVisible();
      await expect(s.page.locator('[data-action=save-component-connection]')).toBeDisabled();
      await s.page.getByText('实例输出上限与请求能力', { exact: true }).click();
      await expect(s.page.getByLabel('单次输出 token 上限', { exact: true })).toBeDisabled();
      await expect(s.button('应用实例参数')).toBeDisabled();
      await s.button('返回内核').click();
    }
    await tab('Session 会话');
    await s.button('课程目录').click();
    await s.page.getByRole('button', { name: /01.*连接模型/ }).click();
    await expect(s.page.locator('.legacy-session-lock')).toHaveAttribute('disabled', '');
    await s.button('查看活动会话').click();
    await expect(s.page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
    await recoveryFinished(active.runId);
    await unchangedActive('return-original-active-run');
    await s.capture('return-to-original-active-run');
    return { activeRunId: active.runId, owner, selectedOther: other, consumedBudget: activeBudget, sameMountedSurface: true };
  });

  await s.step('explicit unread fault defers mandatory media until actual recovery and Stop settle', async () => {
    await clearReading();
    await s.page.reload();
    await recoveryFinished(active.runId);
    await expect(s.page.locator('.tutorial-entry')).toHaveAttribute('data-required', 'true');
    await expect(s.page.locator('.tutorial-player')).not.toBeVisible();
    await tab('Session 会话');
    await expect(s.button('新建会话')).toBeDisabled();
    await expect(s.button('提交并启动当前任务')).toBeDisabled();
    await expect.poll(async () => (await stored('sessionInputs')).find(input => input.inputId === queue.inputId)?.state, poll).toBe('paused');
    await unchangedActive('reload-recovered-active-run', true);
    await s.capture('unread-active-recovery-priority');
    await expect(s.button('恢复连接与已保存会话')).toBeEnabled();
    const priorGeneration = (await stored('sessionRuns')).find(row => row.runId === active.runId).response.state.connection.connectionGeneration;
    await s.button('恢复连接与已保存会话').click();
    await expect.poll(async () => (await stored('sessionRuns')).find(row => row.runId === active.runId)?.response.state.connection.connectionGeneration, poll).toBeGreaterThan(priorGeneration);
    await recoveryFinished(active.runId);
    await unchangedActive('explicit-recover-active-run', true);
    // A failed transport response cannot imply that the still-held Run stopped.
    const stopPattern=/\/api\/v1\/agent-sessions\/[^/]+\/runs\/[^/]+\/stop$/;
    let failedStops=0;
    await s.page.route(stopPattern,async route=>{failedStops++;await route.fulfill({status:503,json:{fixture:'stop response unavailable'}});});
    await s.button('停止当前工作区任务').click();
    await expect(s.page.getByRole('alert',{name:'会话操作反馈'})).toBeVisible();
    await expect(s.button('停止当前工作区任务')).toBeVisible();
    await expect(s.button('提交并启动当前任务')).toBeDisabled();
    const remote=await s.page.evaluate(async({url,workspace})=>{const response=await fetch(url,{headers:{'x-agent-workspace-id':workspace}});if(!response.ok)throw Error(`fixture status ${response.status}`);return response.json();},{url:`/api/v1/agent-sessions/${owner}/runs/${active.runId}?workspaceId=${encodeURIComponent(businessWorkspace)}`,workspace:businessWorkspace});
    assert.equal(remote.state.status,'running');
    await unchangedActive('failed-stop-keeps-original-active-run',true);
    await s.capture('stop-response-failed-still-active');
    await s.json('failed-stop.json',{failedStops,runId:active.runId,owner,budget:activeBudget,remoteStatus:'running',counts:await s.get('/fixture-counts')});
    await s.page.unroute(stopPattern);
    await s.button('停止当前工作区任务').click();
    await s.post('/fixture-release');
    await recoveryFinished();
    await readTutorial(s.page, 'session-control');
    await select('原生 A');
    await expect(s.page.locator('.session-pending').filter({ hasText: queueText })).toContainText('暂停待处理');
    const paused = await queued(queue, 'paused');
    assert.equal(paused.agentSessionId, owner);
    assert.deepEqual(stableRuns(await stored('sessionRuns')), stableRuns(activeRuns));
    assert.deepEqual(budget((await stored('sessionRuns')).find(row => row.runId === active.runId)), activeBudget);
    await assertWarmHistory();
    await counts('Stop-and-real-reading');
    await s.json('stopped-after-reading.json', { runs: await stored('sessionRuns'), inputs: await stored('sessionInputs'), draft: await draft() });
    return { sameRun: active.runId, pausedInputId: paused.inputId, consumedBudget: activeBudget, stopDispatchDelta: 0, fault: 'explicit deletion of reading rows; not a revision migration test' };
  });

  await s.step('normal native restart waits for actual recovery and preserves histories reports and paused queue', async () => {
    const priorDraft = await draft(), runs = await stored('sessionRuns');
    await counts('before-normal-close');
    await s.close();
    await launch();
    await recoveryFinished();
    await expect(s.page.locator('.tutorial-player')).not.toBeVisible();
    await expect(s.page.locator('.tutorial-entry')).toHaveAttribute('data-required', 'false');
    await tab('Session 会话');
    await expect(s.button('新建会话')).toBeEnabled();
    assert.deepEqual((await draft()).solution, priorDraft.solution);
    assert.deepEqual(stableRuns(await stored('sessionRuns')), stableRuns(runs));
    for (const before of runs) assert.deepEqual((await stored('sessionRuns')).find(row => row.runId === before.runId).response.report, before.response.report);
    await queued(queue, 'paused');
    await assertWarmHistory();
    await counts('normal-restart-recovered');
    await s.capture('normal-restart-read-and-queue-preserved');
    return { runIds: runs.map(row => row.runId), pausedInputId: queue.inputId, recoveredBeforeAssertion: true };
  });

  await s.step('crash and failed recovery preserve original Run budget and pause queue without dispatch', async () => {
    await select('原生 A');
    await bind();
    const crashed = await start('原生崩溃恢复诊断', true), prior = await stored('sessionRuns');
    assert.equal(crashed.response.state.connection.agentSessionId, owner);
    await queued(queue, 'paused');
    await clearReading();
    await s.post('/fixture-recovery-fault', { enabled: true });
    await counts('before-real-host-crash');
    await s.browser.close();
    s.browser = null;
    const killed = s.child;
    killed.kill();
    await expect.poll(() => killed.exitCode !== null || killed.signalCode !== null, poll).toBe(true);
    await launch();
    const unknown = () => expect(s.page.locator('.session-status')).toContainText('状态待确认，请恢复连接', { timeout: 30000 });
    await unknown();
    await expect(s.page.locator('.tutorial-entry')).toHaveAttribute('data-required', 'true');
    await expect(s.page.locator('.tutorial-player')).not.toBeVisible();
    await tab('Session 会话');
    await expect(s.button('新建会话')).toBeDisabled();
    await expect(s.button('提交并启动当前任务')).toBeDisabled();
    assert.deepEqual(stableRuns(await stored('sessionRuns')), stableRuns(prior));
    assert.deepEqual(budget((await stored('sessionRuns')).find(row => row.runId === crashed.runId)), budget(crashed));
    await assertWarmHistory();
    await counts('failed-automatic-recovery');
    await s.capture('crash-recovery-before-reading');
    const firstFault = await s.post('/fixture-recovery-fault', { enabled: true });
    assert(firstFault.failedRecoveryReads.length > 0);
    await expect(s.button('恢复连接与已保存会话')).toBeEnabled();
    await s.button('恢复连接与已保存会话').click();
    await expect.poll(async () => (await s.post('/fixture-recovery-fault', { enabled: true })).failedRecoveryReads.length, poll).toBeGreaterThan(firstFault.failedRecoveryReads.length);
    await unknown();
    await expect(s.button('恢复连接与已保存会话')).toBeEnabled();
    await expect(s.page.locator('.tutorial-player')).not.toBeVisible();
    await counts('failed-manual-recovery');
    const fault = await s.post('/fixture-recovery-fault', { enabled: false });
    await s.button('恢复连接与已保存会话').click();
    await recoveryFinished();
    await readTutorial(s.page, 'session-control');
    await select('原生 A');
    await expect(s.button('新建会话')).toBeEnabled();
    assert.deepEqual(stableRuns(await stored('sessionRuns')), stableRuns(prior));
    assert.deepEqual(budget((await stored('sessionRuns')).find(row => row.runId === crashed.runId)), budget(crashed));
    await queued(queue, 'paused');
    await assertWarmHistory();
    await counts('successful-recovery-and-reading');
    await s.capture('crash-recovered-queue-still-paused');
    return { crashedRunId: crashed.runId, pausedInputId: queue.inputId, consumedBudget: budget(crashed), failedRecoveryReads: fault.failedRecoveryReads, restartModelCalls: 0 };
  });

  await assertWarmHistory();
  const finalRuns = await stored('sessionRuns'), finalInputs = await stored('sessionInputs'), finalCounts = await counts('final');
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.external, []);
  await s.close();
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.external, []);
  await s.json('result.json', {
    status: 'pass', actualNative: true, steps: s.actions, identity: s.identity, bundle: s.bundle, finalRuns, finalInputs, finalCounts, generations,
    modelNodeIds: modelNodes.map(node => node.id), businessWorkspace, realExternalCalls: 0,
    roundFiveGraphPrecondition: 'Explicit input via existing sessionRoundReference; histories come from actual UI Runs. No Run, grade or tutorial completion fabricated.',
    revisionBoundary: 'clearReading is an explicit unread-state fault. Accepted n04 tests cover revision migration; this journey covers actual controller recovery/defer behavior.',
    inheritedConnectionsBoundary: 'Complete multi-binding A/C provenance is covered by the separate connections journey, not claimed from this single-model generic fixture.',
  });
} catch (error) {
  await s.capture('failure').catch(() => {});
  await s.json('fatal.json', { error: String(error), stack: error.stack, body: await s.evaluate(() => document.body?.innerText).catch(() => null) });
  throw error;
} finally { await s.cleanup(); }
