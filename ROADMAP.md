# Filmtár: célok és állapot

Frissítve: 2026-12-29. A sorrend a felhasználóé; a „Javaslat” jelölésű részek még nincsenek jóváhagyva.

## 1. Elsődleges cél: a lista felépítése

Minden valaha látott film kerüljön be, minél kevesebb koppintással.

**Kész:** 12-es rácsok indoklással, többféle kör, keresés, értékelés, jegyzet, „Újranézném”, „Visszahoznám”, polc, plakátfal, CSV, alapstatisztikák, az app tippje a körökre (apró sorban), meglepetések a kör végén.

**Állás:** a teljes napló letöltése kész (Állás fül; visszatöltő még nincs). Külső import nem cél. Katalóguson kívüli film felvétele későbbre maradt. A 12-es rács marad, és sok ismert film legyen benne.

A dizájn csiszolása ezzel párhuzamosan megy. Színvilág: egyelőre Esti mozi, később több választható.

### A rács ma

- Az első 96 film rögzített ismerkedő sor: korszakonként elosztva, ismert filmek, műfajilag vegyítve, rácsonként egy magyar filmmel.
- Utána a Vegyes mód hat kört váltogat: vegyes, téma, vegyes, folytatások, vegyes, képről.
- A vegyes rács: 11 legesélyesebb (rendezőnként és sorozatonként legfeljebb 2) és 1 véletlen. Üresen hagyott filmet nem kérdez vissza (a naplón 10-ből 0 bizonyult látottnak, a 3 „bizonytalan” helyen pedig 26% volt a találat).
- Az esélyt logisztikus regresszió adja: ismertség, sorozat, rendező, szereplők, műfaj, korszak, magyar vagy idegen nyelvű. A kiinduló súlyok kézzel becsültek, a válaszok igazítják őket.

**Mérés** a kezdő 9 rácson (103 válasz, 76% látott; minden rácsot csak az előzőkből becsülve): két film közül 78%-ban a látottat teszi előre, a puszta népszerűség 74%-ban. Kevés adat, és ismert filmekből áll, ezért csak jelzés.

**Gyengéi:** nem tudja, mely filmeket szokták ugyanazok az emberek látni; a hátralévő filmek becslése ismert filmekből következtet az ismeretlenekre (a kezdő adatokon kb. 4400, valószínűleg jócskán túlbecsül).

### Módszertan: nyitott

A keresés feladatleírása: `docs/modszer-prompt.md`. A külső válaszok a `docs/valaszok/` mappába kerülnek, kiértékelés előtt egyik irány sincs eldöntve. Követelmény: ne legyen fekete doboz. A logisztikus regresszió maradhat vagy hangolható.

Mérés a 2026-12-29-i naplón (jó sorrend, 50% a találgatás): mai modell 82%, csak népszerűség 83%, szálak (látott/kérdezett arány) 64%, szálak népszerűségi levonással 74%. A napló torz: a filmeket a mai modell választotta.

### Játékosság: ötletek, még nincs döntés

**Kész (helyben):** 5 körönként összegző két ténnyel, gombbal egy alkotó további filmjeihez.

Ötletek: album mint mellékmód, amit az app néha felajánl; gyors „melyiket néznéd meg újra?” az összegzőnél. Most a fő felfedezés csiszolása az első. Elv: jutalom ne a „láttam” számáért járjon.

## 2. Később

- Érdekes statisztikák, kimutatások a meglévő filmeken.
- Filmajánló.
- Elmélyülés: felidézési és kötődési pontok az egyes filmekhez (részletek a CLAUDE.md-ben).

## 3. Több felhasználó (1-2 barát, fix jelszavakkal)

A jelszavak a Cloudflare titkai közé kerülnek, nem a kódba. Előtte meg kell oldani:

- Külön napló személyenként; a mostani napló a helyén marad.
- A `Store` minden új tárba betölti a kezdő válaszokat (`seed-events.json`): ezt a tulajdonosra kell szűkíteni.
- A böngésző naplója személyenként külön kulcsba kerüljön, különben ugyanazon az eszközön váltva az egyik válaszai a másik naplójába töltődnek.
- A süti azonosítsa a felhasználót; a hibás belépések számlálója ne zárjon ki mindenkit.
- A modell kiinduló korszaksúlyai 1996-os születési évhez készültek.
- Az IMDb-adat személyes, nem kereskedelmi használatra szól: megosztás előtt a feltételeket ellenőrizni kell.
