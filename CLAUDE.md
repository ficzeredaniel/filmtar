# Filmtár

Saját használatú, egyfelhasználós webapp: az összes valaha látott film összegyűjtése. Elsősorban iPhone-ra tervezett, gépen is használt. A felület és a kód megjegyzései magyarok.

## Hogyan dolgozzunk

- Magyarul válaszolj, és kritikusan: ne csak helyeselj.
- Helyben fejlesztünk, a `fejlesztes` ágon. Élesíteni csak nagyobb mérföldkőnél, a felhasználó kifejezett kérésére: a `main`-be olvasztás automatikusan élesít (https://filmtar-app.ficee12.workers.dev).
- A felhasználó az éles oldalon gyűjt. A helyben adott válaszok nem kerülnek át oda.

## Sérthetetlen szabályok

- A válaszok eseménynaplóját nem írjuk át, és nem veszhet el. Új adat mindig új esemény.
- TMDB-adatot a tippelő modell (`app/model.js`) nem kaphat.
- TMDB-adatot 5,5 hónapnál tovább nem tárolunk (sem a szerveren, sem a böngészőben).
- `app/data/` IMDb-adat, csak személyes, nem kereskedelmi használatra. A repó maradjon privát.
- A gyűjtőrács csempéinek mérete jelöléskor sem változhat.
- A filmek melletti indoklás csak a kiválasztás valódi oka lehet (`next()` → `why`); a kör végi felfedezés (`app/finds.js`, `app/recap.js`) csak a válaszokból levezethető, igaz állítás.
- Titok (`APP_PASSWORD`, `TMDB_TOKEN`) csak `.dev.vars`-ban (git nem követi) és a Cloudflare titkai között lehet.

## Parancsok

- `npm start` (`wrangler dev`, http://localhost:8787); a titkok a `.dev.vars`-ból jönnek.
- `npm test`: modell-, napló- és Worker-tesztek; a Worker-teszt a 8791-es és 8792-es portot használja, és a `.dev.vars` értékeit felülírja.
- Build lépés nincs.

A helyi tár (`.wrangler/`) külön van az élestől: helyben csak a `worker/seed-events.json` válaszai látszanak, az éles napló nem.

## Felépítés

| Fájl | Szerep |
| --- | --- |
| `worker/index.js` | minden kérés ide jön (`run_worker_first`): belépés, `/api/events`, `/api/posters`, majd statikus fájlok |
| `worker/auth.js` | jelszó, HMAC-kal aláírt `__Host-` süti (1 év), belépőoldal |
| `worker/store.js` | `Store` SQLite Durable Object: `events` (csak bővül), `tmdb` (gyorstár, lejárattal), `fails` (10 hibás belépés / 15 perc, globális) |
| `worker/events.js` | a beérkező események ellenőrzése |
| `worker/tmdb.js` | plakát, háttérkép, magyar leírás IMDb-azonosító alapján |
| `app/app.js` | az egész felület (Felfedezés, Keresés, Visszahoznám, Listám, Állás, film lapja, képes kör) |
| `app/journal.js` | a napló a böngészőben: több fül egyesítése, küldési sor |
| `app/model.js` | logisztikus regresszió, rácsválogatás, és a `replay()`, amely a naplóból felépíti az állapotot |
| `app/finds.js` | kör végi felfedezés, százas mérföldkövek |
| `app/recap.js` | összegző minden 5. kör végén; amit a kör célzottan kérdezett, arról nem állít semmit |
| `pipeline/build_catalog.py` | katalógus az IMDb adatfájljaiból → `app/data/` |

## Adatfolyam

Koppintás → esemény (`id`, `t`, `k`, ...) a `localStorage`-ba és a `pending` sorba → `POST /api/events` → a szerver az ismeretlen `id`-ket hozzáfűzi. Induláskor és visszatéréskor `GET /api/events?after=seq`. Az állapot mindig a teljes napló visszajátszása időrendben (`replay`); visszavonni is eseménnyel lehet (`undo`, `-1` válasz).

Eseményfajták (`k`): `grid`, `undo`, `set`, `type`, `rate`, `found`, `note`, `flag`. Mezők: `a` válaszok (0 nem, 1 láttam, 2 nem tudom, -1 törlés), `r` értékelés, `n` jegyzet, `w` újranézném, `b` visszahoznám, `h` mérésre eltett filmek, `f` ezek közül megtaláltak, `m` kör fajtája, `g` az app tippje. Új fajtát az `events.js`-ben és a `replay()`-ben is fel kell venni; régi események jelentése nem változhat.

A `localStorage`-ot több fül is írja: a naplóhoz csak a `journal.js`-en keresztül nyúlj. TMDB-adat (képútvonal, leírás) nem kerülhet bele.

A `localStorage` eszközönkénti: `events`, `pending`, `grid` (félbehagyott kör), `last`, `mode`, `year`, `tab`, `find`, `later` (elcsúsztatott összegző), `palette`.

A teljes napló az Állás fülön tölthető le (`filmtar-naplo-DÁTUM.json`, `{filmtar, mentve, events}`). Személyes adat, a git nem követi.

## Állapot

- Kész: valódi plakátok, gyűjtőrács indoklással, változó körök, polc, plakátfal, jegyzet, „Újranézném”, „Visszahoznám”, új felület három színvilággal (`app/style.css` eleje, `data-palette`).
- Színvilág: egyelőre „Esti mozi”. A választó marad, később több lehetőség kell, ezért ne töröld.
- Célok és sorrend: `ROADMAP.md`. Elsődleges a lista felépítése; a „Javaslat” jelölésű részeket csak jóváhagyás után kezdd el.
- A dizájnt tovább csiszoljuk. A csempés elrendezés tetszik.

## Későbbre: elmélyülő mód (külön kérésig ne kezdd el)

Elmélyülő mód a „Visszahoznám” filmekhez. Előbb kérdez, utána mutat: felidézés, kapaszkodó, történet, mélyebbre, saját gondolat, újranézés. Bárhol meg lehet állni, írni sehol nem kötelező. Valódi képkockák, nem rajzok. A cél, hogy a filmekből több maradjon meg, nem egy lexikon. Később: ízléselemzés és ajánló.
