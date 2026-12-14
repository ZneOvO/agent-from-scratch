/* global window, document, performance */
// Plays every registered clip in the real TutorialPlayer, from the product's own catalog, without seeking:
// to its natural loop, then pause, replay, host-hidden stop, reduced motion, unmount and a failed load.
// make-manifest reads the evidence this writes. Needs the service from ./server.ts running.
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { topicCatalog } from '../topics-content.mjs';

const evidence = process.env.TUTORIAL_EVIDENCE_DIR; if (!evidence) throw Error('Set TUTORIAL_EVIDENCE_DIR.');
const origin = `http://127.0.0.1:${process.env.TUTORIAL_RECORD_PORT ?? 5295}`;
const recordings = JSON.parse(await readFile('scripts/tutorials/recordings.json', 'utf8')).recordings, selected = process.argv[2]?.split(',');
const browser = await chromium.launch({ headless: true, ...(process.env.TUTORIAL_BROWSER_CHANNEL ? { channel: process.env.TUTORIAL_BROWSER_CHANNEL } : {}) });
await mkdir(evidence, { recursive: true });
async function check({ id, src }) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } }), page = await context.newPage(), errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message)); await context.route('**/*', r => { if (new URL(r.request().url()).hostname === '127.0.0.1') return r.continue(); external.push(r.request().url()); return r.abort(); });
  const level = topicCatalog.find(l => l.topics.some(t => t.slides.some(s => s.recording === id))), topic = level.topics.find(t => t.slides.some(s => s.recording === id)), slide = topic.slides.find(s => s.recording === id);
  const url = `${origin}/tutorial-content.html?level=${level.levelId}&page=${slide.id}`;
  await page.goto(url); const video = page.locator('video'); await expect(video).toHaveAttribute('src', src); await expect.poll(() => video.evaluate(v => v.currentTime)).toBeGreaterThan(.1);
  const initial = await video.evaluate(v => ({ width: v.videoWidth, height: v.videoHeight, duration: v.duration, muted: v.muted, volume: v.volume, paused: v.paused, currentTime: v.currentTime, visibility: document.visibilityState })); expect(initial.muted).toBe(true); expect(initial.volume).toBe(0); expect(initial.paused).toBe(false); expect(initial.visibility).toBe('visible');
  // No seek and no playback click before the first complete natural loop.
  await video.evaluate(v => { window.playbackTimes = [{ wall: performance.now(), time: v.currentTime }]; v.addEventListener('timeupdate', () => window.playbackTimes.push({ wall: performance.now(), time: v.currentTime })); });
  await page.waitForFunction(() => window.playbackTimes.some((p, i, a) => i > 0 && p.time < a[i - 1].time - 1), {}, { timeout: Math.ceil(initial.duration * 1000) + 15000 });
  const natural = await page.evaluate(() => window.playbackTimes); expect(Math.max(...natural.map(p => p.time))).toBeGreaterThan(initial.duration - .8);
  await page.getByRole('button', { name: '暂停演示', exact: true }).click(); const paused = await video.evaluate(v => ({ paused: v.paused, time: v.currentTime })); await page.waitForTimeout(450); expect(await video.evaluate(v => v.currentTime)).toBeCloseTo(paused.time, 1); expect(paused.paused).toBe(true);
  await page.getByRole('button', { name: '重播', exact: true }).click(); await expect.poll(() => video.evaluate(v => v.currentTime)).toBeGreaterThan(.05); const replay = await video.evaluate(v => ({ time: v.currentTime, paused: v.paused })); expect(replay.time).toBeLessThan(1.5); expect(replay.paused).toBe(false);
  await page.evaluate(() => window.contentHarness.setVisible(false)); await expect.poll(() => video.evaluate(v => v.paused)).toBe(true); const stopped = await video.evaluate(v => ({ paused: v.paused, time: v.currentTime })); await page.waitForTimeout(450); expect(await video.evaluate(v => v.currentTime)).toBeCloseTo(stopped.time, 1);
  await page.evaluate(() => window.contentHarness.setVisible(true)); await expect.poll(() => video.evaluate(v => v.paused)).toBe(false);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await expect.poll(() => video.evaluate(v => v.paused)).toBe(true); await expect(page.getByRole('button', { name: '继续演示', exact: true })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' }); const handle = await video.elementHandle(); await page.locator('.tutorial-footer button').first().isEnabled().then(async enabled => { if (enabled) await page.locator('.tutorial-footer button').first().click(); else await page.getByRole('button', { name: '下一页 →', exact: true }).click(); }); const unmounted = await handle.evaluate(v => ({ connected: v.isConnected, paused: v.paused, src: v.getAttribute('src') })); expect(unmounted).toEqual({ connected: false, paused: true, src: null });
  const failing = target => target.pathname === src; await context.route(failing, r => r.abort()); await page.goto(url); await expect(page.locator('.tutorial-media-fallback')).toBeVisible(); const fallback = await page.locator('.tutorial-media-fallback li').allTextContents(); expect(fallback.length).toBeGreaterThanOrEqual(3); await context.unroute(failing); await page.getByRole('button', { name: '重试媒体', exact: true }).click(); await expect.poll(() => page.locator('video').evaluate(v => v.currentTime)).toBeGreaterThan(.05);
  expect(errors).toEqual([]); expect(external).toEqual([]);
  const result = { id, src, pageId: slide.id, topicId: topic.id, levelId: level.levelId, sha256: createHash('sha256').update(await readFile('apps/web/public' + src)).digest('hex'), ...initial, looped: true, naturalSamples: natural.length, naturalMaxTime: Math.max(...natural.map(p => p.time)), paused, replay, stopped, unmounted, fallbackSteps: fallback.length, errors, external };
  await context.close(); console.log(JSON.stringify({ id, looped: true, duration: initial.duration, samples: natural.length })); return result;
}
try {
  const settled = await Promise.allSettled(recordings.filter(r => !selected || selected.includes(r.id)).map(check)), failures = settled.filter(r => r.status === 'rejected').map(r => String(r.reason));
  await writeFile(`${evidence}/playback-evidence.json`, JSON.stringify({ scope: 'Product catalog and the actual TutorialPlayer', surface: 'Headless Chromium, fresh isolated context per clip, all external routes blocked. Host visibility is exercised through the player prop; actual window minimise is not covered here.', results: settled.filter(r => r.status === 'fulfilled').map(r => r.value), failures, realModelRequests: 0, realWebToolRequests: 0 }, null, 2) + '\n');
  expect(failures).toEqual([]);
} finally { await browser.close(); }
