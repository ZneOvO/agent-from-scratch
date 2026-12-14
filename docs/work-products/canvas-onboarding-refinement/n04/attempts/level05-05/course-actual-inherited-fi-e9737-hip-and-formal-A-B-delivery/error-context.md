# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery
- Location: tests\integration\level05\e2e\course.spec.ts:170:1

# Error details

```
Error: Test timeout of 420000ms exceeded
```

# Page snapshot

```yaml
- main [ref=f4e3]:
  - generic [ref=f4e4]:
    - generic [ref=f4e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f4e10]
      - generic [ref=f4e11]: 当前关卡：会话与运行控制
    - generic [ref=f4e12]:
      - button "打开目录" [ref=f4e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f4e16] [cursor=pointer]
      - generic [ref=f4e19]: v0.3.0
  - complementary "本关教学" [ref=f4e20]:
    - strong [ref=f4e21]: 第五关 · 会话与运行控制
    - button "更多教学" [ref=f4e22] [cursor=pointer]
    - button "重看入场教学" [ref=f4e23] [cursor=pointer]
  - status [ref=f4e24]: 开发预览：作品保存在当前浏览器；正式使用请打开桌面应用。
  - generic [ref=f4e26]:
    - group [ref=f4e27]
    - region "第五关工作区" [ref=f4e29]:
      - generic [ref=f4e30]:
        - generic [ref=f4e31]:
          - generic [ref=f4e32]: LEVEL 05 · 第 5 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f4e33]
          - paragraph [ref=f4e34]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f4e35]:
          - button "课程目录" [ref=f4e36] [cursor=pointer]
          - button "全屏工作区" [ref=f4e37] [cursor=pointer]
      - status [ref=f4e38]:
        - text: 已保存 / 暂停待办 · 草稿已保存
        - generic [ref=f4e39]: · Run run-4de7f11a-6f58-48c8-a709-c4ea996572cb · 连接代次 1
      - status [ref=f4e40]: 运行已启动；保存与生效由真实确认决定。
      - generic [ref=f4e41]:
        - button "恢复连接与已保存会话" [ref=f4e42] [cursor=pointer]
        - generic [ref=f4e43]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f4e44]:
        - tab "五轮教学" [ref=f4e45] [cursor=pointer]
        - tab "内核编辑" [ref=f4e46] [cursor=pointer]
        - tab "Session 会话" [ref=f4e47] [cursor=pointer]
        - tab "作品与交付" [selected] [ref=f4e48] [cursor=pointer]
      - generic [ref=f4e49]:
        - heading "作品与交付" [level=3] [ref=f4e50]
        - paragraph [ref=f4e51]: 只检查已有实际作品，交付不会再次调用模型。自由题及解析的语义未完整验证。
        - button "交付评测：确认 A / B 实际材料" [ref=f4e52] [cursor=pointer]
        - article [ref=f4e54]:
          - heading "原始作品 · 尚未满足格式" [level=3] [ref=f4e55]
          - paragraph [ref=f4e56]: A 算术学习 · 2026-11-02T07:22:33.632Z · 测试来源 · 配置 5518d1dd7479
          - group [ref=f4e57]:
            - generic "运行与来源标识" [ref=f4e58] [cursor=pointer]
          - group [ref=f4e59]:
            - generic "原始 JSON · 完整、未改写" [ref=f4e60] [cursor=pointer]
          - alert [ref=f4e61]:
            - paragraph [ref=f4e62]: SESSION_ARTIFACT_JSON · ：需要完整纯 JSON；不能截断或包含 Markdown 代码围栏。
        - article [ref=f4e64]:
          - heading "算术最终自测卷" [level=3] [ref=f4e65]
          - strong [ref=f4e66]: 首选最终交付版本 · 仍需确认评测
          - paragraph [ref=f4e67]: A 算术学习 · 2026-11-02T07:22:46.878Z · 测试来源 · 配置 5518d1dd7479
          - group [ref=f4e68]:
            - generic "运行与来源标识" [ref=f4e69] [cursor=pointer]
          - group [ref=f4e70]:
            - generic "原始 JSON · 完整、未改写" [ref=f4e71] [cursor=pointer]
          - generic [ref=f4e72]:
            - heading "题目区" [level=4] [ref=f4e73]
            - generic [ref=f4e74]:
              - heading "第 1 题" [level=5] [ref=f4e75]
              - paragraph [ref=f4e77]: 19 // 4 的结果是什么？
              - list [ref=f4e78]:
                - listitem [ref=f4e79]:
                  - generic [ref=f4e80]: A
                  - generic [ref=f4e81]: other-1
                - listitem [ref=f4e82]:
                  - generic [ref=f4e83]: B
                  - generic [ref=f4e84]: "4"
                - listitem [ref=f4e85]:
                  - generic [ref=f4e86]: C
                  - generic [ref=f4e87]: other-2
                - listitem [ref=f4e88]:
                  - generic [ref=f4e89]: D
                  - generic [ref=f4e90]: other-3
            - generic [ref=f4e91]:
              - heading "第 2 题" [level=5] [ref=f4e92]
              - paragraph [ref=f4e94]: 19 % 4 的结果是什么？
              - list [ref=f4e95]:
                - listitem [ref=f4e96]:
                  - generic [ref=f4e97]: A
                  - generic [ref=f4e98]: other-1
                - listitem [ref=f4e99]:
                  - generic [ref=f4e100]: B
                  - generic [ref=f4e101]: "3"
                - listitem [ref=f4e102]:
                  - generic [ref=f4e103]: C
                  - generic [ref=f4e104]: other-2
                - listitem [ref=f4e105]:
                  - generic [ref=f4e106]: D
                  - generic [ref=f4e107]: other-3
            - generic [ref=f4e108]:
              - heading "第 3 题" [level=5] [ref=f4e109]
              - paragraph [ref=f4e111]: arithmetic 自由练习 free-one
              - list [ref=f4e112]:
                - listitem [ref=f4e113]:
                  - generic [ref=f4e114]: A
                  - generic [ref=f4e115]: 选项一
                - listitem [ref=f4e116]:
                  - generic [ref=f4e117]: B
                  - generic [ref=f4e118]: 选项二
                - listitem [ref=f4e119]:
                  - generic [ref=f4e120]: C
                  - generic [ref=f4e121]: 选项三
                - listitem [ref=f4e122]:
                  - generic [ref=f4e123]: D
                  - generic [ref=f4e124]: 选项四
            - generic [ref=f4e125]:
              - heading "第 4 题" [level=5] [ref=f4e126]
              - paragraph [ref=f4e128]: arithmetic 自由练习 free-two
              - list [ref=f4e129]:
                - listitem [ref=f4e130]:
                  - generic [ref=f4e131]: A
                  - generic [ref=f4e132]: 选项一
                - listitem [ref=f4e133]:
                  - generic [ref=f4e134]: B
                  - generic [ref=f4e135]: 选项二
                - listitem [ref=f4e136]:
                  - generic [ref=f4e137]: C
                  - generic [ref=f4e138]: 选项三
                - listitem [ref=f4e139]:
                  - generic [ref=f4e140]: D
                  - generic [ref=f4e141]: 选项四
          - group [ref=f4e142]:
            - generic "答案与解析区" [ref=f4e143] [cursor=pointer]
          - paragraph [ref=f4e144]: 公开题核验可见选项值；两道自由题及解析只校结构，语义未完整验证。
          - button "打印本卷（题目与答案分区）" [ref=f4e145] [cursor=pointer]
        - region "双作品交付报告" [ref=f4e146]:
          - heading "两份作品通过" [level=3] [ref=f4e147]
          - paragraph [ref=f4e148]: 版本 a0911315-b11e-4623-993c-77f80aabfe27 · 指纹 5518d1dd74791e41a3ee2eb9cdae35c36e0b980f04cb4b8df003b3a5791c3e27
          - generic [ref=f4e149]:
            - strong [ref=f4e150]: A · 算术学习 · passed
            - button "返回对应会话" [ref=f4e151] [cursor=pointer]
          - generic [ref=f4e152]:
            - strong [ref=f4e153]: B · 条件分支学习 · passed
            - button "返回对应会话" [ref=f4e154] [cursor=pointer]
          - paragraph [ref=f4e155]: 同配置可只修失败侧；改配置需 A / B 同时重新完成第五轮。
          - group [ref=f4e156]:
            - generic "不可变交付快照与来源" [ref=f4e157] [cursor=pointer]
          - region "通关奖励" [ref=f4e158]:
            - heading "当前课程已完成！" [level=3] [ref=f4e162]
            - paragraph [ref=f4e163]: 你完成了本关挑战。被测方案与进度已保存。
            - paragraph [ref=f4e164]:
              - text: 已解锁组件：
              - strong [ref=f4e165]: 会话与运行控制 · session.control
            - generic [ref=f4e166]:
              - button "继续尝试" [ref=f4e167] [cursor=pointer]
              - button "查看运行记录" [ref=f4e168] [cursor=pointer]
              - button "返回课程目录" [ref=f4e169] [cursor=pointer]
          - group [ref=f4e170]:
            - generic "展开实际通过的会话内核奖励" [ref=f4e171] [cursor=pointer]
          - button "重新保存这份正式通关报告" [ref=f4e172] [cursor=pointer]
        - group [ref=f4e173]:
          - generic "历史交付记录（不会覆盖）" [ref=f4e174] [cursor=pointer]
      - dialog "确认实际 A / B 交付" [ref=f4e175]:
        - generic [ref=f4e176]:
          - heading "确认实际 A / B 交付" [level=2] [ref=f4e177]
          - button "关闭" [ref=f4e178] [cursor=pointer]
        - paragraph [ref=f4e179]: 共同配置指纹：5518d1dd74791e41a3ee2eb9cdae35c36e0b980f04cb4b8df003b3a5791c3e27
        - generic [ref=f4e180]:
          - heading "A · 算术学习" [level=3] [ref=f4e181]
          - generic [ref=f4e182]:
            - text: 实际前序练习 Run
            - combobox "实际前序练习 Run 选中版本：A 算术学习 · 2026-11-02T07:22:33.632Z · 测试来源 · 配置 5518d1dd7479 Run run-295fee1b-06f2-4018-9383-74aea9c5cfd8" [ref=f4e183]:
              - option "请选择已保存材料"
              - option "A 算术学习 · 2026-11-02T07:16:40.278Z · 测试来源 · 配置 a008e7269522 · run-55dd4338-e48d-4b28-891b-fce47af53f7a · 旧配置"
              - option "A 算术学习 · 2026-11-02T07:17:55.213Z · 测试来源 · 配置 d7739b0fc9ed · run-e127186d-00dd-49d2-93b7-0613138c5b3d · 旧配置"
              - option "A 算术学习 · 2026-11-02T07:19:17.388Z · 测试来源 · 配置 d0cbf0e44a06 · run-1d24fd64-8773-4928-817e-8d22aa12393a · 旧配置"
              - option "A 算术学习 · 2026-11-02T07:21:02.580Z · 测试来源 · 配置 5518d1dd7479 · run-7c550f26-e209-4f32-89ed-15b5aeb01569"
              - option "A 算术学习 · 2026-11-02T07:22:33.632Z · 测试来源 · 配置 5518d1dd7479 · run-295fee1b-06f2-4018-9383-74aea9c5cfd8" [selected]
            - generic [ref=f4e184]: 选中版本：A 算术学习 · 2026-11-02T07:22:33.632Z · 测试来源 · 配置 5518d1dd7479
            - generic [ref=f4e185]: Run run-295fee1b-06f2-4018-9383-74aea9c5cfd8
          - generic [ref=f4e186]:
            - text: 实际最终自测卷 Run
            - combobox "实际最终自测卷 Run 选中版本：A 算术学习 · 2026-11-02T07:22:46.878Z · 测试来源 · 配置 5518d1dd7479 Run run-4de7f11a-6f58-48c8-a709-c4ea996572cb" [ref=f4e187]:
              - option "请选择已保存材料"
              - option "A 算术学习 · 2026-11-02T07:21:11.016Z · 测试来源 · 配置 5518d1dd7479 · run-df6a2456-7074-48bc-b9b9-e5c3e7e2f4ea"
              - option "A 算术学习 · 2026-11-02T07:22:46.878Z · 测试来源 · 配置 5518d1dd7479 · run-4de7f11a-6f58-48c8-a709-c4ea996572cb" [selected]
            - generic [ref=f4e188]: 选中版本：A 算术学习 · 2026-11-02T07:22:46.878Z · 测试来源 · 配置 5518d1dd7479
            - generic [ref=f4e189]: Run run-4de7f11a-6f58-48c8-a709-c4ea996572cb
          - group [ref=f4e190]:
            - generic "预览选中的最终自测卷" [ref=f4e191] [cursor=pointer]
        - generic [ref=f4e192]:
          - heading "B · 条件分支学习" [level=3] [ref=f4e193]
          - generic [ref=f4e194]:
            - text: 实际前序练习 Run
            - combobox "实际前序练习 Run 选中版本：B 条件分支学习 · 2026-11-02T07:21:29.015Z · 测试来源 · 配置 5518d1dd7479 Run run-2c698376-b549-4cc7-9ba4-c53ca9a95983" [ref=f4e195]:
              - option "请选择已保存材料"
              - option "B 条件分支学习 · 2026-11-02T07:16:43.429Z · 测试来源 · 配置 a008e7269522 · run-dc22a12c-0017-4a81-a0f3-3daa80402a5c · 旧配置"
              - option "B 条件分支学习 · 2026-11-02T07:17:59.512Z · 测试来源 · 配置 d7739b0fc9ed · run-84368e8a-d536-4280-ace6-7749c79840b5 · 旧配置"
              - option "B 条件分支学习 · 2026-11-02T07:19:31.484Z · 测试来源 · 配置 d0cbf0e44a06 · run-c7d7c6dd-0d7b-46fb-ab34-e619bacb9293 · 旧配置"
              - option "B 条件分支学习 · 2026-11-02T07:21:29.015Z · 测试来源 · 配置 5518d1dd7479 · run-2c698376-b549-4cc7-9ba4-c53ca9a95983" [selected]
            - generic [ref=f4e196]: 选中版本：B 条件分支学习 · 2026-11-02T07:21:29.015Z · 测试来源 · 配置 5518d1dd7479
            - generic [ref=f4e197]: Run run-2c698376-b549-4cc7-9ba4-c53ca9a95983
          - generic [ref=f4e198]:
            - text: 实际最终自测卷 Run
            - combobox "实际最终自测卷 Run 选中版本：B 条件分支学习 · 2026-11-02T07:21:37.860Z · 测试来源 · 配置 5518d1dd7479 Run run-e2e47b57-101e-4672-9dc3-62ed55563358" [ref=f4e199]:
              - option "请选择已保存材料"
              - option "B 条件分支学习 · 2026-11-02T07:21:37.860Z · 测试来源 · 配置 5518d1dd7479 · run-e2e47b57-101e-4672-9dc3-62ed55563358" [selected]
            - generic [ref=f4e200]: 选中版本：B 条件分支学习 · 2026-11-02T07:21:37.860Z · 测试来源 · 配置 5518d1dd7479
            - generic [ref=f4e201]: Run run-e2e47b57-101e-4672-9dc3-62ed55563358
          - group [ref=f4e202]:
            - generic "预览选中的最终自测卷" [ref=f4e203] [cursor=pointer]
        - button "确认交付已有两份作品" [disabled] [ref=f4e204]
        - status [ref=f4e205]: 正在验证并保存已有材料，不会再次调用模型。
```

# Test source

```ts
  2   | import { readTutorial } from '../../canvas-onboarding-gate/read-tutorial.mjs';
  3   | import type { CanvasLastPassedResponse } from '../../../../apps/server/src/canvas/protocol';
  4   | import { test, expect } from '@playwright/test';
  5   | import type { Page } from '@playwright/test';
  6   | import { createHash } from 'node:crypto';
  7   | import { gzipSync } from 'node:zlib';
  8   | import { mkdir, writeFile } from 'node:fs/promises';
  9   | import { CompletionSnapshotSchema, DraftSchema, SolutionSpecSchema, SessionInputSchema } from '@agent-learning/contracts';
  10  | import { sessionRoundReference, sessionRoundScope, sessionRoundInput } from '../../../../packages/levels/src';
  11  | import type { SessionRound } from '../../../../packages/levels/src';
  12  | const barrierEvidence: unknown[] = [];
  13  | const teachingEvidence: unknown[] = [];
  14  | async function applyTemplate(page: Page, kind: 'initial' | 'supplement' | 'followUp') {
  15  |   const names = { initial: '当前任务', supplement: '补充', followUp: '后续任务' }, input = page.getByRole('textbox', { name: kind === 'initial' ? '当前任务文本' : kind === 'supplement' ? '补充文本' : '后续任务文本', exact: true });
  16  |   const before = await (await page.request.get('/__level05/state')).json(), beforeDraft = JSON.stringify(await draft(page));
  17  |   await page.getByRole('button', { name: '查看与编辑' + names[kind] + '模板', exact: true }).click();
  18  |   let dialog = page.getByRole('dialog', { name: '编辑并预览任务模板' });
  19  |   const original = await dialog.getByRole('textbox', { name: '可编辑模板文本' }).inputValue();
  20  |   if (process.env.LEVEL07_TEACHING_EVIDENCE && teachingEvidence.length === 0) {
  21  |     await dialog.getByRole('textbox', { name: '可编辑模板文本' }).fill(original + '\n用户编辑的学习意图');
  22  |     await dialog.getByText('发送前原文预览', { exact: true }).click(); await capture(page, 'template-edit-preview', [1920]);
  23  |     await dialog.getByRole('button', { name: '取消模板编辑' }).click(); await expect(input).toHaveValue('');
  24  |     await page.getByRole('button', { name: '查看与编辑' + names[kind] + '模板', exact: true }).click();
  25  |     dialog = page.getByRole('dialog', { name: '编辑并预览任务模板' });
  26  |   }
  27  |   await dialog.getByRole('button', { name: '应用到空白草稿', exact: true }).click(); await expect(input).toHaveValue(original);
  28  |   if (process.env.LEVEL07_TEACHING_EVIDENCE && teachingEvidence.length === 0) {
  29  |     await input.fill(original + '\n保留我已填写的文字'); const own = await input.inputValue();
  30  |     await page.getByRole('button', { name: '查看与编辑' + names[kind] + '模板', exact: true }).click();
  31  |     await expect(page.getByRole('button', { name: '应用到空白草稿', exact: true })).toBeDisabled();
  32  |     await page.getByRole('button', { name: '取消模板编辑' }).click(); await expect(input).toHaveValue(own);
  33  |   }
  34  |   const after = await (await page.request.get('/__level05/state')).json();
  35  |   expect(after.calls).toBe(before.calls); expect(after.tools.length).toBe(before.tools.length); expect(JSON.stringify(await draft(page))).toBe(beforeDraft);
  36  |   teachingEvidence.push({ kind, text: await input.inputValue(), modelDelta: after.calls - before.calls, toolDelta: after.tools.length - before.tools.length, graphAndSystemUnchanged: true });
  37  | }
  38  | 
  39  | const out = process.env.LEVEL05_EVIDENCE_DIR ?? 'docs/work-products/level-05-session-control/n06/browser';
  40  | const diagnosticEvents: unknown[] = [];
  41  | test.beforeEach(async ({ page }) => {
  42  |   if (!process.env.LEVEL05_DIAGNOSE_DELIVERY) return;
  43  |   const record = (event: unknown) => { diagnosticEvents.push(event); console.log('DELIVERY_DIAGNOSTIC', JSON.stringify(event)); };
  44  |   page.on('console', message => { if (message.text().startsWith('DELIVERY_TRACE ')) record(JSON.parse(message.text().slice(15))); });
  45  |   page.on('request', request => { if (request.url().endsWith('/api/v1/submissions')) { const body = request.postDataJSON(); record({ event: 'request', at: Date.now(), commandId: body.commandId ?? null, submissionId: body.submissionId ?? null }); } });
  46  |   page.on('requestfailed', request => { if (request.url().endsWith('/api/v1/submissions')) record({ event: 'requestfailed', at: Date.now(), error: request.failure() }); });
  47  |   page.on('response', response => { if (response.url().endsWith('/api/v1/submissions')) record({ event: 'response', at: Date.now(), status: response.status(), bytes: response.headers()['content-length'] }); });
  48  |   await page.addInitScript(() => {
  49  |     const original = globalThis.fetch;
  50  |     globalThis.fetch = async function (...args) {
  51  |       const [input, init] = args, url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  52  |       if (!url.endsWith('/api/v1/submissions')) return original.apply(this, args);
  53  |       const start = Date.now(), signal = init?.signal;
  54  |       const describe = (value: unknown) => value instanceof Error ? { name: value.name, message: value.message, stack: value.stack } : String(value);
  55  |       const record = (event: string, detail: object = {}) => console.log('DELIVERY_TRACE ' + JSON.stringify({ event, at: Date.now(), elapsedMs: Date.now() - start, ...detail }));
  56  |       signal?.addEventListener('abort', () => record('abort', { reason: describe(signal.reason) }), { once: true });
  57  |       record('fetch-start');
  58  |       try { const response = await original.apply(this, args); record('fetch-response', { status: response.status }); return response; }
  59  |       catch (error) { record('fetch-error', { error: describe(error), aborted: signal?.aborted, reason: describe(signal?.reason) }); throw error; }
  60  |     };
  61  |   });
  62  | });
  63  | test.afterEach(async ({ page }, info) => {
  64  |   if (!process.env.LEVEL05_DIAGNOSE_DELIVERY) return;
  65  |   await mkdir(out, { recursive: true });
  66  |   // Preserve the forensic state before interacting with a possibly modal UI.
  67  |   await writeFile(out + '/delivery-diagnostics.json', JSON.stringify(diagnosticEvents, null, 2));
  68  |   await writeFile(out + '/final-storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  69  |   if (info.status !== info.expectedStatus) {
  70  |     const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' });
  71  |     if (await dialog.isVisible()) await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  72  |     for (const summary of await page.locator('details > summary').filter({ hasText: '查看技术详情' }).all()) {
  73  |       if (await summary.isVisible() && !(await summary.evaluate(element => element.parentElement?.hasAttribute('open')))) await summary.click();
  74  |     }
  75  |     await page.screenshot({ path: out + '/failure-technical.png', fullPage: true });
  76  |     await writeFile(out + '/failure-visible.txt', await page.locator('body').innerText());
  77  |   }
  78  | });
  79  | async function stored(page: Page, table: string) {
  80  |   return page.evaluate(async name => { const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace-v2'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const values = await new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return values; }, table);
  81  | }
  82  | const draft = async (page: Page) => DraftSchema.parse((await stored(page, 'drafts')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  83  | async function open(page: Page) {
  84  |   await page.goto('/'); await readTutorial(page, 'connect-model');
  85  |   await page.getByRole('button', { name:'打开目录', exact:true }).click();
  86  |   await page.locator('#course-navigation button').filter({hasText:'会话与运行控制'}).click();
  87  |   await readTutorial(page, 'session-control');
  88  |   await expect(page.getByRole('region', {name:'第五关工作区'})).toBeVisible();
  89  |   const source = await (await page.request.get('/__level05/seed')).json() as CanvasLastPassedResponse;
  90  |   expect((await draft(page)).solution.bindings).toEqual(source.execution!.solution.bindings);
  91  |   expect((await draft(page)).editorState.fieldValues.canvasV2).toBeTruthy();
  92  |   return source;
  93  | }
  94  | async function capture(page: Page, name: string, widths = [1440, 420, 390]) { await mkdir(out, {recursive:true}); for (const width of widths) { await page.setViewportSize({width,height:1000}); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({path:out+'/'+name+'-'+width+'.png'}); } await page.setViewportSize({width:1440,height:1000}); }
  95  | const deliveryEvidence: unknown[] = [];
  96  | async function submitDelivery(page: Page, expected: string) {
  97  |   const dialog=page.getByRole('dialog',{name:'确认实际 A / B 交付'});
  98  |   const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/submissions'),{timeout:30000}), at=Date.now();
  99  |   const button=dialog.getByRole('button',{name:'确认交付已有两份作品'}); await button.focus(); await page.keyboard.press('Enter');
  100 |   const http=await response, headersMs=Date.now()-at, bytes=Number(http.headers()['content-length']);
  101 |   expect(http.status()).toBe(200); await http.finished(); const bodyMs=Date.now()-at;
> 102 |   await expect.poll(()=>page.evaluate(()=>(globalThis as unknown as {delivery:{phase:string}}).delivery.phase)).toBe('parsed');
      |                                                                                                                 ^ Error: Test timeout of 420000ms exceeded
  103 |   const parsed=await page.evaluate(()=>(globalThis as unknown as {delivery:{elapsed:number;report:{status:string}}}).delivery);
  104 |   expect(parsed.report.status).toBe(expected); await expect(dialog).not.toBeVisible(); await expect(page.getByRole('button',{name:'交付评测：确认 A / B 实际材料'})).toBeEnabled();
  105 |   const evidence={bytes,headersMs,bodyMs,parsedMs:parsed.elapsed,durableUiMs:Date.now()-at,report:parsed.report};
  106 |   console.log('actual delivery phases',JSON.stringify(evidence)); deliveryEvidence.push(evidence); await writeFile(out+'/capacity.json',JSON.stringify(deliveryEvidence,null,2));
  107 | }
  108 | async function tab(page: Page, name: string) { await page.getByRole('tab', { name, exact: true }).click(); }
  109 | async function create(page: Page, name: string, topic: string) {
  110 |   await page.getByRole('button', { name: '新建会话', exact: true }).click();
  111 |   const dialog = page.getByRole('dialog', { name: '新建独立会话' });
  112 |   await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic);
  113 |   await dialog.getByRole('button', { name: '确认保存' }).click(); await expect(dialog).not.toBeVisible();
  114 |   await expect(page.locator('.session-main h3').first()).toHaveText(name);
  115 | }
  116 | async function wireRound(page: Page, round: SessionRound) {
  117 |   console.log('wire', round);
  118 |   await tab(page, '内核编辑');
  119 |   const current = await draft(page), solved = sessionRoundReference(SolutionSpecSchema.parse(current.solution), round), scope = sessionRoundScope(solved, round);
  120 |   await tab(page, '五轮教学'); if (process.env.LEVEL07_TEACHING_EVIDENCE && round >= 3) { await capture(page, 'round-'+round+'-ordinary', [1920]); await page.getByText('局部接线例子', { exact: true }).click(); await capture(page, 'round-'+round+'-local', [1920]); } await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click(); if (process.env.LEVEL07_TEACHING_EVIDENCE && round >= 3) await capture(page, 'round-'+round+'-advanced', [1920]);
  121 |   expect(JSON.parse(await page.locator('.session-course details').filter({has:page.getByText('当前实际内核的完整接线参考（只读）',{exact:true})}).locator('pre').innerText())).toEqual(solved); expect((await draft(page)).solution).toEqual(current.solution); await tab(page, '内核编辑');
  122 |   const panel = page.locator('.session-kernel:visible').last();
  123 |   async function wire(from: string, to: string, reference = false) {
  124 |     const source = reference ? panel.getByRole('button', { name: from }).first() : panel.getByRole('button', { name: from, exact: true });
  125 |     const target = panel.getByRole('button', { name: to, exact: true });
  126 |     try { await expect(source).toBeEnabled(); } catch(e) { await mkdir(out,{recursive:true}); await writeFile(out+'/wire-disabled-dom.html',await page.content()); await writeFile(out+'/wire-disabled-state.json',JSON.stringify({from,to,round,draft:await draft(page),url:page.url(),body:await page.locator('body').innerText(),state:await page.evaluate(()=>({x:scrollX,y:scrollY,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight}))},null,2)); throw e; } await source.focus(); await page.keyboard.press('Enter');
  127 |     await expect(source).toHaveAttribute('aria-pressed', 'true'); await expect(target).toBeEnabled();
  128 |     await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
  129 |     await expect(panel.getByRole('checkbox', { name: '更换已有连接' })).toBeEnabled();
  130 |   }
  131 |   for (const node of solved.agents[0]!.flow.nodes) for (const [port, value] of Object.entries(node.inputs)) {
  132 |     const old = current.solution.agents[0]!.flow.nodes.find(n => n.id === node.id)?.inputs[port];
  133 |     if (JSON.stringify(old) === JSON.stringify(value)) continue;
  134 |     if (value.kind === 'output') await wire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`);
  135 |     else { const ref = scope.references.find(r => JSON.stringify(r.ref) === JSON.stringify(value)); if (!ref) throw Error(JSON.stringify(value)); await wire(ref.label, `${node.id} input ${port}`, true); }
  136 |   }
  137 |   for (const edge of solved.agents[0]!.flow.edges) if (!current.solution.agents[0]!.flow.edges.some(e => e.from === edge.from && e.exit === edge.exit && e.to === edge.to)) {
  138 |     await wire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  139 |   }
  140 |   await expect.poll(async () => (await draft(page)).solution).toEqual(solved);
  141 | }
  142 | async function select(page: Page, name: string) { await tab(page, 'Session 会话'); await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); }
  143 | async function run(page: Page, topic: 'arithmetic' | 'conditionals', round: number, preset = false, invalid = false) {
  144 |   console.log('run', round, topic);
  145 |   console.log('browser compiler', await page.evaluate(async encoded => { try { const path = '/src/levels/session/presentation.ts'; const mod = await import(path); const result = mod.compileSessionDraft(JSON.parse(encoded)); return { ok: result.ok, diagnostics: result.diagnostics }; } catch (error) { return String(error); } }, JSON.stringify(await draft(page))));
  146 |   const before = await (await page.request.get('/__level05/state')).json();
  147 |   await page.request.post('/__level05/plan', { data: { topic, round, hold: round >= 4, invalid } });
  148 |   if (!(await page.getByRole('textbox', { name: '当前任务文本' }).inputValue())) await applyTemplate(page, 'initial'); if (round === 4 && !(await page.getByRole('textbox', { name: '补充文本', exact: true }).inputValue())) await applyTemplate(page, 'supplement'); if (round === 5 && !(await page.getByRole('textbox', { name: '后续任务文本' }).inputValue())) await applyTemplate(page, 'followUp');
  149 |   const sentInitial = await page.getByRole('textbox', { name: '当前任务文本' }).inputValue();
  150 |   if (round >= 4) await page.getByRole('checkbox', { name: /准备教学预设/ }).setChecked(preset);
  151 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  152 |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBeGreaterThan(before.calls);
  153 |   console.log('request-index', JSON.stringify({ cumulativeCalls: before.calls, currentInstanceRequests: before.requests.length, round, topic }));
  154 |   const firstMessages = (await (await page.request.get('/__level05/state')).json()).requests[before.requests.length] as {role:string;content:string}[]; expect(firstMessages.at(-1)?.content).toBe(sentInitial); if (round === 4) expect(firstMessages.some(message => message.content === sessionRoundInput(4, topic).supplement)).toBe(false);
  155 |   if (round >= 4) {
  156 |     if (preset) await expect(page.locator('.session-pending').filter({ hasText: '教学预设' }).last()).toContainText('待处理');
  157 |     else { const add=page.getByRole('button', { name: round === 4 ? '提交补充' : '加入后续队列', exact: true }); await expect(add).toBeEnabled(); await add.focus(); await page.keyboard.press('Enter'); }
  158 |     await page.request.post('/__level05/release');
  159 |   }
  160 |   // The chain has multiple real consumption/save barriers. Each must advance
  161 |   // within the backend's 30s durable window; 30s is not a whole-chain budget.
  162 |   const progress = async () => page.evaluate(async () => { const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);}); const get=<T,>(name:string)=>new Promise<T[]>(resolve=>{const r=db.transaction(name).objectStore(name).getAll();r.onsuccess=()=>resolve(r.result);}); const leases=await get<{ownerId:string;lease?:{runId:string}}>('workspaceLeases'), runs=await get<{runId:string;response:{state:{status:string;checkpoint?:{checkpointId:string};consumption?:{consumptionId:string}}}}>('sessionRuns'), heads=await get<{revision:number}>('sessionHeads');db.close();const lease=leases[0], state=runs.find(r=>r.runId===lease?.lease?.runId)?.response.state;return JSON.stringify({owner:lease?.ownerId,runId:lease?.lease?.runId,status:state?.status,checkpoint:state?.checkpoint?.checkpointId,consumption:state?.consumption?.consumptionId,revisions:heads.map(h=>h.revision)}); });
  163 |   while (await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible()) { const marker=await progress(), barrierStarted=Date.now(); await expect.poll(async()=>await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible() ? progress() : null,{timeout:30000}).not.toBe(marker); barrierEvidence.push({topic,round,invalid,elapsedMs:Date.now()-barrierStarted,before:JSON.parse(marker),after:JSON.parse(await progress())}); }
  164 |   await writeFile(out+'/barriers.json',JSON.stringify(barrierEvidence,null,2));
  165 |   const currentHeads=(await stored(page,'sessionHeads')) as {reports?:{status:string;createdAt:string}[]}[];
  166 |   expect(currentHeads.flatMap(h=>h.reports??[]).every(report=>report.status==='completed')).toBe(true);
  167 |   await expect(page.locator('.session-status')).toContainText('草稿已保存');
  168 |   await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/); console.log('saved run summary', JSON.stringify((await stored(page, 'sessionHeads')).flatMap(value => (value as { reports?: {runId:string;status:string;error:unknown;calls:{kind:string;status:string}[]}[] }).reports ?? []).map(report => ({runId:report.runId,status:report.status,error:report.error,calls:report.calls.map(call=>({kind:call.kind,status:call.status}))}))));
  169 | }
  170 | test('actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery', async ({ page }) => {
  171 |   test.setTimeout(420000); await mkdir(out, { recursive: true });
  172 |   const initialCalls = (await (await page.request.get('/__level05/state')).json()).calls;
  173 |   const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.log('PAGE_ERROR',error.stack); });
  174 |   const source = await (await page.request.get('/__level05/seed')).json() as CanvasLastPassedResponse;
  175 |   if (process.env.LEVEL05_RESUME_SCENE) { await page.goto('/'); await page.getByRole('button', {name:'建立新会话',exact:true}).click(); await expect(page.getByRole('region',{name:'第五关工作区'})).toBeVisible(); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); await tab(page,'内核编辑');  await page.getByLabel('API key',{exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click(); } else {
  176 |   await open(page);
  177 |   await page.getByRole('button', { name: '我还不熟悉，逐轮学习' }).click();
  178 |   await tab(page, '内核编辑'); 
  179 |   await page.getByLabel('API key', {exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  180 |   await expect(page.locator('.session-settings')).toContainText('会话已绑定');
  181 |   await tab(page, 'Session 会话'); await create(page, 'A 待改名', 'arithmetic'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  182 |   await page.getByRole('button',{name:'改名',exact:true}).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('A 算术学习'); await page.getByRole('dialog').getByRole('button',{name:'确认保存'}).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  183 |   await create(page, 'B 条件分支学习', 'conditionals'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  184 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(initialCalls);
  185 |   for (const round of [2, 3, 4, 5] as const) {
  186 |     // The real server permits 240 reads/minute. Pace this accelerated multi-round
  187 |     // fixture at idle boundaries; retain the production limiter and recovery semantics.
  188 |     if (round > 2) await page.waitForTimeout(61000);
  189 |     await tab(page, '五轮教学'); await page.getByRole('button', { name: `进入第 ${round} 轮，显式连接新能力` }).click();
  190 |     const missing = structuredClone((await draft(page)).solution); await page.reload();
  191 |     await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).solution).toEqual(missing);
  192 |     await wireRound(page, round);
  193 |     // Reload intentionally clears in-memory credentials. Existing configuration and input history remain.
  194 |      await page.getByLabel('API key', {exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.locator('.session-settings')).toContainText('会话已绑定');
  195 |     for (const topic of ['arithmetic', 'conditionals'] as const) { await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); await run(page, topic, round, round === 4); }
  196 |     if (round === 3) {
  197 |       const actual = await (await page.request.get('/__level05/state')).json();
  198 |       expect(actual.requests.at(-1).some((message: { content: string }) => message.content?.includes('conditionals 实际保存的笔记'))).toBe(true);
  199 |     }
  200 |   }
  201 |   }
  202 |   if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
```