// Headless render of submission/deck.html to submission/deck.pdf (9 pages, 1280x720).
// Usage, from the repo root: node scripts/render-deck.mjs
// Needs `npm install` once (Playwright). Never opens a visible window.
import { chromium } from 'playwright';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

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

const html = join(ROOT, 'submission/deck.html');
const pdf = join(ROOT, 'submission/deck.pdf');
const browser = await chromium.launch({ headless: true, executablePath: executablePath() });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(pathToFileURL(html).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const broken = await page.evaluate(() => [...document.images].filter((i) => !i.complete || !i.naturalWidth).map((i) => i.src));
  if (broken.length) throw new Error(`missing images: ${broken.join(', ')}`);
  const fonts = await page.evaluate(() => ['Roboto', 'Noto Sans Devanagari'].map((f) => [f, document.fonts.check(`16px "${f}"`)]));
  console.log('fonts loaded:', JSON.stringify(fonts));
  // Flag any slide whose content spills past its 720px box.
  const overflow = await page.evaluate(() => [...document.querySelectorAll('.slide')]
    .map((s, i) => [i + 1, s.scrollHeight, s.scrollWidth]).filter(([, h, w]) => h > 720 || w > 1280));
  if (overflow.length) console.warn('slides overflowing (n, height, width):', JSON.stringify(overflow));
  await page.pdf({ path: pdf, width: '1280px', height: '720px', printBackground: true, preferCSSPageSize: true });
  console.log('wrote', pdf);
} finally {
  await browser.close();
}
