// A csak bővülő napló a böngészőben. Több fül is írja ugyanazt a tárhelyet, ezért sosem írjuk felül vakon:
// előbb mindig egyesítjük a tárolt és a memóriabeli eseményeket.
const order = (a, b) => a.t - b.t || (a.id < b.id ? -1 : 1);

export function createJournal(store) {
  const events = store.get('events', []);
  let last = 0;

  /** Beolvasztja a tárolt és a kapott eseményeket; visszaadja, lett-e új a memóriában. */
  function merge(more = []) {
    const have = new Set(events.map(e => e.id)), before = events.length;
    for (const e of [...store.get('events', []), ...more]) if (!have.has(e.id)) { have.add(e.id); events.push(e); }
    if (events.length === before) return false;
    events.sort(order); // a visszavonás az időben utolsó rácsot keresi
    store.set('events', events);
    return true;
  }

  const queue = ids => store.set('pending', [...new Set([...store.get('pending', []), ...ids])]);

  function add(e) {
    merge();
    last = Math.max(Date.now(), last + 1, (events.at(-1)?.t ?? 0) + 1);
    e.t = last; e.id = last.toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    events.push(e);
    store.set('events', events);
    queue([e.id]);
  }

  /** A várakozó események elküldése. Csak az kerül ki a sorból, amit a szerver átvett. */
  async function send(post) {
    for (;;) {
      merge();
      const wanted = new Set(store.get('pending', [])), next = events.filter(e => wanted.has(e.id)).slice(0, 50);
      if (!next.length) return;
      let size = 0; // a szerver egy kérésben 200 000 karaktert fogad, a hosszú jegyzetek ezért több részletben mennek
      const batch = next.filter((e, i) => (size += JSON.stringify(e).length) < 150_000 || !i);
      await post(batch);
      const sent = new Set(batch.map(e => e.id));
      store.set('pending', store.get('pending', []).filter(x => !sent.has(x)));
    }
  }

  /** A szerver teljes naplójából látszik, ha valami csak ezen az eszközön van meg. */
  function requeue(server) {
    const there = new Set(server.map(e => e.id));
    queue(events.filter(e => !there.has(e.id)).map(e => e.id));
  }

  /** A teljes napló fájlba: időrendben, soronként egy esemény. */
  const dump = (now = new Date()) => `{"filmtar":1,"mentve":"${now.toISOString()}","events":[\n${[...events].sort(order).map(e => JSON.stringify(e)).join(',\n')}\n]}\n`;

  return { events, add, merge, send, requeue, dump };
}
