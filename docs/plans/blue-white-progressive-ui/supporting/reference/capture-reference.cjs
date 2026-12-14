// Run with Node and Playwright available (or set NODE_PATH to its installed directory).
// These are reference-prototype checks; no application, server, or model is invoked.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  const externalRequests = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route(/^https?:/, route => {
    externalRequests.push(route.request().url());
    return route.abort();
  });
  const screenshots = [];
  const capture = async name => {
    const root = page.frameLocator('#codex-visualization').locator('#agent-module-preview');
    await root.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const contentBox = await root.boundingBox();
    const frameBox = await page.locator('#codex-visualization').boundingBox();
    assert(frameBox.height + 1 >= contentBox.height, 'Export frame must show the full reference, including narrow-screen logs.');
    await page.screenshot({ path: path.join(__dirname, name), fullPage: true });
    screenshots.push(name);
  };
  try {
    await page.goto(pathToFileURL(path.join(__dirname, 'agent-module-ui.html')).href);
    const frame = page.frameLocator('#codex-visualization');
    const root = frame.locator('#agent-module-preview');
    await root.waitFor();
    await frame.locator('#al-node-icon svg').waitFor();
    assert.equal(await frame.locator('#al-directory').isVisible(), false);
    assert.equal(await frame.locator('#al-log').isVisible(), true);
    assert.equal(await frame.locator('#al-module-view').isVisible(), false);
    await capture('01-graph-desktop.png');
    await frame.locator('#al-llm-node').click();
    assert.equal(await frame.locator('#al-tab-input').isVisible(), false);
    await capture('02-config-docked.png');
    await frame.locator('#al-bind').click();
    assert.equal(await frame.locator('#al-tab-input').getAttribute('aria-selected'), 'true');
    await frame.locator('#al-run').hover();
    const buttonColors = await frame.locator('#al-run').evaluate(button => {
      const style = getComputedStyle(button);
      return { foreground: style.color, background: style.backgroundColor };
    });
    assert.deepEqual(buttonColors, { foreground: 'rgb(255, 255, 255)', background: 'rgb(29, 78, 216)' });
    const layout = await root.evaluate(element => {
      const rect = selector => {
        const box = element.querySelector(selector).getBoundingClientRect();
        return { x: box.x, right: box.right, width: box.width };
      };
      return { graph: rect('#al-graph-view'), panel: rect('#al-module-view'), log: rect('#al-log') };
    });
    assert(layout.graph.right <= layout.panel.x && layout.panel.right <= layout.log.x);
    await capture('03-input-docked-hover.png');
    const prompt = await frame.locator('#al-prompt').inputValue();
    await frame.locator('#al-module-view [data-fullscreen]').click();
    assert.equal(await frame.locator('#al-log').isVisible(), false);
    await capture('04-input-fullscreen.png');
    await page.keyboard.press('Escape');
    assert.equal(await frame.locator('#al-log').isVisible(), true);
    assert.equal(await frame.locator('#al-prompt').inputValue(), prompt);
    await frame.locator('#al-run').click();
    assert.equal(await frame.locator('#al-node-icon').evaluate(el => el.classList.contains('al-running')), true);
    await capture('05-running-demo.png');
    await frame.locator('#al-reward').waitFor({ state: 'visible' });
    await frame.locator('#al-reward').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    await capture('06-completion-demo.png');
    await frame.locator('#al-next').click();
    await frame.locator('#al-message-node').click();
    await capture('07-messages-docked.png');
    await page.setViewportSize({ width: 390, height: 1600 });
    await frame.locator('#al-log-lines li').last().scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, 0));
    await capture('08-messages-narrow.png');
    const overflow = await root.evaluate(el => ({ scroll: el.scrollWidth, width: el.clientWidth }));
    assert(overflow.scroll <= overflow.width + 1);
    assert.equal(externalRequests.length, 0);
    assert.deepEqual(pageErrors, []);
    const report = {
      scope: 'Original interactive design reference only; all calls and rewards are simulated.',
      browser: await browser.version(),
      desktopViewport: { width: 1440, height: 1000 },
      narrowViewport: { width: 390, height: 1600 },
      screenshots, buttonColors, layout,
      checks: { initialSidebars: true, configurationUnlock: true, dockedLayout: true, fullscreenReturn: true, iconsPresent: true, narrowNoOverflow: true },
      pageErrors, externalRequests
    };
    fs.writeFileSync(path.join(__dirname, 'reference-verification.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ screenshots: screenshots.length, checks: report.checks, pageErrors, externalRequests }));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
