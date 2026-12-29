# Filmtár: célok és állapot

Frissítve: 2026-12-29. A sorrend a felhasználóé; a „Javaslat” jelölésű részek még nincsenek jóváhagyva.

## 1. Elsődleges cél: a lista felépítése

Minden valaha látott film kerüljön be, minél kevesebb koppintással.

**Kész:** 12-es rácsok indoklással, többféle kör, keresés, értékelés, jegyzet, „Újranézném”, „Visszahoznám”, polc, plakátfal, CSV, alapstatisztikák, fogadás a körökre.

**Javaslat, ebben a sorrendben:**

1. **A teljes napló letöltése.** Megírva, az Állás fülön. Mentés, és ezzel mérhető a valódi válaszokon a rács. Visszatöltő még nincs.
2. **A rács módszertana** (lásd lent).
3. **Katalóguson kívüli film felvétele**, és a katalógus rendszeres frissítése. Most 15 223 film van benne, sorozatok és rövidfilmek nélkül.
4. **Játékosság a lista szolgálatában** (lásd lent).

A dizájn csiszolása ezekkel párhuzamosan megy. Színvilág: egyelőre Esti mozi, később több választható.

### A rács ma

- Az első 96 film rögzített ismerkedő sor: korszakonként elosztva, ismert filmek, műfajilag vegyítve, rácsonként egy magyar filmmel.
- Utána a Vegyes mód hat kört váltogat: vegyes, téma, vegyes, folytatások, vegyes, képről.
- A vegyes rács: 11 legesélyesebb (rendezőnként és sorozatonként legfeljebb 2) és 1 véletlen. Üresen hagyott filmet nem kérdez vissza (a naplón 10-ből 0 bizonyult látottnak, a 3 „bizonytalan” helyen pedig 26% volt a találat).
- Az esélyt logisztikus regresszió adja: ismertség, sorozat, rendező, szereplők, műfaj, korszak, magyar vagy idegen nyelvű. A kiinduló súlyok kézzel becsültek, a válaszok igazítják őket.

**Mérés** a kezdő 9 rácson (103 válasz, 76% látott; minden rácsot csak az előzőkből becsülve): két film közül 78%-ban a látottat teszi előre, a puszta népszerűség 74%-ban. Kevés adat, és ismert filmekből áll, ezért csak jelzés.

**Gyengéi:** nem tudja, mely filmeket szokták ugyanazok az emberek látni; a hátralévő filmek becslése ismert filmekből következtet az ismeretlenekre (a kezdő adatokon kb. 4400, valószínűleg jócskán túlbecsül).

### Javasolt módszertan: szálak (jóváhagyásra vár)

Felhasználói döntés: ne legyen fekete doboz, a szabály legyen végigkövethető. Az együttnézési adat (MovieLens) egyelőre elvetve.

- **Szál:** összetartozó filmek ismertség szerinti sora. Három fajta: sorozat, ember (rendező vagy szereplő), mező (műfaj × évtized).
- **Nyitás:** sorozat 1, ember 3 látott film után; a mezők kezdettől nyitva.
- **Sorrend:** (látott + 1) / (kérdezett + 2), a legmagasabb arányú szál következik.
- **Pihenés:** ha egy szál utolsó 5 kérdéséből legfeljebb 1 látott volt. Új látott film újranyitja. Ha minden szál pihen, a lista nagyjából kész.
- **Rács:** 4 sorozatból, 3 embertől, 4 mezőből, 1 a legkevésbé kérdezett mezőből. Üres hely mezőből telik fel.
- **Ellenőrzés:** élesben felváltva fut a régi és az új rács, és a rácsonkénti látott filmek számát hasonlítjuk össze.

A számok kiinduló értékek. Többlépéses gráfbejárás nem kell: a kezdő válaszok 78 látott filmjéből 2 lépésben a katalógus 78%-a elérhető, így a távolság alig szűr.

Mérés a kezdő 103 válaszon (sorrend, 50% a találgatás): mai modell 78%, népszerűség 74%, egyszerű kézi pontozás 69%, véletlen séta a gráfon 64%. Kevés adat, a mai és a kézi közti különbség lehet véletlen.

### Javasolt játékosság

- **Térkép:** évtized × műfaj mezők, amelyek a feltárás arányában színeződnek.
- **Szintek a modellnek:** területenként mutatja, mennyire ismer már; a cél, hogy megtanítsd.
- **Vadászat:** rövid, célzott kör, például „találj öt filmet a 90-es évekből”.
- **Fordított fogadás:** te tippeled meg, hányat láttál, mielőtt a rácsot megnéznéd.

Elv: soha ne a „láttam” száma érjen pontot, mert az hamis jelölésre csábít. A „nem láttam” ugyanannyit ér.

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
