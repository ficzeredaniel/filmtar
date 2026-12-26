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
      CREATE TABLE IF NOT EXISTS posters (id INTEGER PRIMARY KEY, path TEXT, t INTEGER NOT NULL);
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

  /** {id: útvonal | null}; ami hiányzik belőle, azt a TMDB-től kell kérni. */
  posters(ids) {
    const out = {}, now = Date.now();
    for (const id of ids) {
      const [r] = this.sql.exec('SELECT path, t FROM posters WHERE id = ?', id).toArray();
      if (r && now - r.t < (r.path ? KEEP : KEEP_MISSING)) out[id] = r.path;
    }
    return out;
  }
  async savePosters(found) {
    for (const [id, path] of Object.entries(found)) this.sql.exec('INSERT OR REPLACE INTO posters (id, path, t) VALUES (?, ?, ?)', Number(id), path, Date.now());
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
  }
  async alarm() {
    this.sql.exec('DELETE FROM posters WHERE t < ?', Date.now() - KEEP);
    if (this.sql.exec('SELECT 1 FROM posters LIMIT 1').toArray().length) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
  }

  mayTry() {
    this.sql.exec('DELETE FROM fails WHERE t < ?', Date.now() - WINDOW);
    return this.sql.exec('SELECT COUNT(*) AS n FROM fails').one().n < TRIES;
  }
  failed() { this.sql.exec('INSERT INTO fails (t) VALUES (?)', Date.now()); }
}
