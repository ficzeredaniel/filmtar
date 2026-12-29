import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validEvent } from '../worker/events.js';

const PORT = 8791, BASE = `http://localhost:${PORT}`, PASS = 'teszt-jelszo-1234', dir = mkdtempSync(join(tmpdir(), 'filmtar-'));
let child, stub, calls = [], cookie;

function start(vars) {
  // Minden titkot itt adunk meg, különben a helyi .dev.vars értéke érvényesülne, és a valódi TMDB-t hívnánk.
  vars = { TMDB_TOKEN: '', TMDB_API: 'http://localhost:8792', ...vars };
  const args = ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', String(PORT), '--persist-to', dir, '--show-interactive-dev-session=false', ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])];
  child = spawn(process.execPath, args, { stdio: 'pipe', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  let out = '';
  return new Promise((ok, no) => {
    const see = d => { out += d; if (/Ready on/.test(out)) ok(); };
    child.stdout.on('data', see); child.stderr.on('data', see);
    child.on('exit', () => no(new Error(out)));
  });
}
const stop = () => new Promise(ok => { child.removeAllListeners('exit'); child.on('exit', ok); child.kill('SIGTERM'); });
const get = (path, init = {}) => fetch(BASE + path, { redirect: 'manual', ...init, headers: { cookie, ...init.headers } });
const post = events => get('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ events }) });
const tryLogin = password => fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ password }) });

before(async () => {
  stub = createServer((q, s) => {
    calls.push({ url: q.url, auth: q.headers.authorization });
    const hit = q.url.includes('tt0111161');
    s.writeHead(q.url.includes('tt0000500') ? 500 : 200, { 'content-type': 'application/json' });
    s.end(JSON.stringify({ movie_results: hit ? [{ poster_path: '/remeny.jpg', backdrop_path: '/kocka.jpg', overview: ' Egy bankár börtönbe kerül. ' }] : [] }));
  });
  await new Promise(ok => stub.listen(8792, ok));
  await start({ APP_PASSWORD: PASS, TMDB_TOKEN: 'hosszu.token' });
});
after(async () => { await stop(); stub.close(); rmSync(dir, { recursive: true, force: true }); });

test('belépés nélkül semmi sem érhető el', async () => {
  cookie = '__Host-filmtar=9999999999.' + 'a'.repeat(64);
  for (const p of ['/', '/data/films.json', '/app.js', '/api/events', '/api/posters?ids=1']) {
    const r = await get(p), body = await r.text();
    assert.equal(r.status, 401, p); assert.ok(!body.includes('Shawshank') && !body.includes('my36tu6f'), p);
  }
});

test('jó jelszóval belépek, a süti védett', async () => {
  assert.equal((await tryLogin('rossz')).status, 401);
  const r = await tryLogin(PASS), c = r.headers.get('set-cookie');
  assert.equal(r.status, 303); assert.match(c, /Secure; HttpOnly; SameSite=Lax/);
  cookie = c.split(';')[0];
  assert.equal((await get('/data/films.json')).status, 200);
  const [name, value] = cookie.split('='), sign = value.split('.')[1];
  assert.equal((await fetch(BASE + '/api/events', { headers: { cookie: `${name}=9999999999.${sign}` } })).status, 401);
});

test('a régi válaszok megvannak, a napló csak bővül', async () => {
  const one = await (await get('/api/events?after=0')).json();
  assert.equal(one.events.length, 9);
  const e = { id: 'uj-1', t: 1798300000000, k: 'set', a: [[111161, 0]] };
  assert.equal((await post([e, { ...one.events[0], a: [] }])).status, 200);
  assert.equal((await post([{ ...e, a: [[111161, 1]] }])).status, 200);
  const two = await (await get('/api/events?after=' + one.seq)).json();
  assert.deepEqual(two.events, [e]);
  assert.deepEqual((await (await get('/api/events')).json()).events[0], one.events[0]);
  assert.equal((await post([{ id: 'x', k: 'rm' }])).status, 400);
  assert.equal((await get('/api/events', { method: 'POST', body: '{"events":[]}' })).status, 415);
});

test('plakát és leírás: egyszer kéri a TMDB-től, a hibát nem jegyzi meg', async () => {
  const ask = async ids => (await get('/api/posters?ids=' + ids)).json();
  assert.deepEqual(await ask('111161,50083'), { posters: { 111161: '/remeny.jpg', 50083: null }, texts: { 111161: 'Egy bankár börtönbe kerül.' }, stills: { 111161: '/kocka.jpg' } });
  assert.equal(calls.length, 2); assert.equal(calls[0].auth, 'Bearer hosszu.token');
  await ask('111161,50083'); assert.equal(calls.length, 2);
  assert.deepEqual(await ask('500'), { posters: {}, texts: {}, stills: {}, error: 'tmdb' });
  await ask('500'); assert.equal(calls.length, 4);
  assert.equal((await get('/api/posters?ids=abc')).status, 400);
});

test('újraindítás és jelszócsere: a napló marad, a régi süti nem', async () => {
  await stop(); await start({ APP_PASSWORD: PASS + '-uj' });
  assert.equal((await get('/api/events')).status, 401);
  cookie = (await tryLogin(PASS + '-uj')).headers.get('set-cookie').split(';')[0];
  assert.equal((await (await get('/api/events')).json()).events.length, 10);
  assert.deepEqual(await (await get('/api/posters?ids=111161,68646')).json(), { posters: { 111161: '/remeny.jpg' }, texts: { 111161: 'Egy bankár börtönbe kerül.' }, stills: { 111161: '/kocka.jpg' }, error: 'nokey' });
  for (let i = 0; i < 10; i++) await tryLogin('rossz');
  assert.equal((await tryLogin(PASS + '-uj')).status, 429);
  assert.equal((await get('/api/events')).status, 200);
});

test('jelszó nélkül zárva marad', async () => {
  await stop(); await start({ APP_PASSWORD: 'rovid' });
  assert.equal((await get('/data/films.json')).status, 503);
});

test('eseményellenőrzés', () => {
  assert.ok(validEvent({ id: 'abc-1', t: 1, k: 'rate', r: [[1, 3]] }));
  assert.ok(!validEvent({ id: 'abc-1', t: 1, k: 'grid' }));
  assert.ok(!validEvent({ id: 'abc-1', t: 1, k: 'set', a: [[1, 7]] }));
  assert.ok(validEvent({ id: 'abc-1', t: 1, k: 'grid', a: [[1, 1]], g: 7 }));
  assert.ok(!validEvent({ id: 'abc-1', t: 1, k: 'grid', a: [[1, 1]], g: 'hét' }));
  assert.ok(validEvent({ id: 'abc-1', t: 1, k: 'note', n: [[1, 'szép']] }) && validEvent({ id: 'abc-1', t: 1, k: 'flag', w: [[1, 1]], b: [[1, 0]] }));
  assert.ok(!validEvent({ id: 'abc-1', t: 1, k: 'note', n: [[1, 'x'.repeat(4001)]] }) && !validEvent({ id: 'abc-1', t: 1, k: 'flag', w: [[1, 2]] }));
  assert.ok(!validEvent(null));
});
