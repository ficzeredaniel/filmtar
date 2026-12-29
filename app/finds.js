// Kör végi felfedezés: egy igaz, rólad szóló megfigyelés a most felvett filmek kapcsán.
import { SEEN } from './model.js';

const ROUND = 25, MIN_SHELF = 10;

/**
 * fresh: a most látottnak jelölt filmek azonosítói; answers: az összes válasz a kör után.
 * skip: az előző felfedezés fajtája, hogy ne ismételje magát. Visszaad: {k, id, ...} vagy null.
 */
export function discover(fresh, answers, byId, skip = '') {
  const shelf = [...answers].filter(([id, a]) => a === SEEN && byId.has(id)).map(([id]) => byId.get(id));
  const added = new Set(fresh), news = shelf.filter(f => added.has(f.id)), old = shelf.filter(f => !added.has(f.id));
  if (old.length < MIN_SHELF || !news.length) return null;
  const facts = [], add = (score, k, f, more = {}) => facts.push([score - (k === skip ? 4 : 0), { k, id: f.id, ...more }]);
  const count = test => shelf.filter(test).length;

  for (const f of news) {
    if (f.series) {
      const parts = [...byId.values()].filter(o => o.series === f.series);
      if (parts.length > 1 && parts.every(o => answers.get(o.id) === SEEN)) add(parts.length > 2 ? 10 : 6, 'series', f, { parts: parts.sort((a, b) => a.year - b.year).map(o => o.id) });
    }
    for (const [k, people, base] of [['dir', f.dir, 5], ['cast', f.cast, 4]]) for (const n of people) {
      const c = count(o => o[k].includes(n));
      if (c >= 3) add(base + Math.min(c, 10) * 0.3 + (c % 5 ? 0 : 2), k, f, { n, count: c });
    }
  }
  const decade = f => Math.floor(f.year / 10) * 10, least = (list, key) => list.reduce((a, b) => (key(b) < key(a) ? b : a));
  const oldest = least(news, f => f.year), rare = least(news, f => f.votes);
  if (old.every(f => f.year > oldest.year)) add(7, 'oldest', oldest);
  if (old.every(f => decade(f) !== decade(oldest))) add(6.5, 'decade', oldest, { decade: decade(oldest) });
  if (old.every(f => f.votes > rare.votes)) add(5.5, 'rare', rare);
  for (const g of new Set(news.flatMap(f => f.genres))) {
    const all = count(f => f.genres.includes(g)), before = all - news.filter(f => f.genres.includes(g)).length, mark = Math.floor(all / ROUND) * ROUND;
    if (mark > before) add(5, 'genre', news.find(f => f.genres.includes(g)), { n: g, count: mark });
  }
  return facts.sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}

/** Hány teljes százas telt meg ezzel a körrel; 0, ha egy sem. */
export const milestone = (before, after) => (Math.floor(after / 100) > Math.floor(before / 100) ? Math.floor(after / 100) * 100 : 0);

const SURE = 0.7, DOUBT = 0.35, ASKED_MIN = 8, DIFF = 0.1;

/**
 * A kör meglepetései: legfeljebb egy film, amelyet láthattál volna, de nem (hit: true), és egy, amelyet
 * nem néztem ki belőled, de láttad. Az indokok a kör előtti válaszokból számolt, igaz állítások.
 * round: [[id, válasz]], p: id -> a körben adott esély. byId sorrendje a szavazatszám szerint csökken.
 */
export function surprises(round, p, answers, ratings, byId) {
  if (!p) return [];
  const here = new Set(round.map(x => x[0]));
  const past = [...answers].filter(([id, a]) => !here.has(id) && byId.has(id) && (a === SEEN || a === 0)).map(([id, a]) => [byId.get(id), a === SEEN]);
  const share = list => list.filter(x => x[1]).length / list.length;
  const order = [...byId.keys()], rank = id => order.indexOf(id);
  const decade = f => Math.floor(f.year / 10) * 10;
  const groups = f => [['decade', decade(f), past.filter(([o]) => decade(o) === decade(f))], ...f.genres.map(g => ['genre', g, past.filter(([o]) => o.genres.includes(g))])]
    .filter(x => x[2].length >= ASKED_MIN);
  const seenOf = test => past.filter(([o, s]) => s && test(o)).map(([o]) => o);

  const expected = f => {
    const series = f.series ? seenOf(o => o.series === f.series) : [];
    if (series.length) return [{ k: 'series', ids: series.slice(0, 3).map(o => o.id) }];
    for (const [k, people, min] of [['dir', f.dir, 2], ['cast', f.cast, 3]]) {
      const [best] = people.map(n => ({ k, n, count: seenOf(o => o[k].includes(n)).length })).sort((a, b) => b.count - a.count);
      if (best?.count >= min) return [best];
    }
    if (rank(f.id) < 500) return [{ k: 'top' }];
    const [g] = groups(f).filter(x => share(x[2]) >= share(past) + DIFF).sort((a, b) => share(b[2]) - share(a[2]));
    return g ? [{ k: g[0], n: g[1], seen: g[2].filter(x => x[1]).length, asked: g[2].length }] : [];
  };
  const unexpected = f => {
    const out = rank(f.id) >= 3000 ? [{ k: 'few', votes: f.votes }] : [];
    if (f.series && past.some(([o]) => o.series === f.series) && !seenOf(o => o.series === f.series).length) out.push({ k: 'otherparts' });
    const [g] = groups(f).filter(x => share(x[2]) <= share(past) - DIFF).sort((a, b) => share(a[2]) - share(b[2]));
    if (g) out.push({ k: g[0], n: g[1], seen: g[2].filter(x => x[1]).length, asked: g[2].length });
    return out.slice(0, 2);
  };
  /** Egy tetszett film, amely összeköti: csak erre alapozva mondható, hogy tetszhet. */
  const liked = f => [...ratings].filter(([id, r]) => r === 3 && !here.has(id) && byId.has(id)).map(([id]) => byId.get(id))
    .find(o => (f.series && o.series === f.series) || o.dir.some(d => f.dir.includes(d)) || o.cast.some(c => f.cast.includes(c)))?.id;

  const pick = (answer, ok, far) => round.filter(([id, a]) => a === answer && id in p && ok(p[id]) && byId.has(id)).sort((a, b) => far * (p[b[0]] - p[a[0]]))[0]?.[0];
  const missed = pick(0, x => x >= SURE, 1), found = pick(SEEN, x => x <= DOUBT, -1), out = [];
  if (missed !== undefined) out.push({ id: missed, hit: true, p: p[missed], why: expected(byId.get(missed)), liked: liked(byId.get(missed)) });
  if (found !== undefined) out.push({ id: found, hit: false, p: p[found], why: unexpected(byId.get(found)) });
  return out;
}
