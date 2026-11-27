// Cloudflare Worker for the live demo. Static files come from public/ (assets run first);
// this only answers the API paths, so the browser gets clean JSON instead of a 404.
// The live demo has no AI key, so AI help is always off here. Docker / `npm start` use server.js instead.
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/status') return json({ llm: false, model: null });
    if (pathname === '/api/parse-llm') return json({ ok: false, reason: 'key_not_set' });
    if (pathname === '/healthz') return json({ ok: true });
    return env.ASSETS.fetch(request);
  },
};
