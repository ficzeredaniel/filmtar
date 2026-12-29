import { createModel, parseFilms, replay, band, guess, record, GRID, CALIBRATION, SEEN, NOT, DUNNO } from './model.js';
import { discover, milestone, surprises } from './finds.js';
import { createJournal } from './journal.js';
import { recap, EVERY } from './recap.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.includes('-') || k === 'role' ? n.setAttribute(k, v) : (n[k] = v);
  n.append(...kids.filter(k => k !== null && k !== undefined && k !== ''));
  return n;
};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('filmtar.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('filmtar.' + k, JSON.stringify(v)); return true; } catch { return false; } },
};

const GENRE = { Action: 'akció', Adventure: 'kaland', Animation: 'animáció', Biography: 'életrajzi', Comedy: 'vígjáték', Crime: 'krimi', Documentary: 'dokumentumfilm', Drama: 'dráma', Family: 'családi', Fantasy: 'fantasy', 'Film-Noir': 'film noir', History: 'történelmi', Horror: 'horror', Music: 'zenés', Musical: 'musical', Mystery: 'rejtély', News: 'hírek', 'Reality-TV': 'valóságshow', Romance: 'romantikus', 'Sci-Fi': 'sci-fi', Sport: 'sport', 'Talk-Show': 'talkshow', Thriller: 'thriller', War: 'háborús', Western: 'western' };
// Plakátszín és forma a legjellemzőbb műfaj szerint, fontossági sorrendben.
const LOOK = [
  ['Horror', '#1d1a1f', '#fff', '<path d="M0 60 20 20l14 26L50 6l16 40 14-26 20 40z"/>'],
  ['Western', '#d9772b', '#1f0f04', '<circle cx="70" cy="22" r="14"/><path d="M0 60V44h30l6-16h16l6 16h42v16z"/>'],
  ['Animation', '#f7c325', '#241a00', '<circle cx="22" cy="40" r="18"/><circle cx="56" cy="26" r="13"/><circle cx="84" cy="44" r="15"/>'],
  ['Sci-Fi', '#1746d1', '#fff', '<circle cx="66" cy="34" r="20"/><path d="M28 48c20 6 62-14 76-30l3 5C92 42 48 60 26 54z"/>'],
  ['War', '#5b6236', '#fff', '<path d="M0 60 40 22l14 14 18-24 28 48z"/>'],
  ['Romance', '#f08aa6', '#33020f', '<path d="M50 60 24 34a14 14 0 0 1 26-16 14 14 0 0 1 26 16z"/>'],
  ['Fantasy', '#6b2f8f', '#fff', '<path d="M50 2l9 20 22 2-17 15 5 21-19-11-19 11 5-21-17-15 22-2z"/>'],
  ['Crime', '#b81d2c', '#fff', '<path d="M0 60 100 8v14L22 60zM46 60l54-26v12L72 60z"/>'],
  ['Comedy', '#ff8f3f', '#2b1000', '<path d="M10 22h80a40 36 0 0 1-80 0z"/>'],
  ['Documentary', '#d8d2c8', '#1e1a14', '<path d="M10 14h54v34H10zM68 26l22-12v34L68 36z"/>'],
  ['Thriller', '#0d6b73', '#fff', '<path d="M50 60a30 30 0 1 1 1 0zm0-10a20 20 0 1 0-1 0zm0-10a10 10 0 1 1 1 0z"/>'],
  ['Adventure', '#0f8a76', '#fff', '<path d="M0 60 30 14l16 24 14-18 40 40z"/>'],
  ['Action', '#e8432b', '#240501', '<path d="M56 0 26 34h20l-8 26 36-38H54z"/>'],
  ['', '#33507a', '#fff', '<path d="M8 60V16h30v44zM44 60V4h22v56zM72 60V26h22v34z"/>'],
];
const MODES = [['auto', 'Vegyes'], ['theme', 'Téma'], ['picture', 'Képről'], ['series', 'Folytatások'], ['people', 'Életművek'], ['year', 'Évek'], ['hun', 'Magyar filmek'], ['kids', 'Mesék']];
const RIBBON = '<path d="M6.5 3.5h11v17L12 16.2 6.5 20.5z"/>';
const TABS = [
  ['explore', 'Felfedezés', '<rect x="4" y="3.5" width="7" height="9.5" rx="1.5"/><rect x="13" y="3.5" width="7" height="6" rx="1.5"/><rect x="4" y="15" width="7" height="5.5" rx="1.5"/><rect x="13" y="11.5" width="7" height="9" rx="1.5"/>'],
  ['search', 'Keresés', '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'],
  ['back', 'Visszahoznám', RIBBON],
  ['list', 'Listám', '<path d="M4.5 4v14M9.5 4v14M13.5 5l4.5 13M3 20.5h18"/>'],
  ['stats', 'Állás', '<path d="M5 20v-7M12 20V4M19 20V9"/>'],
];
const PALETTES = [['mozi', 'Esti mozi'], ['cukraszda', 'Cukrászda'], ['galeria', 'Galéria']];
// A Vegyes mód ezeket a köröket váltogatja.
const ROTATION = ['auto', 'theme', 'auto', 'series', 'auto', 'picture'];
const QUIZ = 6, QUIZ_MIN = 4, NOTE_MAX = 4000, WALL = 100;
const FILTERS = [['seen', 'Láttam'], ['unrated', 'Értékelésre vár'], ['dunno', 'Nem tudom'], ['liked', 'Tetszett'], ['rewatch', 'Újranézném'], ['notes', 'Jegyzet']];
const FACE = { 1: ['Nem tetszett', 'M8 16.5c1-1.6 2.4-2.3 4-2.3s3 .7 4 2.3'], 2: ['Elment', 'M8.3 15.3h7.4'], 3: ['Tetszett', 'M7.8 14c1 1.8 2.4 2.7 4.2 2.7s3.2-.9 4.2-2.7'] };

const journal = createJournal(store), { events } = journal;
let films, names, genres, model, S;
let grid = null, marks = {}, picked = null, mode = store.get('mode', 'auto'), year = store.get('year', 2008), tab = 'explore', filter = 'seen', shown = 60;
let saveState = 'waiting', fitted = false;

const title = f => f.hu || f.en;
const look = f => LOOK.find(l => !l[0] || f.genres.some(g => genres[g] === l[0]));
const other = f => [...new Set([f.hu ? f.en : '', f.orig])].filter(Boolean);
const bare = t => t.replace(/\.$/, ''); // mondat végére: „Kill Bill 2.” után ne legyen két pont
const list3 = ids => bare(ids.map(i => title(model.byId.get(i))).join(', '));
const pct = p => Math.round(p * 100) + '%';
const decadeName = d => `${d}-${[20, 30, 60, 80].includes(d % 100) ? 'as' : 'es'} évek`;
const span = w => (w.from === null ? `${w.to} előtt` : w.to === null ? `${w.from} óta` : `${w.from}–${w.to - 1}`);
// Miért látod: [rövid címke, teljes mondat]. Az okot a modell adja, itt csak szöveggé válik.
const WHY = {
  series: w => ['Láttad: ' + title(model.byId.get(w.seen[0])), `Azért látod, mert ugyanabból a sorozatból láttad: ${list3(w.seen)}.`],
  dir: w => [names[w.n], `Azért látod, mert ${names[w.n]} rendezte. Tőle láttad: ${list3(w.seen)}.`],
  cast: w => [names[w.n], `Azért látod, mert ${names[w.n]} szerepel benne. Vele láttad: ${list3(w.seen)}.`],
  top: () => ['Nagyon népszerű', 'Azért látod, mert a katalógus 500 legtöbbet értékelt filmje közé tartozik.'],
  known: () => ['Népszerű', 'Azért látod, mert sokan látták, és a válaszaid alapján is esélyes.'],
  era: () => ['Korának ismert filmje', 'Azért látod, mert a maga korszakából sokan ismerik.'],
  genre: w => ['Műfaj: ' + (GENRE[genres[w.n]] || genres[w.n]), 'Azért látod, mert a válaszaid alapján ebből a műfajból sokat láttál.'],
  period: w => [span(w), `Azért látod, mert a becslésem szerint ebből a korszakból (${span(w)}) sokat láttál.`],
  mixed: () => ['Több apró jel', 'Azért látod, mert több apró jel együtt teszi esélyessé.'],
  hun: () => ['Magyar film', 'Azért látod, mert az ismertebb magyar filmek közé tartozik.'],
  unsure: (w, p) => ['Bizonytalan vagyok', `Azért látod, mert nem tudom eldönteni, láttad-e: ${pct(p)} esélyt adok rá.`],
  again: (w, p) => ['Üresen hagytad', `Azért látod újra, mert egyszer üresen hagytad, pedig a többi válaszod alapján ${pct(p)} esélyt adok rá.`],
  blind: () => ['Vakpróba', 'Véletlenül választottam, hogy kiderüljön, mit nem veszek észre rólad.'],
};
const why = f => { const w = grid?.films.includes(f) && grid.why?.[f.id]; return w ? [...WHY[w.k](w, grid.p?.[f.id]), w.k] : null; };
const fmt = n => Math.round(n).toLocaleString('hu-HU');

/* ---- mentés: csak bővülő napló, helyben és a szerveren ---- */
async function api(path, body) {
  const r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  if (!r.ok) throw Object.assign(new Error('api ' + r.status), { status: r.status });
  return r.json();
}
const failed = e => { saveState = e.status === 401 ? 'login' : 'waiting'; };
const refresh = () => { S = replay(events); fitted = false; };
function log(e) {
  journal.add(e);
  refresh();
  push();
}
let pushing = false, seq = 0;
async function push() {
  if (pushing) return;
  pushing = true;
  const known = events.length;
  try {
    await journal.send(batch => api('events', { events: batch }));
    saveState = 'synced';
  } catch (e) { failed(e); }
  if (events.length !== known) refresh(); // közben egy másik fül is írt
  pushing = false; header();
}
async function pull() {
  try {
    const first = !seq, got = await api('events?after=' + seq);
    seq = got.seq;
    if (journal.merge(got.events)) {
      refresh();
      if (!Object.keys(marks).length) grid = null;
      render();
    }
    if (first) journal.requeue(got.events);
  } catch (e) { failed(e); header(); return; }
  await push();
}

/* ---- plakátok és leírások: a TMDB-ről, csak megjelenítésre ---- */
const paths = new Map(), texts = new Map(), stills = new Map(), waiting = new Map();
let posterError = '', posterTimer = 0;
async function fetchInfo(ids) {
  const r = await api('posters?ids=' + ids.join(','));
  posterError = r.error || '';
  for (const id of ids) if (id in r.posters) { paths.set(id, r.posters[id]); texts.set(id, r.texts?.[id] || ''); stills.set(id, r.stills?.[id] || null); }
}
/** A show a betöltött plakátot kapja, a ready akkor fut, amikor a leírás megjött (akkor is, ha üres). */
function wantPoster(f, size, show, ready) {
  const use = p => {
    ready?.();
    if (!p) return;
    const img = el('img', { alt: '', decoding: 'async', onload: () => show(img) });
    img.src = `https://image.tmdb.org/t/p/${size}${p}`;
  };
  if (paths.has(f.id)) return use(paths.get(f.id));
  waiting.set(f.id, [...(waiting.get(f.id) || []), use]);
  posterTimer ||= setTimeout(askPosters);
}
async function askPosters() {
  posterTimer = 0;
  const all = [...waiting]; waiting.clear();
  for (let i = 0; i < all.length; i += 20) {
    const part = all.slice(i, i + 20);
    try {
      await fetchInfo(part.map(x => x[0]));
      for (const [id, uses] of part) if (paths.has(id)) uses.forEach(u => u(paths.get(id)));
    } catch (e) { if (e.status === 401) { failed(e); header(); } return; }
  }
}
function thumb(f) {
  const box = el('span', { className: 'thumb' }); box.style.background = look(f)[1];
  wantPoster(f, 'w92', img => box.replaceChildren(img));
  return box;
}

const sentence = t => t.match(/^.{40,}?[.!?…]+["”]?(?=\s|$)/su)?.[0] || t;

/* ---- rács ---- */
function refit() { if (!fitted) { model.fit(S.answers, S.held, S.typed); fitted = true; } }
function newGrid(kind = roundKind()) {
  refit();
  let g = model.next({ ...S, mode: kind, year });
  if (mode === 'auto' && kind !== 'auto' && !kind.startsWith('recap:') && g.films.length < QUIZ) g = model.next({ ...S, mode: 'auto', year });
  if (g.found.length) log({ k: 'found', f: g.found });
  grid = g; marks = {}; picked = null; keepGrid();
}
const roundKind = () => (mode === 'auto' && S.asked >= CALIBRATION ? ROTATION[S.hits.filter(h => !h[0].startsWith('recap:')).length % ROTATION.length] : mode);
/** Még megválaszolható a rácsban: nincs rá válasz, vagy épp a korábbi üresen hagyás miatt jött vissza. */
const isOpen = (id, w = grid?.why?.[id]) => !S.answers.has(id) || (w?.k === 'again' && S.answers.get(id) === NOT);
const keepGrid = () => store.set('grid', grid && { ids: grid.films.map(f => f.id), title: grid.title, phase: grid.phase, kind: grid.kind, quiz: grid.quiz, why: grid.why, p: grid.p, marks });
function restoreGrid() {
  const g = store.get('grid', null);
  if (g?.quiz?.items.some(x => 'still' in x)) { g.quiz.items.forEach(x => delete x.still); store.set('grid', g); } // régi mentés: TMDB-adat ne maradjon tárolva
  if (!g || !g.ids?.length || g.ids.some(i => !model.byId.has(i) || !isOpen(i, g.why?.[i]))) return;
  grid = { films: g.ids.map(i => model.byId.get(i)), title: g.title, phase: g.phase, kind: g.kind, quiz: g.quiz, why: g.why, p: g.p }; marks = g.marks || {};
}
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const faceIcon = v => icon(`<circle cx="12" cy="12" r="9.5"/><path d="M9 9.5v.1M15 9.5v.1M${FACE[v][1].slice(1)}"/>`);
function rater(get, set) {
  const box = el('div', { className: 'rate', role: 'group', 'aria-label': 'Értékelés' });
  for (const v of [1, 2, 3]) {
    const b = el('button', { type: 'button', 'aria-label': FACE[v][0], title: FACE[v][0], 'aria-pressed': get() === v });
    b.innerHTML = faceIcon(v);
    b.onclick = () => { set(get() === v ? 0 : v); [...box.children].forEach((c, i) => c.setAttribute('aria-pressed', get() === i + 1)); };
    box.append(b);
  }
  return box;
}
/** Plakát a csempéhez: rajzolt borító, amelyet a TMDB-plakát vált le. A betöltött képet megtartjuk, hogy újrarajzoláskor ne villanjon. */
const covers = new Map();
function poster(f) {
  const l = look(f), t = el('div', { className: 'tile' }), face = el('div', { className: 'face' }), p = el('button', { className: 'poster', type: 'button' });
  t.style.setProperty('--c', l[1]); t.style.setProperty('--t', l[2]);
  p.innerHTML = `<svg viewBox="0 0 100 60" preserveAspectRatio="xMidYMax slice" fill="currentColor" aria-hidden="true">${l[3]}</svg>`;
  p.append(el('b', {}, title(f)), ...(other(f).length ? [el('i', {}, other(f).join(' · '))] : []), el('u', {}, String(f.year)));
  const show = img => { covers.set(f.id, img); p.prepend(img); t.classList.add('has'); };
  if (covers.has(f.id)) show(covers.get(f.id)); else wantPoster(f, 'w342', show);
  face.append(p); t.append(face, el('span', { className: 'name', 'aria-hidden': 'true' }, title(f)));
  return { t, face, p };
}
const setBack = (f, on) => log({ k: 'flag', b: [[f.id, on ? 1 : 0]] });
/** Szalag a csempe felső szélén: „Visszahoznám”. */
function ribbon(f, after) {
  const b = el('button', { className: 'ribbon', type: 'button', title: 'Visszahoznám', 'aria-label': title(f) + ': visszahoznám' });
  b.innerHTML = icon(RIBBON);
  b.paint = () => b.setAttribute('aria-pressed', S.back.has(f.id));
  b.onclick = () => { setBack(f, !S.back.has(f.id)); b.paint(); after?.(); };
  b.paint();
  return b;
}
/** A gyűjtőrács csempéje. Minden jelölés a plakáton belül van, így a rács sosem mozdul el. */
function tile(f) {
  const { t, face, p } = poster(f), reason = why(f);
  const flag = el('span', { className: 'flag' }, 'Nem tudom'), check = el('span', { className: 'check' });
  check.innerHTML = icon('<path d="m6 12.5 4 4 8-9"/>');
  p.append(flag, check);
  const rate = rater(() => marks[f.id]?.r || 0, r => { marks[f.id].r = r; keepGrid(); });
  const back = ribbon(f, () => { picked = f; strip(); });
  let arm = 0;
  const paint = () => {
    const m = marks[f.id]?.a ?? 0;
    t.dataset.s = m; rate.hidden = m !== SEEN; back.hidden = !m;
    p.setAttribute('aria-label', `${title(f)}, ${f.year}: ${m === SEEN ? 'láttam' : m === DUNNO ? 'nem tudom' : 'nincs jelölve'}`);
  };
  const held = onHold(p, () => card(f, true));
  p.onclick = e => {
    if (held(e)) return;
    const m = marks[f.id]?.a ?? 0;
    if (m === 0) marks[f.id] = { a: SEEN, r: 0 }; else if (m === SEEN) marks[f.id] = { a: DUNNO };
    else { delete marks[f.id]; if (S.back.has(f.id)) { setBack(f, false); back.paint(); } }
    // Gyors dupla koppintásnál a frissen megjelent gombok még átengedik az ujjat a plakátnak.
    face.classList.add('fresh'); clearTimeout(arm); arm = setTimeout(() => face.classList.remove('fresh'), 400);
    keepGrid(); paint(); doneLabel(); picked = f; strip();
  };
  face.append(rate, back);
  t.append(el('span', { className: 'why' + (['series', 'dir', 'cast'].includes(reason?.[2]) ? ' link' : '') }, reason?.[0]));
  paint();
  return t;
}
/** Már megválaszolt film csempéje a Visszahoznám és a Listám fülön: koppintásra a film lapja nyílik. */
function shelfTile(f, { rate = false, after, line = String(f.year) } = {}) {
  const { t, face, p } = poster(f), r = S.ratings.get(f.id);
  p.setAttribute('aria-label', title(f) + ' lapja');
  p.onclick = () => card(f);
  if (rate) face.append(rater(() => S.ratings.get(f.id) || 0, v => log({ k: 'rate', r: [[f.id, v]] })));
  else if (r) { const m = el('span', { className: 'mood', role: 'img', 'aria-label': FACE[r][0], title: FACE[r][0] }); m.innerHTML = faceIcon(r); face.append(m); }
  face.append(ribbon(f, () => after?.(t)));
  t.append(el('span', { className: 'why' }, line));
  return t;
}
/** Hosszú nyomás vagy jobb gomb. Visszaad: a kattintás a hosszú nyomás vége volt-e. */
function onHold(b, act) {
  let timer = 0, x = 0, y = 0, fired = false;
  const cancel = () => clearTimeout(timer);
  const fire = () => { cancel(); if (!fired) { fired = true; act(); } };
  b.addEventListener('pointerdown', e => { cancel(); fired = false; if (e.button) return; x = e.clientX; y = e.clientY; timer = setTimeout(fire, 450); });
  b.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, cancel);
  b.addEventListener('contextmenu', e => { e.preventDefault(); fire(); });
  return e => fired && e.detail > 0; // a billentyűzetes kattintásnál a detail 0
}
/** Alsó sáv: a legutóbb megkoppintott film. Mindig ugyanakkora, hogy az első koppintás se mozdítson semmit. */
function strip() {
  const s = $('strip'), f = grid?.films.includes(picked) ? picked : null;
  if (!f) return s.replaceChildren(el('p', { className: 'howto' }, 'Koppintás: láttam, még egy: nem tudom. Hosszan nyomva: részletek. A szalag: visszahoznám, mert kevés maradt meg belőle.'));
  const people = [f.dir.length ? 'R: ' + names[f.dir[0]] : '', f.cast.slice(0, 3).map(i => names[i]).join(', ')].filter(Boolean).join(' · ');
  const plot = el('p', { className: 'plot' }), back = S.back.has(f.id);
  const fill = () => { plot.textContent = back ? 'Visszahoznám: felkerült a Visszahoznám fülre.' : sentence(texts.get(f.id) || '') || why(f)?.[1] || ''; };
  s.replaceChildren(el('p', { className: 'who' }, el('b', {}, title(f)), ' ' + f.year),
    el('button', { className: 'more', type: 'button', 'aria-label': title(f) + ' lapja', onclick: () => card(f, true) }, 'Több'),
    el('p', { className: 'people' }, people), plot);
  fill();
  if (!paths.has(f.id)) wantPoster(f, 'w92', () => {}, fill);
}
function doneLabel() {
  const n = Object.keys(marks).length;
  $('done').textContent = !grid?.films.length ? 'Nincs több film' : n ? 'Kész, a többit nem láttam' : 'Egyiket sem láttam';
  $('done').disabled = !grid?.films.length;
  $('undo').disabled = !lastGrid();
}
const lastGrid = () => { const gone = new Set(events.filter(e => e.k === 'undo').map(e => e.m)); return [...events].reverse().find(e => e.k === 'grid' && !gone.has(e.id)); };
const seenIds = () => [...S.answers].filter(([id, a]) => a === SEEN && model.byId.has(id)).map(([id]) => id);
$('done').onclick = () => {
  const a = grid.films.filter(f => isOpen(f.id)).map(f => [f.id, marks[f.id]?.a ?? NOT]);
  const r = grid.films.filter(f => marks[f.id]?.r).map(f => [f.id, marks[f.id].r]);
  finish(a, r, guess(grid.films, grid.p));
};
function finish(a, r, tip) {
  const old = grid, before = seenIds().length;
  log({ k: 'grid', m: old.kind || mode, a, ...(r.length ? { r } : {}), ...(tip === null ? {} : { g: tip }) });
  store.set('last', { id: events.at(-1).id, why: old.why, ...(old.phase === 'picture' ? {} : { p: old.p }) });
  newGrid(); render(); scrollTo(0, 0);
  result(tip, old, a, before);
}
$('undo').onclick = () => {
  const e = lastGrid(); if (!e) return;
  const old = Object.fromEntries(e.a.filter(x => x[1] !== NOT).map(([i, v]) => [i, { a: v, r: (e.r || []).find(x => x[0] === i)?.[1] || 0 }]));
  log({ k: 'undo', m: e.id, a: e.a.map(([i]) => [i, -1]) });
  grid = { films: e.a.map(([i]) => model.byId.get(i)).filter(Boolean), title: null, phase: 'undo', kind: e.m === 'picture' ? 'auto' : e.m }; marks = old; picked = null;
  const kept = store.get('last', null); // az okok és az esélyek csak ezen az eszközön vannak meg
  if (kept?.id === e.id) { grid.why = kept.why; grid.p = kept.p; }
  keepGrid();
  render(); scrollTo(0, 0);
};

/** A kör vége: mi került a polcra, és mi lepte meg az appot. A tipp csak apró betűvel. */
function result(tip, g, a, before) {
  const d = $('result'), seen = a.filter(x => x[1] === SEEN).length;
  const fresh = a.filter(x => x[1] === SEEN).map(x => x[0]), full = milestone(before, seenIds().length);
  // Minden ötödik körben összegző; ha épp megtelt egy százas, egy körrel később.
  const due = S.hits.length % EVERY === 0 || store.get('later', false);
  const sum = due && !full ? recap(events, model.byId, S.answers, S.held) : null;
  if (due) store.set('later', !!full);
  const find = sum ? null : discover(fresh, S.answers, model.byId, store.get('find', ''));
  if (find) store.set('find', find.k);
  const odd = sum ? [] : surprises(a, g.p, S.answers, S.ratings, model.byId);
  if (tip === null && !fresh.length && !g.quiz && !sum) return;
  const known = g.quiz?.items.filter(x => x.pick === x.id).length;
  d.replaceChildren(
    el('h2', { id: 'resulttitle' }, full ? `Megvan a ${full}. filmed!` : g.quiz ? `${g.quiz.items.length} képből ${known || 'egy'} filmet ${known ? '' : 'sem '}ismertél fel.` : odd.length ? 'Megleptél' : 'A kör vége'),
    ...(fresh.length ? [el('div', { className: sum ? 'shelf small' : 'shelf', role: 'group', 'aria-label': 'Új filmek a polcodon' }, ...fresh.map((id, i) => {
      const f = model.byId.get(id), b = el('button', { type: 'button', 'aria-label': title(f) + ' lapja', style: `animation-delay:${i * 70}ms`, onclick: () => card(f) }, thumb(f));
      return b;
    })), el('p', { className: 'hint' }, `${fresh.length} új film a polcodon, összesen ${fmt(seenIds().length)}.`)] : []),
    ...(find ? [el('p', { className: 'find' }, ...FIND[find.k](find, model.byId.get(find.id)))] : []),
    ...(full ? [el('button', { className: 'line close', type: 'button', style: 'margin-bottom:14px', onclick: () => wall(full / WALL - 1) }, 'Megnézem a plakátfalat')] : []),
    ...(sum ? [recapBox(sum)] : []),
    ...odd.map(surprise),
    ...(tip === null ? [] : [el('p', { className: 'bettip' }, `Tippem ${tip} volt, ${seen} lett.`)]),
    el('button', { className: 'main', type: 'button', onclick: () => d.close() }, 'Következő kör'));
  d.showModal();
}
// Kör végi felfedezések szövege; a tényeket a finds.js adja.
const FIND = {
  series: d => ['Teljes a sorozat! A katalógusból minden részét láttad: ', el('b', {}, list3(d.parts)), '.'],
  dir: d => [el('b', {}, names[d.n]), `: ez már a ${d.count}. filmed, amelyet ő rendezett.`],
  cast: d => [el('b', {}, names[d.n]), `: ez már a ${d.count}. filmed vele a főbb szerepekben.`],
  oldest: (d, f) => ['Ez lett a legrégebbi filmed: ', el('b', {}, title(f)), ` (${f.year}).`],
  decade: (d, f) => [`Az első filmed ${d.decade < 2000 ? 'az' : 'a'} ${decadeName(d.decade)}ből: `, el('b', {}, bare(title(f))), '.'],
  rare: (d, f) => ['Ez lett a polcod legkevésbé ismert filmje: ', el('b', {}, title(f)), `, ${fmt(f.votes)} értékeléssel az IMDb-n.`],
  genre: d => [`Már ${d.count} filmed van ebből a műfajból: `, el('b', {}, GENRE[genres[d.n]] || genres[d.n]), '.'],
};
/** Egy meglepetés: mit hittem, és miért; a tényeket a finds.js adja. */
function surprise(x) {
  const f = model.byId.get(x.id), why = x.why.map(w => REASON[w.k](w)).join(' ');
  const lead = x.hit ? 'Ó, pedig azt hittem, ezt láttad: ' : x.p <= 0.15 ? 'Hűha, azt hittem, ezt szinte biztosan nem ismered: ' : 'Hűha, azt hittem, ezt nem ismered: ';
  return el('div', { className: 'odd' }, el('p', {}, lead, el('b', {}, bare(title(f))), '.'),
    el('p', { className: 'hint' }, why || (x.hit ? 'Több apró jel szólt mellette.' : 'Kevés jel szólt mellette.'), x.liked ? ` Lehet, hogy tetszene: ${list3([x.liked])} tetszett.` : ''));
}
const REASON = {
  series: w => `A sorozatból láttad: ${list3(w.ids)}.`,
  dir: w => `${names[w.n]} rendezte, tőle ${w.count} filmet láttál.`,
  cast: w => `${names[w.n]} játszik benne, vele ${w.count} filmet láttál.`,
  top: () => 'A katalógus 500 legtöbbet értékelt filmje közé tartozik.',
  few: w => `Kevesen értékelték az IMDb-n (${fmt(w.votes)}).`,
  otherparts: () => 'A sorozat eddig kérdezett részeit nem láttad.',
  decade: w => `${w.n === 1950 ? 'Az' : 'A'} ${decadeName(w.n)}ből ${w.asked} filmet kérdeztem eddig, ebből ${w.seen} volt meg.`,
  genre: w => `Ebben a műfajban (${GENRE[genres[w.n]] || genres[w.n]}) ${w.asked} filmet kérdeztem eddig, ebből ${w.seen} volt meg.`,
};
/** Az utolsó öt kör összegzője; a tényeket a recap.js adja. */
function recapBox(sum) {
  const text = sum.facts.map(x => el('p', {}, ...RECAP[x.k](x, model.byId.get(x.id))));
  const ask = sum.ask === null ? [] : [el('button', { className: 'line close', type: 'button', onclick: () => { newGrid('recap:p' + sum.ask); $('result').close(); render(); scrollTo(0, 0); } }, 'Kérdezz még: ' + names[sum.ask])];
  return el('section', { className: 'recap' }, el('h3', {}, `Az utolsó ${EVERY} kör`), el('p', {}, `${sum.count} film került a polcodra.`), ...text, ...ask);
}
const RECAP = {
  series: d => ['Teljes lett egy sorozat: ', el('b', {}, list3(d.parts)), '.'],
  genre: (d, f) => ['Először került a polcodra ilyen műfaj: ', el('b', {}, GENRE[genres[d.n]] || genres[d.n]), `. A film: ${bare(title(f))}.`],
  person: d => [el('b', {}, names[d.n]), d.role === 'dir' ? `: ${d.count} új filmet rendezett a polcodon.` : d.role === 'cast' ? `: ${d.count} új filmedben szerepel.` : `: ${d.count} új filmedben dolgozott.`, d.open ? ` A katalógusban még ${d.open} filmjéről nem kérdeztelek.` : ''],
  era: d => [`A vegyes és képes körökben ${d.year} előtti: `, el('b', {}, `${d.count} film (${pct(d.share)})`), `. A teljes listádon ez ${pct(d.whole)}.`],
  oldest: (d, f) => ['A legrégebbi közülük: ', el('b', {}, title(f)), ` (${f.year}).`],
  rare: (d, f) => ['A legkevésbé ismert közülük: ', el('b', {}, title(f)), `, ${fmt(f.votes)} értékelés az IMDb-n.`],
};
/** Plakátfal: százas falak a látott filmekből, abban a sorrendben, ahogy felvetted őket. */
function wall(page) {
  const d = $('wall'), ids = seenIds(), last = Math.floor((ids.length - 1) / WALL), from = page * WALL, part = ids.slice(from, from + WALL);
  const step = (to, t) => el('button', { className: 'line', type: 'button', disabled: to < 0 || to > last, onclick: () => wall(to) }, t);
  d.replaceChildren(
    el('div', { className: 'head' }, el('h2', { id: 'walltitle' }, `${from + 1}–${from + WALL}. film`), el('button', { className: 'line', type: 'button', onclick: () => d.close() }, 'Bezárás')),
    el('div', { className: 'bricks' }, ...part.map(id => { const f = model.byId.get(id); return el('button', { type: 'button', 'aria-label': title(f), title: title(f), onclick: () => card(f) }, thumb(f)); }), ...Array.from({ length: WALL - part.length }, () => el('span', { className: 'gap' }))),
    el('p', { className: 'hint' }, part.length === WALL ? 'Ez a fal megtelt.' : `Még ${WALL - part.length} film, és megtelik ez a fal.`),
    ...(last ? [el('div', { className: 'pager' }, step(page - 1, 'Előző fal'), step(page + 1, 'Következő fal'))] : []));
  if (!d.open) d.showModal();
}

/* ---- képes kör: melyik filmből van ez a kép? ---- */
const shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/** Három hasonló korú és műfajú, ismert film a jó válasz mellé. */
function decoys(f) {
  const near = films.slice(0, 3000).filter(o => o !== f && o.genres[0] === f.genres[0] && Math.abs(o.year - f.year) <= 6 && !(f.series && o.series === f.series) && title(o) !== title(f));
  const pool = near.length >= 3 ? near : films.slice(0, 500).filter(o => o !== f && title(o) !== title(f));
  return shuffle(pool.slice(0, 40)).slice(0, 3).map(o => o.id);
}
async function loadQuiz(g) {
  try { await fetchInfo(g.films.filter(f => !stills.has(f.id)).map(f => f.id)); } catch (e) { failed(e); }
  if (grid !== g) return; // közben másik kört választott
  const list = shuffle(g.films.filter(f => stills.get(f.id))).slice(0, QUIZ);
  if (list.length < QUIZ_MIN) { if (mode === 'picture') g.nopics = true; else newGrid('auto'); }
  else { g.films = list; g.quiz = { i: 0, items: list.map(f => ({ id: f.id, opts: shuffle([f.id, ...decoys(f)]), pick: null })) }; keepGrid(); }
  if (tab === 'explore') explore();
}
async function reloadStills(g) {
  try { await fetchInfo(g.quiz.items.map(x => x.id)); } catch (e) { failed(e); header(); }
  if (grid !== g) return;
  if (stills.get(g.quiz.items[g.quiz.i].id)) g.loading = false; else g.nopics = true;
  if (tab === 'explore') explore();
}
function quiz() {
  const box = $('grid'), q = grid.quiz;
  box.className = 'quiz';
  if (grid.nopics) return box.replaceChildren(el('p', { className: 'empty' }, 'Most nem érkezett elég kép a TMDB-ről. Próbáld később, vagy válassz másik kört.'));
  if (!q) { box.replaceChildren(el('p', { className: 'empty', role: 'status' }, 'Képek betöltése…')); if (!grid.loading) { grid.loading = true; loadQuiz(grid); } return; }
  const it = q.items[q.i], f = model.byId.get(it.id), done = it.pick !== null, still = stills.get(it.id);
  if (!still) { // a mentett körben nincs képútvonal, újra le kell kérni
    box.replaceChildren(el('p', { className: 'empty', role: 'status' }, 'Képek betöltése…'));
    if (!grid.loading) { grid.loading = true; reloadStills(grid); }
    return;
  }
  const answer = v => {
    marks[f.id] = { a: v, r: 0 };
    if (q.i + 1 < q.items.length) { q.i++; keepGrid(); explore(); scrollTo(0, 0); }
    else finish(q.items.filter(x => isOpen(x.id)).map(x => [x.id, marks[x.id].a]), [], null);
  };
  const plot = el('p', { className: 'plot' }, sentence(texts.get(f.id) || ''));
  if (done && !texts.has(f.id)) wantPoster(f, 'w92', () => {}, () => { plot.textContent = sentence(texts.get(f.id) || ''); });
  box.replaceChildren(
    el('p', { className: 'hint' }, `${q.i + 1}. kép a ${q.items.length}-ból`.replace(/(4|5)-ból/, '$1-ből')),
    el('img', { className: 'still', src: 'https://image.tmdb.org/t/p/w780' + still, alt: done ? title(f) : 'Képkocka egy filmből' }),
    ...(done ? [
      el('div', { role: 'status' }, el('p', { className: 'verdict' }, it.pick === it.id ? 'Igen! ' : it.pick ? 'Nem ez volt az. ' : '', el('b', {}, title(f)), ` (${f.year})`),
        el('p', { className: 'hint' }, [f.dir.length ? 'R: ' + names[f.dir[0]] : '', f.cast.slice(0, 3).map(i => names[i]).join(', ')].filter(Boolean).join(' · '))),
      el('div', { className: 'choice', role: 'group', 'aria-label': 'Láttad?' }, ...[[SEEN, 'Láttam'], [NOT, 'Nem láttam'], [DUNNO, 'Nem tudom']].map(([v, t]) => el('button', { type: 'button', onclick: () => answer(v) }, t))), plot,
    ] : [
      el('div', { className: 'options' }, ...it.opts.map(id => el('button', { type: 'button', onclick: () => { it.pick = id; keepGrid(); quiz(); } }, title(model.byId.get(id)))),
        el('button', { className: 'skip', type: 'button', onclick: () => { it.pick = 0; keepGrid(); quiz(); } }, 'Nem ismerem fel')),
      ...(mode === 'auto' ? [el('button', { className: 'skip', type: 'button', onclick: () => { newGrid('auto'); render(); } }, 'Inkább rácsot kérek')] : []),
    ]));
}
const recordText = r => `Az utolsó ${r.n} tippelt körben átlagosan ${r.miss.toLocaleString('hu-HU', { maximumFractionDigits: 1 })} filmmel tévedtem.`;
$('result').addEventListener('click', e => { if (e.target === $('result')) $('result').close(); });

function notice() {
  const n = $('notice'); n.replaceChildren(); n.hidden = true;
  const say = (text, label, act) => { n.hidden = false; n.append(el('p', {}, text), el('button', { className: 'line', type: 'button', onclick: act }, label)); };
  if (!S.answers.size) return say('Kezdésnek írj fel fejből kb. 50 filmet. Ezekből már az elején jobban tippel.', 'Filmek felírása', () => go('search'));
  if (mode !== 'auto' || grid.phase === 'picture') return;
  const recent = S.hits.filter(h => h[0] === 'auto').slice(-5);
  if (S.asked >= CALIBRATION && recent.length === 5 && recent.every(h => h[1] <= 1)) say('Fogynak a találatok. Innen célzottan érdemes keresni.', 'Folytatások', () => setMode('series'));
}
function setMode(m) { mode = m; store.set('mode', m); grid = null; render(); }
const themeTitle = kind => { const g = /^theme:g(\d+):(\d+)$/.exec(kind || ''); return g ? `Téma: ${decadeName(+g[2])}, ${GENRE[genres[g[1]]] || genres[g[1]]}` : ''; };
function explore() {
  $('modes').replaceChildren(...MODES.map(([m, t]) => el('button', { type: 'button', 'aria-pressed': m === mode, onclick: () => setMode(m) }, t)));
  $('yearbox').hidden = mode !== 'year'; $('year').value = year;
  if (!grid) newGrid();
  notice();
  const pic = grid.phase === 'picture', tip = pic ? null : guess(grid.films, grid.p);
  $('action').hidden = pic; document.body.classList.toggle('docked', !pic); $('grid').className = '';
  $('bet').hidden = tip === null;
  if (tip !== null) $('bet').textContent = `Tippem: ${tip} látott film.`;
  const calib = grid.phase === 'calibration';
  $('gridtitle').textContent = pic ? 'Melyik film ez?' : themeTitle(grid.kind) || (grid.kind === 'series' ? 'Befejezetlen sorozatok' : '') || (grid.title !== null && grid.title !== undefined ? names[grid.title] + ' filmjei' : calib ? `Ismerkedés, ${Math.floor(S.asked / GRID) + 1}. rács a 8-ból` : 'Melyiket láttad?');
  if (pic) { picked = null; strip(); doneLabel(); return quiz(); }
  const none = { series: 'Még nincs olyan filmed, amelynek volna nem kérdezett folytatása.', people: 'Ehhez legalább három látott film kell ugyanattól az alkotótól.' };
  $('grid').replaceChildren(...(grid.films.length ? grid.films.map(tile) : [el('p', { className: 'empty', style: 'grid-column:1/-1' }, none[mode] || 'Itt már minden filmet megkérdeztem.')]));
  doneLabel(); strip();
}

/* ---- egy film ---- */
function setAnswer(f, a, extra = {}) { log({ k: 'set', a: [[f.id, a]], ...extra }); if (grid?.films.includes(f)) { grid.films = grid.films.filter(x => x !== f); delete marks[f.id]; keepGrid(); if (!grid.films.length) grid = null; } }
function card(f, inGrid) {
  const c = $('card'), l = look(f);
  c.style.setProperty('--c', l[1]); c.style.setProperty('--t', l[2]);
  const dl = el('dl'), add = (k, v) => v && dl.append(el('dt', {}, k), el('dd', {}, v));
  if (f.hu) add('Angol cím', f.en || (f.hun ? '' : f.hu));
  add('Eredeti cím', f.orig || (f.hun ? '' : f.en || f.hu));
  add('Rendező', f.dir.map(i => names[i]).join(', ')); add('Szereplők', f.cast.map(i => names[i]).join(', '));
  add('Műfaj', f.genres.map(g => GENRE[genres[g]] || genres[g]).join(', ')); add('IMDb', `${f.rating.toLocaleString('hu-HU')} (${fmt(f.votes)} szavazat)`);
  const reason = why(f), plot = el('p', { className: 'plot' });
  const live = inGrid && isOpen(f.id), now = () => live ? marks[f.id]?.a : S.answers.get(f.id);
  const rateBox = el('div'), own = el('div', { className: 'own' });
  const choice = el('div', { className: 'choice', role: 'group', 'aria-label': 'Láttad?' });
  const paint = () => {
    choice.replaceChildren(...[[SEEN, 'Láttam'], [NOT, 'Nem láttam'], [DUNNO, 'Nem tudom']].map(([v, t]) => el('button', { type: 'button', 'aria-pressed': now() === v, onclick: () => {
      if (live) { if (v === NOT) delete marks[f.id]; else marks[f.id] = { a: v, r: 0 }; keepGrid(); }
      else setAnswer(f, now() === v ? -1 : v);
      paint();
    } }, t)));
    rateBox.replaceChildren(...(now() === SEEN ? [rater(() => (live ? marks[f.id].r : S.ratings.get(f.id)) || 0, r => { if (live) { marks[f.id].r = r; keepGrid(); } else log({ k: 'rate', r: [[f.id, r]] }); })] : []));
    // Jegyzet és jelölés ahhoz a filmhez kell, amelyet láttál vagy láthattál; a már meglévő mindig látszik.
    own.hidden = now() !== SEEN && now() !== DUNNO && !S.notes.has(f.id) && !S.rewatch.has(f.id) && !S.back.has(f.id);
  };
  const flag = (key, set, name, hint) => {
    const b = el('button', { type: 'button', 'aria-pressed': S[set].has(f.id) }, el('b', {}, name), el('small', {}, hint));
    b.onclick = () => { log({ k: 'flag', [key]: [[f.id, S[set].has(f.id) ? 0 : 1]] }); b.setAttribute('aria-pressed', S[set].has(f.id)); };
    return b;
  };
  const note = el('textarea', { id: 'note', rows: 3, maxLength: NOTE_MAX, placeholder: 'Egy jelenet, egy hangulat, egy gondolat…', value: S.notes.get(f.id) || '' });
  saveNote = () => { const text = note.value.trim(); if (text !== (S.notes.get(f.id) || '')) log({ k: 'note', n: [[f.id, text]] }); };
  note.onchange = saveNote;
  own.append(el('div', { className: 'flags' }, flag('w', 'rewatch', 'Újranézném', 'szívesen megnézném megint'), flag('b', 'back', 'Visszahoznám', 'kevés maradt meg belőle')),
    el('label', { htmlFor: 'note' }, 'Ami megmaradt bennem'), note);
  paint();
  const art = el('span', { className: 'art' }), hero = el('div', { className: 'hero' });
  hero.innerHTML = `<svg viewBox="0 0 100 60" preserveAspectRatio="xMidYMax slice" fill="currentColor" aria-hidden="true">${l[3]}</svg>`;
  wantPoster(f, 'w342', img => art.append(img), () => {
    plot.textContent = texts.get(f.id) || '';
    if (stills.get(f.id)) { const img = el('img', { alt: '', onload: () => hero.append(img) }); img.src = 'https://image.tmdb.org/t/p/w780' + stills.get(f.id); }
  });
  const q = encodeURIComponent(`${f.en || f.hu} ${f.year} trailer`);
  c.replaceChildren(
    hero, el('div', { className: 'top' }, art, el('div', {}, el('h2', { id: 'cardtitle' }, title(f)), el('p', {}, [f.year, f.min && f.min + ' perc'].filter(Boolean).join(', ')))),
    el('div', { className: 'body' }, ...(reason ? [el('p', { className: 'because' }, reason[1])] : []), choice, rateBox, own, plot, dl,
      el('div', { className: 'links' }, el('a', { href: 'https://www.youtube.com/results?search_query=' + q, target: '_blank', rel: 'noopener' }, 'Előzetes a YouTube-on'),
        el('a', { href: `https://www.imdb.com/title/tt${String(f.id).padStart(7, '0')}/`, target: '_blank', rel: 'noopener' }, 'Képek és leírás az IMDb-n')),
      el('button', { className: 'line close', type: 'button', onclick: () => c.close() }, 'Bezárás')));
  c.showModal();
}
let saveNote = () => {};
$('card').addEventListener('close', () => { saveNote(); saveNote = () => {}; render(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNote(); });
$('card').addEventListener('click', e => { if (e.target === $('card')) $('card').close(); });

/* ---- keresés ---- */
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function hits(q) {
  const out = [];
  for (const f of films) {
    f.key ??= [f.hu, f.en, f.orig].filter(Boolean).map(plain);
    let s = 0;
    for (const k of f.key) s = Math.max(s, k === q ? 3 : k.startsWith(q) ? 2 : (' ' + k).includes(' ' + q) ? 1 : 0);
    if (s) out.push([s, f]);
  }
  return out.sort((a, b) => b[0] - a[0] || b[1].votes - a[1].votes).slice(0, 30).map(x => x[1]);
}
function row(f, right) {
  const t = el('button', { className: 't', type: 'button', onclick: () => card(f) }, el('b', {}, title(f)), el('small', {}, [f.year, ...other(f)].join(' · ')));
  return el('div', { className: 'row' }, thumb(f), t, right);
}
function search() {
  const typed = S.typed.size, q = plain($('q').value);
  $('searchhint').textContent = typed < 50 && S.asked < CALIBRATION ? `Írj fel fejből kb. 50 filmet, amit láttál. Eddig: ${typed}. Minden másodikat elteszem, hogy később mérni tudjam, magamtól rátalálok-e.` : 'Ha eszedbe jut egy film, itt felveheted.';
  const list = q.length > 1 ? hits(q) : [];
  $('results').replaceChildren(...list.map(f => {
    const on = S.answers.get(f.id) === SEEN, b = el('button', { className: 'line add', type: 'button', 'aria-pressed': on }, 'Láttam');
    b.onclick = () => {
      if (S.answers.get(f.id) === SEEN) setAnswer(f, -1);
      else {
        const early = S.typed.size < 50 && S.asked < CALIBRATION && !S.answers.has(f.id);
        setAnswer(f, SEEN, { k: early || !S.answers.has(f.id) ? 'type' : 'set', ...(early && S.typed.size % 2 ? { h: [f.id] } : {}) });
      }
      b.setAttribute('aria-pressed', S.answers.get(f.id) === SEEN); header(); $('q').select();
      $('searchhint').textContent = $('searchhint').textContent.replace(/Eddig: \d+/, 'Eddig: ' + S.typed.size);
    };
    return row(f, b);
  }), ...(q.length > 1 && !list.length ? [el('p', { className: 'empty' }, 'Nincs ilyen film a katalógusban. Próbáld az angol vagy az eredeti címmel.')] : []));
}
$('q').oninput = search;

/* ---- visszahoznám ---- */
function back() {
  const known = ids => ids.filter(id => model.byId.has(id)).map(id => model.byId.get(id));
  const kept = known([...S.back].reverse()), maybe = known([...S.answers].filter(([id, a]) => a === SEEN && S.ratings.get(id) === 2 && !S.back.has(id)).map(x => x[0]).reverse()).slice(0, 12);
  const count = () => { const n = known([...S.back]).length; $('backcount').textContent = n ? `${fmt(n)} film vár itt. Kevés maradt meg belőlük, de szeretnél többet.` : 'Ide kerülnek a filmek, amelyekből kevés maradt meg, de szeretnél többet.'; };
  // Levételkor a csempe a helyén marad halványan, így egy mellényúlás azonnal visszavonható.
  const kin = f => shelfTile(f, { line: S.notes.get(f.id) || String(f.year), after: t => { t.classList.toggle('off', !S.back.has(f.id)); count(); } });
  count();
  $('kept').replaceChildren(...(kept.length ? kept.map(kin) : [el('div', { className: 'blank' }, tabIcon(RIBBON), el('p', {}, 'Még üres. Gyűjtés közben, ha egy filmet láttál, megjelenik a sarkában egy szalag. Nyomd meg, és a film ide kerül.'))]));
  $('maybebox').hidden = !maybe.length;
  $('maybe').replaceChildren(...maybe.map(f => shelfTile(f, { after: count })));
}

/* ---- lista ---- */
const FLAGGED = { rewatch: () => S.rewatch, notes: () => S.notes };
const pickList = () => (FLAGGED[filter] ? [...FLAGGED[filter]().keys()].map(id => [id]) : [...S.answers]).filter(([id, a]) => model.byId.has(id) && (FLAGGED[filter] || (filter === 'dunno' ? a === DUNNO : a === SEEN && (filter !== 'unrated' || !S.ratings.has(id)) && (filter !== 'liked' || S.ratings.get(id) === 3)))).map(([id]) => model.byId.get(id)).sort((a, b) => title(a).localeCompare(title(b), 'hu'));
function list() {
  $('filters').replaceChildren(...FILTERS.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': k === filter, onclick: () => { filter = k; shown = 60; list(); } }, t)));
  const all = pickList();
  $('mine').replaceChildren(...all.slice(0, shown).map(f => shelfTile(f, { rate: filter === 'unrated', line: filter === 'notes' ? S.notes.get(f.id) : undefined })),
    ...(all.length > shown ? [el('button', { className: 'line close', type: 'button', onclick: () => { shown += 100; list(); } }, `Még ${fmt(all.length - shown)} film`)] : []),
    ...(all.length ? [] : [el('p', { className: 'empty' }, 'Itt még nincs film.')]));
  $('export').hidden = !S.answers.size; $('towall').hidden = !seenIds().length;
}
$('towall').onclick = () => wall(Math.floor((seenIds().length - 1) / WALL));
$('export').onclick = () => {
  const cell = v => `"${String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`, word = { 1: 'láttam', 0: 'nem láttam', 2: 'nem tudom' };
  const lines = [['imdb', 'magyar_cim', 'angol_cim', 'eredeti_cim', 'ev', 'valasz', 'ertekeles', 'ujraneznem', 'visszahoznam', 'jegyzet'], ...[...new Set([...S.answers.keys(), ...S.rewatch, ...S.back, ...S.notes.keys()])].filter(id => model.byId.has(id)).map(id => [id, S.answers.get(id)]).map(([id, a]) => { const f = model.byId.get(id); return ['tt' + String(id).padStart(7, '0'), f.hu, f.en || f.hu, f.orig || f.en || f.hu, f.year, word[a], FACE[S.ratings.get(id)]?.[0] || '', S.rewatch.has(id) ? 'igen' : '', S.back.has(id) ? 'igen' : '', S.notes.get(id)]; })];
  save('filmtar.csv', 'text/csv', '\ufeff' + lines.map(l => l.map(cell).join(',')).join('\r\n'));
};
function save(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ---- színvilág: eszközönként választható ---- */
function palette(k) {
  document.documentElement.dataset.palette = k;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
const paletteNow = () => { const k = store.get('palette', ''); return PALETTES.some(p => p[0] === k) ? k : PALETTES[0][0]; };
function palettes() {
  return el('section', {}, el('h3', {}, 'Színvilág'), el('div', { className: 'palettes', role: 'group', 'aria-label': 'Színvilág' }, ...PALETTES.map(([k, t]) => {
    const b = el('button', { type: 'button', 'aria-pressed': k === paletteNow(), onclick: () => { store.set('palette', k); palette(k); [...b.parentNode.children].forEach(x => x.setAttribute('aria-pressed', x === b)); } },
      el('span', { className: 'swatch', 'data-palette': k }, el('i'), el('i'), el('i')), t);
    return b;
  })));
}

/* ---- biztonsági mentés: a szerver teljes naplója, és ami csak ezen az eszközön van meg ---- */
function backup() {
  const said = el('p', { className: 'hint', role: 'status' }, 'Minden válaszod, értékelésed és jegyzeted egy fájlban, időrendben.');
  const b = el('button', { className: 'line', type: 'button' }, 'Teljes napló letöltése');
  b.onclick = async () => {
    b.disabled = true;
    let whole = true;
    try { if (journal.merge((await api('events?after=0')).events)) refresh(); } catch (e) { whole = false; failed(e); }
    save(`filmtar-naplo-${new Date().toLocaleDateString('sv-SE')}.json`, 'application/json', journal.dump());
    said.textContent = whole ? `A letöltött naplóban ${fmt(events.length)} esemény van.` : `A szervert nem értem el, ezért csak az ezen az eszközön meglévő ${fmt(events.length)} esemény került a fájlba.`;
    b.disabled = false; header();
  };
  return el('section', {}, el('h3', {}, 'Biztonsági mentés'), said, b);
}

/* ---- állás ---- */
const POSTER_ERROR = { nokey: 'A plakátokhoz még hiányzik a TMDB-kulcs (TMDB_TOKEN a Cloudflare-ben).', key: 'A TMDB nem fogadta el a kulcsot. Ellenőrizd a TMDB_TOKEN értékét a Cloudflare-ben.', tmdb: 'A TMDB most nem válaszol, ezért néhány plakát hiányozhat.' };
function stats() {
  refit();
  const seen = [...S.answers].filter(x => x[1] === SEEN && model.byId.has(x[0])).map(x => model.byId.get(x[0])), box = $('figures');
  const fig = (n, t) => el('div', {}, el('span', { className: 'big' }, n), t);
  const figs = el('div', { className: 'figs' }, fig(fmt(seen.length), 'látott film'), fig(fmt(S.answers.size), 'megválaszolt film'));
  const notes = [];
  if (S.asked >= CALIBRATION) {
    const left = model.remaining(S.answers);
    figs.append(fig('kb. ' + fmt(left), 'látott film lehet még hátra a katalógusban'));
    notes.push('A hátralévő filmek száma a modell becslése, a valóság jócskán eltérhet tőle.');
  } else notes.push(`A becsléshez előbb az ismerkedő rácsok kellenek: ${Math.floor(S.asked / GRID)} kész a 8-ból.`);
  if (S.held.size >= 10) {
    const k = [...S.held].filter(i => S.found.has(i)).length, [a, b] = band(k, S.held.size);
    notes.push(`Ellenőrző lista: az eltett ${S.held.size} filmből ${k} filmhez jutottam el magamtól. Ez alapján a lefedettség ${Math.round(a * 100)}–${Math.round(b * 100)}% között lehet.`);
  }
  const rec = record(S.hits);
  if (rec.n) notes.push('Tippjeim: ' + recordText(rec));
  const bars = (head, pairs) => { const top = Math.max(1, ...pairs.map(p => p[1])); return pairs.length ? el('section', {}, el('h3', {}, head), ...pairs.map(([t, n]) => el('div', { className: 'bar' }, el('span', {}, t), el('i', { style: `width:${n / top * 100}%` }), el('span', {}, fmt(n))))) : null; };
  const tally = (get, min = 1) => { const m = new Map(); seen.forEach(f => get(f).forEach(k => m.set(k, (m.get(k) || 0) + 1))); return [...m].filter(x => x[1] >= min).sort((a, b) => b[1] - a[1]); };
  box.replaceChildren(figs, palettes(), ...notes.map(t => el('p', {}, t)), ...[
    bars('Évtizedek', tally(f => [Math.floor(f.year / 10) * 10]).sort((a, b) => a[0] - b[0]).map(([d, n]) => [decadeName(d), n])),
    bars('Műfajok', tally(f => f.genres).slice(0, 10).map(([g, n]) => [GENRE[genres[g]] || genres[g], n])),
    bars('Rendezők, legalább 3 látott filmmel', tally(f => f.dir, 3).slice(0, 10).map(([i, n]) => [names[i], n])),
    bars('Színészek, legalább 3 látott filmmel', tally(f => f.cast, 3).slice(0, 10).map(([i, n]) => [names[i], n]))].filter(Boolean),
  backup(),
  ...(POSTER_ERROR[posterError] ? [el('p', { role: 'alert' }, POSTER_ERROR[posterError])] : []),
  el('p', { className: 'hint' }, 'Information courtesy of IMDb (https://www.imdb.com). Used with permission.'),
  el('p', { className: 'hint' }, 'Plakátok és leírások: ', el('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener' }, 'TMDB'), '. This product uses the TMDB API but is not endorsed or certified by TMDB.'));
}

/* ---- váz ---- */
function header() {
  if (!S) return;
  const n = [...S.answers.values()].filter(a => a === SEEN).length;
  const text = `${fmt(n)} látott film`;
  if (saveState === 'login') $('count').replaceChildren(text + ', ', el('a', { href: '/' }, 'lépj be újra a mentéshez'));
  else $('count').textContent = text + (saveState === 'synced' || !store.get('pending', []).length ? '' : ', mentés folyamatban');
}
function go(t) { tab = t; store.set('tab', t); render(); scrollTo(0, 0); if (t === 'search') $('q').focus(); }
const tabIcon = d => { const i = el('i'); i.innerHTML = icon(d); return i; };
function render() {
  for (const [t] of TABS) $(t).hidden = t !== tab;
  $('action').hidden = tab !== 'explore'; document.body.classList.remove('docked'); // a rácsnál az explore() teszi vissza
  $('tabs').replaceChildren(...TABS.map(([t, n, d]) => el('button', { type: 'button', ...(t === tab ? { 'aria-current': 'page' } : {}), onclick: () => go(t) }, tabIcon(d), el('span', {}, n))));
  header(); ({ explore, search, back, list, stats })[tab]();
}
palette(paletteNow());
$('year').append(...Array.from({ length: 97 }, (_, i) => el('option', { value: 2026 - i }, String(2026 - i))));
$('year').onchange = e => { year = +e.target.value; store.set('year', year); grid = null; render(); };

async function load(name, note) {
  const r = await fetch('data/' + name);
  if (!r.ok) throw new Error(name + ' ' + r.status);
  if (!note || !r.body) return r.json();
  const parts = [], rd = r.body.getReader(); let n = 0;
  for (let c; !(c = await rd.read()).done;) { parts.push(c.value); n += c.value.length; note(n); }
  return JSON.parse(await new Blob(parts).text());
}
try {
  const [rows, nm, g] = await Promise.all([load('films.json', n => { $('count').textContent = `Katalógus: ${(n / 1e6).toFixed(1).replace('.', ',')} MB`; }), load('names.json'), load('genres.json')]);
  films = parseFilms(rows); names = nm; genres = g;
  model = createModel(films, genres.length); model.setKids(['Animation', 'Family'].map(x => genres.indexOf(x)));
  S = replay(events); tab = TABS.some(t => t[0] === store.get('tab')) ? store.get('tab') : 'explore';
  restoreGrid(); render();
  pull();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
} catch (e) {
  console.error(e);
  $('count').textContent = 'A katalógus nem töltődött be. Frissítsd az oldalt.';
}
