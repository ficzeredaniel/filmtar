// Tippelő modell: mekkora eséllyel láttad az adott filmet, és mit érdemes kérdezni.
// Logisztikus regresszió, kiinduló súlyokkal; a válaszok ezeket igazítják.

export const SEEN = 1, NOT = 0, DUNNO = 2;
export const GRID = 12, CALIBRATION = 96;
const AGAIN_AFTER = 5, AGAIN_CHANCE = 0.55, AGAIN_MAX = 2; // üresen hagyott film: ennyi kör után, ekkora esélynél, körönként legfeljebb ennyi
const PICTURES = 14; // képes körhöz ennyi jelölt, mert nem mindegyikhez van kép

const PERIODS = [1970, 1980, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2024];
// Kiinduló korszaksúlyok 1996-os születési évhez. A válaszok felülírják.
const PERIOD_PRIOR = [-1.6, -1.1, -0.5, -0.1, 0.2, 0.4, 0.5, 0.4, 0.3, 0.1, -0.2];
const period = y => { let i = 0; while (i < PERIODS.length && y >= PERIODS[i]) i++; return i; };
const sigmoid = z => 1 / (1 + Math.exp(-z));

export function parseFilms(rows) { // több szerepnél az IMDb ugyanazt a színészt többször is felsorolja
  return rows.map(r => ({ id: r[0], hu: r[1], en: r[2], orig: r[3], year: r[4], min: r[5], genres: r[6],
    votes: r[7], rating: r[8], dir: [...new Set(r[9])], cast: [...new Set(r[10])], series: r[11], hun: r[12] }));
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

  const chance = (f, own) => sigmoid(dot(features(f, own)));

  const rank = new Map(films.map((f, i) => [f.id, i])); // a katalógus szavazatszám szerint csökkenő
  const examples = (f, answers, held, same) => films.filter(o => o !== f && answers.get(o.id) === SEEN && !held.has(o.id) && same(o)).slice(0, 3).map(o => o.id);

  /** A film kapcsolatai a látottakhoz, a legerősebb elöl: [súly, ok]. */
  function links(f, answers, held) {
    const out = [];
    const add = (weight, k, n, same) => { if (weight > 0) out.push([weight, { k, ...(n === undefined ? {} : { n }), seen: examples(f, answers, held, same) }]); };
    if (f.series) add(w[2] * link('s' + f.series), 'series', undefined, o => o.series === f.series);
    if (f.dir.length) {
      const d = f.dir.reduce((a, b) => (link('d' + b) > link('d' + a) ? b : a));
      add(w[3] * link('d' + d), 'dir', d, o => o.dir.includes(d));
    }
    if (f.cast.length) {
      const c = f.cast.reduce((a, b) => (link('c' + b) > link('c' + a) ? b : a));
      add(w[4] * link('c' + c), 'cast', c, o => o.cast.includes(c));
    }
    return out.filter(x => x[1].seen.length).sort((a, b) => b[0] - a[0]);
  }

  /**
   * Miért került a film a legesélyesebbek közé. Kapcsolatot csak akkor mond, ha az döntött:
   * nélküle a film a küszöb (az első kimaradt film pontja) alá esne.
   */
  function reason(f, cut, answers, held, fallback) {
    const x = features(f), z = dot(x);
    const linked = x.reduce((s, [i, v]) => (i >= 2 && i <= 4 ? s + w[i] * v : s), 0);
    const [top] = links(f, answers, held);
    if (top && linked > 0 && z - linked < cut) return top[1];
    if (fallback) return fallback;
    const parts = x.filter(([i]) => i === 1 || i >= G0).map(([i, v]) => [w[i] * v, i]).sort((a, b) => b[0] - a[0]);
    const [[weight, i]] = parts;
    if (weight > 0 && i >= P0) return { k: 'period', from: PERIODS[f.per - 1] ?? null, to: PERIODS[f.per] ?? null };
    if (weight > 0 && i >= G0) return { k: 'genre', n: i - G0 };
    return { k: rank.get(f.id) < 500 ? 'top' : rank.get(f.id) < 3000 ? 'known' : 'mixed' };
  }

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

  /** Évtizedenként a három legesélyesebb, hogy ne mindig ugyanaz a korszak jöjjön. */
  const topPerDecade = (list, mean) => [...new Set(list.map(l => l.decade))].flatMap(d => list.filter(l => l.decade === d).sort((a, b) => mean(b) - mean(a)).slice(0, 3));

  /** Téma: műfaj és évtized, vagy egy ember, akitől már legalább három filmet láttál. Az utóbbi tízet nem ismétli. */
  function pickTheme(ranked, answers, recent) {
    const lists = new Map(), seen = new Map();
    const add = (kind, p, theme) => { const l = lists.get(kind) || { kind, ...theme, ps: [] }; if (l.ps.length < GRID) l.ps.push(p); lists.set(kind, l); };
    for (const f of films) if (answers.get(f.id) === SEEN) for (const n of new Set([...f.dir, ...f.cast])) seen.set(n, (seen.get(n) || 0) + 1);
    for (const [p, f] of ranked) {
      const decade = Math.floor(f.year / 10) * 10;
      for (const genre of f.genres) add(`theme:g${genre}:${decade}`, p, { genre, decade });
      for (const who of new Set([...f.dir, ...f.cast])) if (seen.get(who) >= 3) add('theme:p' + who, p, { who });
    }
    const fresh = [...lists.values()].filter(l => !recent.has(l.kind)), mean = l => l.ps.reduce((a, b) => a + b, 0) / l.ps.length;
    const people = fresh.filter(l => l.who !== undefined && l.ps.length >= 6), eras = topPerDecade(fresh.filter(l => l.who === undefined && l.ps.length === GRID && mean(l) >= 0.35), mean);
    const pool = (people.length && (!eras.length || random() < 0.4) ? people .sort((a, b) => mean(b) - mean(a)).slice(0, 12) : eras);
    return pool[Math.floor(random() * pool.length)];
  }

  /**
   * A következő rács. Visszaad: {films, found, title, phase, why, p}. found: az eltett filmek közül kitaláltak;
   * kind: a kör fajtája, ez kerül a naplóba; why: filmenként a kiválasztás valódi oka; p: filmenként a becsült esély, hogy láttad.
   */
  function next({ answers, held = new Set(), found = new Set(), asked = 0, mode = 'auto', year = 2005, blank = new Map(), hits = [] }) {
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
    const result = (list, title, phase, whyOf, kind = mode) => ({ films: list, found: hit, title, phase, kind,
      why: Object.fromEntries(list.map((f, i) => [f.id, whyOf(f, i)])), p: Object.fromEntries(list.map(f => [f.id, chance(f, answers.get(f.id))])) });
    // A legesélyesebbek indoklása; a küszöb az utolsó bekerült után következő film pontja.
    const best = (ranked, list, fallback) => {
      const free = ranked.map(c => c[1]).filter(f => !held.has(f.id)), after = free[free.indexOf(list.at(-1)) + 1];
      const cut = after ? dot(features(after)) : -Infinity;
      return f => reason(f, cut, answers, held, fallback);
    };
    const pick = (test, fallback, kind = mode) => {
      const ranked = candidates(test), list = take(ranked.map(c => c[1]), GRID);
      return result(list, null, mode, best(ranked, list, fallback), kind);
    };
    const varied = (ranked, n) => { // sorozatonként és rendezőnként legfeljebb kettő
      const perSeries = {}, perDir = {};
      return take(ranked.map(c => c[1]), n, f => {
        const d = f.dir[0];
        if ((f.series && perSeries[f.series] >= 2) || perDir[d] >= 2) return false;
        perSeries[f.series] = (perSeries[f.series] || 0) + 1;
        perDir[d] = (perDir[d] || 0) + 1;
        return true;
      });
    };

    if (mode === 'auto' && asked < CALIBRATION) {
      const list = take(calib, GRID);
      if (list.length === GRID) return result(list, null, 'calibration', f => (f.hun ? { k: 'hun' } : { k: rank.get(f.id) < 500 ? 'top' : 'era' }));
    }
    if (mode === 'series') {
      const s = new Set(films.filter(f => f.series && answers.get(f.id) === SEEN).map(f => f.series));
      const list = take(candidates(f => s.has(f.series)).map(c => c[1]), GRID), first = f => list.findIndex(o => o.series === f.series);
      list.sort((a, b) => first(a) - first(b) || a.year - b.year); // egy sorozat részei egymás mellett
      return result(list, null, mode,
        f => ({ k: 'series', seen: examples(f, answers, new Set(), o => o.series === f.series) }));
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
      let who = null, top = 0;
      for (const [n, k] of seen) if (k >= 3 && (rest.get(n) || 0) > top) { top = rest.get(n); who = n; }
      if (who === null) return result([], null, mode);
      const has = f => f.dir.includes(who) || f.cast.includes(who);
      return result(take(candidates(has).map(c => c[1]), GRID), who, mode,
        f => ({ k: f.dir.includes(who) ? 'dir' : 'cast', n: who, seen: examples(f, answers, new Set(), has) }));
    }
    if (mode === 'theme') {
      const theme = pickTheme(candidates(open), answers, new Set(hits.map(h => h[0]).filter(m => m.startsWith('theme:')).slice(-10)));
      if (!theme) return result([], null, mode);
      const { kind, who, genre, decade } = theme;
      if (who === undefined) return pick(f => f.genres.includes(genre) && Math.floor(f.year / 10) * 10 === decade, undefined, kind);
      const has = f => f.dir.includes(who) || f.cast.includes(who);
      return result(take(candidates(has).map(c => c[1]), GRID), who, mode,
        f => ({ k: f.dir.includes(who) ? 'dir' : 'cast', n: who, seen: examples(f, answers, new Set(), has) }), kind);
    }
    if (mode === 'picture') {
      const ranked = candidates(open), list = varied(ranked, PICTURES);
      return result(list, null, mode, best(ranked, list));
    }
    if (mode === 'year') return pick(f => f.year === year);
    if (mode === 'hun') return pick(f => f.hun, { k: 'hun' });
    if (mode === 'kids') {
      const g = kidsGenres;
      return pick(f => f.year >= 1970 && f.year <= 2012 && f.genres.some(x => g.has(x)));
    }

    // Amit régebben üresen hagytál, de a többi válaszod alapján mégis valószínű, egyszer visszajön.
    const again = [...blank].filter(([id, b]) => b.n === 1 && hits.length - b.at >= AGAIN_AFTER && answers.get(id) === NOT && byId.has(id))
      .map(([id]) => [chance(byId.get(id), NOT), byId.get(id)]).filter(c => c[0] >= AGAIN_CHANCE).sort((a, b) => b[0] - a[0]).slice(0, AGAIN_MAX).map(c => c[1]);
    const ranked = candidates(() => true), list = varied(ranked, 8 - again.length);
    const likely = best(ranked, list), sure = list.length;
    const chosen = new Set(list), free = ranked.filter(c => !held.has(c[1].id) && !chosen.has(c[1]));
    const unsure = free.map(([p, f]) => [Math.abs(p - 0.5) + random() * 0.25, f]).sort((a, b) => a[0] - b[0]).slice(0, 200);
    const genres = new Set();
    for (const [, f] of unsure) {
      if (list.length >= 11 - again.length) break;
      if (f.genres.length && genres.has(f.genres[0])) continue;
      genres.add(f.genres[0]); list.push(f); chosen.add(f);
    }
    const tail = free.filter(c => !chosen.has(c[1]));
    const known = list.length;
    while (list.length < GRID - again.length && tail.length) list.push(tail.splice(Math.floor(random() * tail.length), 1)[0][1]);
    return result([...list, ...again], null, 'explore', (f, i) => (i < sure ? likely(f) : { k: i < known ? 'unsure' : i < list.length ? 'blind' : 'again' }));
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

/** Az app tippje: ennyit láthattál a rács filmjei közül. Esélyek nélkül (régi vagy visszahozott rács) nincs tipp. */
export const guess = (list, p) => (p && list.length && list.every(f => f.id in p) ? Math.round(list.reduce((s, f) => s + p[f.id], 0)) : null);
/** Az app nyer, ha legfeljebb eggyel téved. */
export const appWins = (tip, seen) => Math.abs(tip - seen) <= 1;
/** Az utolsó tíz tippelt kör: {n, wins, miss}, a miss az átlagos tévedés. */
export function record(hits) {
  const last = hits.filter(h => h[3] !== null).slice(-10), n = last.length;
  return { n, wins: last.filter(h => appWins(h[3], h[1])).length, miss: n ? last.reduce((s, h) => s + Math.abs(h[3] - h[1]), 0) / n : 0 };
}

/** Események visszajátszása: a sorrendet az időbélyeg adja, így bármelyik eszköz naplója összefésülhető. */
export function replay(events) {
  const s = { answers: new Map(), ratings: new Map(), held: new Set(), found: new Set(), typed: new Set(), asked: 0, hits: [],
    notes: new Map(), rewatch: new Set(), back: new Set(), blank: new Map() };
  for (const e of [...events].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))) {
    for (const [id, a] of e.a || []) {
      // blank: rácsban üresen hagyott film: n: hányszor, at: hányadik körben utoljára. A kimondott „nem láttam” nem ilyen.
      const b = s.blank.get(id);
      if (e.k === 'grid' && a === NOT && e.m !== 'picture') s.blank.set(id, { n: (b?.n || 0) + 1, at: s.hits.length });
      else if (e.k === 'undo' && b?.n > 1) s.blank.set(id, { ...b, n: b.n - 1 });
      else s.blank.delete(id);
      if (a === -1) { s.answers.delete(id); s.ratings.delete(id); s.held.delete(id); s.typed.delete(id); s.found.delete(id); }
      else { s.answers.set(id, a); if (a !== SEEN) { s.ratings.delete(id); s.held.delete(id); s.typed.delete(id); } }
    }
    for (const [id, r] of e.r || []) r ? s.ratings.set(id, r) : s.ratings.delete(id);
    for (const [id, text] of e.n || []) text ? s.notes.set(id, text) : s.notes.delete(id);
    for (const [id, on] of e.w || []) on ? s.rewatch.add(id) : s.rewatch.delete(id);
    for (const [id, on] of e.b || []) on ? s.back.add(id) : s.back.delete(id);
    if (e.k === 'type') e.a.forEach(([id]) => s.typed.add(id));
    (e.h || []).forEach(id => s.held.add(id));
    (e.f || []).forEach(id => s.found.add(id));
    if (e.k === 'grid') { s.asked += e.a.length; s.hits.push([e.m, e.a.filter(x => x[1] === SEEN).length, e.a.length, e.g ?? null]); }
    if (e.k === 'undo') { s.asked = Math.max(0, s.asked - e.a.length); s.hits.pop(); }
  }
  return s;
}
