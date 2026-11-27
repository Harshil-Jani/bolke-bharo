// Tiny static server plus one optional AI endpoint. Node built-ins only,
// so `docker compose up` needs no npm install and no network at build time.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('./public', import.meta.url)));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const OPENAI_API_KEY = (process.env.OPENAI_API_KEY || '').trim();
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const OPENAI_BASE_URL = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const keySet = OPENAI_API_KEY && !OPENAI_API_KEY.startsWith('your-');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 8192) {
  return new Promise((ok, fail) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { fail(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

const PROMPT = `You extract Indian bank slip fields from a spoken sentence that may be Hindi (Devanagari), English or Hinglish.
Return only JSON with these keys, using null when a value was not said:
type ("deposit" or "withdraw"), name (string, as spoken), account (digits only), amount (number in rupees),
mobile (10 digits), ifsc (11 characters, uppercase), date (DD/MM/YYYY).
Convert Hindi number words: pachas hazaar = 50000, dedh lakh = 150000, dhai sau = 250. Never invent values.`;

const CLEAN = {
  type: (v) => (v === 'deposit' || v === 'withdraw' ? v : null),
  name: (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null),
  account: (v) => { const d = String(v ?? '').replace(/\D/g, ''); return d.length >= 6 && d.length <= 20 ? d : null; },
  amount: (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 1e10 ? n : null; },
  mobile: (v) => { const d = String(v ?? '').replace(/\D/g, ''); return d.length === 10 ? d : null; },
  ifsc: (v) => { const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return s.length === 11 ? s : null; },
  date: (v) => (/^\d{2}\/\d{2}\/\d{4}$/.test(String(v ?? '')) ? v : null),
};

async function llmParse(text) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: text }],
      }),
    });
    if (!r.ok) return { ok: false, reason: 'llm_error', status: r.status };
    const data = await r.json();
    const raw = JSON.parse(data.choices?.[0]?.message?.content || '{}');
    const fields = {};
    for (const [k, clean] of Object.entries(CLEAN)) {
      const v = clean(raw[k]);
      if (v !== null) fields[k] = v;
    }
    return { ok: true, fields };
  } catch (e) {
    return { ok: false, reason: e.name === 'AbortError' ? 'llm_timeout' : 'llm_error' };
  } finally {
    clearTimeout(timer);
  }
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://local');
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('Forbidden'); return; }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      'Cache-Control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://local');
  if (pathname === '/healthz') return sendJson(res, 200, { ok: true });
  if (pathname === '/api/status') return sendJson(res, 200, { llm: Boolean(keySet), model: keySet ? OPENAI_MODEL : null });
  if (pathname === '/api/parse-llm') {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, reason: 'method_not_allowed' });
    if (!keySet) return sendJson(res, 200, { ok: false, reason: 'key_not_set' });
    let text = '';
    try { text = JSON.parse(await readBody(req)).text; } catch { return sendJson(res, 400, { ok: false, reason: 'bad_request' }); }
    if (typeof text !== 'string' || !text.trim()) return sendJson(res, 400, { ok: false, reason: 'empty_text' });
    return sendJson(res, 200, await llmParse(text.slice(0, 1000)));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false });
  return serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`Bolke Bharo running on http://localhost:${PORT} (AI fallback: ${keySet ? 'on' : 'key not set'})`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
