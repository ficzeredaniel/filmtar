import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createModel, parseFilms, replay, band, GRID, SEEN, NOT } from '../app/model.js';

const read = n => JSON.parse(readFileSync(new URL('../app/data/' + n, import.meta.url)));
const rows = read('films.json'), genres = read('genres.json');
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const make = () => { const m = createModel(parseFilms(rows), genres.length, rnd); m.setKids([genres.indexOf('Animation'), genres.indexOf('Family')]); return m; };

test('minden rács 12 különböző, még nem kérdezett film', () => {
  const m = make(), answers = new Map();
  let asked = 0;
  for (let i = 0; i < 14; i++) {
    m.fit(answers);
    const g = m.next({ answers, asked });
    assert.equal(new Set(g.films).size, GRID);
    for (const f of g.films) { assert.ok(!answers.has(f.id)); answers.set(f.id, rnd() < 0.4 ? SEEN : NOT); }
    asked += GRID;
  }
});

test('az eltett filmet nem kérdezi meg, de feljegyzi, ha eljutna hozzá', () => {
  const m = make(), id = 468569, answers = new Map([[id, SEEN]]), held = new Set([id]), found = new Set();
  for (let i = 0; i < 20 && !found.size; i++) {
    m.fit(answers, held);
    const g = m.next({ answers, held, found, asked: 96 });
    g.found.forEach(x => found.add(x));
    g.films.forEach(f => { assert.notEqual(f.id, id); answers.set(f.id, NOT); });
  }
  assert.ok(found.has(id));
});

test('egy látott folytatás megemeli a sorozat többi részének esélyét', () => {
  const m = make(), hp = [...m.byId.values()].filter(f => f.en.startsWith('Harry Potter and'));
  m.fit(new Map()); const before = m.chance(hp[3]);
  m.fit(new Map([[hp[0].id, SEEN], [hp[1].id, SEEN]]));
  assert.ok(m.chance(hp[3]) > before);
  const g = m.next({ answers: new Map([[hp[0].id, SEEN]]), mode: 'series' });
  assert.ok(g.films.length >= 6 && g.films.every(f => f.series === hp[0].series));
});

test('visszajátszás: sorrendfüggetlen, visszavonható', () => {
  const e = [{ id: 'a', t: 1, k: 'grid', m: 'auto', a: [[1, 1], [2, 0]] }, { id: 'b', t: 2, k: 'set', a: [], r: [[1, 3]] }, { id: 'c', t: 3, k: 'undo', a: [[1, -1], [2, -1]] }];
  assert.equal(replay(e.slice(0, 2).reverse()).ratings.get(1), 3);
  const s = replay([e[2], e[0], e[1]]);
  assert.equal(s.answers.size, 0); assert.equal(s.asked, 0); assert.equal(s.ratings.size, 0);
});

test('a sáv tartalmazza az arányt', () => { const [a, b] = band(17, 20); assert.ok(a < 0.85 && b > 0.85); });

// Mesterséges nézők: a működést ellenőrzi, a valódi találati arányt nem bizonyítja.
test('mesterséges nézőknél több találat, mint népszerűségi sorrendben', () => {
  let smart = 0, plain = 0;
  for (let u = 0; u < 3; u++) {
    const m = make(), all = [...m.byId.values()], taste = genres.map(() => (rnd() - 0.5) * 2.4), mid = 1995 + rnd() * 18, mood = {};
    const truth = new Set(all.filter(f => {
      const s = f.series ? (mood[f.series] ??= (rnd() - 0.5) * 4) : 0;
      const z = -1.6 + 1.2 * f.pop + f.genres.reduce((a, g) => a + taste[g], 0) - Math.abs(f.year - mid) / 9 + s + 0.9;
      return rnd() < 1 / (1 + Math.exp(-z));
    }).map(f => f.id));
    const answers = new Map();
    for (let q = 0; q < 1200; q += GRID) {
      m.fit(answers);
      for (const f of m.next({ answers, asked: q }).films) answers.set(f.id, truth.has(f.id) ? SEEN : NOT);
    }
    const a = [...answers.values()].filter(Boolean).length, b = all.slice(0, 1200).filter(f => truth.has(f.id)).length;
    console.log(`néző ${u + 1}: okos ${a}, népszerűségi ${b}, összes ${truth.size}, becsült hátralévő ${Math.round(m.remaining(answers))}`);
    smart += a; plain += b;
  }
  assert.ok(smart > plain);
});
