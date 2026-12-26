// A napló egy eseménye: a mezők jelentését lásd az app/model.js replay() függvényénél.
const int = v => Number.isSafeInteger(v) && v >= 0;
const pairs = (v, ok) => v === undefined || (Array.isArray(v) && v.length <= 500 && v.every(p => Array.isArray(p) && p.length === 2 && int(p[0]) && ok(p[1])));
const ids = v => v === undefined || (Array.isArray(v) && v.length <= 20000 && v.every(int));
const flag = v => v === 0 || v === 1, NOTE_MAX = 4000; // ugyanennyi az app/app.js-ben is
const KINDS = new Set(['grid', 'undo', 'set', 'type', 'rate', 'found', 'note', 'flag']);

export function validEvent(e) {
  return !!e && typeof e === 'object' && typeof e.id === 'string' && /^[a-z0-9-]{3,40}$/.test(e.id) && int(e.t) && KINDS.has(e.k)
    && (e.m === undefined || (typeof e.m === 'string' && e.m.length <= 60))
    && (e.g === undefined || (int(e.g) && e.g <= 500)) // az app tippje a körre
    && pairs(e.a, v => [-1, 0, 1, 2].includes(v)) && pairs(e.r, v => [0, 1, 2, 3].includes(v)) && ids(e.h) && ids(e.f)
    && pairs(e.n, v => typeof v === 'string' && v.length <= NOTE_MAX) && pairs(e.w, flag) && pairs(e.b, flag)
    && (['rate', 'found', 'note', 'flag'].includes(e.k) || Array.isArray(e.a));
}
