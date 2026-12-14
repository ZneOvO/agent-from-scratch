# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: legacy-layout.spec.ts >> legacy module remains visible after entering an oversized Unicode message
- Location: tests\integration\n07\e2e\legacy-layout.spec.ts:4:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: '运行并评测', exact: true })
Expected: visible
Timeout: 3000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('button', { name: '运行并评测', exact: true }) with timeout 3000ms
  - waiting for getByRole('button', { name: '运行并评测', exact: true })

```

```yaml
- main:
  - heading "从零开始的 Agent 学习" [level=1]
  - text: 当前关卡：连接模型
  - button "打开目录"
  - button "收起日志" [expanded]
  - text: v0.3.0
  - status: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - group:
    - status: 消息草稿已保存。
    - paragraph: 把第一次真实调用变成看得见的过程
    - heading "连接模型" [level=2]
    - status: 已保存到当前浏览器
    - complementary "运行日志":
      - region "运行观察":
        - heading "运行日志" [level=2]
        - text: 等待第一次运行
        - status: 尚未运行
        - group: 运行时间线 · 0 条事件
        - group: 本地运行记录
```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test';
  2  | import { N07_KEY } from '../../../fixtures/n07/application';
  3  | 
  4  | test('legacy module remains visible after entering an oversized Unicode message', async ({ page }) => {
  5  |   await page.goto('/');
  6  |   await page.getByRole('button', { name: '建立新会话' }).click();
  7  |   await page.getByRole('button', { name: /^LLM Call/ }).click();
  8  |   await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com');
  9  |   await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash');
  10 |   await page.getByLabel('API key model', { exact: true }).fill(N07_KEY);
  11 |   await page.getByRole('button', { name: '绑定当前会话' }).click();
  12 |   await page.getByLabel('当前输入', { exact: true }).fill('🙂'.repeat(2001));
  13 |   console.log('LAYOUT_PROBE', await page.locator('.workspace-stage').evaluate(element => {
  14 |     const result = [];
  15 |     for (let node: Element | null = element; node; node = node.parentElement) {
  16 |       const style = getComputedStyle(node);
  17 |       result.push({ tag: node.tagName, class: node.className, rect: node.getBoundingClientRect().toJSON(), display: style.display, visibility: style.visibility, contentVisibility: style.contentVisibility, overflow: style.overflow });
  18 |     }
  19 |     return result;
  20 |   }));
> 21 |   await expect(page.getByRole('button', { name: '运行并评测', exact: true })).toBeVisible({ timeout: 3000 });
     |                                                                          ^ Error: expect(locator).toBeVisible() failed
  22 | });
  23 | 
```