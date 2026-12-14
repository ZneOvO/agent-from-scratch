import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium, expect } from '@playwright/test';
import { RunPanel } from '../../apps/web/src/components/RunPanel.tsx';
import { describeEvent } from '../../apps/web/src/workspace/observer.ts';
import { evidence, production, save, buildManifest } from './common.mjs';

// Zero paid calls. Render the final component with the preserved actual completed
// report and event trace; no fake completion is inserted into the application DB.
const prior = JSON.parse(readFileSync(resolve(evidence, 'corrected-real-path.json'), 'utf8'));
const report = prior.reports.at(-1).run.report, trace = prior.finalState.events.find(item => item.runId === report.runId);
if (report.status !== 'completed' || trace.events.map(describeEvent).some(event => event.delta)) throw Error('Expected actual tool-only completed trace');
const noop = () => undefined;
const html = renderToStaticMarkup(createElement(RunPanel, { api: {}, view: { report, trace, active: false, message: '已完成运行的离线显示核查。', models: [{ bindingId: 'model', model: 'deepseek-flash', endpoint: 'https://api.deepseek.com' }] }, summaries: [], onReplay: noop, onReconnect: noop, onStop: noop, onClear: noop }));
const css = readdirSync('dist/web/assets').filter(name => name.endsWith('.css')).map(name => readFileSync(resolve('dist/web/assets', name), 'utf8')).join('\n');
const service = await production(); let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true }); const context = await browser.newContext({ viewport: { width: 1000, height: 900 } }); const page = await context.newPage();
  await page.setContent(`<html lang="zh-CN"><meta charset="utf-8"><style>${css}</style><body style="padding:24px;max-width:720px">${html}</body></html>`);
  await expect(page.getByLabel('流式回复')).toHaveText('当前轨迹没有可显示的文本回复。'); await expect(page.getByLabel('运行观察')).toContainText('completed'); await page.getByLabel('运行观察').screenshot({ path: resolve(evidence, 'final-completed-no-text.png') });
  await page.goto(service.origin); await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await expect(page.getByLabel('流式回复')).toHaveText('当前轨迹没有可显示的文本回复。');
  const course = (await (await page.request.get(`${service.origin}/api/v1/courses/1.0.0`, { headers: { origin: service.origin } })).json()).course;
  if (course.levels.map(item => item.id).join(',') !== 'connect-model,compose-messages,call-tools') throw Error('Release course mismatch');
  const files = readdirSync('dist/web/assets').filter(name => name.endsWith('.js')), text = files.map(name => readFileSync(resolve('dist/web/assets', name), 'utf8')).join('\n');
  if (!text.includes('当前轨迹没有可显示的文本回复。') || /TOOL_SOURCE_PASSED|createTestIntegrations|__n09|__g01/.test(text)) throw Error('Release browser bundle boundary mismatch');
  save('final-display.json', { status: 'passed', browser: browser.version(), actualReportSourceCommit: prior.testedCommit, actualRunId: report.runId, actualTraceEvents: trace.events.length, ordinaryTextDeltas: 0, completedFallback: '当前轨迹没有可显示的文本回复。', offlineComponentRender: true, insertedApplicationSnapshots: 0, finalProductionUiShowsSameFallback: true, courseIds: course.levels.map(item => item.id), paidModelCalls: 0, webpageCalls: 0 }); save('final-build-manifest.json', buildManifest());
  console.log('Final neutral fallback rendered with actual prior completed trace; final production UI/bundle passed without external calls.');
} finally { await browser?.close(); save('final-display-cleanup.json', await service.close()); }
