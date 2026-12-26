// Plakát és rövid magyar leírás keresése IMDb-azonosító alapján. A TMDB-adat csak megjelenítésre való, a tippelő modell nem kapja meg.
const API = 'https://api.themoviedb.org/3';

async function find(id, env) {
  const url = new URL(`${env.TMDB_API || API}/find/tt${String(id).padStart(7, '0')}`), token = env.TMDB_TOKEN.trim();
  url.search = new URLSearchParams({ external_source: 'imdb_id', language: 'hu-HU' });
  // Kétféle kulcs van: a rövid „API Key” az URL-be, a hosszú „Read Access Token” a fejlécbe kerül.
  const short = /^[0-9a-f]{32}$/i.test(token);
  if (short) url.searchParams.set('api_key', token);
  const r = await fetch(url, { headers: { accept: 'application/json', ...(short ? {} : { authorization: `Bearer ${token}` }) }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) { await r.body?.cancel(); throw new Error(r.status === 401 ? 'key' : 'tmdb'); }
  const { poster_path: path, overview } = (await r.json()).movie_results?.[0] || {};
  return { path: /^\/[\w.-]+$/.test(path || '') ? path : null, text: typeof overview === 'string' ? overview.trim().slice(0, 1500) : '' };
}

/** {posters: {id: útvonal | null}, texts: {id: leírás}, error?} */
export async function findFilms(ids, env, store) {
  const known = await store.films(ids), missing = ids.filter(i => !(i in known));
  const answer = (films, error) => ({
    posters: Object.fromEntries(Object.entries(films).map(([id, f]) => [id, f.path])),
    texts: Object.fromEntries(Object.entries(films).filter(([, f]) => f.text).map(([id, f]) => [id, f.text])),
    ...(error ? { error } : {}),
  });
  if (!missing.length) return answer(known);
  if (!env.TMDB_TOKEN) return answer(known, 'nokey');
  const fresh = {}; let error;
  await Promise.all(missing.map(async id => { try { fresh[id] = await find(id, env); } catch (e) { if (error !== 'key') error = e.message === 'key' ? 'key' : 'tmdb'; } }));
  if (Object.keys(fresh).length) await store.saveFilms(fresh);
  return answer({ ...known, ...fresh }, error);
}
