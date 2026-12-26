import { authorized, login, page, PASSWORD_MIN } from './auth.js';
import { findPosters } from './tmdb.js';
import { validEvent } from './events.js';
export { Store } from './store.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const MAX_BODY = 200_000, MAX_EVENTS = 200, MAX_POSTERS = 40; // az ingyenes csomag kérésenként 50 külső hívást enged

async function api(request, url, env, store) {
  const route = `${request.method} ${url.pathname}`;
  if (route === 'GET /api/events') return json(await store.list(Math.max(0, Number(url.searchParams.get('after')) || 0)));
  if (route === 'POST /api/events') {
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'type' }, 415);
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: 'size' }, 413);
    let events;
    try { ({ events } = JSON.parse(text)); } catch { return json({ error: 'json' }, 400); }
    if (!Array.isArray(events) || events.length > MAX_EVENTS || !events.every(validEvent)) return json({ error: 'event' }, 400);
    await store.add(events);
    return json({ ok: true });
  }
  if (route === 'GET /api/posters') {
    const ids = [...new Set((url.searchParams.get('ids') || '').split(',').map(Number))];
    if (ids.length > MAX_POSTERS || !ids.every(i => Number.isSafeInteger(i) && i > 0)) return json({ error: 'ids' }, 400);
    return json(await findPosters(ids, env, store));
  }
  return json({ error: 'route' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), store = env.STORE.getByName('filmtar');
    // Jelszó nélkül zárva marad: a telepítés és a beállítás között sem látszik semmi.
    if ((env.APP_PASSWORD || '').length < PASSWORD_MIN) return page('setup', 503);
    if (url.pathname === '/login' && request.method === 'POST') return login(request, env, store);
    if (!await authorized(request, env)) return url.pathname.startsWith('/api/') ? json({ error: 'login' }, 401) : page('login', 401);
    if (url.pathname === '/login') return new Response(null, { status: 303, headers: { location: '/' } });
    if (url.pathname.startsWith('/api/')) return api(request, url, env, store);
    const asset = await env.ASSETS.fetch(request), res = new Response(asset.body, asset);
    res.headers.set('x-robots-tag', 'noindex');
    res.headers.set('x-frame-options', 'DENY');
    res.headers.set('referrer-policy', 'same-origin');
    return res;
  },
};
