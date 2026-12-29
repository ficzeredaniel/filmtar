import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createModel, parseFilms, replay, band, guess, record, GRID, SEEN, NOT } from '../app/model.js';
import { discover, milestone } from '../app/finds.js';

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

test('minden film mellett valódi ok áll', () => {
  const m = make(), all = [...m.byId.values()], S = replay(JSON.parse(readFileSync(new URL('../worker/seed-events.json', import.meta.url))));
  m.fit(S.answers);
  const isSeen = id => S.answers.get(id) === SEEN;
  for (const mode of ['auto', 'series', 'people', 'year', 'hun', 'kids']) {
    const g = m.next({ ...S, mode, year: 2008 });
    assert.equal(g.films.length, GRID, mode);
    for (const f of g.films) {
      const w = g.why[f.id];
      if (w.seen) assert.ok(w.seen.length && w.seen.every(isSeen));
      const same = { series: o => o.series === f.series, dir: o => f.dir.includes(w.n) && (mode === 'people' || o.dir.includes(w.n)), cast: o => f.cast.includes(w.n) && (mode === 'people' || o.cast.includes(w.n)) }[w.k];
      if (same) assert.ok(w.seen.every(id => same(m.byId.get(id))), `${mode} ${f.en}`);
      if (w.k === 'top') assert.ok(all.indexOf(f) < 500);
    }
    if (mode === 'auto') assert.equal(g.why[g.films[GRID - 1].id].k, 'blind');
  }
});

test('kapcsolat csak akkor ok, ha az döntött', () => {
  const m = make(), empty = m.next({ answers: new Map(), asked: 96 });
  assert.ok(empty.films.every(f => !empty.why[f.id].seen));
});

test('az eltett film nem szerepel okként', () => {
  const m = make(), hp = [...m.byId.values()].filter(f => f.en.startsWith('Harry Potter and')), answers = new Map(hp.slice(0, 3).map(f => [f.id, SEEN])), held = new Set([hp[0].id]);
  m.fit(answers, held);
  const g = m.next({ answers, held, asked: 96 });
  assert.ok(g.films.every(f => !g.why[f.id].seen?.includes(hp[0].id)));
});

test('fogadás: a tipp az esélyek összege, a mérleg az utolsó tíz körből', () => {
  assert.equal(guess([{ id: 1 }, { id: 2 }], { 1: 0.9, 2: 0.8 }), 2);
  assert.equal(guess([{ id: 1 }], undefined), null);
  const e = (i, g, seen) => ({ id: 'g' + i, t: i, k: 'grid', m: 'auto', a: [[i * 10, seen], [i * 10 + 1, seen]], ...(g === null ? {} : { g }) });
  const events = [e(1, null, 1), e(2, 1, 1), e(3, 0, 1)];
  assert.deepEqual(record(replay(events).hits), { n: 2, wins: 1, miss: 1.5 });
  assert.equal(record(replay([...events, { id: 'u', t: 9, k: 'undo', m: 'g3', a: [[30, -1], [31, -1]] }]).hits).n, 1);
});

const seeded = () => replay(JSON.parse(readFileSync(new URL('../worker/seed-events.json', import.meta.url))));

test('téma: a megadott műfaj és évtized vagy ember, ismétlés nélkül', () => {
  const m = make(), S = seeded(), kinds = new Set();
  m.fit(S.answers);
  for (let i = 0; i < 10; i++) {
    const g = m.next({ ...S, mode: 'theme' }), [, genre, decade] = /^theme:g(\d+):(\d+)$/.exec(g.kind) || [], who = Number(/^theme:p(\d+)$/.exec(g.kind)?.[1]);
    assert.ok(g.films.length >= 6 && !kinds.has(g.kind) && g.kind.length <= 60);
    for (const f of g.films) assert.ok(genre ? f.genres.includes(+genre) && Math.floor(f.year / 10) * 10 === +decade : f.dir.includes(who) || f.cast.includes(who));
    kinds.add(g.kind); S.hits.push([g.kind, 0, 12, null]);
  }
});

test('vegyes rács: tizenegy legesélyesebb és egy vakpróba, üresen hagyott film nem jön vissza', () => {
  const m = make(), S = seeded(), kill = 378194; // Kill Bill 2.: üres, az első részt láttad
  m.fit(S.answers);
  for (let i = 0; i < 5; i++) S.hits.push(['auto', 0, 12, null]);
  const g = m.next({ ...S, mode: 'auto' }), sure = g.films.slice(0, GRID - 1);
  assert.equal(new Set(g.films).size, GRID);
  assert.ok(g.films.every(f => !S.answers.has(f.id)) && !g.films.some(f => f.id === kill));
  assert.equal(g.why[g.films[GRID - 1].id].k, 'blind');
  const worst = Math.min(...sure.map(f => g.p[f.id])), perDir = {};
  sure.forEach(f => { perDir[f.dir[0]] = (perDir[f.dir[0]] || 0) + 1; });
  assert.ok(Object.values(perDir).every(n => n <= 2));
  const skipped = [...m.byId.values()].filter(f => !S.answers.has(f.id) && !g.films.includes(f) && m.chance(f) > worst);
  assert.ok(skipped.every(f => perDir[f.dir[0]] === 2 || sure.filter(o => f.series && o.series === f.series).length === 2), 'csak a korlát miatt maradhat ki esélyesebb');
});

test('jegyzet és jelölések: az utolsó érték él, a visszavonás nem törli', () => {
  const s = replay([{ id: 'a', t: 1, k: 'grid', a: [[1, 1]] }, { id: 'b', t: 2, k: 'note', n: [[1, 'első']] }, { id: 'c', t: 3, k: 'note', n: [[1, 'második']] }, { id: 'd', t: 4, k: 'flag', w: [[1, 1]], b: [[1, 1]] }, { id: 'e', t: 5, k: 'flag', b: [[1, 0]] }, { id: 'f', t: 6, k: 'undo', m: 'a', a: [[1, -1]] }]);
  assert.equal(s.notes.get(1), 'második'); assert.ok(s.rewatch.has(1) && !s.back.has(1) && !s.answers.size);
});

test('felfedezés: igaz, és nem ismétli az előző fajtáját', () => {
  const byId = new Map(), film = (id, o = {}) => byId.set(id, { id, year: 2000, votes: 1000, genres: [], dir: [], cast: [], series: 0, ...o });
  for (let i = 1; i <= 12; i++) film(i, i < 3 ? { cast: [7] } : {});
  film(20, { cast: [7] }); film(21, { year: 1950 }); film(30, { series: 1 }); film(31, { series: 1 }); film(32, { series: 1 });
  const seen = (...ids) => new Map([...Array.from({ length: 12 }, (_, i) => i + 1), ...ids].map(i => [i, SEEN]));
  assert.deepEqual(discover([20], seen(20), byId), { k: 'cast', id: 20, n: 7, count: 3 });
  assert.equal(discover([21], seen(21), byId).k, 'oldest'); assert.equal(discover([21], seen(21), byId, 'oldest').k, 'decade');
  assert.equal(discover([30, 31], seen(30, 31), byId), null); assert.equal(discover([32], seen(30, 31, 32), byId).k, 'series');
  assert.equal(discover([], seen(), byId), null);
  assert.deepEqual([milestone(98, 105), milestone(100, 111), milestone(85, 99)], [100, 0, 0]);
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
