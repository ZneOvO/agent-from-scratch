import {chromium,expect}from'@playwright/test';
process.env.TEMP = 'D:/CodexTaskData/canvas-onboarding-refinement/n03/tmp'; process.env.TMP = process.env.TEMP;
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
for(const [level,id]of[['build-loop','l4-round-three'],['session-control','l5-intro-idea'],['build-loop','l4-append-inputs'],['call-tools','l3-tool-ports']]){
await page.goto(`http://127.0.0.1:5183/tutorial-content.html?level=${level}&page=${id}`);await expect(page.locator(`[data-page-id="${id}"]`)).toBeVisible();await page.waitForTimeout(450);await page.screenshot({path:`docs/work-products/canvas-onboarding-refinement/n03/player-${id}.png`});}
await browser.close();
