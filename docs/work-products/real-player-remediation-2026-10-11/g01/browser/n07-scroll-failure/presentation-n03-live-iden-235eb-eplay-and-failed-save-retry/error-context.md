# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: presentation.spec.ts >> n03 live identity, terminal stop, fullscreen reward, replay and failed-save retry
- Location: tests\integration\n07\e2e\presentation.spec.ts:17:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false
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
    - status [ref=e24]: 评测通过，被测方案与进度已保存。可继续尝试或进入下一关。
    - generic [ref=e25]:
      - generic [ref=e26]: 评测编号：aa94f952-e22e-4809-a7c7-da469b9bfe01
      - button "重新读取评测结果" [ref=e27] [cursor=pointer]
    - generic [ref=e28]:
      - generic [ref=e29]:
        - generic [ref=e30]:
          - generic [ref=e31]:
            - paragraph [ref=e32]: 把第一次真实调用变成看得见的过程
            - heading "连接模型" [level=2] [ref=e33]
          - status [ref=e34]: 已保存到当前浏览器
        - generic [ref=e35]:
          - generic "组件图区域" [ref=e36]:
            - button "LLM Call 一次模型调用 运行完成" [pressed] [ref=e39] [cursor=pointer]:
              - strong [ref=e43]: LLM Call
              - generic [ref=e44]: 一次模型调用
              - generic [ref=e45]: 运行完成
          - generic "模块功能页" [ref=e46]:
            - generic [ref=e47]:
              - button "收起功能页" [ref=e48] [cursor=pointer]
              - button "全屏显示" [ref=e52] [cursor=pointer]
            - generic [ref=e55]:
              - generic [ref=e60]:
                - heading "LLM Call" [level=3] [ref=e61]
                - generic [ref=e62]: 连接、输入与回复
              - generic [ref=e63]: 运行完成
            - tablist "模块功能" [ref=e64]:
              - tab "配置" [ref=e65] [cursor=pointer]
              - tab "输入消息" [ref=e66] [cursor=pointer]
              - tab "回复" [selected] [ref=e67] [cursor=pointer]
            - tabpanel "回复" [ref=e68]:
              - generic [ref=e69]:
                - heading "实际回复与结果" [level=3] [ref=e70]
                - generic [ref=e71]:
                  - generic [ref=e72]:
                    - generic [ref=e73]: 模型回复
                    - button "查看原文" [ref=e74] [cursor=pointer]
                  - region "模型回复" [ref=e75]:
                    - paragraph [ref=e77]: 这是完整回复：长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。
                - button "查看运行日志" [ref=e78] [cursor=pointer]
              - region "API 编译结果" [ref=e79]:
                - heading "方案检查与 TypeScript" [level=2] [ref=e80]
                - group [ref=e81]:
                  - generic "查看与当前配置对应的 TypeScript" [ref=e82] [cursor=pointer]
            - generic [ref=e84]:
              - button "查看教学" [ref=e85] [cursor=pointer]
              - button "提示 1" [ref=e86] [cursor=pointer]
        - region "通关奖励" [ref=e87]:
          - heading "当前课程已完成！" [level=3] [ref=e91]
          - paragraph [ref=e92]: 你完成了本关挑战。被测方案与进度已保存。
          - paragraph [ref=e93]:
            - text: 已解锁组件：
            - strong [ref=e94]: LLM Call
          - generic [ref=e95]:
            - button "继续尝试" [ref=e96] [cursor=pointer]
            - button "查看运行记录" [ref=e97] [cursor=pointer]
            - button "返回课程目录" [ref=e98] [cursor=pointer]
      - complementary "运行日志" [ref=e99]:
        - region "运行观察" [ref=e100]:
          - heading "运行日志" [level=2] [ref=e102]
          - status [ref=e103]: 运行完成
          - generic [ref=e104]: 当前观察 · run-86ddeb14-c42e-444f-b871-6034169ef950
          - paragraph [ref=e105]: 运行结束。通关状态以正式评测报告为准。
          - generic "流式回复" [ref=e106]:
            - generic [ref=e107]:
              - generic [ref=e108]:
                - generic [ref=e109]: 模型回复
                - button "查看原文" [ref=e110] [cursor=pointer]
              - region "模型回复" [ref=e111]:
                - paragraph [ref=e113]: 这是完整回复：长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。 长回复阅读验证：保留完整文字与换行。
          - generic [ref=e114]:
            - generic [ref=e115]:
              - term [ref=e116]: 状态
              - definition [ref=e117]: 运行完成
            - generic [ref=e118]:
              - term [ref=e119]: 耗时
              - definition [ref=e120]: 0.0 秒
            - generic [ref=e121]:
              - term [ref=e122]: 模型 / 工具调用
              - definition [ref=e123]: 1 / 0
            - generic [ref=e124]:
              - term [ref=e125]: 输入 / 输出 token
              - definition [ref=e126]: 服务未提供 / 服务未提供
            - generic [ref=e127]:
              - term [ref=e128]: 实际请求的模型配置
              - definition [ref=e129]: deepseek-flash · https://api.deepseek.com
          - generic [ref=e130]:
            - button "查询并续接" [ref=e131] [cursor=pointer]
            - button "清理此详细轨迹" [ref=e132] [cursor=pointer]
          - group [ref=e133]:
            - generic "运行时间线 · 19 条事件" [ref=e134] [cursor=pointer]
          - group [ref=e135]:
            - generic "本地运行记录" [ref=e136] [cursor=pointer]
```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test';
  2  | import { mkdir, writeFile } from 'node:fs/promises';
  3  | import { resolve } from 'node:path';
  4  | import { N07_KEY } from '../../../fixtures/n07/application';
  5  | const evidence = resolve(process.env.N03_EVIDENCE_DIR ?? 'docs/work-products/blue-white-progressive-ui/n03');
  6  | test.beforeAll(() => mkdir(evidence, { recursive: true }));
  7  | async function ready(page: import('@playwright/test').Page) {
  8  |   await page.setViewportSize({ width: 1440, height: 1000 });
  9  |   await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  10 |   await page.getByRole('button', { name: /^LLM Call/ }).click();
  11 |   await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com');
  12 |   await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash');
  13 |   await page.getByLabel('API key model', { exact: true }).fill(N07_KEY);
  14 |   await page.getByRole('button', { name: '绑定当前会话' }).click();
  15 |   await expect(page.getByRole('tab', { name: '输入消息' })).toHaveAttribute('aria-selected', 'true');
  16 | }
  17 | test('n03 live identity, terminal stop, fullscreen reward, replay and failed-save retry', async ({ page }) => {
  18 |   const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  19 |   await ready(page);
  20 |   await page.evaluate(() => { Reflect.set(window, 'n03Animations', 0); document.addEventListener('animationstart', event => { if (event.animationName === 'reward-arrive') Reflect.set(window, 'n03Animations', Number(Reflect.get(window, 'n03Animations')) + 1); }); });
  21 |   await page.getByLabel('当前输入', { exact: true }).fill('stop');
  22 |   await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  23 |   await expect(page.locator('.module-node .module-running')).toBeVisible();
  24 |   await expect(page.locator('.module-head .module-running')).toBeVisible();
  25 |   await page.screenshot({ path: resolve(evidence, '05-model-running.png'), fullPage: true });
  26 |   await page.getByRole('button', { name: '全屏显示' }).click();
  27 |   await expect(page.getByRole('complementary')).toBeHidden();
  28 |   await page.getByRole('button', { name: '停止运行', exact: true }).click();
  29 |   await expect(page.locator('.module-running')).toHaveCount(0);
  30 |   await expect(page.getByLabel('通关奖励')).toHaveCount(0);
  31 |   await page.keyboard.press('Escape');
  32 |   await expect(page.locator('.run-status')).toContainText('已停止');
  33 |   await page.screenshot({ path: resolve(evidence, 'cancelled.png'), fullPage: true });
  34 |   const longPrompt = '长回复阅读验证：保留完整文字与换行。\n'.repeat(60);
  35 |   await page.getByLabel('当前输入', { exact: true }).fill(longPrompt);
  36 |   // Inject only the completion-store transaction failure, leaving drafts and events working.
  37 |   await page.evaluate(() => { const original = IDBObjectStore.prototype.add; Reflect.set(window, 'n03Restore', () => { IDBObjectStore.prototype.add = original; }); IDBObjectStore.prototype.add = function (...args) { if (this.name === 'completionSnapshots') { this.transaction.abort(); throw new DOMException('fixture', 'QuotaExceededError'); } return original.apply(this, args); }; });
  38 |   await page.getByRole('button', { name: '全屏显示' }).click();
  39 |   await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  40 |   await expect(page.getByText(/后端已通过，但本地通关保存失败/)).toBeVisible();
  41 |   await expect(page.getByLabel('通关奖励')).toHaveCount(0);
  42 |   expect(await page.evaluate(() => Reflect.get(window, 'n03Animations'))).toBe(0);
  43 |   await page.screenshot({ path: resolve(evidence, 'save-failed-no-reward.png'), fullPage: true });
  44 |   await page.evaluate(() => Reflect.get(window, 'n03Restore')());
  45 |   await page.getByRole('button', { name: '重新读取评测结果' }).click();
  46 |   await expect(page.getByLabel('通关奖励')).toBeVisible();
  47 |   await expect.poll(() => page.evaluate(() => Reflect.get(window, 'n03Animations'))).toBe(1);
  48 |   await page.screenshot({ path: resolve(evidence, '06-reward-fullscreen.png'), fullPage: true });
  49 |   await page.keyboard.press('Escape');
  50 |   await page.getByRole('tab', { name: '回复', exact: true }).click();
  51 |   await page.screenshot({ path: resolve(evidence, '06-reward-docked.png'), fullPage: true });
  52 |   await page.getByRole('button', { name: '重新读取评测结果' }).click();
  53 |   await expect(page.getByLabel('通关奖励')).toHaveAttribute('data-fresh', 'false');
  54 |   expect(await page.evaluate(() => Reflect.get(window, 'n03Animations'))).toBe(1);
  55 |   await expect(page.getByLabel('流式回复')).toContainText(longPrompt.trim());
  56 |   for (const width of [390, 420]) {
  57 |     await page.setViewportSize({ width, height: 844 });
  58 |     expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  59 |     const response = page.getByLabel('流式回复');
  60 |     await response.evaluate(element => { element.scrollTop = element.scrollHeight; });
> 61 |     expect(await response.evaluate(element => element.scrollTop > 0 && element.scrollWidth <= element.clientWidth)).toBe(true);
     |                                                                                                                     ^ Error: expect(received).toBe(expected) // Object.is equality
  62 |     await page.screenshot({ path: resolve(evidence, `long-reply-${width}.png`), fullPage: true });
  63 |   }
  64 |   await page.setViewportSize({ width: 1440, height: 1000 });
  65 |   await page.getByText('本地运行记录', { exact: true }).click();
  66 |   await page.locator('.records button').last().click();
  67 |   await expect(page.locator('.run-status')).toContainText('历史回放');
  68 |   await expect(page.locator('.module-running')).toHaveCount(0);
  69 |   await page.screenshot({ path: resolve(evidence, 'history-replay.png'), fullPage: true });
  70 |   await page.reload();
  71 |   await expect(page.getByLabel('通关奖励')).toHaveAttribute('data-fresh', 'false');
  72 |   await page.screenshot({ path: resolve(evidence, 'old-completion.png'), fullPage: true });
  73 |   expect(errors).toEqual([]);
  74 |   await writeFile(resolve(evidence, 'browser-observations.json'), JSON.stringify({ pageErrors: errors, animationStartsForSavedEvaluation: 1, failedSaveReward: false, fullscreenStopAndReward: true, replayStatic: true, refreshStatic: true, realProviderCalls: 0 }, null, 2));
  75 | });
  76 | test('n03 reduced motion keeps equivalent running text and reward without movement', async ({ page }) => {
  77 |   await page.emulateMedia({ reducedMotion: 'reduce' }); await ready(page);
  78 |   await page.getByLabel('当前输入', { exact: true }).fill('stop'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  79 |   const icon = page.locator('.module-head .module-running'); await expect(icon).toBeVisible();
  80 |   expect(await icon.evaluate(element => getComputedStyle(element).animationName)).toBe('none');
  81 |   await expect(page.getByLabel('通关奖励')).toBeVisible();
  82 |   expect(await page.getByLabel('通关奖励').evaluate(element => getComputedStyle(element).animationName)).toBe('none');
  83 |   await page.screenshot({ path: resolve(evidence, 'reduced-motion-reward.png'), fullPage: true });
  84 | });
  85 | 
```