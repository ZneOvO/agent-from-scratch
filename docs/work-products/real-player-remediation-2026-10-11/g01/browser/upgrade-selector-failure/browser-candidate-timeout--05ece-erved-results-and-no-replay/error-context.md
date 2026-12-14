# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: browser.spec.ts >> candidate timeout old profile upgrades with preserved results and no replay
- Location: docs\work-products\real-player-remediation-2026-10-11\g01\replay\browser.spec.ts:152:1

# Error details

```
TimeoutError: locator.fill: Timeout 15000ms exceeded.
Call log:
  - waiting for getByLabel('API key model', { exact: true })
    - locator resolved to <input type="password" autocomplete="off" aria-invalid="false" aria-label="API key model" value="explicit-test-only-n01-key"/>
    - fill("explicit-test-only-g01-cross-level")
  - attempting fill action
    2 × waiting for element to be visible, enabled and editable
      - element is not visible
    - retrying fill action
    - waiting 20ms
    2 × waiting for element to be visible, enabled and editable
      - element is not visible
    - retrying fill action
      - waiting 100ms
    29 × waiting for element to be visible, enabled and editable
       - element is not visible
     - retrying fill action
       - waiting 500ms

```

# Page snapshot

```yaml
- main [ref=e3]:
  - generic [ref=e4]:
    - generic [ref=e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=e10]
      - generic [ref=e11]: 当前关卡：连接模型
    - generic [ref=e12]:
      - button "打开目录" [ref=e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=e16] [cursor=pointer]
      - generic [ref=e19]: v0.3.0
  - status [ref=e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - group [ref=e23]:
    - generic [ref=e24]:
      - generic [ref=e25]:
        - generic [ref=e26]:
          - generic [ref=e27]:
            - paragraph [ref=e28]: 把第一次真实调用变成看得见的过程
            - heading "连接模型" [level=2] [ref=e29]
          - status [ref=e30]: 已保存到当前浏览器
        - generic [ref=e31]:
          - generic "组件图区域" [ref=e32]:
            - button "LLM Call 一次模型调用 会话已绑定" [pressed] [ref=e35] [cursor=pointer]:
              - strong [ref=e39]: LLM Call
              - generic [ref=e40]: 一次模型调用
              - generic [ref=e41]: 会话已绑定
          - generic "模块功能页" [ref=e42]:
            - generic [ref=e43]:
              - button "收起功能页" [ref=e44] [cursor=pointer]
              - button "全屏显示" [ref=e48] [cursor=pointer]
            - generic [ref=e51]:
              - generic [ref=e56]:
                - heading "LLM Call" [level=3] [ref=e57]
                - generic [ref=e58]: 连接、输入与回复
              - generic [ref=e59]: 会话已绑定
            - tablist "模块功能" [ref=e60]:
              - tab "配置" [ref=e61] [cursor=pointer]
              - tab "输入消息" [active] [selected] [ref=e62] [cursor=pointer]
            - tabpanel "输入消息" [ref=e63]:
              - region "待发送消息" [ref=e65]:
                - generic [ref=e66]:
                  - generic [ref=e67]: 当前输入
                  - textbox "当前输入" [ref=e68]: 请用不超过 100 字解释什么是 Agent，并举一个实际用途的例子。
                - paragraph [ref=e69]: 35 / 2,000 个 Unicode 字符
                - paragraph [ref=e70]: 每次只发送这里的输入。可以换一个问题；主题和 100 字示例要求不参与评分。
                - generic [ref=e71]:
                  - paragraph [ref=e72]: 输入上限 2000 个 Unicode 字符 · 输出 512 tokens
                  - paragraph [ref=e73]: 本次最多 1 次模型调用 · 60 秒 · 不自动重试
                  - group [ref=e74]:
                    - generic "全部有效限制" [ref=e75] [cursor=pointer]
                  - generic [ref=e76]:
                    - button "检查方案与代码" [ref=e77] [cursor=pointer]
                    - button "运行并评测" [ref=e78] [cursor=pointer]
            - generic [ref=e80]:
              - button "查看教学" [ref=e81] [cursor=pointer]
              - button "提示 1" [ref=e82] [cursor=pointer]
      - complementary "运行日志" [ref=e83]:
        - region "运行观察" [ref=e84]:
          - heading "运行日志" [level=2] [ref=e86]
          - generic [ref=e87]: 等待第一次运行
          - status [ref=e91]: 尚未运行
          - group [ref=e92]:
            - generic "运行时间线 · 0 条事件" [ref=e93] [cursor=pointer]
          - group [ref=e94]:
            - generic "本地运行记录" [ref=e95] [cursor=pointer]
```

# Test source

```ts
  1  | import { expect, type Page } from '@playwright/test';
  2  | import { createHash } from 'node:crypto';
  3  | import { writeFile } from 'node:fs/promises';
  4  | import { BUILD_LOOP_URLS } from '../../../../../packages/levels/src';
  5  | 
  6  | const tables = ['workspaceIdentity', 'agentSessions', 'sessionGroups', 'sessionInputs', 'sessionConsumptions', 'sessionRuns', 'sessionEvidence', 'sessionBlobs', 'sessionSubmissions', 'completionSnapshots'];
  7  | async function identities(page: Page) {
  8  |   const records = await page.evaluate(async names => {
  9  |     const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); });
  10 |     const result: Record<string, { id: string; text: string }[]> = {};
  11 |     for (const name of names) {
  12 |       const store = db.transaction(name).objectStore(name), key = store.keyPath;
  13 |       const values = await new Promise<Record<string, unknown>[]>(resolve => { const request = store.getAll(); request.onsuccess = () => resolve(request.result); });
  14 |       result[name] = values.map(value => ({ id: JSON.stringify(Array.isArray(key) ? key.map(part => value[part]) : value[String(key)]), text: JSON.stringify(value) }));
  15 |     }
  16 |     db.close(); return result;
  17 |   }, tables);
  18 |   return Object.fromEntries(Object.entries(records).map(([name, values]) => [name, Object.fromEntries(values.map(value => [value.id, createHash('sha256').update(value.text).digest('hex')]))]));
  19 | }
  20 | async function directory(page: Page, level: RegExp) {
  21 |   await page.getByRole('button', { name: /^(打开目录|课程目录)$/ }).click(); await page.getByRole('button', { name: level }).click();
  22 | }
  23 | async function bind(page: Page) {
  24 |   const firstLevel = await page.getByRole('tab', { name: '配置', exact: true }).count() > 0;
  25 |   await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com');
  26 |   await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash');
> 27 |   await page.getByLabel('API key model', { exact: true }).fill('explicit-test-only-g01-cross-level');
     |                                                           ^ TimeoutError: locator.fill: Timeout 15000ms exceeded.
  28 |   await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  29 |   const inputTab = page.getByRole('tab', { name: '输入消息', exact: true });
  30 |   if (firstLevel) await expect(inputTab).toHaveAttribute('aria-selected', 'true');
  31 |   else await expect(page.getByText('后端会话已绑定。尚未调用模型；运行时才验证密钥和模型是否可用。', { exact: true })).toBeVisible();
  32 | }
  33 | export async function continueLegacy(page: Page, name: string, out: string) {
  34 |   const before = await identities(page), stateBefore = await (await page.request.get('/__level05/state')).json();
  35 |   await directory(page, /01.*连接模型/); await expect(page.locator('.legacy-session-lock')).not.toHaveAttribute('disabled', '');
  36 |   await page.getByRole('button', { name: /^LLM Call/ }).click(); await bind(page);
  37 |   await page.getByLabel('当前输入', { exact: true }).fill('恢复旧故障后，通过公开界面开始的一次新任务。');
  38 |   await page.request.post('/__level05/boundary-plan', { data: { steps: [{ text: '这是明确的新任务结果，旧任务没有重放。' }] } });
  39 |   const firstResponse = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/api/v1/evaluations'));
  40 |   await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  41 |   const first = await firstResponse; expect(first.status()).toBe(200); const firstHandle = (await first.json()).handle;
  42 |   await expect(page.getByRole('region', { name: '通关奖励' })).toBeVisible();
  43 |   await expect(page.getByRole('button', { name: '运行并评测', exact: true })).toBeEnabled();
  44 |   await page.screenshot({ path: `${out}/${name}-level01-new-task.png` });
  45 |   await directory(page, /04.*构建循环/); await expect(page.locator('.legacy-session-lock')).not.toHaveAttribute('disabled', '');
  46 |   await page.getByRole('button', { name: /工具循环 第 1 轮/ }).click();
  47 |   const direct = page.getByRole('button', { name: '直接动手', exact: true }); if (await direct.isVisible()) await direct.click();
  48 |   await page.getByRole('tab', { name: '配置与限制', exact: true }).click(); await bind(page);
  49 |   await page.getByRole('tab', { name: '连接执行图', exact: true }).click();
  50 |   for (const [from, to] of [['messages output messages', 'append input messages'], ['call output response', 'append input response'], ['execute output results', 'append input results']]) {
  51 |     const source = page.getByRole('button', { name: from!, exact: true }); await source.focus(); await page.keyboard.press('Enter'); await expect(source).toHaveAttribute('aria-pressed', 'true');
  52 |     await page.getByRole('button', { name: to!, exact: true }).focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
  53 |   }
  54 |   await page.request.post('/__level05/boundary-plan', { data: { steps: [{ urls: [BUILD_LOOP_URLS.arithmetic] }] } });
  55 |   const fourthResponse = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/api/v1/runs'));
  56 |   await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click();
  57 |   const fourth = await fourthResponse; expect(fourth.status()).toBe(200); const fourthHandle = (await fourth.json()).handle;
  58 |   await expect(page.getByRole('button', { name: '保存本轮并进入第 2 轮', exact: true })).toBeEnabled();
  59 |   await expect(page.getByRole('button', { name: '运行第 1 轮', exact: true })).toBeEnabled();
  60 |   await page.screenshot({ path: `${out}/${name}-level04-new-task.png` });
  61 |   const after = await identities(page), stateAfter = await (await page.request.get('/__level05/state')).json();
  62 |   for (const [table, records] of Object.entries(before)) for (const [id, sha] of Object.entries(records)) expect(after[table]?.[id], `${table}/${id}`).toBe(sha);
  63 |   expect(stateAfter.calls - stateBefore.calls).toBe(2); expect(stateAfter.tools.length - stateBefore.tools.length).toBe(1);
  64 |   await writeFile(`${out}/${name}-cross-level-continuation.json`, JSON.stringify({ origin: 'test', realModel: 0, realTool: 0, recoveryDispatch: 0, explicitNewModel: 2, explicitNewTool: 1, firstHandle, fourthHandle, before, after, preservedByRecordId: true }, null, 2));
  65 | }
  66 | 
```