// Összegző minden ötödik kör végén: két igaz tény az utolsó öt körből. Mindent a naplóból számol.
// Amit egy kör célzottan kérdezett, arról nem állít semmit, mert azt nem rólad, hanem a kérdésről tudnánk meg.
import { SEEN } from './model.js';

export const EVERY = 5;
const PERSON_MIN = 3, ERA = 2000, ERA_DIFF = 0.1, ERA_MIN = 10, BEFORE_MIN = 10, OPEN_MIN = 3;
const organic = m => m === 'auto' || m === 'picture'; // sem korszakra, sem emberre nem célzott
const anyone = m => organic(m) || m.startsWith('theme:g'); // emberre nem célzott

/** A visszavont körök nélküli rácskörök időrendben. */
function rounds(events) {
  const gone = new Set(events.filter(e => e.k === 'undo').map(e => e.m));
  return events.filter(e => e.k === 'grid' && !gone.has(e.id)).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
}

/**
 * Az utolsó teljes ötös összegzője, vagy null. answers és held a replay() állapotából.
 * Visszaad: {count, facts: [{k, ...}], ask}; ask: akiről érdemes még kérdezni (névsorszám), vagy null.
 */
export function recap(events, byId, answers, held = new Set()) {
  const all = rounds(events), blocks = Math.floor(all.length / EVERY);
  if (!blocks) return null;
  const series = new Map();
  for (const f of byId.values()) if (f.series) series.set(f.series, [...(series.get(f.series) || []), f]);
  const seen = new Set([...answers].filter(([id, a]) => a === SEEN && byId.has(id)).map(([id]) => id));
  const share = list => list.filter(f => f.year < ERA).length / list.length;

  let last = new Set(), out = null;
  // Az elejétől végigmegy, hogy tudja, az előző összegző milyen fajta tényeket mondott.
  for (let b = 0; b < blocks; b++) {
    const block = all.slice(b * EVERY, (b + 1) * EVERY), start = block[0].t;
    const before = new Set();
    for (const e of events) if (e.t < start) for (const [id, a] of e.a || []) a === SEEN && seen.has(id) ? before.add(id) : before.delete(id);
    const films = test => [...new Set(block.filter(e => test(e.m || 'auto')).flatMap(e => e.a.filter(x => x[1] === SEEN).map(x => x[0])))]
      .filter(id => seen.has(id)).map(id => byId.get(id));
    const news = films(() => true).filter(f => !before.has(f.id));
    if (!news.length) { out = null; continue; }
    const facts = [], add = (score, fact) => facts.push([score, fact]);

    for (const s of new Set(news.map(f => f.series).filter(Boolean))) {
      const parts = series.get(s);
      if (parts.length > 1 && parts.every(f => seen.has(f.id))) add(6, { k: 'series', parts: [...parts].sort((a, c) => a.year - c.year).map(f => f.id) });
    }
    if (before.size >= BEFORE_MIN) {
      const had = new Set([...before].flatMap(id => byId.get(id).genres));
      const f = news.find(f => f.genres.some(g => !had.has(g)));
      if (f) add(5, { k: 'genre', n: f.genres.find(g => !had.has(g)), id: f.id });
    }

    const targeted = new Set(block.map(e => /^(?:theme|recap):p(\d+)$/.exec(e.m)?.[1]).filter(Boolean).map(Number));
    const people = new Map();
    for (const f of films(anyone).filter(f => !before.has(f.id))) for (const n of new Set([...f.dir, ...f.cast])) {
      if (!targeted.has(n)) people.set(n, [...(people.get(n) || []), f]);
    }
    const found = [...people].filter(([, l]) => l.length >= PERSON_MIN && new Set(l.map(f => f.series || 'f' + f.id)).size > 1) // egy sorozat nem „alkotó”
      .map(([n, l]) => {
        const open = [...byId.values()].filter(f => !answers.has(f.id) && !held.has(f.id) && (f.dir.includes(n) || f.cast.includes(n))).length;
        return { k: 'person', n, count: l.length, open, role: l.every(f => f.dir.includes(n)) ? 'dir' : l.every(f => f.cast.includes(n)) ? 'cast' : 'both' };
      })
      .sort((a, c) => (c.open >= OPEN_MIN) - (a.open >= OPEN_MIN) || c.count - a.count || c.open - a.open);
    if (found.length) add(4, found[0]);

    const fresh = films(organic).filter(f => !before.has(f.id));
    if (fresh.length >= ERA_MIN) {
      const now = share(fresh), whole = share([...seen].map(id => byId.get(id)));
      if (Math.abs(now - whole) >= ERA_DIFF) add(3, { k: 'era', year: ERA, count: fresh.filter(f => f.year < ERA).length, share: now, whole });
    }
    const least = key => news.reduce((a, c) => (key(c) < key(a) ? c : a));
    add(2, { k: 'oldest', id: least(f => f.year).id });
    add(1, { k: 'rare', id: least(f => f.votes).id });

    // Az előző összegző fajtái csak akkor jönnek újra, ha nincs más.
    const two = facts.sort((a, c) => last.has(a[1].k) - last.has(c[1].k) || c[0] - a[0]).map(x => x[1])
      .filter((f, i, l) => l.findIndex(o => o.k === f.k) === i).slice(0, 2); // fajtánként egy
    last = new Set(two.map(f => f.k));
    out = { count: news.length, facts: two, ask: two.find(f => f.k === 'person' && f.open >= OPEN_MIN)?.n ?? null };
  }
  return out;
}
