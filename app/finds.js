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
