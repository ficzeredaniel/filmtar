import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createModel, parseFilms, replay, GRID, SEEN } from '../app/model.js';
import { recap } from '../app/recap.js';
import { surprises } from '../app/finds.js';

const read = n => JSON.parse(readFileSync(new URL('../app/data/' + n, import.meta.url)));
const genres = read('genres.json'), names = read('names.json');
const model = createModel(parseFilms(read('films.json')), genres.length);
const films = [...model.byId.values()], nolan = names.indexOf('Christopher Nolan');
const by = films.filter(f => f.dir.includes(nolan));
const round = (i, m, list) => ({ id: 'r' + i + 'xx', t: i, k: 'grid', m, a: list.map(f => [f.id, SEEN]) });
const run = events => { const s = replay(events); return recap(events, model.byId, s.answers, s.held); };

test('öt kör előtt nincs összegző, a visszavont kör nem számít', () => {
  const events = [1, 2, 3, 4].map(i => round(i, 'auto', [films[i]]));
  assert.equal(run(events), null);
  events.push(round(5, 'auto', [films[5]]));
  assert.equal(run(events).count, 5);
  events.push({ id: 'u6xx', t: 6, k: 'undo', m: 'r5xx', a: [[films[5].id, -1]] });
  assert.equal(run(events), null);
});

test('célzottan kérdezett emberről nem állít semmit', () => {
  const make = m => [round(1, m, by.slice(0, 5)), ...[2, 3, 4, 5].map(i => round(i, 'auto', [films.at(-i)]))];
  const person = events => run(events).facts.find(f => f.k === 'person' && f.n === nolan);
  assert.ok(person(make('auto')));
  assert.equal(person(make('theme:p' + nolan)), undefined);
  assert.equal(person(make('series')), undefined);
});

test('az összegzőből kért rács csak az adott ember filmjeit kérdezi', () => {
  const g = model.next({ answers: new Map([[by[0].id, SEEN]]), mode: 'recap:p' + nolan });
  assert.ok(g.films.length && g.films.length <= GRID && g.films.every(f => f.dir.includes(nolan) || f.cast.includes(nolan)));
  assert.equal(g.kind, 'recap:p' + nolan);
});

test('a kör meglepetései a kör előtti válaszokra hivatkoznak', () => {
  const seen = by.slice(0, 3), out = films.at(-1);
  const answers = new Map([...seen.map(f => [f.id, SEEN]), [by[3].id, 0], [out.id, SEEN]]);
  const [miss, hit] = surprises([[by[3].id, 0], [out.id, SEEN]], { [by[3].id]: 0.9, [out.id]: 0.05 }, answers, new Map([[seen[0].id, 3]]), model.byId);
  assert.equal(miss.id, by[3].id);
  const [w] = miss.why, f = model.byId.get(miss.id); // sorozatrész vagy Nolan-film: mindkét indok a látottakra hivatkozik
  if (w.k === 'series') assert.ok(w.ids.length && w.ids.every(id => answers.get(id) === SEEN && model.byId.get(id).series === f.series));
  else assert.deepEqual([w.k, w.n, w.count], ['dir', nolan, 3]);
  assert.equal(miss.liked, seen[0].id);
  assert.equal(hit.id, out.id);
  assert.equal(hit.why[0].k, 'few');
});
