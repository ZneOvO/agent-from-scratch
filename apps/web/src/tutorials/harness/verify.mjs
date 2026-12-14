/* global window, document, innerWidth, innerHeight, devicePixelRatio, requestAnimationFrame, HTMLMediaElement */
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
const output = process.env.TUTORIAL_EVIDENCE_DIR ?? 'docs/work-products/canvas-onboarding-refinement/n02';
await mkdir(output, { recursive: true });
const profile = `${output}/profile-${randomUUID()}`;
const url = `${process.env.TUTORIAL_BASE_URL ?? 'http://127.0.0.1:5192'}/src/tutorials/harness/tutorial.html`;
const result = { surface: 'Headless Chromium, real React and native browser dialog, fresh isolated profile; not Windows WebView2', profile, sizes: [], checks: [], media: [], eventTraces: [], errors: [], apiRequests: [], externalRequests: [] };
let context, page;
async function launch() {
  context = await chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  await context.route('**/*', route => { const request = route.request(), host = new URL(request.url()).hostname; if (host !== '127.0.0.1' && host !== 'localhost') { result.externalRequests.push(request.url()); return route.abort(); } return route.continue(); });
  page = context.pages()[0] ?? await context.newPage();
  page.on('pageerror', error => result.errors.push(error.message));
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) result.apiRequests.push(request.url()); });
}
async function state() { return JSON.parse(await page.getByTestId('harness-state').textContent()); }
async function displayed(id) { await expect.poll(async () => (await state()).progress?.visitedPageIds ?? []).toContain(id); }
async function screenshot(name) { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); await page.screenshot({ path: `${output}/${name}.png` }); }
async function videoSample(label) {
  await expect.poll(() => page.locator('video').evaluate(video => video.currentTime)).toBeGreaterThan(0.05);
  const before = await page.locator('video').evaluate(video => ({ time: video.currentTime, paused: video.paused, muted: video.muted, volume: video.volume, duration: video.duration, readyState: video.readyState, width: video.videoWidth, height: video.videoHeight }));
  await page.waitForTimeout(650);
  const after = await page.locator('video').evaluate(video => ({ time: video.currentTime, paused: video.paused, muted: video.muted }));
  expect(after.time).toBeGreaterThan(before.time); expect(after.paused).toBe(false); expect(after.muted).toBe(true); expect(before.volume).toBe(0);
  result.media.push({ label, before, after });
}
try {
  await launch();
  await page.goto(`${url}?auto`); await displayed('intro-components');
  await expect(page.getByRole('button', { name: '第 3 页：连接让来源清楚可见' })).toBeDisabled();
  expect((await state()).progress.completedAt).toBeNull();
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 800, height: 600 }]) {
    await page.setViewportSize(size); await screenshot(`intro-${size.width}x${size.height}`);
    const geometry = await page.getByRole('dialog').evaluate(dialog => {
      const r = dialog.getBoundingClientRect(), footer = dialog.querySelector('footer').getBoundingClientRect(), stage = dialog.querySelector('.tutorial-media-stage').getBoundingClientRect(), region = dialog.querySelector('.tutorial-page').getBoundingClientRect();
      return { viewport: { width: innerWidth, height: innerHeight }, dialog: { top: r.top, bottom: r.bottom, left: r.left, right: r.right }, footerBottom: footer.bottom, footerTop: footer.top, mediaHeight: stage.height, pageHeight: region.height, mediaRatio: stage.height / region.height, dpr: devicePixelRatio, horizontalOverflow: document.documentElement.scrollWidth > innerWidth };
    });
    expect(geometry.footerBottom).toBeLessThanOrEqual(size.height); expect(geometry.dialog.top).toBeGreaterThanOrEqual(0); expect(geometry.horizontalOverflow).toBe(false); result.sizes.push(geometry);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: '下一页 →' }).click(); await displayed('intro-task'); await videoSample('first visit, no play-button interaction');
  expect((await page.evaluate(() => window.tutorialHarness.store.flush())).ok).toBe(true);
  await screenshot('intro-video');
  const loopTrace = []; let lastTime = -1, looped = false;
  for (let sample = 0; sample < 36; sample++) {
    const observation = await page.locator('video').evaluate(video => ({ currentTime: video.currentTime, paused: video.paused, muted: video.muted }));
    loopTrace.push(observation); if (observation.currentTime < lastTime) looped = true; lastTime = observation.currentTime;
    if ([5, 14, 23].includes(sample)) await screenshot(`video-process-${sample}`);
    await page.waitForTimeout(250);
  }
  expect(looped).toBe(true); expect(loopTrace.every(sample => !sample.paused && sample.muted)).toBe(true);
  result.media.push({ label: 'continuous full video loop', loopTrace });
  result.eventTraces.push({ label: 'first video playback and loop', events: await page.evaluate(() => window.tutorialHarness.events) });
  // Browser restart, not just React rerender: incomplete intro restores directly into video with no gesture.
  await context.close(); await launch(); await page.goto(`${url}?auto`); await expect(page.locator('[data-page-id="intro-task"]')).toBeVisible(); await videoSample('cold restored video, zero interaction after launch');
  result.coldStart = { freshBrowserProcess: true, freshDocument: true, scope: { workspaceId: 'n02-isolated', origin: 'fixture', levelId: 'fixture-first-call', introRevision: 1 }, interactionsBeforeSampling: 0, events: await page.evaluate(() => window.tutorialHarness.events) };
  await page.evaluate(() => { window.n02Dialog = document.querySelector('dialog'); window.n02Video = document.querySelector('video'); });
  await page.getByRole('button', { name: '暂停演示' }).focus(); await page.waitForTimeout(850);
  expect(await page.evaluate(() => window.n02Dialog === document.querySelector('dialog') && window.n02Video === document.querySelector('video'))).toBe(true);
  await expect(page.getByRole('button', { name: '暂停演示' })).toBeFocused(); result.checks.push('poll/timeupdate preserve exact dialog/video DOM and keyboard focus');
  await page.getByRole('button', { name: '暂停演示' }).click();
  const paused = await page.locator('video').evaluate(video => ({ paused: video.paused, time: video.currentTime })); await page.waitForTimeout(350);
  expect(paused.paused).toBe(true); expect(await page.locator('video').evaluate(video => video.currentTime)).toBe(paused.time);
  await page.getByRole('button', { name: '重播', exact: true }).click(); await videoSample('manual replay after pause');
  await page.evaluate(() => window.tutorialHarness.setVisible(false)); await expect.poll(() => page.locator('video').evaluate(video => video.paused)).toBe(true);
  const hiddenTime = await page.locator('video').evaluate(video => video.currentTime); await page.waitForTimeout(400); expect(await page.locator('video').evaluate(video => video.currentTime)).toBe(hiddenTime);
  await page.evaluate(() => window.tutorialHarness.setVisible(true)); await videoSample('host visibility false then true'); result.checks.push('host-hidden playback stops without unmount');
  await page.getByRole('button', { name: '下一页 →' }).click(); await displayed('intro-idea');
  expect(await page.evaluate(() => window.n02Video.paused && !window.n02Video.isConnected)).toBe(true); result.checks.push('page change pauses/removes old video');
  expect((await state()).progress.completedAt).toBeNull(); await screenshot('intro-motion-last-before-start');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page.getByRole('button', { name: '进入入门' })).toBeFocused();
  expect((await state()).progress.completedAt).toBeNull(); expect((await state()).completions).toBe(0);
  await page.getByRole('button', { name: '进入入门' }).click(); await expect(page.locator('[data-page-id="intro-idea"]')).toBeVisible();
  await page.getByRole('button', { name: '开始搭建' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); expect((await state()).progress.completedAt).not.toBeNull();
  result.checks.push('unread last dot disabled; Esc never completes; all-seen without Start stays incomplete; explicit Start completes');
  await page.getByRole('button', { name: '更多教学', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveText(['01消息与回复', '02请求与执行', '03A/B 会话分离']);
  await page.getByRole('button', { name: '下一页 →' }).click(); await expect(page.locator('[data-page-id="messages-source"]')).toBeVisible();
  await page.getByRole('tab', { name: '02请求与执行' }).click(); await page.getByRole('button', { name: '下一页 →' }).click();
  await page.getByRole('tab', { name: '01消息与回复' }).click(); await expect(page.locator('[data-page-id="messages-flow"]')).toBeVisible();
  await page.getByRole('tab', { name: '01消息与回复' }).focus(); await page.keyboard.press('ArrowRight'); await expect(page.getByRole('tab', { name: '02请求与执行' })).toBeFocused(); await expect(page.locator('[data-page-id="tools-request"]')).toBeVisible();
  await page.getByRole('tab', { name: '03A/B 会话分离' }).click(); await screenshot('more-sessions-1440x900');
  await page.setViewportSize({ width: 1366, height: 768 }); await screenshot('more-sessions-1366x768');
  const motionBefore = await page.locator('.tutorial-media-stage img').getAttribute('src'); await expect.poll(() => page.locator('.tutorial-media-stage img').getAttribute('src')).not.toBe(motionBefore);
  await page.getByRole('button', { name: '暂停演示' }).click(); const pausedFrame = await page.locator('.tutorial-media-stage img').getAttribute('src'); await page.waitForTimeout(1600); expect(await page.locator('.tutorial-media-stage img').getAttribute('src')).toBe(pausedFrame);
  await page.getByRole('button', { name: '重播', exact: true }).click(); await expect.poll(() => page.locator('.tutorial-media-stage img').getAttribute('src')).not.toBe('/src/tutorials/harness/assets/session-0.svg');
  await page.evaluate(() => window.tutorialHarness.setVisible(false)); const hiddenFrame = await page.locator('.tutorial-media-stage img').getAttribute('src'); await page.waitForTimeout(1600); expect(await page.locator('.tutorial-media-stage img').getAttribute('src')).toBe(hiddenFrame); await page.evaluate(() => window.tutorialHarness.setVisible(true));
  await page.getByRole('button', { name: '下一页 →' }).focus(); await page.keyboard.press('Tab'); await expect(page.getByRole('button', { name: /关闭教学/ })).toBeFocused(); await page.keyboard.press('Shift+Tab'); await expect(page.getByRole('button', { name: '下一页 →' })).toBeFocused();
  expect(await page.getByRole('button', { name: '背景操作' }).evaluate(button => { button.focus(); return document.activeElement === button; })).toBe(false);
  await page.evaluate(() => { window.n02GlobalKeys = []; document.addEventListener('keydown', event => window.n02GlobalKeys.push(event.key)); }); await page.keyboard.press('Delete'); expect(await page.evaluate(() => window.n02GlobalKeys)).toEqual([]);
  await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '更多教学', exact: true })).toBeFocused();
  const frameEvents = await page.evaluate(() => window.tutorialHarness.events.filter(event => event.type === 'frame').length); await page.waitForTimeout(1600); expect(await page.evaluate(() => window.tutorialHarness.events.filter(event => event.type === 'frame').length)).toBe(frameEvents);
  await page.evaluate(() => window.tutorialHarness.locate('messages', 'messages-flow')); await expect(page.locator('[data-page-id="messages-flow"]')).toBeVisible(); await videoSample('targeted more topic video');
  await page.evaluate(() => { window.n02ClosingVideo = document.querySelector('video'); }); await page.keyboard.press('Escape'); expect(await page.evaluate(() => window.n02ClosingVideo.paused && !window.n02ClosingVideo.isConnected)).toBe(true);
  result.checks.push('motion pauses on host hide and stops after close; diagnostic target chooses exact topic/page; video stops after close');
  result.checks.push('topic switches return to their first page; tab arrow navigation; genuine native inert; Tab/ShiftTab trap; Delete propagation stopped; optional Escape restores trigger');
  // Reduced motion from operating-system preference before mount.
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(`${url}?auto`); await page.getByRole('button', { name: '第 2 页：看一次数据如何流动' }).click();
  await expect(page.getByRole('checkbox', { name: '减少动态效果' })).toBeChecked(); await page.waitForTimeout(500);
  expect(await page.locator('video').evaluate(video => ({ paused: video.paused, time: video.currentTime }))).toEqual({ paused: true, time: 0 });
  await page.getByText('查看完整文字步骤 · 已减少动态效果').click(); await screenshot('reduced-motion-readable');
  await page.getByRole('button', { name: '重播', exact: true }).click(); await videoSample('reduced-motion explicit replay'); result.checks.push('OS reduced motion disables autoplay and offers poster/full steps/manual replay');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${url}?auto&workspace=initially-hidden&hidden`); await expect(page.getByRole('dialog')).toBeVisible(); await page.waitForTimeout(500); expect((await state()).progress.visitedPageIds).toEqual([]);
  await page.evaluate(() => window.tutorialHarness.setVisible(true)); await displayed('intro-components'); result.checks.push('hidden mounted page receives no reading credit until visible and painted');
  // Fresh origin must not inherit existing completion.
  await page.goto(`${url}?auto&origin=real-fixture-isolation`); await displayed('intro-components'); expect((await state()).progress.completedAt).toBeNull();
  await page.goto(`${url}?auto&workspace=write-failure&failWrites`); await displayed('intro-components'); await page.getByRole('button', { name: '下一页 →' }).click(); await displayed('intro-task'); await page.getByRole('button', { name: '下一页 →' }).click(); await displayed('intro-idea');
  await expect(page.getByRole('button', { name: '重试保存' })).toBeVisible(); await screenshot('save-failure'); await page.getByRole('button', { name: '开始搭建' }).click();
  expect((await state()).progress.completedAt).not.toBeNull(); expect((await page.evaluate(() => window.tutorialHarness.store.flush())).ok).toBe(false); await expect(page.getByRole('status')).toContainText('未保存');
  await page.evaluate(() => window.tutorialHarness.setWritesFail(false)); await page.getByRole('button', { name: '重试保存' }).click(); await expect.poll(async () => (await state()).persistence).toBe('saved'); expect((await page.evaluate(() => window.tutorialHarness.store.flush())).ok).toBe(true); result.checks.push('write failure preserves session completion and visible retry after modal closes; flush false then retry true; origin isolation');
  await page.goto(`${url}?auto&workspace=missing-video&missing`); await displayed('intro-components'); await page.getByRole('button', { name: '下一页 →' }).click(); await displayed('intro-task'); await expect(page.locator('.tutorial-media-fallback')).toBeVisible(); await screenshot('missing-video-fallback'); await page.getByRole('button', { name: '下一页 →' }).click(); await displayed('intro-idea'); result.checks.push('missing file shows complete readable steps and permits sequential learning');
  // Play rejection is independent of decode/missing-file behavior.
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error('n02 fixture playback policy rejection')); }; });
  await page.goto(`${url}?auto&workspace=play-rejected`); await displayed('intro-components'); await page.getByRole('button', { name: '下一页 →' }).click(); await displayed('intro-task'); await expect(page.locator('.tutorial-media-fallback')).toContainText('自动演示未能播放'); await screenshot('play-rejected-fallback'); result.checks.push('play() rejection is caught and displays explicit fallback');
  result.mediaEvents = await page.evaluate(() => window.tutorialHarness.events);
  expect(result.apiRequests).toEqual([]); expect(result.externalRequests).toEqual([]); expect(result.errors).toEqual([]);
  result.ok = true;
} catch (error) {
  result.ok = false; result.failure = error.stack; if (page && !page.isClosed()) await page.screenshot({ path: `${output}/failure.png` }).catch(() => {}); process.exitCode = 1;
} finally {
  await context?.close(); await writeFile(`${output}/browser-results.json`, JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
}
