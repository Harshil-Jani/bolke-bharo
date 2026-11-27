// Renders the title card, end card and caption overlays to PNG (1920x1080), headless.
//   node submission/video/cards.mjs      -> build/cards/*.png
// Overlay text is Poppins SemiBold 600; the run fails if the font did not load.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const HERE = new URL('.', import.meta.url).pathname;
const OUT = join(HERE, 'build/cards');
mkdirSync(OUT, { recursive: true });
const CFG = JSON.parse(readFileSync(join(HERE, 'cards.json')));
const exe = join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell');

const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700&family=Noto+Sans+Devanagari:wght@600;700&display=block">';
const BASE = `*{margin:0;box-sizing:border-box} html,body{width:1920px;height:1080px}
  body{font-family:'Poppins','Noto Sans Devanagari',sans-serif;font-weight:600;-webkit-font-smoothing:antialiased}`;
const TEAL = '#0d5c56', PAPER = '#f6f1e8', INK = '#1d1d1b';

const card = (bg, fg, sub, inner) => `<!doctype html><html><head><meta charset="utf-8">${FONT}<style>${BASE}
  body{background:${bg};color:${fg};display:flex;flex-direction:column;justify-content:center;padding:0 200px}
  .kicker{font-size:30px;font-weight:500;color:${sub};letter-spacing:.02em;margin-bottom:28px}
  h1{font-size:132px;font-weight:700;line-height:1.02;letter-spacing:-.02em}
  .hi{font-family:'Noto Sans Devanagari',sans-serif;font-size:64px;font-weight:600;color:${sub};margin-top:18px}
  .line{font-size:50px;font-weight:600;line-height:1.25;margin-top:44px;max-width:1400px}
  .rule{width:120px;height:8px;background:${fg};margin:56px 0 40px;opacity:.9}
  .small{font-size:36px;font-weight:500;color:${sub};line-height:1.45}
</style></head><body>${inner}</body></html>`;

const caption = (text) => `<!doctype html><html><head><meta charset="utf-8">${FONT}<style>${BASE}
  body{background:transparent;position:relative}
  .cap{position:absolute;left:48px;bottom:44px;max-width:900px;background:rgba(29,29,27,.88);color:${PAPER};
       font-size:30px;font-weight:600;line-height:1.35;padding:18px 28px;border-left:8px solid #7fc4b8}
  .cap small{display:block;font-size:24px;font-weight:500;color:#cfe3de;margin-top:4px}
</style></head><body><div class="cap">${text}</div></body></html>`;

const b = await chromium.launch({ headless: true, executablePath: existsSync(exe) ? exe : undefined });
const page = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
async function shot(name, html, transparent = false) {
  await page.setContent(html, { waitUntil: 'networkidle' });
  const ok = await page.evaluate(async () => {
    await Promise.all(["600 30px 'Poppins'", "700 30px 'Poppins'", "500 30px 'Poppins'"].map((f) => document.fonts.load(f)));
    await document.fonts.ready;
    return document.fonts.check("600 30px 'Poppins'");
  });
  if (!ok) throw new Error('Poppins 600 did not load');
  await page.screenshot({ path: join(OUT, `${name}.png`), omitBackground: transparent });
  console.log('card', name);
}
const t = CFG.title, e = CFG.end;
await shot('title', card(TEAL, PAPER, '#bfe0da', `<div class="kicker">${t.kicker}</div><h1>${t.name}</h1><div class="hi">${t.hi}</div><div class="line">${t.line}</div>`));
await shot('end', card(PAPER, TEAL, '#4a5a57', `<div class="kicker" style="color:${TEAL};font-weight:600;font-size:40px">${e.heading}</div>`
  + `<div class="rule" style="margin:8px 0 48px"></div>`
  + e.lines.map((l, i) => `<div style="font-size:${i ? 64 : 76}px;font-weight:${i ? 600 : 700};color:${i ? INK : TEAL};line-height:1.2;margin-bottom:28px;${i === 1 ? "font-family:'Poppins',monospace" : ''}">${l}</div>`).join('')));
for (const [id, text] of Object.entries(CFG.captions)) await shot(`cap-${id}`, caption(text), true);
await b.close();
