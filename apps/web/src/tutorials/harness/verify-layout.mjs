/* global document, innerWidth, innerHeight, devicePixelRatio, getComputedStyle */
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const output = process.argv[2];
assert(output, 'Pass an isolated evidence directory as the first argument');
const base = process.env.TUTORIAL_BASE_URL ?? 'http://127.0.0.1:5192';
const catalog = JSON.parse(await readFile('apps/web/src/tutorials/catalog/tutorials.json', 'utf8'));
const pages = catalog.flatMap(tutorial => [
  ...tutorial.intro.map((slide, index) => ({ tutorial, slide, index, mode: 'intro' })),
  ...tutorial.topics.flatMap(topic => topic.slides.map((slide, index) => ({ tutorial, topic, slide, index, mode: 'more' }))),
]);
const sizes = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 1008, height: 661 }, { width: 1099, height: 768 }, { width: 1101, height: 768 }];
const result = { surface: 'Headless Chromium, isolated context; not native WebView2 or OS DPI verification', base, evidenceDirectory: resolve(output), pages: [], recordings: [], representatives: [], errors: [], externalRequests: [], apiRequests: [] };
await mkdir(`${output}/pages`, { recursive: true });
await mkdir(`${output}/recordings`, { recursive: true });
await mkdir(`${output}/representatives`, { recursive: true });
const browser = await chromium.launch({ headless: true });
result.browserVersion = browser.version();
const context = await browser.newContext({ viewport: sizes[0], reducedMotion: 'no-preference' });
await context.route('**/*', route => {
  const url = new URL(route.request().url());
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) { result.externalRequests.push(url.href); return route.abort(); }
  if (url.pathname.startsWith('/api/')) result.apiRequests.push(url.href);
  return route.continue();
});
const page = await context.newPage();
page.on('pageerror', error => result.errors.push(error.stack));
async function open(row) {
  await page.goto(`${base}/tutorial-content.html?level=${row.tutorial.levelId}&page=${row.slide.id}`);
  // Completed intro review opens at page one. Use its real dot control for layout-only sampling.
  if (row.mode === 'intro' && row.index > 0) await page.locator('.tutorial-dots button').nth(row.index).click();
  await expect(page.locator('.tutorial-page')).toHaveAttribute('data-page-id', row.slide.id);
  if (row.slide.media.kind === 'video') {
    await expect.poll(() => page.locator('video').evaluate(video => video.readyState)).toBeGreaterThanOrEqual(2);
    await expect.poll(() => page.locator('video').evaluate(video => video.currentTime)).toBeGreaterThan(.05);
  } else await expect.poll(() => page.locator('.tutorial-media-stage img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
}
async function measure() {
  return page.evaluate(() => {
    const selectors = { heading: '.tutorial-heading', course: '.tutorial-heading p', topic: '.tutorial-topics', selectedTopic: '.tutorial-topics [aria-selected="true"]', title: '.tutorial-page-title', pageTitle: '.tutorial-page-title h3', close: '.tutorial-close', content: '.tutorial-content', stage: '.tutorial-media-stage', footer: '.tutorial-footer', previous: '.tutorial-footer > button', forward: '.tutorial-forward button' };
    const elements = Object.fromEntries(Object.entries(selectors).map(([key, selector]) => {
      const element = document.querySelector(selector); if (!element) return [key, null];
      const r = element.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return [key, { ...r.toJSON(), display: getComputedStyle(element).display, visible: getComputedStyle(element).visibility, hit: element === hit || element.contains(hit) }];
    }));
    const content = document.querySelector('.tutorial-content'), video = document.querySelector('video'), media = video ?? document.querySelector('.tutorial-media-stage img');
    const source = media ? { width: video ? video.videoWidth : media.naturalWidth, height: video ? video.videoHeight : media.naturalHeight, objectFit: getComputedStyle(media).objectFit } : null;
    return { viewport: { width: innerWidth, height: innerHeight, devicePixelRatio }, elements, content: { scrollTop: content.scrollTop, scrollHeight: content.scrollHeight, clientHeight: content.clientHeight, scrollWidth: content.scrollWidth, clientWidth: content.clientWidth }, source, video: video ? { readyState: video.readyState, time: video.currentTime, paused: video.paused, muted: video.muted, volume: video.volume, loop: video.loop, duration: video.duration } : null, pageHorizontalOverflow: document.documentElement.scrollWidth > innerWidth };
  });
}
function verify(geometry, row) {
  const { elements: e, viewport: v } = geometry;
  for (const key of ['heading', 'course', 'title', 'pageTitle', 'close', 'footer', 'previous', 'forward', ...(row.mode === 'more' ? ['topic', 'selectedTopic'] : [])]) {
    const r = e[key]; assert(r && r.height > 0 && r.width > 0 && r.display !== 'none' && r.visible !== 'hidden', `${row.slide.id}: ${key} absent`);
    assert(r.top >= 0 && r.left >= 0 && r.bottom <= v.height + .5 && r.right <= v.width + .5, `${row.slide.id}: ${key} outside viewport: ${JSON.stringify(r)}`);
  }
  for (const key of ['close', 'previous', 'forward', ...(row.mode === 'more' ? ['selectedTopic'] : [])]) assert(e[key].hit, `${row.slide.id}: ${key} obscured`);
  assert(e.heading.bottom <= (e.topic?.top ?? e.title.top) + .5);
  if (e.topic) assert(e.topic.bottom <= e.title.top + .5);
  assert(e.title.bottom <= e.content.top + .5);
  assert(e.content.bottom <= e.footer.top + .5);
  assert(geometry.content.scrollWidth <= geometry.content.clientWidth + 1, `${row.slide.id}: content horizontally overflows`);
  assert(!geometry.pageHorizontalOverflow);
  if (geometry.source) assert.equal(geometry.source.objectFit, 'contain');
  if (row.slide.layout === 'recording' && geometry.source?.width) {
    const ratio = geometry.source.width / geometry.source.height;
    assert(Math.min(e.stage.width / geometry.source.width, e.stage.height / geometry.source.height) >= .7, `${row.slide.id}: source is too small to read`);
    assert(Math.abs(e.stage.width / e.stage.height - ratio) < .02, `${row.slide.id}: recording ratio differs from source`);
  }
}
async function capture(folder, name, row) {
  const geometry = await measure(); verify(geometry, row);
  const path = `${folder}/${name}.png`, bytes = await page.screenshot({ path: `${output}/${path}` });
  return { pageId: row.slide.id, levelId: row.tutorial.levelId, mode: row.mode, topicId: row.topic?.id, layout: row.slide.layout ?? 'wide', mediaKind: row.slide.media.kind, title: row.slide.title, geometry, screenshot: { path, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length } };
}
try {
  assert.equal(pages.length, 83);
  for (const row of pages) {
    await open(row);
    result.pages.push(await capture('pages', row.slide.id, row));
    if (result.pages.length % 10 === 0) console.log(`Rendered ${result.pages.length}/83 pages`);
  }
  const recordings = pages.filter(row => row.slide.layout === 'recording'); assert.equal(recordings.length, 8);
  for (const row of recordings) {
    await open(row);
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.locator('.tutorial-content').evaluate(content => { content.scrollTop = 0; });
      await page.waitForTimeout(80);
      const item = await capture('recordings', `${row.slide.id}-${size.width}x${size.height}`, row);
      assert(item.geometry.video && !item.geometry.video.paused && item.geometry.video.muted && item.geometry.video.volume === 0);
      const before = item.geometry.video.time; await page.waitForTimeout(160);
      const after = await page.locator('video').evaluate(video => video.currentTime);
      assert(after > before || before > item.geometry.video.duration - .4, 'Natural video playback must advance');
      const fixed = item.geometry.elements;
      await page.locator('.tutorial-content').evaluate(content => { content.scrollTop = content.scrollHeight; });
      const scrolled = await measure(); verify(scrolled, row);
      for (const key of ['heading', 'topic', 'title', 'close', 'footer', 'forward']) assert.deepEqual(scrolled.elements[key], fixed[key], `${row.slide.id}: scrolling moved ${key}`);
      item.scrolledContent = scrolled.content; item.naturalPlayback = { before, after, forcedPlayOrSeek: false };
      result.recordings.push(item);
    }
    console.log(`Measured recording ${row.slide.id} at all five sizes`);
  }
  const reps = [pages.find(row => !row.slide.layout && row.slide.media.kind === 'illustration'), pages.find(row => row.slide.layout === 'split'), [...pages].sort((a, b) => b.slide.body.join('').length - a.slide.body.join('').length)[0]];
  for (const row of reps) for (const size of [sizes[1], sizes[2]]) {
    await page.setViewportSize(size); await open(row);
    const details = page.locator('.tutorial-readable summary'); if (await details.count()) await details.click();
    result.representatives.push(await capture('representatives', `${row.slide.id}-expanded-${size.width}`, row));
  }
  const faultRow = recordings.find(row => row.slide.id === 'l2-history-action');
  const videoUrl = `**${faultRow.slide.media.src}`;
  await page.route(videoUrl, route => route.fulfill({ status: 404, body: 'isolated missing media fixture' }));
  await page.goto(`${base}/tutorial-content.html?level=${faultRow.tutorial.levelId}&page=${faultRow.slide.id}`);
  await expect(page.locator('.tutorial-media-fallback')).toBeVisible();
  await expect(page.locator('.tutorial-media-fallback li')).toHaveCount(faultRow.slide.media.fallbackSteps.length);
  const fallback = await measure();
  // The fallback is text, so it intentionally drops the video aspect ratio.
  verify(fallback, { ...faultRow, slide: { ...faultRow.slide, layout: undefined } });
  await page.screenshot({ path: `${output}/representatives/l2-missing-media-1008.png` });
  result.representatives.push({ pageId: faultRow.slide.id, fault: '404', geometry: fallback, completeFallbackSteps: faultRow.slide.media.fallbackSteps.length });
  await page.unroute(videoUrl);
  await page.getByRole('button', { name: '重试媒体' }).click();
  await expect.poll(() => page.locator('video').evaluate(video => !video.paused && video.currentTime > .05)).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The preference is set before reloading; loadedData is sufficient while playback stays paused.
  await page.goto(`${base}/tutorial-content.html?level=${faultRow.tutorial.levelId}&page=${faultRow.slide.id}`);
  await expect.poll(() => page.locator('video').evaluate(video => video.readyState)).toBeGreaterThanOrEqual(2);
  const reduced = await measure(); assert(reduced.video.paused && reduced.video.time === 0); verify(reduced, faultRow);
  await page.locator('.tutorial-readable summary').click();
  result.representatives.push({ pageId: faultRow.slide.id, preference: 'reduce', geometry: reduced });
  await page.screenshot({ path: `${output}/representatives/l2-reduced-1008.png` });
  assert.deepEqual(result.errors, []); assert.deepEqual(result.externalRequests, []); assert.deepEqual(result.apiRequests, []);
  result.status = 'pass';
} catch (error) {
  result.status = 'fail'; result.failure = error.stack;
  await page.screenshot({ path: `${output}/failure.png` }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(`${output}/layout-results.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ status: result.status, pages: result.pages.length, recordings: result.recordings.length, representatives: result.representatives.length, failure: result.failure, errors: result.errors }, null, 2));
}
