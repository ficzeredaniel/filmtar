// Tippelő modell: mekkora eséllyel láttad az adott filmet, és mit érdemes kérdezni.
// Logisztikus regresszió, kiinduló súlyokkal; a válaszok ezeket igazítják.

export const SEEN = 1, NOT = 0, DUNNO = 2;
export const GRID = 12, CALIBRATION = 96;

const PERIODS = [1970, 1980, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2024];
// Kiinduló korszaksúlyok 1996-os születési évhez. A válaszok felülírják.
const PERIOD_PRIOR = [-1.6, -1.1, -0.5, -0.1, 0.2, 0.4, 0.5, 0.4, 0.3, 0.1, -0.2];
const period = y => { let i = 0; while (i < PERIODS.length && y >= PERIODS[i]) i++; return i; };
const sigmoid = z => 1 / (1 + Math.exp(-z));

export function parseFilms(rows) {
  return rows.map(r => ({ id: r[0], hu: r[1], en: r[2], orig: r[3], year: r[4], min: r[5], genres: r[6],
    votes: r[7], rating: r[8], dir: r[9], cast: r[10], series: r[11], hun: r[12] }));
}

export function createModel(films, genreCount, random = Math.random) {
  const byId = new Map(films.map(f => [f.id, f]));
  const logs = films.map(f => Math.log10(f.votes));
  const mean = logs.reduce((a, b) => a + b, 0) / logs.length;
  const sd = Math.sqrt(logs.reduce((a, b) => a + (b - mean) ** 2, 0) / logs.length);
  films.forEach((f, i) => { f.pop = (logs[i] - mean) / sd; f.per = period(f.year); });

  const HEAD = 7, G0 = HEAD, P0 = HEAD + genreCount, SIZE = P0 + PERIODS.length + 1;
  const prior = new Float64Array(SIZE);
  prior.set([-1.9, 1.3, 1.6, 0.9, 0.8, 0.6, -0.8]); // alap, ismertség, sorozat, rendező, szereplő, magyar, idegen nyelvű
  PERIOD_PRIOR.forEach((v, i) => { prior[P0 + i] = v; });
  let w = prior.slice();

  // Hány látott és nem látott film tartozik egy sorozathoz vagy emberhez.
  let tally = new Map();
  const keys = f => [...(f.series ? ['s' + f.series] : []), ...f.dir.map(d => 'd' + d), ...f.cast.map(c => 'c' + c)];
  const link = (key, own) => {
    const t = tally.get(key);
    if (!t) return 0;
    const s = t[0] - (own === SEEN ? 1 : 0), n = t[1] - (own === NOT ? 1 : 0);
    return (s - 0.5 * n) / (s + n + 1.5);
  };

  function features(f, own) {
    const x = [[0, 1], [1, f.pop]];
    if (f.series) x.push([2, link('s' + f.series, own)]);
    if (f.dir.length) x.push([3, Math.max(...f.dir.map(d => link('d' + d, own)))]);
    if (f.cast.length) x.push([4, Math.max(-1, Math.min(2, f.cast.reduce((a, c) => a + link('c' + c, own), 0)))]);
    if (f.hun) x.push([5, 1]); else if (f.orig) x.push([6, 1]);
    for (const g of f.genres) x.push([G0 + g, 1]);
    x.push([P0 + f.per, 1]);
    return x;
  }
  const dot = x => { let z = 0; for (const [i, v] of x) z += w[i] * v; return z; };

  /** answers: Map(id -> válasz); held: ellenőrzésre eltett filmek; typed: keresőből felvett filmek. */
  function fit(answers, held = new Set(), typed = new Set()) {
    tally = new Map();
    const data = [];
    for (const [id, a] of answers) {
      const f = byId.get(id);
      if (!f || held.has(id) || a === DUNNO) continue;
      for (const k of keys(f)) {
        const t = tally.get(k) || [0, 0];
        t[a === SEEN ? 0 : 1]++;
        tally.set(k, t);
      }
      data.push([f, a, typed.has(id) ? 0.3 : 1]); // a fejből írt lista csak „láttam”-ot tartalmaz, ezért kisebb súlyú
    }
    w = prior.slice();
    if (!data.length) return;
    const rows = data.map(([f, a, k]) => [features(f, a), a, k]);
    const cache = new Float64Array(SIZE), n = rows.length, l2 = 2.5 / n;
    for (let e = 0; e < 25; e++) {
      for (let j = 0; j < n; j++) {
        const [x, y, k] = rows[(j * 7919 + e) % n];
        const err = (sigmoid(dot(x)) - y) * k;
        for (const [i, v] of x) {
          const g = err * v + l2 * (w[i] - prior[i]);
          cache[i] += g * g;
          w[i] -= 0.25 * g / Math.sqrt(cache[i] + 1e-6 + 1);
        }
      }
    }
  }

  const chance = f => sigmoid(dot(features(f)));

  function calibrationOrder() {
    const quota = [3, 4, 9, 8, 9, 12, 13, 13, 10, 7, 8]; // korszakonként, összesen 96
    const used = new Set(), lists = quota.map((q, p) => {
      const pool = films.filter(f => f.per === p && !f.hun).slice(0, 150), count = {}, out = [];
      while (out.length < q && pool.length) {
        let best = 0, top = -Infinity;
        pool.forEach((f, i) => {
          const s = f.pop - 0.35 * f.genres.reduce((a, g) => a + (count[g] || 0), 0) - (f.series && used.has(f.series) ? 9 : 0);
          if (s > top) { top = s; best = i; }
        });
        const [f] = pool.splice(best, 1);
        f.genres.forEach(g => { count[g] = (count[g] || 0) + 1; });
        if (f.series) used.add(f.series);
        out.push(f);
      }
      return out;
    });
    const hun = films.filter(f => f.hun && f.year >= 1965).slice(0, 8);
    // Minden rácsba jusson minden korszakból, és egy magyar film is.
    const flat = lists.flat(), rounds = Array.from({ length: 8 }, (_, r) => flat.filter((_, i) => i % 8 === r));
    rounds.forEach((r, i) => { if (hun[i]) r[r.length - 1] = hun[i]; });
    return rounds.flat();
  }
  const calib = calibrationOrder();

  /** A következő rács. Visszaad: {films, found, title, phase}. found: az eltett filmek közül kitaláltak. */
  function next({ answers, held = new Set(), found = new Set(), asked = 0, mode = 'auto', year = 2005 }) {
    const hit = [];
    const open = f => !answers.has(f.id);
    // Az eltett filmet nem kérdezzük meg újra, csak feljegyezzük, hogy a modell eljutott hozzá.
    const take = (list, n, ok = () => true) => {
      const out = [];
      for (const f of list) {
        if (out.length >= n) break;
        if (held.has(f.id)) { if (!found.has(f.id) && !hit.includes(f.id)) hit.push(f.id); continue; }
        if (open(f) && ok(f)) out.push(f);
      }
      return out;
    };
    const candidates = test => films.filter(f => (open(f) || (held.has(f.id) && !found.has(f.id))) && test(f))
      .map(f => [chance(f), f]).sort((a, b) => b[0] - a[0]);
    const result = (list, title, phase) => ({ films: list, found: hit, title, phase });

    if (mode === 'auto' && asked < CALIBRATION) {
      const list = take(calib, GRID);
      if (list.length === GRID) return result(list, null, 'calibration');
    }
    if (mode === 'series') {
      const s = new Set(films.filter(f => f.series && answers.get(f.id) === SEEN).map(f => f.series));
      return result(take(candidates(f => s.has(f.series)).map(c => c[1]), GRID), null, mode);
    }
    if (mode === 'people') {
      const seen = new Map(), rest = new Map();
      for (const f of films) {
        const a = answers.get(f.id);
        if (a !== undefined && a !== SEEN) continue;
        const p = a === SEEN ? 0 : chance(f);
        for (const n of new Set([...f.dir, ...f.cast])) {
          if (a === SEEN) seen.set(n, (seen.get(n) || 0) + 1);
          else rest.set(n, (rest.get(n) || 0) + p);
        }
      }
      let best = null, top = 0;
      for (const [n, k] of seen) if (k >= 3 && (rest.get(n) || 0) > top) { top = rest.get(n); best = n; }
      if (best === null) return result([], null, mode);
      return result(take(candidates(f => f.dir.includes(best) || f.cast.includes(best)).map(c => c[1]), GRID), best, mode);
    }
    const tests = { year: f => f.year === year, hun: f => f.hun };
    if (tests[mode]) return result(take(candidates(tests[mode]).map(c => c[1]), GRID), null, mode);
    if (mode === 'kids') {
      const g = kidsGenres;
      return result(take(candidates(f => f.year >= 1970 && f.year <= 2012 && f.genres.some(x => g.has(x))).map(c => c[1]), GRID), null, mode);
    }

    const ranked = candidates(() => true), perSeries = {}, perDir = {};
    const list = take(ranked.map(c => c[1]), 8, f => {
      const d = f.dir[0];
      if ((f.series && perSeries[f.series] >= 2) || perDir[d] >= 2) return false;
      perSeries[f.series] = (perSeries[f.series] || 0) + 1;
      perDir[d] = (perDir[d] || 0) + 1;
      return true;
    });
    const chosen = new Set(list), free = ranked.filter(c => !held.has(c[1].id) && !chosen.has(c[1]));
    const unsure = free.map(([p, f]) => [Math.abs(p - 0.5) + random() * 0.25, f]).sort((a, b) => a[0] - b[0]).slice(0, 200);
    const genres = new Set();
    for (const [, f] of unsure) {
      if (list.length >= 11) break;
      if (f.genres.length && genres.has(f.genres[0])) continue;
      genres.add(f.genres[0]); list.push(f); chosen.add(f);
    }
    const tail = free.filter(c => !chosen.has(c[1]));
    while (list.length < GRID && tail.length) list.push(tail.splice(Math.floor(random() * tail.length), 1)[0][1]);
    return result(list, null, 'explore');
  }

  let kidsGenres = new Set();
  /** Várhatóan hány látott film maradt a katalógusban. */
  const remaining = answers => films.reduce((s, f) => (answers.has(f.id) ? s : s + chance(f)), 0);
  return { byId, fit, chance, next, remaining, setKids: g => { kidsGenres = new Set(g); } };
}

/** Wilson-féle 95%-os sáv: k találat n próbából. */
export function band(k, n) {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), s = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - s) / d, (c + s) / d];
}

/** Események visszajátszása: a sorrendet az időbélyeg adja, így bármelyik eszköz naplója összefésülhető. */
export function replay(events) {
  const s = { answers: new Map(), ratings: new Map(), held: new Set(), found: new Set(), typed: new Set(), asked: 0, hits: [] };
  for (const e of [...events].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))) {
    for (const [id, a] of e.a || []) {
      if (a === -1) { s.answers.delete(id); s.ratings.delete(id); s.held.delete(id); s.typed.delete(id); s.found.delete(id); }
      else { s.answers.set(id, a); if (a !== SEEN) { s.ratings.delete(id); s.held.delete(id); s.typed.delete(id); } }
    }
    for (const [id, r] of e.r || []) r ? s.ratings.set(id, r) : s.ratings.delete(id);
    if (e.k === 'type') e.a.forEach(([id]) => s.typed.add(id));
    (e.h || []).forEach(id => s.held.add(id));
    (e.f || []).forEach(id => s.found.add(id));
    if (e.k === 'grid') { s.asked += e.a.length; s.hits.push([e.m, e.a.filter(x => x[1] === SEEN).length, e.a.length]); }
    if (e.k === 'undo') { s.asked = Math.max(0, s.asked - e.a.length); s.hits.pop(); }
  }
  return s;
}
