// 用哪个浏览器，和端到端测试一样：Playwright 自己下载的那个在就用它，不在就用电脑上的 Edge。
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

const own = chromium.executablePath();
export const browserChoice = existsSync(own) ? { executablePath: own } : { channel: process.env.E2E_BROWSER_CHANNEL ?? 'msedge' };
