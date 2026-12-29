import test from 'node:test';
import assert from 'node:assert/strict';
import { createJournal } from '../app/journal.js';
import { validEvent } from '../worker/events.js';

/** Közös tárhely, mint két fülnél a localStorage. */
function shared() {
  const disk = {};
  return { get: (k, d) => (k in disk ? JSON.parse(disk[k]) : d), set: (k, v) => { disk[k] = JSON.stringify(v); } };
}
const note = text => ({ k: 'note', n: [[1, text]] });
const texts = list => list.map(e => e.n[0][1]);
const offline = async () => { throw new Error('offline'); };

test('két fül: a net nélkül felvett esemény sem vész el', async () => {
  const store = shared(), a = createJournal(store), b = createJournal(store), server = [];
  b.add(note('B'));
  await assert.rejects(b.send(offline));
  a.add(note('A'));
  await a.send(async batch => server.push(...batch));
  assert.deepEqual(texts(server), ['B', 'A']);
  assert.deepEqual(texts(store.get('events')), ['B', 'A']);
  assert.deepEqual(store.get('pending'), []);
});

test('ismeretlen várakozó azonosító nem törlődik, és nem okoz végtelen kört', async () => {
  const store = shared(), server = [];
  store.set('pending', ['nincs-meg']);
  const j = createJournal(store);
  j.add(note('x'));
  await j.send(async batch => server.push(...batch));
  assert.deepEqual(texts(server), ['x']);
  assert.deepEqual(store.get('pending'), ['nincs-meg']);
});

test('küldési hiba után minden a sorban marad', async () => {
  const store = shared(), j = createJournal(store);
  j.add(note('x'));
  await assert.rejects(j.send(offline));
  assert.equal(store.get('pending').length, 1);
});

test('a szerverről hiányzó esemény újra sorba kerül, az időrend megmarad', () => {
  const store = shared(), j = createJournal(store);
  j.add(note('helyi'));
  store.set('pending', []);
  j.merge([{ id: 'regi', t: 1, ...note('régi') }]);
  j.requeue([{ id: 'regi' }]);
  assert.deepEqual(texts(j.events), ['régi', 'helyi']);
  assert.deepEqual(store.get('pending'), [j.events[1].id]);
});

test('mentés: érvényes JSON, időrendben, a másik fül eseményével együtt', () => {
  const store = shared(), a = createJournal(store), b = createJournal(store);
  b.add(note('B "idézet"\núj sor')); a.add(note('A'));
  a.merge([{ id: 'regi', t: 1, ...note('régi') }]);
  const file = JSON.parse(a.dump());
  assert.deepEqual(texts(file.events), ['régi', 'B "idézet"\núj sor', 'A']);
  assert.ok(file.events.every(validEvent));
  assert.deepEqual(JSON.parse(createJournal(shared()).dump()).events, []);
});
