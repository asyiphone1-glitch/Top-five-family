// Firebase מדומה לבדיקה האוטומטית (r20_navtest). רץ בדפדפן במקום הספריות של gstatic.
// שומר הכול בזיכרון (window.__FS), עם נתוני פתיחה מ-window.__SEED.
const S = (window.__FS = window.__FS || Object.assign({}, window.__SEED || {}));
const L = []; // {path, coll, cb}
const DEL = { __del: 1 };
const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const later = f => setTimeout(f, 0);
let autoN = 0;

export function initializeApp(cfg, name) { return { cfg, name }; }
const user = { uid: (window.__UID || 'test-uid') };
export function getAuth() { return { currentUser: user }; }
export function onAuthStateChanged(a, cb) { later(() => cb(user)); return () => {}; }
export function signInAnonymously() { return Promise.resolve({ user }); }

export function initializeFirestore() { return { fake: 1 }; }
export function getFirestore() { return { fake: 1 }; }
export function persistentLocalCache() { return {}; }
export function persistentMultipleTabManager() { return {}; }
export function disableNetwork() { return Promise.resolve(); }
export function enableNetwork() { return Promise.resolve(); }
export function deleteField() { return DEL; }

function join(base, parts) { return [...(base ? base.split('/') : []), ...parts.map(String)].filter(Boolean).join('/'); }
export function collection(b, ...parts) { const base = b && b.path ? b.path : ''; return { type: 'coll', path: join(base, parts) }; }
export function doc(b, ...parts) {
  const base = b && b.path ? b.path : '';
  if (b && b.type === 'coll' && !parts.length) parts = ['auto' + Date.now().toString(36) + (autoN++)];
  const p = join(base, parts);
  return { type: 'doc', path: p, id: p.split('/').pop() };
}
const parentOf = p => p.split('/').slice(0, -1).join('/');
function dsnap(path) {
  const v = S[path];
  return { id: path.split('/').pop(), ref: { path }, exists: () => v !== undefined, data: () => clone(v), get: k => (v || {})[k], metadata: { fromCache: false, hasPendingWrites: false } };
}
// where אמיתי (r49_phoneless): כמו Firestore, משווים רק ערכים מאותו סוג
const OPS = { '==': (a, b) => a === b, '>=': (a, b) => a >= b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '<': (a, b) => a < b };
const hit = (v, ws) => (ws || []).every(w => !w.f || (v && typeof v[w.f] === typeof w.v && OPS[w.op](v[w.f], w.v)));
function qsnap(coll, ws) {
  const docs = Object.keys(S).filter(k => parentOf(k) === coll && hit(S[k], ws)).sort().map(dsnap);
  return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), metadata: { fromCache: false, hasPendingWrites: false }, docChanges: () => docs.map(d => ({ type: 'added', doc: d })) };
}
function fire(path) {
  const par = parentOf(path);
  L.forEach(l => {
    if (l.dead) return;
    if (!l.coll && l.path === path) later(() => !l.dead && l.cb(dsnap(path)));
    if (l.coll && l.path === par) later(() => !l.dead && l.cb(qsnap(par, l.ws)));
  });
}
function apply(path, data, merge) {
  const cur = merge && S[path] ? clone(S[path]) : {};
  const walk = (o, d) => {
    Object.keys(d).forEach(k => {
      const v = d[k];
      if (v === DEL || (v && v.__del)) delete o[k];
      else if (merge && v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) walk(o[k], v);
      else o[k] = clone(v);
    });
  };
  walk(cur, data || {});
  // כמו Firestore: כתיבה שלא שינתה כלום לא שולחת עדכון למאזינים
  if (JSON.stringify(S[path]) === JSON.stringify(cur)) return;
  S[path] = cur;
  fire(path);
}
export function setDoc(ref, data, opt) { apply(ref.path, data, !!(opt && opt.merge)); return Promise.resolve(); }
export function updateDoc(ref, data) { apply(ref.path, data, true); return Promise.resolve(); }
export function addDoc(c, data) { const r = doc(c); apply(r.path, data, false); return Promise.resolve(r); }
export function deleteDoc(ref) { delete S[ref.path]; fire(ref.path); return Promise.resolve(); }
export function getDoc(ref) { return Promise.resolve(dsnap(ref.path)); }
export const getDocFromServer = getDoc;
export const getDocFromCache = getDoc;
export function getDocs(c) { return Promise.resolve(qsnap(c.path, c.ws)); }
export function query(c, ...ws) { return { type: 'coll', path: c.path, ws: [...(c.ws || []), ...ws] }; }
export function where(f, op, v) { return { f, op, v }; }
export function orderBy() { return {}; }
export function limit() { return {}; }
export function onSnapshot(ref, a, b, c) {
  let cb = a, err = b;
  if (a && typeof a === 'object' && typeof b === 'function') { cb = b; err = c; }
  const l = { path: ref.path, coll: ref.type === 'coll', ws: ref.ws, cb, err };
  L.push(l);
  // תקלות לבדיקה: __DENY = הקריאה נדחית, __HOLD = התשובה מתעכבת (במילישניות)
  if ((window.__DENY || {})[ref.path]) { later(() => { if (l.dead) return; l.dead = true; err && err({ code: 'permission-denied' }); }); return () => { l.dead = true; }; }
  const hold = (window.__HOLD || {})[ref.path];
  if (hold) { l.dead = true; let off = false; setTimeout(() => { if (off) return; l.dead = false; cb(dsnap(ref.path)); }, hold); return () => { off = true; l.dead = true; }; }
  later(() => !l.dead && cb(l.coll ? qsnap(ref.path, ref.ws) : dsnap(ref.path)));
  return () => { l.dead = true; };
}
export async function runTransaction(db, fn) {
  const tx = {
    get: r => Promise.resolve(dsnap(r.path)),
    set: (r, d, o) => { apply(r.path, d, !!(o && o.merge)); return tx; },
    update: (r, d) => { apply(r.path, d, true); return tx; },
    delete: r => { delete S[r.path]; fire(r.path); return tx; }
  };
  return fn(tx);
}
export function writeBatch() {
  const ops = [];
  const b = { set: (r, d, o) => (ops.push(() => apply(r.path, d, !!(o && o.merge))), b), update: (r, d) => (ops.push(() => apply(r.path, d, true)), b), delete: r => (ops.push(() => { delete S[r.path]; fire(r.path); }), b), commit: () => (ops.forEach(f => f()), Promise.resolve()) };
  return b;
}
export function serverTimestamp() { return Date.now(); }
// הפלת מאזין קיים, כמו שהשרת עושה
window.__KILL = path => L.filter(l => !l.dead && l.path === path).forEach(l => { l.dead = true; l.err && l.err({ code: 'permission-denied' }); });
window.__FIRE = fire;
