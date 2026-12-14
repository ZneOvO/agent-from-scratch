/* global document, fetch, getComputedStyle */
// Native version of the accepted full Workbench transport/terminal regression.
import {writeFile} from 'node:fs/promises';
import {createNative,expect} from './common.mjs';
import {readTutorial} from '../canvas-onboarding-gate/read-tutorial.mjs';
import {canvasModelConnection} from '../canvas-workbench/component-connection.mjs';
process.env.CANVAS_UI_NATIVE='1';
const s=await createNative(process.argv[2],'feedback');
try {
await s.launch();
await s.resize(1008, 661);
const page = s.page;
const directory = s.out;
const streams = [];
page.on("response", (response) => {
  if (response.url().includes("/events?afterSeq=")) streams.push({ url: response.url(), status: response.status(), workspace: response.request().headers()["x-agent-workspace-id"] });
});
const button = (name) => page.getByRole("button", { name, exact: true });
await readTutorial(page, "connect-model");
const add = async (kind) => {
  await page.locator(`[data-add="${kind}"]`).click();
  await button("\u9002\u914D\u753B\u5E03").click();
  return await page.locator(`[data-node-id^="${kind.replaceAll(".", "-")}-"]`).last().getAttribute("data-node-id");
};
const input = await add("input.current"), model = await add("llm.call"), output = await add("output");
for (const [from, port, to, target] of [[input, "text", model, "text"], [model, "text", output, "text"]]) {
  await button(`${from} \u8F93\u51FA ${port}`).focus();
  await page.keyboard.press("Enter");
  await button(`${to} \u8F93\u5165 ${target}`).focus();
  await page.keyboard.press("Enter");
}
await canvasModelConnection(page, model);
let freeze = false, unavailable = false;
const snapshots = /* @__PURE__ */ new Map();
await page.route(/\/api\/v1\/(canvas\/latest-attempt|runs\/[^/]+\/evidence)$/, async (route) => {
  if (unavailable) {
    await route.fulfill({ status: 503, json: { error: { code: "FIXTURE_READ_UNAVAILABLE" } } });
    return;
  }
  const key = route.request().url();
  if (freeze && snapshots.has(key)) {
    await route.fulfill({ status: 200, contentType: "application/json", body: snapshots.get(key) });
    return;
  }
  const response = await route.fetch({ headers: { ...route.request().headers(), origin: "http://127.0.0.1:3210" } }), body = await response.text();
  const value = JSON.parse(body);
  if (value.run && ["queued", "running"].includes(value.run.status)) snapshots.set(key, body);
  await route.fulfill({ response, body });
});
await s.post("/fixture-release");
await s.post("/fixture-hold");
await button("\u8FD0\u884C").click();
await expect.poll(() => snapshots.size).toBeGreaterThanOrEqual(2);
freeze = true;
await expect(page.locator(`.canvas-node[data-node-id="${model}"]`)).toHaveAttribute('data-state','running');
const sockets=()=>page.locator('[data-port]').evaluateAll(nodes=>nodes.map(n=>{const box=n.getBoundingClientRect(),card=n.closest('.canvas-node').getBoundingClientRect(),round=v=>Math.round(v*100)/100;return{id:n.dataset.port,box:box.toJSON(),relative:{x:round(box.x-card.x),y:round(box.y-card.y),width:round(box.width),height:round(box.height),cardWidth:round(card.width),cardHeight:round(card.height)}};}));
const beforeSockets=await sockets();await s.capture('actual-running-minimum');
const layout=()=>page.evaluate(()=>({mainChildren:[...document.querySelector('.workbench-main').children].map(e=>({className:e.className,text:e.matches('.workbench-observation')?e.textContent:null,box:e.getBoundingClientRect().toJSON(),marginTop:getComputedStyle(e).marginTop,marginBottom:getComputedStyle(e).marginBottom})),canvas:document.querySelector('.canvas-surface').getBoundingClientRect().toJSON(),status:document.querySelector('.workbench-status').getBoundingClientRect().toJSON(),viewport:document.querySelector('.react-flow__viewport').style.transform,nodes:[...document.querySelectorAll('.react-flow__node')].map(n=>({id:n.dataset.id,transform:n.style.transform,box:n.getBoundingClientRect().toJSON()})),edges:[...document.querySelectorAll('.react-flow__edge')].map(e=>({id:e.dataset.id,path:e.querySelector('.react-flow__edge-path').getAttribute('d')}))}));
const beforeLayout=await layout(),beforeDraft=await s.draft('connect-model');
await page.emulateMedia({reducedMotion:'reduce'});expect(await page.locator(`.canvas-node[data-node-id="${model}"] .component-status-dot`).evaluate(e=>getComputedStyle(e).animationName)).toBe('none');await page.emulateMedia({reducedMotion:'no-preference'});
await s.windowState('minimize');await expect(page.locator('.teaching-canvas')).toHaveAttribute('data-decoration','false');
await s.post("/fixture-release");
await expect(page.locator(".workbench-status")).toContainText("\u8FD0\u884C\u5B8C\u6210 \xB7 \u5B8C\u6574\u8BC1\u636E\u5C1A\u672A\u4FDD\u5B58");
await expect(page.locator(".workbench-status")).not.toContainText("\u672C\u6B21\u8FD0\u884C\u5DF2\u542F\u52A8");
await expect(button("\u8BC4\u6D4B\u672C\u6B21\u7ED3\u679C")).toBeDisabled();
await expect(page.getByText("\u8FD0\u884C\u4E2D \xB7 \u53EF\u8C03\u6574\u5E03\u5C40", { exact: true })).toHaveCount(0);
await expect(page.locator(".canvas-edit-state")).toHaveText("\u63A5\u7EBF\u4E0E\u914D\u7F6E\u5DF2\u9501\u5B9A \xB7 \u53EF\u8C03\u6574\u5E03\u5C40");
await expect(page.locator('[data-add="llm.call"]')).toBeDisabled();
await s.windowState('restore');await expect(page.locator('.canvas-node[data-state="running"],.canvas-node[data-state="receiving"]')).toHaveCount(0);
const afterSockets=await sockets();await s.json('runtime-geometry.json',{beforeSockets,afterSockets,checks:['actual native minimize stops decoration','business finishes while minimized','restore retains terminal states','reduced motion is static','card dimensions and socket positions within each card remain unchanged'],globalPositionNote:'An observation notice can change the parent layout at terminal; global canvas/port translation and parent child rectangles are recorded separately.'});expect(afterSockets.map(({id,relative})=>({id,relative}))).toEqual(beforeSockets.map(({id,relative})=>({id,relative})));
const afterLayout=await layout(),afterDraft=await s.draft('connect-model');
const deltas=afterSockets.map((port,i)=>({id:port.id,x:port.box.x-beforeSockets[i].box.x,y:port.box.y-beforeSockets[i].box.y})),canvasDelta={x:afterLayout.canvas.x-beforeLayout.canvas.x,y:afterLayout.canvas.y-beforeLayout.canvas.y};
await s.json('runtime-parent-layout.json',{beforeLayout,afterLayout,beforeEditorState:beforeDraft.editorState,afterEditorState:afterDraft.editorState,deltas,canvasDelta});
expect(afterDraft.editorState).toEqual(beforeDraft.editorState);expect(afterLayout.viewport).toEqual(beforeLayout.viewport);expect(afterLayout.edges).toEqual(beforeLayout.edges);expect(afterLayout.nodes.map(({id,transform})=>({id,transform}))).toEqual(beforeLayout.nodes.map(({id,transform})=>({id,transform})));
for(const delta of deltas){expect(Math.abs(delta.x-canvasDelta.x)).toBeLessThan(0.01);expect(Math.abs(delta.y-canvasDelta.y)).toBeLessThan(0.01);}
if(process.argv.includes('--geometry-only')){await s.capture('terminal-geometry-minimum');await s.close();console.log('PASS native runtime geometry supplement');}else{
await s.capture("terminal-before-durable");
await expect(button("\u91CD\u65B0\u8BFB\u53D6\u8FD0\u884C\u72B6\u6001")).toBeVisible();
freeze = false;
unavailable = true;
await button("\u91CD\u65B0\u8BFB\u53D6\u8FD0\u884C\u72B6\u6001").click();
await expect(page.locator(".workbench-status")).toContainText("\u8BFB\u53D6\u5931\u8D25");
await expect(button("\u8BC4\u6D4B\u672C\u6B21\u7ED3\u679C")).toBeDisabled();
await s.capture("read-failure");
unavailable = false;
await button("\u91CD\u65B0\u8BFB\u53D6\u8FD0\u884C\u72B6\u6001").click();
await expect(button("\u8BC4\u6D4B\u672C\u6B21\u7ED3\u679C")).toBeEnabled();
await expect(page.locator(".workbench-status")).toContainText("\u53EF\u8BC4\u6D4B");
await s.capture("recovered-terminal");
const before = await s.get("/fixture-counts");
await button("\u8BC4\u6D4B\u672C\u6B21\u7ED3\u679C").click();
await expect(page.locator(".workbench-status")).toContainText("\u672C\u8F6E\u6559\u5B66\u901A\u8FC7");
const afterEvaluation = await s.get("/fixture-counts");
expect(afterEvaluation).toEqual(before);
await page.route("**/api/v1/runs", (route) => route.request().method() === "POST" ? route.abort("failed") : route.continue());
await button("\u8FD0\u884C").click();
await expect(page.locator(".workbench-status")).toContainText("\u542F\u52A8\u672A\u786E\u8BA4");
await expect(button("\u8BC4\u6D4B\u672C\u6B21\u7ED3\u679C")).toBeDisabled();
await expect(page.locator(".workbench-output")).toContainText("\u672A\u9009\u7528\u65E7\u8BB0\u5F55");
await s.capture("start-unknown");
await page.unroute("**/api/v1/runs");
await button("\u8FD0\u884C").click();
await expect(button("\u8BC4\u6D4B\u672C\u6B21\u7ED3\u679C")).toBeEnabled();
const beforeSecondEvaluation = await s.get("/fixture-counts");
await button("\u8BC4\u6D4B\u672C\u6B21\u7ED3\u679C").click();
await expect(page.locator(".workbench-status")).toContainText("\u672C\u8F6E\u6559\u5B66\u901A\u8FC7");
const afterSecondEvaluation = await s.get("/fixture-counts");
expect(afterSecondEvaluation).toEqual(beforeSecondEvaluation);
await button("\u6559\u5B66\u8F93\u5165\u4E0E\u5386\u53F2").click();
await page.getByLabel("\u672C\u8F6E\u7528\u6237\u6D88\u606F", { exact: true }).fill("\u4FEE\u6539\u540E\u7684\u65B0\u95EE\u9898\uFF0C\u9700\u8981\u91CD\u65B0\u8FD0\u884C");
await button("\u5173\u95ED\u8BBE\u7F6E").click();
await expect(button("\u8BC4\u6D4B\u672C\u6B21\u7ED3\u679C")).toBeDisabled();
await expect(page.locator(".workbench-status")).toContainText("\u8F93\u5165\u5DF2\u4FEE\u6539");
await expect(page.locator(".workbench-status")).toContainText("\u65E7\u8BB0\u5F55 \xB7 \u8BC4\u6D4B\u901A\u8FC7");
const workspace = await page.evaluate(async () => (await (await fetch("/api/v1/canvas/workspace")).json()).workspaceId);
expect(streams.length).toBeGreaterThan(0);
expect(streams.every((item) => item.status === 200 && item.workspace === workspace)).toBe(true);
const successfulStreams = [...streams], wrongWorkspace = await page.evaluate(async (url) => (await fetch(url, { headers: { "x-agent-workspace-id": "wrong-fixture-workspace" } })).status, streams[0].url);
expect(wrongWorkspace).toBe(403);
await writeFile(`${directory}/feedback-result.json`, JSON.stringify({ surface: "shipped native WinForms/WebView2 full CanvasWorkbench", transportFaults: "previous real HTTP bytes / 503 / aborted POST", checks: ["terminal-before-durable", "read-failure-no-old-fallback", "explicit-recovery", "evaluate-zero-extra-dispatch", "start-unknown-no-old-selection", "fresh-start-recovery", "input-edit-requires-rerun", "correct-workspace-SSE-200", "wrong-workspace-still-403"], successfulStreams, wrongWorkspace, evaluations: [{ before, after: afterEvaluation }, { before: beforeSecondEvaluation, after: afterSecondEvaluation }], segmentWithOneNewRun: { before, after: await s.get("/fixture-counts") } }, null, 2));
await s.close();
}

} catch(error) { await s.capture('failure').catch(()=>{});await s.json('fatal.json',{error:String(error),stack:error.stack,body:await s.evaluate(()=>document.body.innerText).catch(()=>null)});throw error; } finally {await s.cleanup();}
