// Records the demo screen capture of the real app, headless.
//
//   node submission/video/record.mjs --dry   fast run, no capture: checks the flow, dumps the read-back texts
//   node submission/video/record.mjs         real run: JPEG frames + timeline.json in submission/video/build/capture/
//
// Needs the app running on http://localhost:3000 and build/tts/durations.json (from tts.py).
//
// Voice input: a headless browser has no microphone, and Chrome's recogniser returned nothing headless
// (tested with --use-file-for-fake-audio-capture: start, end, no result). So this script swaps the
// browser's webkitSpeechRecognition for a stand-in that replays the spoken line as text, word by word,
// timed to the voice track. The app's own onresult handler, parser, live fill, "Heard" box and haan/nahi
// handling all run unchanged. The video says so on screen.
// speechSynthesis is also silent headless: a stand-in fires onend after the read-back audio's length,
// so the app moves on to listening for haan exactly as it does in Chrome.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const DRY = process.argv.includes('--dry');
const HERE = new URL('.', import.meta.url).pathname;
const BUILD = join(HERE, 'build');
const CAP = join(BUILD, 'capture');
const DUR = existsSync(join(BUILD, 'tts/durations.json')) ? JSON.parse(readFileSync(join(BUILD, 'tts/durations.json'))) : {};
const BASE = process.env.BASE_URL || 'http://localhost:3000';

// What the user says to the app, as the recogniser would return it (en-IN returns romanised Hinglish,
// hi-IN returns Devanagari). Each is checked against the parser by the run itself.
const HEARD = {
  K1: 'मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है और सिर में दर्द, शुगर की दवाई लेती हूं, खांसी नहीं है',
  K2: 'नहीं',
  K3: 'हाँ',
  B1: 'पचास हज़ार जमा करना है, खाता नंबर एक दो तीन चार पांच छह सात आठ नौ शून्य, नाम रमेश कुमार',
};
// What the app says (from the app's own code), so its speech stand-in knows how long each line lasts.
const LINES = JSON.parse(readFileSync(join(HERE, 'lines.json')));
const SPEAK_MS = Object.fromEntries(Object.entries(LINES).filter(([, v]) => v.who === 'app')
  .map(([id, v]) => [v.screen || v.text, Math.round(((DUR[id] ?? 3) + 0.35) * 1000)]));

function shell() {
  const c = join(homedir(), 'Library/Caches/ms-playwright');
  for (const d of ['chromium_headless_shell-1234', 'chromium_headless_shell-1208']) {
    const p = join(c, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
    if (existsSync(p)) return p;
  }
  return undefined;
}

const STUBS = (ZOOM) => {
  addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = String(ZOOM); });
  // ---- speech recognition stand-in: replays text pushed by the recorder ----
  class ReplayRecognition {
    constructor() { this.lang = ''; this.interimResults = false; this.continuous = false; }
    start() { window.__rec = this; window.__recStarts = (window.__recStarts || 0) + 1; setTimeout(() => this.onstart && this.onstart(), 0); }
    stop() { if (window.__rec === this) window.__rec = null; setTimeout(() => this.onend && this.onend(), 30); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = ReplayRecognition;
  window.webkitSpeechRecognition = ReplayRecognition;
  window.__emit = (text, isFinal) => {
    const r = window.__rec;
    if (!r || !r.onresult) return false;
    const alt = { transcript: text, confidence: 0.9 };
    const res = [alt]; res.isFinal = isFinal;
    r.onresult({ resultIndex: 0, results: [res] });
    return true;
  };
  // ---- speech synthesis stand-in: silent, ends after the read-back audio's length ----
  window.__spoken = [];
  window.__speakMs = {};
  let timer = null;
  const ss = {
    speak(u) {
      window.__spoken.push({ text: u.text, lang: u.lang, t: Date.now() / 1000 });
      timer = setTimeout(() => u.onend && u.onend(), window.__speakMs[u.text] ?? 3000);
    },
    cancel() { clearTimeout(timer); },
    getVoices() { return []; },
    speaking: false, pending: false, paused: false,
  };
  Object.defineProperty(window, 'speechSynthesis', { value: ss, configurable: true });
  // ---- visible cursor (headless capture draws none) ----
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.id = '__cursor';
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2 L4 19 L8.6 14.8 L11.6 21.4 L14.4 20.2 L11.5 13.7 L17.6 13.7 Z" fill="#1d1d1b" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', width: '30px', height: '30px', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(-200px,-200px)', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.35))' });
    const ring = document.createElement('div');
    Object.assign(ring.style, { position: 'fixed', left: '0', top: '0', width: '44px', height: '44px', margin: '-22px 0 0 -22px', borderRadius: '50%', border: '3px solid #0d5c56', zIndex: 2147483646, pointerEvents: 'none', opacity: '0', transition: 'opacity .35s, transform .35s' });
    document.body.append(ring, c);
    const put = (x, y, ms) => {
      c.style.transition = ms ? `transform ${ms}ms cubic-bezier(.65,0,.35,1)` : 'none';
      c.style.transform = `translate(${(x - 4) / ZOOM}px,${(y - 2) / ZOOM}px)`;
    };
    // the cursor glides in-page (one call per move), so pacing does not depend on capture load
    window.__cursorTo = (x, y, ms) => put(x, y, ms);
    addEventListener('mousemove', (e) => { if (!window.__gliding) put(e.clientX, e.clientY, 0); }, true);
    addEventListener('mousedown', (e) => {
      ring.style.transition = 'none'; ring.style.left = `${e.clientX / ZOOM}px`; ring.style.top = `${e.clientY / ZOOM}px`;
      ring.style.opacity = '0.9'; ring.style.transform = 'scale(0.5)';
      requestAnimationFrame(() => { ring.style.transition = 'opacity .45s, transform .45s'; ring.style.opacity = '0'; ring.style.transform = 'scale(1.3)'; });
    }, true);
  });
};

const browser = await chromium.launch({ headless: true, executablePath: shell() });
// 1920x1080 viewport; the page is zoomed 1.1x so the app lays out as on a 1745 px desktop and text stays readable.
const ZOOM = 1.1, VW = 1920, VH = 1080;
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1, locale: 'en-IN' });
await ctx.addInitScript(STUBS, ZOOM);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('console:', m.text()); });
const wait = (ms) => page.waitForTimeout(DRY ? Math.min(ms, 60) : ms);
const now = () => Date.now() / 1000;
const timeline = { cues: [], marks: [] };
let mouse = { x: 960, y: 540 };

// ---- frames ----
let frames = [];
let cdp = null;
async function startCapture() {
  if (DRY) return;
  rmSync(CAP, { recursive: true, force: true });
  mkdirSync(CAP, { recursive: true });
  cdp = await ctx.newCDPSession(page);
  let n = 0;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const f = `f${String(n++).padStart(6, '0')}.jpg`;
    writeFileSync(join(CAP, f), Buffer.from(data, 'base64'));
    frames.push({ f, t: metadata.timestamp });
    try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch { /* closing */ }
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 2 });
}

// ---- human-paced input ----
async function moveTo(x, y, ms = 750) {
  await page.evaluate(([a, b, d]) => window.__cursorTo(a, b, d), [x, y, DRY ? 0 : ms]);
  await wait(ms + 30);
  await page.mouse.move(x, y); // real pointer lands where the drawn cursor stopped (hover state, click target)
  mouse = { x, y };
}
async function center(sel) {
  let b = await page.locator(sel).first().boundingBox({ timeout: 5000 });
  if (b && (b.y < 90 || b.y + b.height > VH - 50)) {
    // bring it into view the way a person scrolls: smoothly, to the middle of the screen
    await smoothScroll(await targetY(sel, 'center'), 900);
    b = await page.locator(sel).first().boundingBox();
  }
  if (!b) throw new Error(`not visible: ${sel}`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function hover(sel, ms = 750, dx = 0, dy = 0) { const c = await center(sel); await moveTo(c.x + dx, c.y + dy, ms); }
async function click(sel, ms = 750) {
  await hover(sel, ms);
  await wait(180);
  await page.mouse.down(); await wait(90); await page.mouse.up();
  mark(`click ${sel}`);
}
async function smoothScroll(toY, ms = 1400) {
  // eased scroll animated in-page with requestAnimationFrame, one call
  await page.evaluate(([to, d]) => new Promise((done) => {
    const from = scrollY, t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const step = (now) => {
      const k = d ? Math.min(1, (now - t0) / d) : 1;
      scrollTo(0, from + (to - from) * ease(k));
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  }), [toY, DRY ? 0 : ms]);
}
// scroll position that would show sel at block (start|center), in the page's own scroll units
async function targetY(sel, block = 'start', offset = 0) {
  return page.evaluate(([q, bl, off]) => {
    const y0 = scrollY; document.querySelector(q).scrollIntoView({ block: bl, behavior: 'instant' });
    const y = scrollY; scrollTo(0, y0); return Math.max(0, y - off);
  }, [sel, block, offset]);
}
function mark(what) { timeline.marks.push({ what, t: now() }); }

// ---- audio cues ----
const len = (id) => (DUR[id] ?? 2.5) * 1000;
async function narrate(id, after = 600) { timeline.cues.push({ id, t: now() }); await wait(len(id) + after); }
function narrateAsync(id) { timeline.cues.push({ id, t: now() }); return wait(len(id)); }

// The user speaks: the voice clip starts, and the recogniser stand-in emits growing interim results across
// the speech, then the final result just after the voice ends (Chrome's recogniser finalises with a short lag).
async function userSays(id) {
  const text = HEARD[id];
  const d = len(id);
  const words = text.split(' ');
  timeline.cues.push({ id, t: now() });
  const lead = DUR[`${id}_lead`] ?? 0.15; // silence before the first word in the clip
  const span = Math.max(300, d - lead * 1000 - 150);
  // schedule the interim results inside the page, so they keep time with the voice whatever the capture load
  const plan = [];
  for (let i = 1; i < words.length; i++) plan.push([lead * 1000 + 350 + (span * i) / words.length, words.slice(0, i).join(' ')]);
  const t0 = Date.now();
  await page.evaluate((p) => { for (const [at, t] of p) setTimeout(() => window.__emit(t, false), at); }, DRY ? [] : plan);
  const finalAt = d + 400;
  const ahead = finalAt - (Date.now() - t0);
  if (ahead > 0) await wait(ahead);
  const ok = await page.evaluate(([t]) => window.__emit(t, true), [text]);
  if (!ok) throw new Error(`recogniser not listening for ${id}`);
  mark(`final ${id}`);
}

async function caption(id, on) { timeline.marks.push({ what: `${on ? 'cap+' : 'cap-'}${id}`, t: now() }); }

// =========================== the flow ===========================
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForFunction(() => !/checking/.test(document.querySelector('#ai-status').textContent));
await page.evaluate((m) => { window.__speakMs = m; }, SPEAK_MS);
await page.mouse.move(mouse.x, mouse.y);
await wait(400);
await startCapture();
await page.mouse.move(mouse.x + 1, mouse.y); // force a first frame before the clock starts
await wait(500);
timeline.start = now();

const listeningAgain = async (before) => page.waitForFunction((b) => window.__recStarts > b && window.__rec, before, { timeout: 90000 });
const starts = () => page.evaluate(() => window.__recStarts || 0);

// 0:00 The problem, on the start screen (OPD, Hindi, the patient speaking are the defaults)
const n1 = narrateAsync('N1');
await wait(2500);
await hover('input[name="formType"][value="opd"] + .slip-face', 1400);
await n1; await wait(700);

// 0:12 Who holds the phone
await caption('kamla', true);
const n2 = narrateAsync('N2');
await hover('input[name="speaker"][value="self"] + .slip-face', 1100);
await wait(900);
const workY = await targetY('#field-list', 'start', 24);
await smoothScroll(workY, 1100);
await hover('#mic', 800, -150, 0);
await n2; await wait(300);

// 0:22 Kamla speaks; the son taps the mic on and off
await click('#mic', 500);
await caption('kamla', false);
await wait(700);
await caption('voice', true);
await userSays('K1');
await wait(700);
await click('#mic', 800);
await caption('voice', false);
await hover('#f-symptoms', 1100, 120, 0);
await wait(2000);
const n3 = narrateAsync('N3');
await hover('#f-name', 900, 120, 0); await wait(500);
await hover('#f-age', 700, 120, 0); await wait(500);
await hover('#f-symptoms', 800, 120, 0); await wait(500);
await hover('#f-since', 700, 120, 0); await wait(400);
await hover('#f-conditions', 700, 120, 0);
await n3; await wait(600);

// 0:50 Read-back, the spoken doubt, and the final question
let before = await starts();
await click('#readback', 900);
await caption('readback', true);
await listeningAgain(before);              // read-back, then "क्या खांसी है?", then the app listens
await caption('readback', false);
await wait(350);
await caption('voice', true);
before = await starts();
await userSays('K2');
await caption('voice', false);
await caption('readback', true);
await listeningAgain(before);              // "क्या सब सही है?", then it listens again
await caption('readback', false);
await wait(350);
await caption('voice', true);
await userSays('K3');
await page.waitForSelector('#out-section:not([hidden])');
mark('card shown');
await caption('voice', false);
await wait(1600);
await narrate('N4', 500);

// 1:30 The card for the doctor
const cardTop = await targetY('#slip', 'start', 60);
await smoothScroll(cardTop, 1500);
const n5 = narrateAsync('N5');
// the script's pauses: name, age/sex, English complaint, her own words, known illness, footer
const SPOTS = ['#slip .slip-row:nth-of-type(1) dd', '#slip .slip-row:nth-of-type(2) dd', '#slip .opd-summary', '#slip .opd-words', '#slip .slip-row:last-of-type dd', '#slip .slip-note'];
for (const sel of SPOTS) {
  if (!(await page.locator(sel).count())) { console.error('no spot', sel); continue; }
  await hover(sel, 650, -40, 0);
  await wait(750);
}
await n5; await wait(500);

// 1:50 Same engine, a bank slip
await smoothScroll(0, 1300);
await click('#reset', 800);
await wait(300);
await click('input[name="formType"][value="bank"] + .slip-face', 900);
await wait(500);
await smoothScroll(workY, 900);
await click('#mic', 800);
await wait(600);
await caption('voice_n', true);
await userSays('B1');
await wait(600);
await click('#mic', 800);
await caption('voice_n', false);
await wait(800);
await click('#confirm', 1000);
await page.waitForSelector('#out-section:not([hidden])');
await wait(900);
const n6 = narrateAsync('N6');
await wait(1500);
await hover('#slip .boxes', 900);
await n6; await wait(900);
timeline.end = now();

// ---- checks: the run must have produced the story it narrates ----
const got = await page.evaluate(() => ({
  slip: document.querySelector('#slip').innerText.slice(0, 400),
  spoken: window.__spoken,
}));
timeline.check = got;
for (const sp of got.spoken) {
  const id = Object.entries(LINES).find(([, v]) => v.who === 'app' && (v.screen || v.text) === sp.text)?.[0];
  if (!id) throw new Error(`app said a line we have no audio for: ${sp.text}`);
  timeline.cues.push({ id, t: sp.t });
}
timeline.cues.sort((a, b) => a.t - b.t);
if (!DRY) {
  await cdp.send('Page.stopScreencast');
  await wait(300);
  timeline.frames = frames;
}
writeFileSync(join(BUILD, DRY ? 'dry.json' : 'timeline.json'), JSON.stringify(timeline, null, 1));
console.log(JSON.stringify(got, null, 1));
if (!/1234567890|1 2 3 4/.test(got.slip.replace(/\s/g, ' ')) && !/50,000/.test(got.slip)) throw new Error('bank slip did not fill');
await browser.close();
