// Headless check of the spoken read-back and doubt questions.
// A real mic and real speech cannot run headless, so this swaps in a fake
// SpeechRecognition (we decide what it "hears") and a fake speechSynthesis
// (it records what the app says). Everything else is the real app.
// Usage: npm start (in another shell), then: node scripts/voice-flow.mjs
import { chromium } from 'playwright';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const BASE = process.env.BASE_URL || 'http://localhost:3000';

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

const fakes = () => {
  window.__spoken = [];
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  Object.defineProperty(window, 'speechSynthesis', {
    value: {
      speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); },
      cancel() {},
      getVoices() { return []; },
    },
  });
  class FakeRecognition {
    start() { window.__rec = this; window.__listening = true; }
    stop() { window.__listening = false; setTimeout(() => this.onend && this.onend(), 0); }
  }
  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
  window.__hear = (t) => {
    const result = [{ transcript: t }];
    result.isFinal = true;
    window.__rec.onresult({ resultIndex: 0, results: [result] });
  };
};

let failures = 0;
function check(ok, what) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ headless: true, executablePath: executablePath() });
try {
  const page = await browser.newPage();
  await page.addInitScript(fakes);
  const spoken = () => page.evaluate(() => window.__spoken.slice());
  const waitListening = () => page.waitForFunction(() => window.__listening === true, null, { timeout: 3000 });
  const hear = async (t) => { await waitListening(); await page.evaluate((x) => window.__hear(x), t); };

  // OPD: a guessed gender is asked aloud, "nahi" flips it, "haan" makes the card.
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.click('#mic');
  await hear('naam Ramesh Kumar, umar 45 saal, do din se bukhar hai');
  await page.click('#readback');
  await page.waitForFunction(() => window.__spoken.length >= 2);
  let said = await spoken();
  check(said[0].startsWith('ओपीडी पर्ची। नाम, Ramesh Kumar।'), `OPD read-back: ${said[0]}`);
  check(said[1] === 'मरीज़ पुरुष हैं, सही? हाँ या नहीं बताइए।', `OPD doubt spoken: ${said[1]}`);
  await hear('nahi');
  await page.waitForFunction(() => window.__spoken.length >= 3);
  said = await spoken();
  check(await page.inputValue('#f-gender') === 'Female / महिला', '"nahi" flipped the gender');
  check(said[2] === 'क्या सब सही है? हाँ या नहीं बताइए।', `final question: ${said[2]}`);
  await hear('haan');
  await page.waitForSelector('#out-section:not([hidden])', { timeout: 3000 });
  check((await page.textContent('#slip')).includes('45 years / Female'), 'OPD card made after "haan"');

  // Bank: "saath hazaar" is asked as saat ya saath; answering with the value fixes it.
  await page.goto(`${BASE}/?form=bank`, { waitUntil: 'networkidle' });
  await page.click('#mic');
  await hear('saath hazaar jama karna hai, account number 1234567890, naam Ramesh Kumar');
  check(await page.getAttribute('#w-amount', 'data-state') === 'low', 'amount is amber before read-back');
  await page.click('#readback');
  await page.waitForFunction(() => window.__spoken.length >= 2);
  said = await spoken();
  check(said[1] === 'रकम साठ हज़ार सुनी। सात या साठ? हाँ या नहीं बताइए।', `bank doubt spoken: ${said[1]}`);
  await hear('saat hazaar');
  await page.waitForFunction(() => window.__spoken.length >= 3);
  check(await page.inputValue('#f-amount') === '7,000', 'answering "saat hazaar" set the amount to 7,000');
  check(await page.getAttribute('#w-amount', 'data-state') === 'ok', 'the amount is no longer amber');
  said = await spoken();
  check(said[2] === 'क्या सब सही है? हाँ या नहीं बताइए।', 'then the final question');
  await hear('haan ji');
  await page.waitForSelector('#out-section:not([hidden])', { timeout: 3000 });
  check((await page.textContent('#slip')).includes('Seven Thousand Rupees Only'), 'slip made with the corrected amount');
} finally {
  await browser.close();
}
console.log(failures ? `${failures} check(s) failed` : 'all voice-flow checks passed');
process.exit(failures ? 1 : 0);
