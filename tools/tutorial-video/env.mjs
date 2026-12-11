// 가짜 데이터로 운영실(index.html)을 띄우는 Playwright 준비
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
// Pretendard 글꼴(npm 'pretendard' 패키지를 풀어 둔 곳). 없으면 기본 글꼴로 그려요.
const FONT = process.env.PRETENDARD || '/home/user/vt/package/dist/web/variable/woff2/PretendardVariable.woff2';

export async function openApp({ role = 'ta', theme = 'light', width = 1280, height = 720, scale = 1.5 } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(`window.__MOCK_ROLE=${JSON.stringify(role)};window.__MOCK_THEME=${JSON.stringify(theme)};`);
  await ctx.addInitScript({ path: path.join(HERE, 'mock.js') });
  await ctx.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('http://app.local/')) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: readFileSync(path.join(ROOT, 'index.html')) });
    if (u.includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: '/* mock */' });
    if (u.includes('pretendard') && u.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: `@font-face{font-family:'Pretendard Variable';font-weight:45 920;font-display:block;src:url(http://font.local/p.woff2) format('woff2')}` });
    if (u.startsWith('http://font.local/')) return existsSync(FONT) ? route.fulfill({ contentType: 'font/woff2', body: readFileSync(FONT) }) : route.abort();
    if (u.includes('fonts.googleapis.com') || u.includes('fonts.gstatic.com')) return route.continue();
    if (u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    return route.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('[pageerror]', e.message));
  await page.goto('http://app.local/#home');
  await page.waitForSelector('.gnav', { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  return { browser, ctx, page };
}
