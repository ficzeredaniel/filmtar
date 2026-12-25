"""Katalógus az IMDb nem kereskedelmi adatfájljaiból.

Használat: python3 build_catalog.py <imdb-mappa> <kimenet.json>
A mappában kell lennie: title.basics, title.ratings, title.akas, title.principals,
name.basics (.tsv.gz), forrás: https://datasets.imdbws.com
"""
import gzip, json, re, sys
from collections import defaultdict

SIZE = 15000          # ennyi film kerül be a szavazatszám alapján
HU_MIN_VOTES = 200    # ennyi szavazat fölött minden magyar film bekerül
src, out = sys.argv[1].rstrip('/') + '/', sys.argv[2]


def rows(name):
    with gzip.open(src + name + '.tsv.gz', 'rt', encoding='utf8') as h:
        next(h)
        for line in h:
            yield line.rstrip('\n').split('\t')


votes = {r[0]: (int(r[2]), float(r[1])) for r in rows('title.ratings') if int(r[2]) >= HU_MIN_VOTES}
film = {}
for r in rows('title.basics'):
    if r[0] in votes and r[1] in ('movie', 'tvMovie', 'video') and r[4] == '0' and r[5] != '\\N':
        genres = [] if r[8] == '\\N' else r[8].split(',')
        if 'Short' in genres:
            continue
        film[r[0]] = dict(primary=r[2], orig=r[3], year=int(r[5]), min=0 if r[7] == '\\N' else int(r[7]),
                          genres=genres, votes=votes[r[0]][0], rating=votes[r[0]][1])

akas = defaultdict(list)
for r in rows('title.akas'):
    if r[0] in film:
        akas[r[0]].append((int(r[1]), r[2], r[3], r[4], r[5], r[6]))

BAD = ('working', 'alternative', 'festival', 'video', 'dvd')


def pick(alts, region, lang=None):
    """Az adott régió legjobb címe: a hivatalos megjelenített cím előnyben."""
    c = [a for a in alts if a[2] == region and (lang is None or a[3] in (lang, '\\N')) and not any(b in a[4] for b in BAD)]
    c.sort(key=lambda a: ('imdbDisplay' not in a[4], a[5] != '\\N', a[0]))
    return c[0][1] if c else None


hungarian = set()
for k, f in film.items():
    al = akas[k]
    f['hu'] = pick(al, 'HU')
    f['en'] = pick(al, 'US', 'en') or pick(al, 'XWW', 'en') or pick(al, 'GB', 'en') or f['primary']
    # Magyar film: az eredeti címet a magyar címlistán kívül más ország nem használja.
    users = {a[2] for a in al if a[1].casefold() == f['orig'].casefold() and a[2] not in ('\\N', 'HU')}
    if f['hu'] and f['hu'].casefold() == f['orig'].casefold() and not users and f['en'].casefold() != f['orig'].casefold():
        hungarian.add(k)

keep = set(sorted(film, key=lambda k: -film[k]['votes'])[:SIZE]) | hungarian
people = defaultdict(lambda: ([], []))
for r in rows('title.principals'):
    if r[0] in keep:
        d, c = people[r[0]]
        if r[3] == 'director' and len(d) < 2:
            d.append(r[2])
        elif r[3] in ('actor', 'actress') and len(c) < 5:
            c.append(r[2])
need = {n for d, c in people.values() for n in d + c}
name = {r[0]: r[1] for r in rows('name.basics') if r[0] in need}

order = sorted(keep, key=lambda k: -film[k]['votes'])
used = sorted(n for n in need if n in name)
pix = {n: i for i, n in enumerate(used)}
genres = sorted({g for k in keep for g in film[k]['genres']})

# Filmsorozat: közös címkezdet és legalább egy közös alkotó vagy szereplő.
ROMAN = re.compile(r'\b(part|chapter|vol|volume|episode)\b.*$|\b([ivx]+|\d+)$')
STOP = {'the', 'a', 'an', 'of', 'and', 'in', 'my', 'le', 'la', 'el'}


def key(title):
    t = re.sub(r"[^\w\s:]", '', title.casefold())
    t = ROMAN.sub('', t.split(':')[0].strip()).strip()
    w = t.split()
    while w and w[0] in STOP:
        w.pop(0)
    return w


parent = {k: k for k in keep}


def find(x):
    while parent[x] != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x


buckets = defaultdict(list)
for k in order:
    w = key(film[k]['en'])
    if w:
        buckets[w[0]].append((k, w))
for b in buckets.values():
    if len(b) > 400:
        continue
    for i, (k, w) in enumerate(b):
        pk = set(people[k][0] + people[k][1])
        for k2, w2 in b[:i]:
            n = min(len(w), len(w2), 2)
            shared = len(pk & set(people[k2][0] + people[k2][1]))
            if w[:n] == w2[:n] and shared >= (1 if n == 2 or w == w2 else 2):
                parent[find(k)] = find(k2)
size = defaultdict(int)
for k in keep:
    size[find(k)] += 1
sid = {}

rowsout = []
for k in order:
    f = film[k]
    root = find(k)
    s = sid.setdefault(root, len(sid) + 1) if size[root] > 1 else 0
    en, hu, orig = f['en'], f['hu'] or '', f['orig']
    d, c = people[k]
    rowsout.append([int(k[2:]), hu, '' if en == hu else en, '' if orig in (hu, en) else orig, f['year'], f['min'],
                    [genres.index(g) for g in f['genres']], f['votes'], f['rating'],
                    [pix[n] for n in d if n in pix], [pix[n] for n in c if n in pix], s, 1 if k in hungarian else 0])
# A lap rekordonként egy sort olvas; a nevek és műfajok külön fájlban vannak.
with open(out + 'films.json', 'w', encoding='utf8') as h:
    h.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rowsout) + '\n]\n')
with open(out + 'names.json', 'w', encoding='utf8') as h:
    h.write('[\n' + ',\n'.join(json.dumps(name[n], ensure_ascii=False) for n in used) + '\n]\n')
with open(out + 'genres.json', 'w', encoding='utf8') as h:
    json.dump(genres, h)
print('film', len(order), '| magyar', len(hungarian), '| magyar címmel', sum(bool(film[k]['hu']) for k in order),
      '| külön eredeti cím', sum(bool(r[3]) for r in rowsout), '| sorozatban', sum(bool(r[11]) for r in rowsout), '| név', len(used))
