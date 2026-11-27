// Headless screenshots of the running app at 390px (phone) and 1440px (desktop).
// Speech is simulated by typing a transcript into the "or type it here" box,
// which feeds the same parser path as the microphone.
// Usage: npm start (in another shell), then: npm run screenshots
import { chromium } from 'playwright';
import { existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// Use the bundled browser if present, else any cached Playwright headless shell.
function executablePath() {
  if (existsSync(chromium.executablePath())) return undefined;
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), 'Library/Caches/ms-playwright');
  const dirs = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse() : [];
  for (const d of dirs) {
    for (const sub of ['chrome-headless-shell-mac-arm64', 'chrome-headless-shell-mac-x64', 'chrome-headless-shell-linux64']) {
      const p = join(cache, d, sub, 'chrome-headless-shell');
      if (existsSync(p)) return p;
    }
  }
  return undefined;
}

const SENTENCE = 'pachas hazaar jama karna hai, account number 1 2 3 4 5 6 7 8 9 0, naam Ramesh Kumar, mobile 9876543210';
const CORRECTION = 'amount galat hai, saath hazaar';

const browser = await chromium.launch({ headless: true, executablePath: executablePath() });
try {
  for (const [name, width, height] of [['390', 390, 844], ['1440', 1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(OUT, `main-${name}.png`) });

    await page.fill('#type-input', SENTENCE);
    await page.click('#type-form button[type=submit]');
    await page.fill('#type-input', CORRECTION);
    await page.click('#type-form button[type=submit]');
    const amount = await page.inputValue('#f-amount');
    const account = await page.inputValue('#f-account');
    if (amount !== '60,000' || account !== '1234567890') throw new Error(`unexpected fill: ${amount} ${account}`);
    await page.waitForTimeout(1500); // let the field highlight animation finish
    await page.screenshot({ path: join(OUT, `filled-${name}.png`), fullPage: true });

    await page.click('#confirm');
    await page.waitForSelector('#slip-section:not([hidden])');
    await page.locator('#slip').screenshot({ path: join(OUT, `slip-${name}.png`) });
    if (name === '1440') {
      // What the printer gets: only the slip, no app chrome.
      await page.emulateMedia({ media: 'print' });
      await page.screenshot({ path: join(OUT, 'print-preview.png'), fullPage: true });
      await page.emulateMedia({ media: 'screen' });
    }
    await page.close();
    console.log(`saved ${name}px screenshots`);
  }
} finally {
  await browser.close();
}
