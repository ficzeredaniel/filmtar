import { DurableObject } from 'cloudflare:workers';
import seed from './seed-events.json';

const DAY = 86400_000;
// A TMDB-adat legfeljebb kb. 5,5 hónapig marad meg; a hiányzó plakátot két hét múlva újra keressük.
const KEEP = 140 * DAY, KEEP_MISSING = 14 * DAY, SWEEP = 25 * DAY;
const WINDOW = 15 * 60_000, TRIES = 10;

export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, body TEXT NOT NULL);
      DROP TABLE IF EXISTS posters; -- a két régi gyorstár; a tmdb táblába újra lekérjük
      DROP TABLE IF EXISTS films;
      CREATE TABLE IF NOT EXISTS tmdb (id INTEGER PRIMARY KEY, path TEXT, still TEXT, text TEXT NOT NULL, t INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS fails (t INTEGER NOT NULL);`);
    this.add(seed); // az első változat válaszai; a már meglévőket kihagyja
  }

  /** Csak bővül: a már ismert azonosítójú eseményt nem írja felül. */
  add(events) {
    this.ctx.storage.transactionSync(() => {
      for (const { id, ...body } of events) this.sql.exec('INSERT INTO events (id, body) SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM events WHERE id = ?1)', id, JSON.stringify(body));
    });
  }
  list(after) {
    const rows = this.sql.exec('SELECT seq, id, body FROM events WHERE seq > ? ORDER BY seq', after).toArray();
    return { events: rows.map(r => ({ ...JSON.parse(r.body), id: r.id })), seq: rows.at(-1)?.seq ?? after };
  }

  /** {id: {path, still: útvonal | null, text: leírás}}; ami hiányzik belőle, azt a TMDB-től kell kérni. */
  films(ids) {
    const out = {}, now = Date.now();
    for (const id of ids) {
      const [r] = this.sql.exec('SELECT path, still, text, t FROM tmdb WHERE id = ?', id).toArray();
      if (r && now - r.t < (r.path ? KEEP : KEEP_MISSING)) out[id] = { path: r.path, still: r.still, text: r.text };
    }
    return out;
  }
  async saveFilms(found) {
    for (const [id, { path, still, text }] of Object.entries(found)) this.sql.exec('INSERT OR REPLACE INTO tmdb (id, path, still, text, t) VALUES (?, ?, ?, ?, ?)', Number(id), path, still, text, Date.now());
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
  }
  async alarm() {
    this.sql.exec('DELETE FROM tmdb WHERE t < ?', Date.now() - KEEP);
    if (this.sql.exec('SELECT 1 FROM tmdb LIMIT 1').toArray().length) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
  }

  mayTry() {
    this.sql.exec('DELETE FROM fails WHERE t < ?', Date.now() - WINDOW);
    return this.sql.exec('SELECT COUNT(*) AS n FROM fails').one().n < TRIES;
  }
  failed() { this.sql.exec('INSERT INTO fails (t) VALUES (?)', Date.now()); }
}
