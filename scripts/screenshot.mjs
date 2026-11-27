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

// What Chrome's hi-IN recogniser writes for the demo sentence (Devanagari).
const OPD = 'मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है और सिर में दर्द, शुगर की दवाई लेती हूं, मोबाइल 9876543210';
const BANK = 'pachas hazaar jama karna hai, account number 1 2 3 4 5 6 7 8 9 0, naam Ramesh Kumar, mobile 9876543210';
const BANK_FIX = 'amount galat hai, saath hazaar';

async function say(page, text) {
  await page.fill('#type-input', text);
  await page.click('#type-form button[type=submit]');
}
function expect(got, want, what) {
  if (got !== want) throw new Error(`${what}: got "${got}", want "${want}"`);
}

const browser = await chromium.launch({ headless: true, executablePath: executablePath() });
try {
  for (const [name, width, height] of [['390', 390, 844], ['1440', 1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(OUT, `main-${name}.png`) });

    // Hero form: OPD card.
    await say(page, OPD);
    expect(await page.inputValue('#f-name'), 'कमला देवी', 'OPD name');
    expect(await page.inputValue('#f-age'), '62', 'OPD age');
    expect(await page.inputValue('#f-symptoms'), 'fever, headache', 'OPD symptoms');
    await page.waitForTimeout(1500); // let the field highlight animation finish
    if (name === '390') {
      // What the phone really shows mid-form: the sticky confirm bar at the bottom.
      await page.evaluate(() => document.querySelector('#w-since').scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: join(OUT, 'opd-sticky-390.png') });
    }
    // Full-page captures stitch the page and misplace sticky bars, so let it sit in flow for these.
    await page.addStyleTag({ content: '.actions { position: static !important; }' });
    await page.screenshot({ path: join(OUT, `opd-filled-${name}.png`), fullPage: true });
    await page.click('#confirm');
    await page.waitForSelector('#out-section:not([hidden])');
    await page.locator('#slip').screenshot({ path: join(OUT, `opd-card-${name}.png`) });
    if (name === '1440') {
      await page.emulateMedia({ media: 'print' });
      await page.screenshot({ path: join(OUT, 'opd-print-preview.png'), fullPage: true });
      await page.emulateMedia({ media: 'screen' });
    }

    // Second form: bank slip, with a spoken correction.
    await page.click('input[name=formType][value=bank]', { force: true });
    await say(page, BANK);
    await say(page, BANK_FIX);
    expect(await page.inputValue('#f-amount'), '60,000', 'bank amount');
    expect(await page.inputValue('#f-account'), '1234567890', 'bank account');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, `filled-${name}.png`), fullPage: true });
    await page.click('#confirm');
    await page.waitForSelector('#out-section:not([hidden])');
    await page.locator('#slip').screenshot({ path: join(OUT, `slip-${name}.png`) });
    if (name === '1440') {
      await page.emulateMedia({ media: 'print' });
      await page.screenshot({ path: join(OUT, 'print-preview.png'), fullPage: true });
    }
    await page.close();
    console.log(`saved ${name}px screenshots`);
  }
} finally {
  await browser.close();
}
