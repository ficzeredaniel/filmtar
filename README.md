# Filmtár

Személyes, telefonra szabott filmtár: 12-es rácsokban kérdez, és a válaszokból tippeli, mit láthattál még.

- `app/`: a weboldal, build lépés nélkül
- `worker/`: Cloudflare Worker: jelszavas belépés, a válaszok naplója (SQLite Durable Object), plakát és leírás a TMDB-ről
- `pipeline/build_catalog.py`: katalógus az [IMDb nem kereskedelmi adatfájljaiból](https://data.imdb.com/non-commercial-datasets)
- `test/`: a tippelő modell és a Worker tesztjei (`npm test`)

## Beállítás

A `main` ágból a Cloudflare Workers Builds telepít (`npx wrangler deploy`), a Worker neve `filmtar-app`. Két titok kell hozzá (Settings, Variables and Secrets):

- `APP_PASSWORD`: a belépő jelszó, legalább 12 karakter. Nélküle az oldal zárva marad; a cseréje minden eszközt kiléptet.
- `TMDB_TOKEN`: a TMDB „API Read Access Token” (a rövid API Key is jó). Nélküle rajzolt plakátok látszanak.

Helyben: a két értéket írd a `.dev.vars` fájlba, majd `npm start`.

## Szabályok

- A gyűjtőrács csempéinek mérete jelöléskor sem változhat: minden gomb és jelzés a plakáton belül van.
- A színvilágok az `app/style.css` elején vannak (`data-palette`), az Állás fülön választhatók, eszközönként.
- A napló csak bővül, régi eseményt nem írunk át. A `worker/seed-events.json` az első változat válaszait tölti be.
- A filmek melletti címke csak a kiválasztás valódi oka lehet, ezt a modell adja (`next()` → `why`).
- A kör végi felfedezés (`app/finds.js`) csak a válaszokból levezethető, igaz állítás lehet.
- A TMDB-adat csak megjelenítésre való, a tippelő modell nem kaphatja meg, és legfeljebb kb. 5,5 hónapig tároljuk.
- Az `app/data/` tartalma IMDb-adat, kizárólag személyes, nem kereskedelmi használatra. A repó maradjon privát.
