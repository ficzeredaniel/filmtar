// Egyfelhasználós belépés: egy jelszó, utána aláírt süti. A jelszó cseréje minden eszközt kiléptet.
export const PASSWORD_MIN = 12;
const COOKIE = '__Host-filmtar', DAYS = 365;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const unhex = s => new Uint8Array((s.match(/../g) || []).map(x => parseInt(x, 16)));

const key = env => crypto.subtle.importKey('raw', enc.encode('filmtar-session:' + env.APP_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function authorized(request, env) {
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{1,12})\\.([0-9a-f]{64})(?:;|$)`));
  if (!m || Number(m[1]) * 1000 < Date.now()) return false;
  return crypto.subtle.verify('HMAC', await key(env), unhex(m[2]), enc.encode(m[1]));
}

async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}

export async function login(request, env, store) {
  if (!await store.mayTry()) return page('wait', 429);
  let given = '';
  try { given = String((await request.formData()).get('password') || ''); } catch { /* hibás űrlap: üres jelszó */ }
  if (!await same(given, env.APP_PASSWORD)) { await store.failed(); return page('wrong', 401); }
  const until = String(Math.floor(Date.now() / 1000) + DAYS * 86400);
  const sign = hex(await crypto.subtle.sign('HMAC', await key(env), enc.encode(until)));
  return new Response(null, { status: 303, headers: { location: '/', 'cache-control': 'no-store',
    'set-cookie': `${COOKIE}=${until}.${sign}; Path=/; Max-Age=${DAYS * 86400}; Secure; HttpOnly; SameSite=Lax` } });
}

const TEXT = {
  setup: `Az oldal fut, de még nincs jelszava. A Cloudflare-ben, a Worker beállításainál vegyél fel egy APP_PASSWORD nevű titkot, legalább ${PASSWORD_MIN} karakterrel.`,
  login: '', wrong: 'Ez a jelszó nem jó.', wait: 'Túl sok hibás próbálkozás volt. Várj negyed órát, és próbáld újra.',
};
export function page(kind, status) {
  const form = kind === 'setup' ? '' : `<form method="post" action="/login"><input type="text" name="username" value="filmtar" autocomplete="username" hidden>
<label for="p">Jelszó</label><input id="p" name="password" type="password" autocomplete="current-password" required autofocus><button>Belépés</button></form>`;
  return new Response(`<!DOCTYPE html><html lang="hu"><head><meta charset="utf-8"><title>Filmtár</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>:root{color-scheme:light dark}body{margin:0;min-height:100svh;display:grid;place-items:center;font:17px/1.45 system-ui,sans-serif;background:light-dark(#fff,#141114);color:light-dark(#1b1417,#f6eff1)}
main{width:min(360px,calc(100vw - 40px))}h1{font-size:34px;margin:0 0 16px;color:light-dark(#c4122f,#ff5a6e)}label{display:block;font-weight:600;margin-bottom:6px}
input,button{box-sizing:border-box;width:100%;min-height:50px;border-radius:10px;font:inherit}input{border:1.5px solid light-dark(#8d7d83,#7d6d73);background:none;color:inherit;padding:0 14px}
button{margin-top:12px;border:0;background:#c4122f;color:#fff;font-weight:600}</style></head>
<body><main><h1>Filmtár</h1>${TEXT[kind] ? `<p role="alert">${TEXT[kind]}</p>` : ''}${form}</main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });
}
