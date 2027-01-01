// yaya: שולח התראות לטלפונים. רץ ב-GitHub Actions כל 5 דקות.
// קורא משימות ותורנויות מ-Firestore, ושולח למי שהגיע הזמן שלו.
import webpush from 'web-push';
import fs from 'node:fs';
import crypto from 'node:crypto';

const API_KEY = 'AIzaSyDo6MslDuYf2izjnZuzQfNxJ7WsXbV4hFE';
const PROJECT = 'y-task-ce5ba';
const VAPID_PUB = 'BP2DfRuPoADshH2Pa1jkpdeTA0id0OvlMayYX1E7G5oDirf1hOK9jccPk7ttX0cQeiXWhYyNQU1ZcKcFlSo1hig';
const SITE = 'https://asyiphone1-glitch.github.io/Top-five-family/';
const TZ = 'Asia/Jerusalem';
let WINDOW = 45 * 60e3;            // שולחים עד 45 דקות אחרי הזמן. אם ההרצה הקודמת הייתה מזמן, משלימים מה שפוספס (עד 3 שעות)
const KIDS = ['ziv', 'roni', 'hili', 'aviv'];
const NOFOOD_FRI = ['ziv', 'roni', 'hili'];
const DOGT = { m: [7, 0, 'בוקר'], s: [14, 0, 'אחרי בית הספר'], l: [12, 30, '12:30'], a: [17, 0, '17:00'], c: [19, 0, '19:00'], b: [20, 30, '20:30'], n: [22, 0, '22:00'] };
const ADV0 = { r30_alert: 'yes', r_dogring: 'yes', r_pre10: 'yes', r24_wx_rain: 'yes', r24_wx_layer: 'yes', r24_wx_hot: 'yes', r24_wx_wind: 'yes', r32_prepnudge: 'yes', r32_preppoints: 'yes' };
const STATE = '.state/rt';
const RT_ENC = 'push/rt.enc';     // עותק מוצפן של החיבור, למקרה שהזיכרון של GitHub נמחק (r7_server)
const DRY = process.env.DRY_RUN === '1';

const CODE = String(process.env.FAMILY_CODE || '').trim().toLowerCase().replace(/\s+/g, '');
const PRIV = String(process.env.VAPID_PRIVATE || '').trim();
if (!CODE || !PRIV) { console.log('חסרים FAMILY_CODE או VAPID_PRIVATE בהגדרות הסודות של GitHub.'); process.exit(1); }
webpush.setVapidDetails(SITE, VAPID_PUB, PRIV);

const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
let QUOTA = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// תקלת רשת אחת לא מבטלת את כל ההרצה: עד 3 ניסיונות (r7_server)
async function net(u, o) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u, o);
      if ((r.status >= 500 || r.status === 429) && i < 2) { await sleep(1500 * (i + 1)); continue; }
      // r49_quotaguard: 429 מ-Firestore גם אחרי 3 ניסיונות = המכסה היומית נגמרה
      if (r.status === 429 && String(u).startsWith(BASE)) QUOTA = true;
      // r52_rdcount (30/12/2026): כללי האבטחה קוראים את רישום השרת (dev) בכל בקשה, וזו עוד קריאה מהמכסה
      if (r.ok && String(u).startsWith(BASE)) RD++;
      return r;
    } catch (e) { if (i >= 2) throw e; await sleep(1500 * (i + 1)); }
  }
}
// החיבור נשמר גם מוצפן במאגר. המפתח נגזר מהסוד של GitHub, אז בלי הסוד אי אפשר לפענח אותו
const rtKey = () => crypto.createHash('sha256').update('yaya-rt:' + PRIV).digest();
function rtSeal(rt) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', rtKey(), iv);
  const b = Buffer.concat([c.update(rt, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64');
}
function rtOpen(s) {
  try { const b = Buffer.from(s.trim(), 'base64'), d = crypto.createDecipheriv('aes-256-gcm', rtKey(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); }
  catch (e) { return null; }
}
let token = null;

async function signIn() {
  const cand = [];
  try { cand.push(stateRead(STATE)); } catch (e) {}
  try { const x = rtOpen(fs.readFileSync(RT_ENC, 'utf8')); if (x) cand.push(x); } catch (e) {}
  for (const rt of [...new Set(cand.filter(Boolean))]) {
    const r = await net(`https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rt)
    });
    if (r.ok) { const j = await r.json(); token = j.id_token; save(j.refresh_token); return; }
    // תקלה זמנית בשרת של גוגל: לא פותחים חשבון חדש (שהיה נועל את השרת בחוץ), מנסים בהרצה הבאה
    if (r.status >= 500 || r.status === 429) throw new Error('כניסה ל-Firebase נכשלה זמנית: ' + r.status);
  }
  const r = await net(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}'
  });
  if (!r.ok) throw new Error('כניסה ל-Firebase נכשלה: ' + r.status + ' ' + await r.text());
  const j = await r.json(); token = j.idToken; save(j.refreshToken);
}
// sec_cache (18.11.2026, אושר): גם המטמון של GitHub (.state) נשמר מוצפן. במאגר פומבי, Pull Request מבחוץ
// יכול לשחזר מטמון, ובלי הצפנה היה מקבל את החיבור של השרת. קובץ ישן לא מוצפן נקרא פעם אחת ומוחלף.
function stateRead(f) { const raw = fs.readFileSync(f, 'utf8').trim(); return rtOpen(raw) || (/^[A-Za-z0-9_-]{40,}$/.test(raw) ? raw : ''); }
function stateWrite(f, rt) { try { fs.mkdirSync('.state', { recursive: true }); fs.writeFileSync(f, rtSeal(rt)); } catch (e) {} }
function save(rt) {
  stateWrite(STATE, rt);
  // מעדכנים את העותק המוצפן רק כשהחיבור השתנה (ה-workflow שומר אותו במאגר)
  let old = null; try { old = rtOpen(fs.readFileSync(RT_ENC, 'utf8')); } catch (e) {}
  if (old !== rt && !DRY) try { fs.writeFileSync(RT_ENC, rtSeal(rt) + '\n'); } catch (e) {}
}

const H = () => ({ Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' });
const enc = s => s.split('/').map(encodeURIComponent).join('/');

function val(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('mapValue' in v) return obj(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  return null;
}
const obj = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, val(v)]));
const idOf = d => d.name.split('/').pop();

// r7_quota (18/12/2026): ספירת קריאות אמיתית (מסמכים שנקראו). נשמר ב-prefs/health כסכום יומי – מול מכסה של 50 אלף
let RD = 0;
// r49_srvless (26/12/2026): אותו מסמך לא נקרא פעמיים באותה ריצה. כל כתיבה שלנו למסמך מוחקת את העותק
const MEMO = new Map();
async function getDoc(path) {
  if (!MEMO.has(path)) { const q = readDoc(path); MEMO.set(path, q); q.catch(() => MEMO.delete(path)); }
  const d = await MEMO.get(path);
  return d === null ? null : structuredClone(d);
}
async function readDoc(path) {
  RD++;
  const r = await net(`${BASE}/${enc(path)}`, { headers: H() });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('קריאה נכשלה ' + path + ': ' + r.status);
  return obj((await r.json()).fields);
}
async function list(path) {
  const out = []; let pt = '';
  for (let i = 0; i < 20; i++) {
    const r = await net(`${BASE}/${enc(path)}?pageSize=300${pt ? '&pageToken=' + encodeURIComponent(pt) : ''}`, { headers: H() });
    if (!r.ok) throw new Error('קריאה נכשלה ' + path + ': ' + r.status);
    const j = await r.json();
    (j.documents || []).forEach(d => out.push(Object.assign({ id: idOf(d) }, obj(d.fields))));
    RD += Math.max(1, (j.documents || []).length);
    if (!j.nextPageToken) break; pt = j.nextPageToken;
  }
  return out;
}
async function put(path, data) {
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) }]));
  if (DRY) return true;
  MEMO.delete(path);
  const r = await net(`${BASE}/${enc(path)}`, { method: 'PATCH', headers: H(), body: JSON.stringify({ fields }) });
  return r.ok;
}
// r39_meetfix (25/12/2026): מעדכן רק את השדות שנשלחו. שאר המסמך נשאר כמו שהוא
async function patch(path, data) {
  if (DRY) return true;
  MEMO.delete(path);
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }]));
  const r = await net(`${BASE}/${enc(path)}?${Object.keys(data).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: H(), body: JSON.stringify({ fields }) });
  return r.ok;
}
// r8_repeat: יצירה רק אם המסמך עוד לא קיים (409 = כבר קיים). כך השרת והאפליקציה לא דורסים זה את זה
async function create(path, data) {
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) }]));
  if (DRY) return true;
  MEMO.delete(path);
  const i = path.lastIndexOf('/');
  const r = await net(`${BASE}/${enc(path.slice(0, i))}?documentId=${encodeURIComponent(path.slice(i + 1))}`, { method: 'POST', headers: H(), body: JSON.stringify({ fields }) });
  return r.ok;
}
async function del(path) { MEMO.delete(path); if (!DRY) await net(`${BASE}/${enc(path)}`, { method: 'DELETE', headers: H() }).catch(() => {}); }
// קריאה חסכונית (r7_quota): רק מסמכים ששדה אחד שלהם עומד בתנאי, במקום כל האוסף
// 25/12/2026: ערך כן/לא נשלח כטקסט, ולכן סיכום הבוקר (jobs.done = false) אף פעם לא מצא משימות
const fv = v => typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(Math.round(v)) } : { stringValue: String(v) };
async function query(col, field, op, value, max) {
  const flt = (o, v) => ({ fieldFilter: { field: { fieldPath: field }, op: o, value: fv(v) } });
  const r = await net(`${BASE}/${enc('families/' + CODE)}:runQuery`, {
    method: 'POST', headers: H(),
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], where: max === undefined ? flt(op, value) : { compositeFilter: { op: 'AND', filters: [flt(op, value), flt('LESS_THAN_OR_EQUAL', max)] } } } })
  });
  if (!r.ok) throw new Error('קריאה נכשלה ' + col + ': ' + r.status);
  const qd = (await r.json()).filter(x => x.document); RD += Math.max(1, qd.length);
  return qd.map(x => Object.assign({ id: idOf(x.document) }, obj(x.document.fields)));
}

// ---- שעון ישראל ----
function parts(t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' })
    .formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}
function localToUtc(y, m, d, h, mi) {
  let g = Date.UTC(y, m - 1, d, h, mi);
  for (let i = 0; i < 2; i++) { const p = parts(g); g -= Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Date.UTC(y, m - 1, d, h, mi); }
  return g;
}
const ymd = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');

// r49_quotaguard: המכסה של Firebase מתאפסת בחצות של קליפורניה (בדרך כלל 10:00 בישראל). "יום מכסה" נספר לפי זה
const quotaDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));

// ---- שבת: אין שום התראה מכניסת שבת (30 דק׳ לפני השקיעה בשישי) עד צאת שבת (45 דק׳ אחרי השקיעה בשבת), לפי פתח תקווה ----
function sunsetMs(y, m, d) {
  const lat = 32.09, lng = 34.88, r = Math.PI / 180;
  const jd = Date.UTC(y, m - 1, d, 12) / 864e5 + 2440587.5, n = Math.round(jd - 2451545 + 0.0008), J = n - lng / 360;
  const M = (357.5291 + 0.98560028 * J) % 360, C = 1.9148 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r);
  const L = (M + C + 282.9372) % 360, Jt = 2451545 + J + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * L * r);
  const sd = Math.sin(L * r) * Math.sin(23.44 * r), cd = Math.cos(Math.asin(sd));
  const w = Math.acos((Math.sin(-0.833 * r) - Math.sin(lat * r) * sd) / (Math.cos(lat * r) * cd)) / r;
  return Math.round((Jt + w / 360 - 2440587.5) * 864e5);
}
const SH_IN = 30 * 60e3, SH_OUT = 45 * 60e3;
// r13_shabsrc (18/12/2026, אבא: "הכול לפי תל אביב"): בשישי ובשבת השרת משתמש בזמני Hebcal לתל אביב (הדלקת נרות והבדלה),
// כמו הטאבלט והאפליקציה. נשמר ב-prefs/shabt. אם Hebcal לא זמין – החישוב לפי השקיעה (30 דק׳ לפני / 45 אחרי)
let SHT = null;
async function loadShabTimes(F, now) {
  const p = parts(now); if (p.wd !== 5 && p.wd !== 6) return;
  const cur = await getDoc(F + '/prefs/shabt').catch(() => null);
  if (cur && Number(cur.c) && Number(cur.hv) && now >= Number(cur.c) - 36 * 3600e3 && now <= Number(cur.hv) + 12 * 3600e3) { SHT = { c: Number(cur.c), hv: Number(cur.hv) }; return; }
  try {
    const r = await fetch('https://www.hebcal.com/shabbat?cfg=json&geonameid=293397&M=on');
    const j = r.ok ? await r.json() : null, it = (j && j.items) || [];
    const c = it.find(x => x.category === 'candles'), hv = it.find(x => x.category === 'havdalah');
    if (c && hv) { SHT = { c: Date.parse(c.date), hv: Date.parse(hv.date) }; await put(F + '/prefs/shabt', { c: SHT.c, hv: SHT.hv, at: now }).catch(() => {}); console.log('זמני שבת (תל אביב) נטענו'); }
  } catch (e) {}
}
function shabbatAt(t) {
  if (SHT && t >= SHT.c - 36 * 3600e3 && t <= SHT.hv + 12 * 3600e3) return t >= SHT.c && t < SHT.hv;
  const p = parts(t);
  if (p.wd === 5) return t >= sunsetMs(p.y, p.m, p.d) - SH_IN;
  if (p.wd === 6) return t < sunsetMs(p.y, p.m, p.d) + SH_OUT;
  return false;
}
// כמה שניות נשארו עד כניסת שבת (כדי שהתראה שנשלחה לפני שבת לא תגיע באיחור בתוך שבת)
function secsToShabbat(t) {
  if (SHT && t < SHT.c && SHT.c - t < 36 * 3600e3) return Math.max(60, Math.floor((SHT.c - t) / 1000));
  const p = parts(t); if (p.wd !== 5) return Infinity;
  return Math.max(60, Math.floor((sunsetMs(p.y, p.m, p.d) - SH_IN - t) / 1000));
}

// ---- גיבוי לילי (r5_autobk): כל לילה אחרי 03:00, נשמר בתוך מסד הנתונים הנעול, 14 לילות אחרונים ----
// r8_backup (16/12/2026): גם הפידבק והצל"שים (notes)
// r29 (15/12/2026): גם תיבת האוצר, מחיאות, סקר הדופק והאסימונים. "חדר המפגש" (room) לא נכנס לגיבוי: ההורים חסומים ממנו
const BK_COLS = ['people', 'jobs', 'rep', 'swaps', 'weeks', 'prefs', 'shop', 'cal', 'caltm', 'food', 'priv', 'share', 'quotes', 'thanks', 'radar', 'status', 'box', 'cheers', 'pulse', 'tokens', 'notes', 'shabp', 'askbook', 'recipes', 'stories', 'strengths', 'jar'];
const BK_KEEP = 14, BK_CHUNK = 250000;
async function nightly(F, now) {
  const p = parts(now);
  // r49_quotaguard: גיבוי שלא נשמר בלילה (למשל כי המכסה נגמרה) מושלם אחרי שהיא חוזרת, 10:00–13:00
  if (p.h < 3 || (p.h >= 6 && p.h < 10) || p.h >= 13) return;
  const day = ymd(p.y, p.m, p.d);
  const mk = await getDoc(F + '/prefs/bkmark');
  if (mk && mk.date === day) return;
  const out = { app: 'yaya', v: 1, at: now, data: {} };
  for (const c of BK_COLS) {
    out.data[c] = {};
    for (const d of await list(F + '/' + c).catch(e => { if (c === 'priv' || c === 'share') return []; throw e; })) { const id = d.id; delete d.id; out.data[c][id] = d; }
  }
  const js = JSON.stringify(out), n = Math.max(1, Math.ceil(js.length / BK_CHUNK));
  const cnt = Object.values(out.data).reduce((a, x) => a + Object.keys(x).length, 0);
  for (let i = 0; i < n; i++) await put(`${F}/bk/${day}_${i}`, { date: day, at: now, part: i, parts: n, items: cnt, json: js.slice(i * BK_CHUNK, (i + 1) * BK_CHUNK) });
  const days = [...new Set([...String((mk && mk.days) || '').split(',').filter(Boolean), day])].sort().reverse();
  for (const old of days.slice(BK_KEEP)) for (let i = 0; i < 20; i++) await del(`${F}/bk/${old}_${i}`);
  await put(F + '/prefs/bkmark', { date: day, at: now, items: cnt, days: days.slice(0, BK_KEEP).join(','), wk: Number(mk && mk.wk) || 0 });
  console.log('גיבוי לילי נשמר:', day, cnt, 'פריטים');
  // r15_offsite (16/12/2026, אבא אישר): פעם בשבוע (שישי, או אם עברו 7 ימים) עותק מוצפן מחוץ ל-Firebase, בענף bk-weekly.
  // מפתח: PBKDF2 מהקוד המשפחתי (לא נמצא במאגר). רק מי שמכיר את הקוד יכול לפתוח
  const wk = Number(mk && mk.wk) || 0;
  if (p.wd === 5 || now - wk > 7 * 864e5) {
    const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
    const key = crypto.pbkdf2Sync(CODE, salt, 200000, 32, 'sha256');
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([c.update(Buffer.from(js, 'utf8')), c.final(), c.getAuthTag()]);
    fs.mkdirSync('.bkweekly', { recursive: true });
    fs.writeFileSync(`.bkweekly/yaya-${day}.enc`, JSON.stringify({ app: 'yaya', v: 1, date: day, items: cnt, s: salt.toString('base64'), i: iv.toString('base64'), d: enc.toString('base64') }));
    await put(F + '/prefs/bkmark', { date: day, at: now, items: cnt, days: days.slice(0, BK_KEEP).join(','), wk: now });
    console.log('גיבוי שבועי מוצפן מוכן:', day);
  }
}

// r54_shopcopy (אבא, 1/1/2027): עותק לקריאה בלבד של רשימת הקניות, בשביל Claude. פעם בשעה (06:00–23:00) או לפי בקשה.
// מוצפן במפתח הציבורי push/shopcopy.pub (RSA-OAEP + AES-GCM). המפתח הפרטי לא נמצא במאגר ולא ב-GitHub, רק אצל Claude.
// השרת רק קורא את הרשימה, לא משנה אותה. התוכן לא נכתב ללוג ולא ל-Firebase. נשמר בענף shop-copy (קומיט אחד, בלי היסטוריה)
const SHOPN = { veg: 'ירקות', fruit: 'פירות', bread: 'לחם ומאפים', dairy: 'מוצרי חלב וביצים', meat: 'בשר, עוף ודגים', deli: 'נקניקים ומעדנייה', frozen: 'קפואים', dry: 'פסטה, אורז וקטניות', cans: 'שימורים, רטבים וממרחים', bake: 'אפייה, תבלינים ושמנים', break: 'דגני בוקר, קפה ותה', snack: 'חטיפים וממתקים', drink: 'משקאות', clean: 'ניקיון וכביסה', hyg: 'טואלטיקה והיגיינה', paper: 'נייר וחד-פעמי', pet: 'ללוני', other: 'שונות' };
const SHOP_WHO = { dad: 'אבא', mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
async function shopCopy(F, now) {
  const ask = process.env.SHOP_COPY === '1', p = parts(now);
  if (!ask && (p.h < 6 || p.h >= 23 || p.mi >= 15)) return;
  const items = (await list(F + '/shop')).map(x => ({ t: String(x.t || ''), c: SHOPN[x.c] || 'שונות', got: x.got === true, by: SHOP_WHO[x.by] || '', at: Number(x.at) || 0 }))
    .filter(x => x.t).sort((a, b) => (a.got - b.got) || a.c.localeCompare(b.c, 'he') || (a.at - b.at));
  const hash = crypto.createHash('sha256').update(JSON.stringify(items)).digest('hex');
  let prev = ''; try { prev = fs.readFileSync('.state/shophash', 'utf8').trim(); } catch (e) {}
  if (!ask && prev === hash) return;
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const d = Buffer.concat([c.update(JSON.stringify({ app: 'yaya', v: 1, at: now, items }), 'utf8'), c.final(), c.getAuthTag()]);
  const k = crypto.publicEncrypt({ key: fs.readFileSync('push/shopcopy.pub', 'utf8'), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key);
  fs.mkdirSync('.shopcopy', { recursive: true });
  fs.writeFileSync('.shopcopy/shop.enc', JSON.stringify({ app: 'yaya-shop', v: 1, at: now, k: k.toString('base64'), i: iv.toString('base64'), d: d.toString('base64') }));
  fs.mkdirSync('.state', { recursive: true }); fs.writeFileSync('.state/shophash', hash);
  console.log('עותק מוצפן של רשימת הקניות מוכן');
}

// ---- בחינות מ-teach-me (קריאה בלבד). אם הקריאה נכשלת, משתמשים בעותק שהאפליקציה שומרת ב-prefs/tmex ----
const TM_KEY = 'AIzaSyAkpMP6QkJZS67fOvVwP3yeuz-gMu1150Q', TM_PROJECT = 'teach-me-cd228', TM_STATE = '.state/tmrt';
const TMSUBJ = { math: 'חשבון', torah: 'תורה', lit: 'ספרות', eng: 'אנגלית', hist: 'היסטוריה', heb: 'הבעה', dict: 'הכתבה באנגלית', kesher: 'קשרים לוגיים' };
const tmPid = id => /^dict-base-/.test(id) ? id.slice(10) : id.replace(/^up-/, '').split('-')[0];
async function tmExams() {
  let tk = null, rt = null, uid = null;
  try { rt = stateRead(TM_STATE) || null; } catch (e) {}
  const keep = r => stateWrite(TM_STATE, r);
  if (rt) {
    const r = await net(`https://securetoken.googleapis.com/v1/token?key=${TM_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rt) });
    if (r.ok) { const j = await r.json(); tk = j.id_token; uid = j.user_id; keep(j.refresh_token); }
  }
  if (!tk) {
    const r = await net(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${TM_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
    if (!r.ok) throw new Error('teach-me sign-in ' + r.status);
    const j = await r.json(); tk = j.idToken; uid = j.localId; keep(j.refreshToken);
  }
  const TB = `https://firestore.googleapis.com/v1/projects/${TM_PROJECT}/databases/(default)/documents`;
  // 18.11.2026: teach-me ננעל לטלפונים מאושרים. השרת נרשם שם פעם אחת (dev/{uid}), ואבא מאשר ברשימת הטלפונים של teach-me
  if (uid) try {
    const DH = { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' };
    const g = await net(`${TB}/dev/${uid}`, { headers: DH });
    if (g.status === 404) {
      const mk = ok => net(`${TB}/dev/${uid}?currentDocument.exists=false`, { method: 'PATCH', headers: DH, body: JSON.stringify({ fields: { ok: { booleanValue: ok }, kind: { stringValue: 'שרת ההתראות' }, who: { stringValue: 'yaya' }, at: { integerValue: String(Date.now()) } } }) });
      if (!(await mk(true)).ok) { await mk(false); console.log('teach-me: השרת של yaya מחכה לאישור ברשימת הטלפונים של teach-me'); }
    }
  } catch (e) {}
  const un = x => { if (x && typeof x.j === 'string') { try { return JSON.parse(x.j); } catch (e) {} } return x || {}; };
  const r = await net(`${TB}/meta/examDates`, { headers: { Authorization: 'Bearer ' + tk } });
  if (!r.ok) throw new Error('teach-me examDates ' + r.status);
  const dates = un(obj((await r.json()).fields)).dates || {};
  const info = {};
  try {
    let pt = '';
    for (let i = 0; i < 20; i++) {
      const u = await net(`${TB}/uploads?pageSize=300${pt ? '&pageToken=' + encodeURIComponent(pt) : ''}`, { headers: { Authorization: 'Bearer ' + tk } });
      if (!u.ok) break;
      const j = await u.json();
      for (const d of j.documents || []) { const x = un(obj(d.fields)), ne = x && x.newExam; if (ne && ne.id) info[ne.id] = { pid: x.pid, subj: ne.subj, hide: !!x.hide }; }
      if (!j.nextPageToken) break; pt = j.nextPageToken;
    }
  } catch (e) {}
  const out = [];
  for (const id in dates) {
    const v = dates[id]; if (!v || !/^\d{4}-\d\d-\d\d$/.test(v)) continue;
    const u = info[id]; if (u && u.hide) continue;
    const pid = (u && u.pid) || tmPid(id); if (!KIDS.includes(pid)) continue;
    const subj = (u && u.subj) || (/^dict-/.test(id) ? 'dict' : /^up-/.test(id) ? '' : (id.split('-')[1] || ''));
    out.push({ id, pid, date: v, subj });
  }
  return out;
}

// תזכורת לבחינה: יומיים לפני, ב-16:00, פונה לבת בשמה. נוסח אחר בכל פעם
const EXAM_MSG = [
  (n, x, d) => `${n} יקרה, תזכרי שעוד יומיים, ${d}, יש לך ${x}. אין לנו ספק שאת מתכוננת אליה. אם צריך עזרה או כל דבר אחר, אבא ואמא פה בשבילך 💛`,
  (n, x, d) => `היי ${n} 🌟 ${d} מחכה לך ${x}. יש לך עוד יומיים להתכונן, ואנחנו בטוחים שתצליחי. צריכה עזרה? אבא ואמא כאן.`,
  (n, x, d) => `${n} שלנו, עוד יומיים (${d}) ${x}. את חרוצה ואנחנו גאים בך. אם בא לך לעבור על החומר ביחד, רק תגידי 📚`,
  (n, x, d) => `${n} מתוקה, רק להזכיר: ${d} יש לך ${x}. קצת חזרה כל יום ואת שם 💪 אבא ואמא פה לכל שאלה.`,
  (n, x, d) => `${n} יקרה ✨ בעוד יומיים, ${d}, ${x}. אנחנו מאמינים בך! אם משהו לא ברור, אבא ואמא ישמחו לעזור.`,
  (n, x, d) => `${n}, אלופה שלנו 🏅 ${d} מתקרבת ${x}. נשארו יומיים להתכונן בנחת. ואם צריך יד, אבא ואמא פה בשבילך.`,
  (n, x, d) => `${n} ☀️ תזכורת קטנה: ${d} יש לך ${x}. אין לנו ספק שאת מתכוננת יפה. צריכה משהו? אבא ואמא פה.`,
  (n, x, d) => `${n} יקרה, עוד יומיים ${x} (${d}). זמן מצוין לחזרה רגועה. אבא ואמא תמיד כאן אם צריך עזרה או סתם חיבוק 🤗`
];
const DAYN = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const examWord = t => /בחינ|מבחן|בוחן|הכתבה|מבדק/.test(t) ? t : (/^ב/.test(t) ? 'בחינה ' : 'בחינה ב') + t;

// ---- מזג אוויר ובגדים: בונה את ההודעה מתחזית שעתית של Open-Meteo ליום dk ----
function wxWear(j, dk, word, on = () => true) {
  const h = (j && j.hourly) || {}, ix = [];
  (h.time || []).forEach((t, i) => { if (t.startsWith(dk)) { const hr = +t.slice(11, 13); if (hr >= 7 && hr <= 16) ix.push([hr, i]); } });
  if (!ix.length) return '';
  const T = ix.map(([, i]) => h.temperature_2m[i]).filter(v => v != null);
  const am = ix.filter(([hr]) => hr <= 8).map(([, i]) => h.temperature_2m[i]).filter(v => v != null);
  if (!T.length) return '';
  const lo = Math.round(Math.min(...(am.length ? am : T))), hi = Math.round(Math.max(...T));
  const rain = Math.max(0, ...ix.map(([, i]) => (h.precipitation_probability || [])[i] || 0));
  const wind = Math.max(0, ...ix.map(([, i]) => (h.wind_speed_10m || [])[i] || 0));
  const ico = rain >= 50 ? '🌧️' : hi > 22 ? '☀️' : lo < 15 ? '🌥️' : '🌤️';
  const L = [`${ico} ${word} ${lo}°–${hi}°`];
  if (lo < 15) L.push('🧥 קר בבוקר. לקחת מעיל');
  else if (lo < 18) L.push('🧶 קריר בבוקר. לקחת סווטשירט');
  if (hi > 22) L.push(lo < 18 ? '☀️ בצהריים חם' : '☀️ חם. בגדים קלילים');
  else if (lo >= 18) L.push('😊 נעים. חולצה ארוכה דקה');
  if (on('r24_wx_layer') && hi - lo >= 8 && lo < 18) L.push('👕 לבוש בשכבות, להוריד כשמתחמם');
  if (on('r24_wx_rain') && rain >= 50) L.push('☂️ צפוי גשם. מטריה או מעיל גשם');
  if (on('r24_wx_hot') && hi >= 28) L.push('💧 בקבוק מים מלא וכובע');
  if (on('r24_wx_wind') && wind >= 35) L.push('💨 רוח חזקה. מעיל שסוגר טוב');
  return L.join('\n');
}

const RUN = String(process.env.GITHUB_RUN_ID || '');
const HL = { F: '', now: 0, end: 0 };
const healthDone = (err, extra) => HL.F ? put(HL.F + '/prefs/health', Object.assign({ at: HL.now, run: RUN, end: err ? HL.end : Date.now(), err: err ? 1 : 0, rdday: HL.rdday || '', rdtot: (HL.rd0 || 0) + RD, rdrun: RD, rdph: HL.rdph || 0, quota: HL.quota || 0, full: err ? HL.full0 || 0 : HL.full || 0 }, extra || {})).catch(() => {}) : Promise.resolve();
// r23_safetyreport: הריצה האחרונה שהסתיימה של בדיקת העדכונים במאגר (ציבורי), ומתי הייתה הגרסה התקינה האחרונה
async function ciStatus(repo, re) {
  // 18/12: הטוקן של הריצה הוחזר רשימה ריקה. מנסים בלי טוקן (המאגרים ציבוריים) ועם טוקן, ולוקחים את מה שהחזיר ריצות
  const u = `https://api.github.com/repos/asyiphone1-glitch/${repo}/actions/runs?branch=main&per_page=30`;
  let runs = null, st = 0;
  for (const tok of [null, process.env.GH_TOKEN]) {
    if (tok === undefined || (tok === null && runs)) continue;
    const hd = { 'User-Agent': 'yaya-push', Accept: 'application/vnd.github+json' };
    if (tok) hd.Authorization = 'Bearer ' + tok;
    try { const r = await fetch(u, { headers: hd }); st = r.status; if (!r.ok) continue; const l = (await r.json()).workflow_runs || []; if (l.length) { runs = l; break; } } catch (e) {}
  }
  if (!runs) return { err: st || 1 };
  const fin = runs.filter(x => x.status === 'completed' && x.conclusion !== 'cancelled' && x.conclusion !== 'skipped');
  // teach-me: אם אין שם ריצת בדיקה, בודקים את הפרסום ל-GitHub Pages (זו הגרסה שהבנות רואות)
  runs = fin.filter(x => re.test(x.name || ''));
  if (!runs.length) runs = fin.filter(x => /pages|deploy/i.test(x.name || ''));
  if (!runs.length) return { none: 1, names: [...new Set(fin.map(x => x.name))].slice(0, 5) };
  const last = runs[0], ok = last.conclusion === 'success';
  const fmt = t => { const q = parts(Date.parse(t)); return `${q.d}/${q.m} ${String(q.h).padStart(2, '0')}:${String(q.mi).padStart(2, '0')}`; };
  const good = runs.find(x => x.conclusion === 'success');
  return { ok, at: fmt(last.updated_at), name: last.name, live: ok ? '' : good ? fmt(good.head_commit && good.head_commit.timestamp || good.updated_at) : '' };
}
// r21_daytype: יום חופש לפי data/school.js, אלא אם ההורים סימנו "יום לימודים בכל זאת" (prefs/school). מתבטל אם ההחלטה כבויה
let SCH = null, SCHOV;
async function schoolOff(F, k) {
  try {
    if (!SCH) SCH = await import('../data/school.js');
    if (SCHOV === undefined) SCHOV = await getDoc(F + '/prefs/school').catch(() => null);
    return SCH.isOff(k, SCHOV);
  } catch (e) { return false; }
}
// r21_workcal (18/12/2026): קריאת יומן גוגל (iCal) ל-14 הימים הקרובים. תומך באירוע רגיל, אירוע של יום שלם
// וחזרה יומית/שבועית (RRULE: FREQ, INTERVAL, BYDAY, UNTIL, COUNT, EXDATE). כותבים רק תאריך, שעה וכותרת
function icsParse(txt, now) {
  const L = String(txt).replace(/\r?\n[ \t]/g, '').split(/\r?\n/), evs = []; let cur = null;
  for (const ln of L) {
    if (ln === 'BEGIN:VEVENT') cur = { ex: [] };
    else if (ln === 'END:VEVENT') { if (cur) evs.push(cur); cur = null; }
    else if (cur) { const i = ln.indexOf(':'); if (i < 0) continue; const k = ln.slice(0, i), v = ln.slice(i + 1), name = k.split(';')[0];
      if (name === 'DTSTART') cur.s = [k, v]; else if (name === 'DTEND') cur.e = [k, v]; else if (name === 'SUMMARY') cur.t = v.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ');
      else if (name === 'RRULE') cur.r = v; else if (name === 'EXDATE') cur.ex.push(...v.split(',')); else if (name === 'STATUS') cur.st = v; else if (name === 'RECURRENCE-ID') cur.rid = v; }
  }
  const toT = ([k, v]) => {
    if (/VALUE=DATE/.test(k) || /^\d{8}$/.test(v)) return { all: true, t: Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), 12) };
    const y = +v.slice(0, 4), mo = +v.slice(4, 6), d = +v.slice(6, 8), hh = +v.slice(9, 11), mi = +v.slice(11, 13);
    if (v.endsWith('Z')) return { t: Date.UTC(y, mo - 1, d, hh, mi) };
    return { t: localToUtc(y, mo, d, hh, mi) };  // TZID של ישראל או זמן מקומי
  };
  const out = [], A = now - 864e5, B = now + 14 * 864e5;
  const fmtE = (t, all, dur) => { const q = parts(t); const hm = x => { const z = parts(x); return String(z.h).padStart(2, '0') + ':' + String(z.mi).padStart(2, '0'); };
    return { d: ymd(q.y, q.m, q.d), t: all ? '' : hm(t), e: all || !dur ? '' : hm(t + dur) }; };
  for (const e of evs) {
    if (!e.s || e.st === 'CANCELLED' || e.rid) continue;
    const s0 = toT(e.s), dur = e.e ? toT(e.e).t - s0.t : 0, ex = new Set(e.ex.map(x => toT(['', x]).t));
    const push = t => { if (t >= A && t <= B && !ex.has(t)) out.push(Object.assign(fmtE(t, s0.all, dur), { s: String(e.t || '').slice(0, 60) })); };
    if (!e.r) { push(s0.t); continue; }
    const R = Object.fromEntries(e.r.split(';').map(x => x.split('=')));
    const iv = Math.max(1, +R.INTERVAL || 1), until = R.UNTIL ? toT(['', R.UNTIL]).t : Infinity, cnt = +R.COUNT || Infinity;
    const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    if (R.FREQ === 'DAILY' || R.FREQ === 'WEEKLY') {
      const by = R.FREQ === 'WEEKLY' && R.BYDAY ? R.BYDAY.split(',').map(x => DAYS.indexOf(x.slice(-2))) : null;
      let n = 0;
      for (let t = s0.t, i = 0; i < 2000 && t <= Math.min(until, B) && n < cnt; i++, t += 864e5) {
        const days = Math.round((t - s0.t) / 864e5), wd = new Date(t + 2 * 3600e3).getUTCDay();
        let hit;
        if (R.FREQ === 'DAILY') hit = days % iv === 0;
        else { const wk = Math.floor((days + new Date(s0.t + 2 * 3600e3).getUTCDay()) / 7); hit = wk % iv === 0 && (by ? by.includes(wd) : days % 7 === 0); }
        if (hit) { n++; push(t); }
      }
    } else push(s0.t);
  }
  return out.sort((a, b) => (a.d + a.t < b.d + b.t ? -1 : 1)).slice(0, 120);
}
// r49_srvless: האירועים שיש להם תזכורת נקראים כל 15 דקות. בין לבין משתמשים בעותק מוצפן בזיכרון של GitHub, כדי שהתזכורות יישארו מדויקות
const CALREM = '.state/calrem';
async function calRem(full) {
  if (!full) try { const x = JSON.parse(rtOpen(fs.readFileSync(CALREM, 'utf8').trim())); if (x && Date.now() - x.at < 40 * 60e3) return x.l; } catch (e) {}
  const l = await Promise.all([query('cal', 'rem', 'GREATER_THAN', ''), query('caltm', 'rem', 'GREATER_THAN', '')]);
  stateWrite(CALREM, JSON.stringify({ at: Date.now(), l }));
  return l;
}
async function main() {
  await signIn();
  const now = Date.now();
  const F = `families/${CODE}`;
  // רישום השרת כ"טלפון" במשפחה (r5_rules). אחרי הנעילה, שרת חדש מחכה לאישור של אבא
  const uid = (() => { try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).user_id; } catch (e) { return ''; } })();
  if (uid) {
    // r49_quotaguard: אם הקריאה נכשלה (מכסה או תקלה) עוצרים כאן. קודם "לא נקרא" נחשב "לא רשום", והשרת כתב מעל הרישום ומעל מצב הניטור
    const me = await getDoc(`${F}/dev/${uid}`);
    if (!me) {
      const base = { at: now, kind: 'שרת', pid: 'server', seen: now };
      if (!(await put(`${F}/dev/${uid}`, { ...base, ok: true }))) await put(`${F}/dev/${uid}`, { ...base, ok: false });
    } else if (me.ok !== true) { console.log('שרת ההתראות מחכה לאישור של אבא או אמא בלשונית "הבית" > "טלפונים במשפחה".'); process.exit(1); }
  }
  // אם ההרצה הקודמת הייתה מזמן (cron-job.org נעצר), משלימים את מה שפוספס מאז, עד 3 שעות אחורה (r7_server)
  const hp = await getDoc(F + '/prefs/health');
  // r49_srvless (אבא, 26/12/2026): ריצה מלאה כל 15 דקות. בין לבין (כל 5 דקות) נבדקים רק הדברים הדחופים:
  // לוני, החלפות, תזכורות, משימות עם שעה, השכמה, דפיקה בדלת, הכנות והתראת בדיקה
  const full = !!process.env.SHOW_ADV || !hp || now - (Number(hp.full) || 0) >= 14 * 60e3;
  HL.full0 = Number(hp && hp.full) || 0; HL.full = full ? now : HL.full0; HL.quota = Number(hp && hp.quota) || 0; HL.rdph = Number(hp && hp.rdph) || 0;
  // r49_quotaguard: אם הריצות האחרונות נכשלו, סופרים מהריצה המוצלחת האחרונה
  const lastOk = hp ? (Number(hp.err) && Number(hp.end)) || Number(hp.at) || 0 : 0;
  if (lastOk > 0) WINDOW = Math.min(3 * 3600e3, Math.max(WINDOW, now - lastOk + 6 * 60e3));
  // נורה ירוקה לאבא: השרת רץ (r5_health). r8_green (16/12/2026): end נכתב רק בסוף ריצה מוצלחת, err=1 כשהריצה נפלה
  // או שכל השליחות נכשלו. האפליקציה: ירוק רק לפי end, כתום כש-err
  HL.F = F; HL.now = now; HL.end = Number(hp && hp.end) || 0;
  { HL.rdday = quotaDay(now); HL.rd0 = hp && hp.rdday === HL.rdday ? Number(hp.rdtot) || 0 : 0; }
  await loadShabTimes(F, now);
  await put(F + '/prefs/health', { at: now, run: RUN, end: HL.end, err: Number(hp && hp.err) || 0, rdday: HL.rdday, rdtot: HL.rd0 + RD, rdrun: RD, rdph: HL.rdph, quota: HL.quota, full: HL.full0 }).catch(() => {});
  // r30_server + r30_alert (אבא, 15/12/2026): הפסקה של יותר משעה בין ריצות, וגיבוי לילי שנכשל, נרשמים ב-prefs/mon (בלי תוכן)
  let monOk = true;
  const mon = (full ? await getDoc(F + '/prefs/mon').catch(() => { monOk = false; return null; }) : null) || {};
  const monUp = {};
  if (hp && Number(hp.at) > 0 && now - Number(hp.at) > 3600e3) monUp.gap = now;
  if (full) await nightly(F, now).catch(e => { monUp.bkfail = now; console.log('הגיבוי הלילי נכשל:', e.message || e); });
  if (full || process.env.SHOP_COPY === '1') await shopCopy(F, now).catch(e => console.log('העותק של רשימת הקניות לא נשמר:', String((e && e.message) || e).slice(0, 80)));
  // r28_rulesled (16/12/2026): פעם בלילה (03:00–06:00) השרת מנסה לכתוב ל-rv38 (עד 24/12: rv30), שהכללים חוסמים. אם הכתיבה עוברת,
  // הכללים ב-Firebase לא פורסמו: rbad. אחרת rok. האפליקציה מדליקה נורה אדומה אצל אבא ואמא
  {
    const p = parts(now), day = ymd(p.y, p.m, p.d);
    if (full && monOk && p.h >= 3 && p.h < 6 && mon.rday !== day) {
      const w = await put(F + '/rv38/x', { at: now }).catch(() => false);
      if (w) { monUp.rbad = now; await del(F + '/rv38/x'); } else monUp.rok = now;
      // r21_photo: צילומי הוכחה נמחקים אחרי 7 ימים
      const old = await query('jobs', 'pic', 'LESS_THAN', now - 7 * 864e5).catch(() => []);
      for (const j of old) await del(`${F}/jobs/${j.id}/pic/1`).catch(() => {});
      if (old.length) console.log('צילומים שנמחקו:', old.length);
      monUp.rday = day;
      console.log('בדיקת כללים:', w ? 'הכללים לא פורסמו' : 'תקין');
    }
  }
  // r23_safetyreport (18/12/2026): פעם בבוקר (06:00–07:59) השרת בודק ב-GitHub אם העדכון האחרון של yaya ושל teach-me עבר את הבדיקה
  // האוטומטית. נשמר ב-prefs/mon.ci, מוצג במסך הניטור, וכשנכשל נכנס להתראת 08:00 לאבא
  {
    const p = parts(now), day = ymd(p.y, p.m, p.d);
    if (full && monOk && p.h >= 6 && p.h < 8 && mon.ciday2 !== day) {
      const ci = {};
      for (const [k, repo, re] of [['yaya', 'Top-five-family', /check/i], ['tm', 'Teach-me', /safety|check|test|בדיק/i]]) {
        try { ci[k] = await ciStatus(repo, re); } catch (e) { ci[k] = { err: 1 }; }
      }
      monUp.ci = JSON.stringify(ci);
      // אם לא התקבלה תשובה, מנסים שוב בריצה הבאה (עד 6 ניסיונות בבוקר)
      const tries = (mon.citry && mon.citry.startsWith(day) ? Number(mon.citry.split('|')[1]) : 0) + 1;
      if ((ci.yaya && (ci.yaya.err || ci.yaya.none)) && tries < 6) monUp.citry = day + '|' + tries; else monUp.ciday2 = day;
      console.log('בדיקת עדכונים:', monUp.ci);
    }
  }
  if (Object.keys(monUp).length) await patch(F + '/prefs/mon', monUp).catch(() => {});
  // מה כבר נשלח: מסמך אחד (prefs/sentlog) במקום מאות מסמכים ב-pushlog, שנקראו בכל הרצה (r7_quota)
  const slDoc = await getDoc(F + '/prefs/sentlog');
  let sentMap = {};
  try { sentMap = JSON.parse((slDoc && slDoc.j) || '{}') || {}; } catch (e) {}
  if (!slDoc) {
    const old = await list(F + '/pushlog').catch(() => []);
    for (const l of old) sentMap[l.id] = Number(l.at) || now;
    for (const l of old.slice(0, 400)) await del(`${F}/pushlog/${l.id}`);
  }
  // r8_repeat (17/12/2026): השרת פותח בעצמו את המשימות החוזרות של היום, פעם ביום, גם אם אף אחד לא פתח את האפליקציה.
  // אותם מזהים כמו באפליקציה (rep-{id}-{יום}[-{בת}]), ו-create לא דורס משימה שכבר נפתחה או סומנה
  if (full) {
    const p = parts(now), td = ymd(p.y, p.m, p.d), rg = await getDoc(F + '/prefs/repgen').catch(() => null);
    if (!rg || rg.day !== td) {
      const reps = await list(F + '/rep').catch(() => null);
      if (reps) {
        let n = 0;
        for (const r of reps) {
          if ((r.from || '') > td || !r.text) continue;
          if (r.rep === 'w' && Number(r.dow) !== p.wd) continue;
          let due, hasT = false;
          if (r.time) { const [hh, mi] = String(r.time).split(':').map(Number); due = localToUtc(p.y, p.m, p.d, hh, mi); hasT = true; }
          else due = localToUtc(p.y, p.m, p.d, 23, 59);
          const base = { text: String(r.text || ''), due, hasT, by: r.by || 'dad', at: now, claim: null, done: false, ok: false, rep: r.id, pts: Number(r.pts) || 0 };
          const tg = r.to === 'each' ? KIDS.map(k => [k, `rep-${r.id}-${td}-${k}`]) : [[r.to, `rep-${r.id}-${td}`]];
          for (const [to, id] of tg) if (!(r.gone && r.gone[id]) && await create(`${F}/jobs/${id}`, Object.assign({}, base, { to }, r.to === 'each' ? { grp: `rep-${r.id}-${td}` } : {}))) n++;
        }
        await put(F + '/prefs/repgen', { day: td, at: now, n }).catch(() => {});
        console.log('משימות חוזרות להיום: נפתחו ' + n);
      }
    }
  }
  // משימות עם שעה: רק מה שהגיע זמנו עכשיו (ועד 10 דקות קדימה), ולא כל המשימות העתידיות
  const [jobs, adv] = await Promise.all([query('jobs', 'due', 'GREATER_THAN_OR_EQUAL', now - WINDOW, now + 11 * 60e3), getDoc(F + '/prefs/advice')]);
  // r49_srvless: רשימת הטלפונים נקראת בריצה מלאה, או כשיש באמת מה לשלוח
  let subs = null, pok = {}, pokCh = false;
  const loadSubs = async () => {
    if (subs) return;
    const [subs0, devl, pokDoc] = await Promise.all([list(F + '/push'), list(F + '/dev').catch(() => null), getDoc(F + '/prefs/pushok').catch(() => null)]);
    // טלפון שנותק (או נדחה) לא מקבל יותר התראות, וההרשמה שלו נמחקת (r7_phones)
    const okDev = devl && new Set(devl.filter(d => d.ok === true).map(d => d.id));
    subs = subs0.filter(x => !okDev || !x.uid || okDev.has(x.uid));
    if (okDev) for (const x of subs0) if (x.uid && !okDev.has(x.uid)) await del(`${F}/push/${x.id}`);
    // r26_pushstat (אבא, 14/12/2026): מתי כל טלפון קיבל התראה אחרונה, במסמך אחד (prefs/pushok). בלי תוכן ההודעות
    pokCh = !pokDoc;
    try { pok = JSON.parse((pokDoc && pokDoc.j) || '{}') || {}; } catch (e) {}
    for (const k of Object.keys(pok)) if (!subs.some(x => x.id === k)) { delete pok[k]; pokCh = true; }
    for (const x of subs) if (!pok[x.id] || pok[x.id].w !== x.who) { pok[x.id] = Object.assign({}, pok[x.id], { w: x.who }); pokCh = true; }
  };
  if (full) await loadSubs();
  if (process.env.SHOW_ADV) { const pr = await list(F + '/people').catch(e => String(e)); const pf = await list(F + '/prefs').catch(e => String(e)); console.log('בדיקה: משימות', jobs.length, 'פרופילים', Array.isArray(pr) ? pr.length : pr, 'prefs', Array.isArray(pf) ? pf.map(d => d.id).join(',') : pf, 'advice?', adv === null ? 'אין מסמך' : Object.keys(adv).length + ' שדות'); }
  if (process.env.SHOW_ADV) console.log('החלטות:', JSON.stringify(Object.fromEntries(Object.entries(adv || {}).map(([k, v]) => [k, k.startsWith('_') ? v : (v && v.s)]))));
  // "צא לפיתוח": אבא לחץ באפליקציה, ההחלטות נכתבות לקובץ בריפו כדי שקלוד יקרא אותן
  if (adv && adv._dev && adv._dev.at) {
    const mk = await getDoc(F + '/prefs/devout');
    if (!mk || Number(mk.at) !== Number(adv._dev.at)) {
      const dec = {};
      for (const k in adv) if (!k.startsWith('_') && adv[k] && adv[k].s) dec[k] = { s: adv[k].s, by: adv[k].by || '', at: adv[k].at || 0 };
      fs.mkdirSync('dev', { recursive: true });
      fs.writeFileSync('dev/request.json', JSON.stringify({ at: adv._dev.at, by: adv._dev.by || '', ids: adv._dev.ids || [], decisions: dec }, null, 2) + '\n');
      await put(F + '/prefs/devout', { at: Number(adv._dev.at) });
      console.log('בקשת פיתוח נכתבה ל-dev/request.json');
    }
  }
  if (subs && !subs.length) { console.log('אין טלפונים רשומים להתראות.'); if (!slDoc) await put(F + '/prefs/sentlog', { j: JSON.stringify(sentMap), at: now }); await healthDone(false); return; }
  const on = id => ((adv && adv[id] && adv[id].s) || ADV0[id]) === 'yes';
  const sent = new Set(Object.keys(sentMap));
  // r26_pushtest: אבא או אמא לחצו "שלח לי התראת בדיקה" (prefs/pushtest)
  const ptest = await getDoc(F + '/prefs/pushtest').catch(() => null);
  const out = []; // {key, who:[...], body, tab}

  // r38_pushcap (24/12/2026): עד 3 התראות "נחמדות" ביום לכל בת. מה שמעבר לזה מצטרף להודעת הבוקר (prefs/nicecnt).
  // נחמדות: הצבעה, אתגר בזק, משחק הארוחה, מילה טובה, ראש חודש ותוצאות השבוע. כל השאר מגיע תמיד.
  // אתגר בזק ומשחק הארוחה שווים רק באותה שעה, לכן מעבר לתקרה הם לא נשמרים לבוקר
  const NICE = /^(vt|fl|gg|ty|rc|wr|ed|ch|oo|mm|sn|tr|dr|sy|sr|jr|mr|mv)_/, NICE_NOW = /^(fl|gg|mm|dr)_/, NICE_MAX = 3; // סבב 37: עורכת, שפית, זמן לשניים, הרגע שלנו, עונה, מופע לוני
  let nice = null, niceCh = false;
  const niceLoad = async () => {
    if (nice) return nice;
    const p = parts(now), day = ymd(p.y, p.m, p.d), d = await getDoc(F + '/prefs/nicecnt').catch(() => null);
    let x = {}; try { x = JSON.parse((d && d.j) || '{}') || {}; } catch (e) {}
    nice = { day, c: x.day === day ? x.c || {} : {}, q: x.q || {} };
    for (const k of Object.keys(nice.q)) nice.q[k] = (nice.q[k] || []).filter(i => now - Number(i.at) < 3 * 864e5).slice(-5);
    return nice;
  };

  for (const j of jobs) {
    if (!j.hasT || !j.due || j.done) continue;
    const who = j.to === 'fam' ? ['dad', 'mom', ...KIDS] : j.to !== 'all' ? [j.to] : j.claim ? [j.claim] : KIDS;
    const pts = [[j.due, 'd']];
    if (on('r_pre10')) pts.push([j.due - 600e3, 'p']);
    for (const [t, k] of pts) {
      if (t > now || now - t > WINDOW) continue;
      if (k === 'p' && now >= j.due) continue;
      out.push({ key: `j_${j.id}_${k}_${j.due}`, who, tab: 'jobs', body: '📋 ' + (k === 'p' ? 'בעוד 10 דקות: ' : 'הגיע הזמן: ') + j.text });
    }
  }

  // r21_photo (18/12/2026): בת סיימה משימה עם צילום → אבא ואמא מקבלים התראה שפותחת את "הבנות היום"
  if (full) {
    const NMP = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    const pj = await query('jobs', 'pic', 'GREATER_THAN_OR_EQUAL', now - WINDOW).catch(() => []);
    for (const j of pj) if (j.done && NMP[j.doneBy]) out.push({ key: `pf_${j.id}_${j.pic}`, who: ['dad', 'mom'], tab: 'kids', body: `📷 ${NMP[j.doneBy]} סיימה: ${String(j.text || '').slice(0, 60)}` });
  }

  // r21_store (18/12/2026): בקשה מהחנות → אבא ואמא. החלטה → הבת
  if (full) {
    const NMS = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    const rq = await query('redeem', 'at', 'GREATER_THAN_OR_EQUAL', now - WINDOW).catch(() => []);
    for (const r of rq) if (r.st === 'wait' && NMS[r.by]) out.push({ key: `rd_${r.id}`, who: ['dad', 'mom'], tab: 'today', body: `🛍️ ${NMS[r.by]} רוצה: ${String(r.t || '').slice(0, 50)} (${r.cost} נקודות)` });
    const rd = await query('redeem', 'dat', 'GREATER_THAN_OR_EQUAL', now - WINDOW).catch(() => []);
    for (const r of rd) if (NMS[r.by] && (r.st === 'ok' || r.st === 'no')) out.push({ key: `rdd_${r.id}`, who: [r.by], tab: 'today', body: r.st === 'ok' ? `🎁 אבא ואמא אישרו: ${String(r.t || '').slice(0, 50)}` : `לא הפעם: ${String(r.t || '').slice(0, 50)}. הנקודות חזרו אלייך` });
  }

  // r21_workcal (18/12/2026): פעם בשעה, יומן גוגל של אבא ואמא → meet/{id}
  // r39_meetfix (25/12/2026): הכללים לא מרשים לשרת לקרוא את meet, ולכן מצב החיבור נשמר ב-prefs/mon (wcdad, wcmom: "זמן|טביעה של הכתובת").
  // תקלה בקריאת היומן מעדכנת רק את err והפגישות נשארות. ניתוק מוחק את הפגישות
  if (full && monOk) for (const id of ['dad', 'mom']) {
    try {
      const pv = await getDoc(`${F}/priv/${id}`);
      const ics = pv && typeof pv.ics === 'string' && /^https:\/\/calendar\.google\.com\/calendar\/ical\/.+\.ics$/.test(pv.ics) ? pv.ics : '';
      const sk = 'wc' + id, st = mon[sk];
      if (!ics) { if (st !== '') { await del(`${F}/meet/${id}`); await patch(F + '/prefs/mon', { [sk]: '' }); } continue; }
      const sig = crypto.createHash('sha256').update(ics).digest('hex').slice(0, 10), [pat, psig] = String(st || '').split('|'), same = psig === sig;
      if (same && now - Number(pat) < 55 * 60e3) continue;
      const r = await fetch(ics).catch(() => null);
      if (!r || !r.ok) {
        const err = 'היומן לא נקרא (' + (r ? r.status : 'רשת') + ')';
        if (same) await patch(`${F}/meet/${id}`, { err }); else await put(`${F}/meet/${id}`, { j: '[]', at: now, err });
        console.log('יומן גוגל ' + id + ' לא נקרא'); continue;
      }
      const L = icsParse(await r.text(), now);
      if (await put(`${F}/meet/${id}`, { j: JSON.stringify(L), at: now })) await patch(F + '/prefs/mon', { [sk]: now + '|' + sig });
      console.log('יומן גוגל ' + id + ': ' + L.length + ' אירועים');
    } catch (e) { console.log('יומן גוגל ' + id + ' נכשל:', e.message || e); }
  }

  // r16_vote (18/12/2026): נפתחה הצבעה משפחתית → הבנות
  if (full) {
    const v = await getDoc(`${F}/prefs/vote`).catch(() => null);
    if (v && v.open && now - Number(v.at || 0) <= WINDOW) out.push({ key: `vt_${v.at}`, who: KIDS, tab: 'today', body: `🗳️ הצבעה משפחתית: ${String(v.q || '').slice(0, 60)}` });
  }

  // r21_ask (18/12/2026): בקשה להורים → אבא ואמא. החלטה → הבת
  if (full) {
    const NMA2 = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    const aq = await query('asks', 'at', 'GREATER_THAN_OR_EQUAL', now - WINDOW).catch(() => []);
    for (const a of aq) if (a.st === 'wait' && NMA2[a.by]) out.push({ key: `ak_${a.id}`, who: ['dad', 'mom'], tab: 'today', body: `🙋 ${NMA2[a.by]} מבקשת: ${a.kind}${a.with ? ' · ' + String(a.with).slice(0, 30) : ''}${a.ride ? ' · 🚗 צריך הסעה' : ''}` });
    const ad = await query('asks', 'dat', 'GREATER_THAN_OR_EQUAL', now - WINDOW).catch(() => []);
    for (const a of ad) if (NMA2[a.by] && (a.st === 'ok' || a.st === 'no')) out.push({ key: `akd_${a.id}`, who: [a.by], tab: 'today', body: a.st === 'ok' ? `✅ אבא ואמא אישרו: ${a.kind}${a.with ? ' · ' + String(a.with).slice(0, 30) : ''}` : `לא הפעם: ${a.kind}${a.with ? ' · ' + String(a.with).slice(0, 30) : ''}` });
  }

  // r8_snooze (17/12/2026): "להזכיר שוב" על משימה נשמר ב-prefs/snz (לכל אחד רשימה), והשרת שולח גם כשהאפליקציה סגורה.
  // משימה שבינתיים בוצעה או נמחקה לא מצלצלת. רשומות ישנות (יותר מיום) נמחקות
  {
    const sz = await getDoc(F + '/prefs/snz').catch(() => null);
    if (sz) {
      const upd = {}; let ch = false;
      for (const [who, raw] of Object.entries(sz)) {
        let a = []; try { a = JSON.parse(raw || '[]') || []; } catch (e) { continue; }
        const keep = [];
        for (const x of a) {
          const at = Number(x.at) || 0;
          if (now - at > 864e5) { ch = true; continue; }
          keep.push(x);
          if (at > now || now - at > WINDOW) continue;
          if (x.job) { const jd = await getDoc(`${F}/jobs/${x.job}`).catch(() => undefined); if (jd === null || (jd && jd.done)) continue; }
          out.push({ key: `z_${who}_${at}`, who: [who], tab: x.tab || 'jobs', body: '🔁 תזכורת חוזרת: ' + String(x.t || '') });
        }
        upd[who] = JSON.stringify(keep);
      }
      if (ch) await put(F + '/prefs/snz', upd).catch(() => {});
    }
  }

  // תזכורות מהפעמון: משימות אישיות (רק לבעלים) ומשימות משפחתיות (לאבא ולאמא)
  {
    const ppl = await list(F + '/people');
    // r49_quotaguard: הטלפונים סופרים (בערך) כמה מסמכים קראו היום ושומרים ב-people.rdm. יחד עם השרת, מעל 35 אלף אבא מקבל אזהרה אחת ביום מכסה
    HL.rdph = ppl.reduce((a, x) => a + Object.values(x.rdm || {}).reduce((b, m) => b + (m && m.d === HL.rdday ? Number(m.n) || 0 : 0), 0), 0);
    const rdAll = HL.rd0 + RD + HL.rdph;
    if (rdAll > 35000) out.push({ key: `qw_${HL.rdday}`, who: ['dad'], tab: 'set', body: `📊 נקראו היום בערך ${Math.round(rdAll / 1000)} אלף מסמכים מתוך 50 אלף. אם זה יימשך, ההתראות ייעצרו עד 10:00 בבוקר` });
    const tp = parts(now), td = ymd(tp.y, tp.m, tp.d);
    const hsh = t => { let x = 0; for (const c of t) x = (x * 31 + c.codePointAt(0)) | 0; return (x >>> 0).toString(36); };
    const scan = (d, owner, who, tab) => {
      if (!d || !Array.isArray(d.tasks) || !Array.isArray(d.rm)) return;
      d.tasks.forEach((t, i) => {
        const r = Number(d.rm[i]) || 0;
        t = String(t || '').trim();
        if (!r || !t || r > now || now - r > WINDOW) return;
        // r8_doneyday (16/12/2026): משימה שסומנה כבוצעה לא מקבלת תזכורת, גם אם סומנה ביום קודם
        if (Array.isArray(d.done) && d.done[i]) return;
        let m = -1; if (Array.isArray(d.lv) && d.lv[i]) { m = i; while (m > 0 && d.lv[m]) m--; }
        out.push({ key: `t_${owner}_${r}_${hsh(t)}`, who, tab, body: '✅ תזכורת: ' + (m >= 0 ? String(d.tasks[m]) + ' ‹ ' : '') + t });
      });
    };
    for (const p of ppl) scan(p, p.id, [p.id], 'today');
    // priv_people (18.11.2026): המשימות האישיות של אבא ושל אמא עברו ל-priv/{dad|mom}
    for (const p of await list(F + '/priv').catch(() => [])) if (p.id === 'dad' || p.id === 'mom') scan(p, p.id, [p.id], 'today');
    // משימות שאבא ואמא שלחו זה לזו ועוד לא נכנסו לרשימה (האפליקציה של המקבל סגורה)
    for (const p of ppl) {
      if (!Array.isArray(p.inbox)) continue;
      for (const x of p.inbox) {
        const r = Number(x && x.rm) || 0, t = String((x && x.t) || '').trim();
        if (!r || !t || r > now || now - r > WINDOW) continue;
        out.push({ key: `t_${p.id}_${r}_${hsh(t)}`, who: [p.id], tab: 'today', body: '📋 תזכורת: ' + (x.from === 'mom' ? 'משימה מאמא' : 'משימה מאבא') + ' ‹ ' + t });
      }
    }
    // הרשימה המשפחתית הישנה הוסרה, המשימות שלה עברו למשימות "לכל המשפחה"
  }

  // פידבק כתוב מההורים: התראה לילדה כשמגיע פידבק חדש
  if (full) {
    const nts = await query('notes', 'at', 'GREATER_THAN_OR_EQUAL', now - 6 * 3600e3).catch(() => []);
    for (const n of nts) {
      const at = Number(n.at) || 0;
      if (!n.to || n.seen || !at || now - at > 6 * 3600e3) continue;
      const t = String(n.t || '').trim();
      if (n.medal) { out.push({ key: `n_${n.id}`, who: [n.to], tab: 'today', body: `🏅 קיבלת צל״ש מ${n.by === 'mom' ? 'אמא' : 'אבא'}!` + (t ? ' ' + (t.length > 80 ? t.slice(0, 80) + '…' : t) : '') }); continue; }
      if (!t) continue;
      out.push({ key: `n_${n.id}`, who: [n.to], tab: 'today', body: (n.by === 'mom' ? 'פידבק מאמא: ' : 'פידבק מאבא: ') + (t.length > 90 ? t.slice(0, 90) + '…' : t) });
    }
  }

  if (on('r_dogring')) {
    const p = parts(now);
    // השבוע של לוני מתחיל ביום שישי. מפתחות המשבצות הם לפי יום בשבוע
    const sunMs = Date.UTC(p.y, p.m - 1, p.d) - ((p.wd - 5 + 7) % 7) * 864e5, s = new Date(sunMs);
    const wk = await getDoc(`${F}/weeks/${ymd(s.getUTCFullYear(), s.getUTCMonth() + 1, s.getUTCDate())}`);
    const slots = (wk && wk.slots) || {}, done = (wk && wk.done) || {};
    for (const k in DOGT) {
      const key = p.wd + '_' + k, who = slots[key];
      if (!who || done[key]) continue;
      const t = localToUtc(p.y, p.m, p.d, DOGT[k][0], DOGT[k][1]);
      if (t > now || now - t > WINDOW) continue;
      out.push({ key: `d_${ymd(p.y, p.m, p.d)}_${k}`, who: [who], tab: 'dog', body: '🐾 תורך להוציא את לוני (' + DOGT[k][2] + ')' });
    }
  }

  // השאלון של לוני לשבוע הבא (נסגר בחמישי 22:00). רק למי שעוד לא מילאה:
  // רביעי 18:00, רביעי 20:00, חמישי 20:00. בחמישי 20:30 אבא מקבל את רשימת מי שעוד לא מילאה. 22:00 השיבוץ
  {
    const p = parts(now);
    if (p.wd === 3 || p.wd === 4) {
      const nx = new Date(Date.UTC(p.y, p.m - 1, p.d) + (5 - p.wd) * 864e5);
      const nk = ymd(nx.getUTCFullYear(), nx.getUTCMonth() + 1, nx.getUTCDate());
      const at = (h, mi) => { const t = localToUtc(p.y, p.m, p.d, h, mi); return t <= now && now - t <= WINDOW; };
      const KM = p.wd === 3
        ? [[18, 0, 'w18', '🐾 עוד לא מילאת את השאלון של לוני לשבוע הבא. ממלאים עד מחר (חמישי) ב-22:00, בלשונית של לוני.'],
           [20, 0, 'w20', '🐾 תזכורת: השאלון של לוני לשבוע הבא מחכה לך. זה לוקח דקה, ועד מחר ב-22:00.']]
        : [[20, 0, 't20', '🐾 תזכורת אחרונה: עד 22:00 הערב ממלאים את השאלון של לוני. ב-22:00 האפליקציה משבצת את כולם.']];
      const due = KM.filter(([h, mi]) => at(h, mi)), dad = p.wd === 4 && at(20, 30), g22 = p.wd === 4 && at(22, 0);
      if (due.length || dad || g22) {
        const w = await getDoc(`${F}/weeks/${nk}`);
        const cons = (w && w.cons) || {}, open = !(w && w.gen);
        const NM = { mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
        const miss = [...KIDS, 'mom'].filter(id => !cons[id]);
        if (open) for (const [, , k, body] of due) if (miss.length) out.push({ key: `c${k}_${nk}`, who: miss, tab: 'dog', body });
        if (open && dad) out.push({ key: `cd_${nk}`, who: ['dad'], tab: 'dog', body: miss.length ? '🐾 עוד לא מילאו את השאלון של לוני: ' + miss.map(id => NM[id]).join(', ') + '. השיבוץ ב-22:00.' : '🐾 כולן מילאו את השאלון של לוני לשבוע הבא ✓' });
        // פתיחת האפליקציה בטלפון כלשהו מריצה את השיבוץ, אז שולחים לכולם
        if (g22) out.push({ key: `g_${nk}`, who: ['dad', 'mom', ...KIDS], tab: 'dog', body: '🐾 השיבוץ של לוני לשבוע הבא נקבע. פותחים ורואים מתי התור שלך. אפשר להחליף דרך האפליקציה.' });
      }
    }
  }

  // תוצאות השבוע של שבוע לוני שהסתיים בחמישי (אותו חישוב כמו בפודיום: הוצאה 10, לקחה מאחרת 5, מעבר למתוכנן 5, משימות מההורים)
  // r11_results (18/12/2026): נשלח במוצאי שבת ב-21:00
  // r11_mine: כל בת מקבלת קודם את ההישג שלה, ואחריו רק המקום הראשון. הדירוג המלא רק לאבא ולאמא
  {
    const p = parts(now), t12 = localToUtc(p.y, p.m, p.d, 21, 0);
    if (p.wd === 6 && t12 <= now && now - t12 <= WINDOW) {
      const lf = new Date(Date.UTC(p.y, p.m - 1, p.d) - 8 * 864e5), fri = new Date(Date.UTC(p.y, p.m - 1, p.d) - 864e5);
      const lk = ymd(lf.getUTCFullYear(), lf.getUTCMonth() + 1, lf.getUTCDate());
      const from = localToUtc(lf.getUTCFullYear(), lf.getUTCMonth() + 1, lf.getUTCDate(), 0, 0), to = localToUtc(fri.getUTCFullYear(), fri.getUTCMonth() + 1, fri.getUTCDate(), 0, 0);
      const wk = await getDoc(`${F}/weeks/${lk}`).catch(() => null);
      const PT = { walk: 10, cover: 5, extra: 5 };
      // r16_effort: טיול בוקר ו-22:00 שווים 15, מ-25/12/2026 (כמו walkPts באפליקציה)
      const walkPts = (key, at) => /^\d_[mn]$/.test(key) && Number(at) >= localToUtc(2026, 12, 25, 0, 0) ? 15 : PT.walk;
      const acc = Object.fromEntries(KIDS.map(k => [k, { pts: 0, w: 0, cover: 0 }]));
      const done = (wk && wk.done) || {}, orig = wk && wk.orig;
      for (const key in done) {
        const dn = done[key]; if (!dn || !acc[dn.by]) continue;
        const q = acc[dn.by]; q.w++; q.pts += walkPts(key, dn.at);
        if (/^x_/.test(key)) { q.pts += PT.extra; continue; }
        if (orig) { const o = orig[key]; if (!o) q.pts += PT.extra; else if (o !== dn.by) { q.cover++; q.pts += PT.cover; } }
      }
      if (on('r5_taskpts')) {
        const dj = await query('jobs', 'doneAt', 'GREATER_THAN_OR_EQUAL', from).catch(() => []);
        for (const j of dj) { const pt = Number(j.pts) || 0, at = Number(j.doneAt) || 0; if (pt && j.done && acc[j.doneBy] && at < to) acc[j.doneBy].pts += pt; }
      }
      const NM = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' }, MD = ['🥇', '🥈', '🥉', '4.'];
      const rows = KIDS.map(id => ({ id, ...acc[id] })).sort((a, b) => b.pts - a.pts || b.w - a.w || b.cover - a.cover || KIDS.indexOf(a.id) - KIDS.indexOf(b.id));
      const body = rows[0].pts > 0
        ? '🏆 תוצאות השבוע: ' + rows.map((r, i) => `${MD[i]} ${NM[r.id]} ${r.pts}`).join(' · ') + ' נק׳. שבוע טוב ושבת שלום!'
        : '🏆 השבוע לא נצברו נקודות. שבוע חדש מתחיל עכשיו, בהצלחה!';
      out.push({ key: `wr_${lk}`, who: ['dad', 'mom'], tab: 'set', body });
      rows.forEach((r, i) => {
        const top = rows[0];
        const mine = r.pts > 0 ? `🌟 השבוע צברת ${r.pts} נקודות` + (r.w ? ` (${r.w} טיולים עם לוני)` : '') : '🌟 שבוע חדש מתחיל, בהצלחה!';
        const lead = top.pts > 0 ? (i === 0 ? ' 🥇 את המובילה השבוע!' : ` 🥇 המובילה: ${NM[top.id]} ${top.pts}`) : '';
        out.push({ key: `wr_${lk}_${r.id}`, who: [r.id], tab: 'today', body: mine + '.' + lead });
      });
    }
  }

  // "השבת שלך עם לוני" (r13_shabplan / r18_shabluni, 11/12/2026): בשישי ב-13:00, לפני שבת, כל אחד מקבל הודעה אחת
  // עם ההוצאות שלו בשבת (מכניסת שבת עד צאתה). בתוך השבת עצמה לא נשלחת שום התראה.
  {
    const p = parts(now), t13 = localToUtc(p.y, p.m, p.d, 13, 0);
    if (p.wd === 5 && t13 <= now && now - t13 <= WINDOW && !shabbatAt(now)) {
      const wk = await getDoc(`${F}/weeks/${ymd(p.y, p.m, p.d)}`).catch(() => null);
      const slots = (wk && wk.slots) || {}, mine = {};
      const sat = new Date(Date.UTC(p.y, p.m - 1, p.d) + 864e5), sy = sat.getUTCFullYear(), sm = sat.getUTCMonth() + 1, sd = sat.getUTCDate();
      const SN = { m: 'בוקר', l: '12:30', a: '17:00', c: '19:00', b: '20:30', n: '22:00' };
      for (const [wd, y, m, d] of [[5, p.y, p.m, p.d], [6, sy, sm, sd]]) for (const k of ['m', 'l', 'a', 'c', 'b', 'n']) {
        const who = slots[wd + '_' + k]; if (!who) continue;
        const t = localToUtc(y, m, d, DOGT[k][0], DOGT[k][1]);
        if (!shabbatAt(t)) continue;
        (mine[who] = mine[who] || { 5: [], 6: [] })[wd].push(SN[k]);
      }
      for (const id in mine) {
        const q = mine[id], txt = [q[5].length ? 'שישי ' + q[5].join(', ') : '', q[6].length ? 'שבת ' + q[6].join(', ') : ''].filter(Boolean).join(' · ');
        out.push({ key: `sp_${ymd(p.y, p.m, p.d)}_${id}`, who: [id], tab: 'dog', body: `🕯️🐾 השבת שלך עם לוני: ${txt}. במוצאי שבת מסמנים הכול בלחיצה אחת. שבת שלום!` });
      }
    }
  }

  // תכניות לשבת (אבא, 17/12/2026): בשישי, שעה לפני כניסת שבת, ואז כל רבע שעה עד הכניסה,
  // לבנות שעוד לא כתבו מה הקביעות שלהן לשישי ולשבת
  {
    const p = parts(now);
    if (p.wd === 5 && !shabbatAt(now)) {
      const day = ymd(p.y, p.m, p.d), entry = sunsetMs(p.y, p.m, p.d) - SH_IN;
      // רק התזכורת האחרונה שהגיע זמנה (אם השרת פספס, לא שולחים כמה בבת אחת)
      for (let i = 3; i >= 0; i--) {
        const t = entry - 60 * 60e3 + i * 15 * 60e3;
        if (t > now) continue;
        if (now - t > WINDOW) break;
        const sp = (await getDoc(`${F}/shabp/${day}`).catch(() => null)) || {};
        const who = KIDS.filter(id => !(sp[id] && sp[id].at));
        if (who.length) out.push({ key: `shp_${day}_${i}`, who, tab: 'today', body: '🕯️ מה התכניות שלך לשבת? כותבים קביעות לשישי ולשבת. אם אין: מנוחה 😀' });
        break;
      }
    }
  }

  // מוצאי שבת (אבא, 21/11/2026): בצאת השבת, הודעה קצרה עם צלצול לכולם
  {
    const p = parts(now);
    if (p.wd === 6) {
      const t = sunsetMs(p.y, p.m, p.d) + SH_OUT;
      if (t <= now && now - t <= WINDOW) out.push({ key: `mz_${ymd(p.y, p.m, p.d)}`, who: ['dad', 'mom', ...KIDS], tab: 'today', body: '🕯️🍷🌿 שבוע טוב! ״ברוך המבדיל בין קדש לחול״. שיהיה לכן שבוע מלא אור, שמחה והצלחות 💛' });
    }
  }

  // r2_dogmiss (18/12/2026): ב-21:30 תזכורת למי שהייתה לה תורנות היום ועוד לא סימנה "הוצאתי". תורנות של 22:00 – ב-23:00
  // r3_swaptime: בקשת החלפה בלי תמורה שלא נענתה שעתיים → לכל האחיות. שעה לפני התורנות ועדיין לא נלקחה → לאבא
  {
    const p = parts(now), td = ymd(p.y, p.m, p.d), dw = p.wd;
    const ws = new Date(Date.UTC(p.y, p.m - 1, p.d) - ((dw - 5 + 7) % 7) * 864e5), wk0 = ymd(ws.getUTCFullYear(), ws.getUTCMonth() + 1, ws.getUTCDate());
    const t2130 = localToUtc(p.y, p.m, p.d, 21, 30), t23 = localToUtc(p.y, p.m, p.d, 23, 0);
    const late = t2130 <= now && now - t2130 <= WINDOW, late2 = t23 <= now && now - t23 <= WINDOW;
    if (late || late2) {
      const w = await getDoc(`${F}/weeks/${wk0}`).catch(() => null), sl = (w && w.slots) || {}, dn = (w && w.done) || {};
      for (const k of Object.keys(sl)) {
        const [d, s] = k.split('_'); if (+d !== dw || !KIDS.includes(sl[k]) || dn[k]) continue;
        if ((late && s !== 'n') || (late2 && s === 'n')) out.push({ key: `dm_${td}_${k}`, who: [sl[k]], tab: 'dog', body: `🐾 הוצאת את לוני ב${DOGT[s] ? DOGT[s][2] : ''}? אם כן, צריך לסמן "הוצאתי" כדי לקבל את הנקודה` });
      }
    }
    const sw2 = full ? await query('swaps', 'at', 'GREATER_THAN_OR_EQUAL', now - 3 * 864e5).catch(() => []) : [];
    const NMw = { dad: 'אבא', mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    for (const x of sw2) {
      if (x.status !== 'pending' || x.take || !x.week || !x.slot) continue;
      const age = now - (Number(x.at) || 0), [d, s] = String(x.slot).split('_');
      if (age >= 2 * 3600e3 && age - 2 * 3600e3 <= WINDOW) out.push({ key: `so_${x.id}`, who: KIDS.filter(k => k !== x.from && k !== x.to), tab: 'dog', body: `🙋 ${NMw[x.from] || ''} מחפשת מישהי לתורנות של לוני. הראשונה שלוקחת מקבלת בונוס` });
      const wb = x.week.split('-').map(Number), off = ((+d - 5 + 7) % 7), sd = new Date(Date.UTC(wb[0], wb[1] - 1, wb[2]) + off * 864e5), dt = DOGT[s];
      if (dt) { const st = localToUtc(sd.getUTCFullYear(), sd.getUTCMonth() + 1, sd.getUTCDate(), dt[0], dt[1]); if (now >= st - 3600e3 && now < st) out.push({ key: `sl_${x.id}`, who: ['dad'], tab: 'dog', body: `🐾 אף אחת לא לקחה את התורנות של ${NMw[x.from] || ''} (${dt[2]}). כדאי לסדר` }); }
    }
  }

  // r12_weather (18/12/2026): חצי שעה לפני טיול – אם צפוי גשם (60%+) בשעת הטיול, "כדאי לצאת עכשיו". בקיץ: חום של 32°+ בטיול של 12:30
  {
    const p = parts(now), dw = p.wd;
    const ws = new Date(Date.UTC(p.y, p.m - 1, p.d) - ((dw - 5 + 7) % 7) * 864e5), wk0 = ymd(ws.getUTCFullYear(), ws.getUTCMonth() + 1, ws.getUTCDate());
    const soon = Object.entries(DOGT).filter(([k, t]) => { const at = localToUtc(p.y, p.m, p.d, t[0], t[1]) - 30 * 60e3; return at <= now && now - at <= WINDOW; });
    if (soon.length) {
      const w = await getDoc(`${F}/weeks/${wk0}`).catch(() => null), sl = (w && w.slots) || {};
      const due = soon.map(([k, t]) => [k, t, sl[dw + '_' + k]]).filter(x => x[2] && !(w.done || {})[dw + '_' + x[0]]);
      if (due.length) {
        try {
          const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=32.0871&longitude=34.8875&hourly=temperature_2m,precipitation_probability&forecast_days=1&timezone=Asia%2FJerusalem');
          const j = r.ok ? await r.json() : null, H = j && j.hourly;
          for (const [k, t, who] of due) {
            const i = H ? H.time.findIndex(x => +x.slice(11, 13) === t[0]) : -1; if (i < 0) continue;
            const pr = H.precipitation_probability[i], tp = H.temperature_2m[i];
            if (pr >= 60) out.push({ key: `wxw_${ymd(p.y, p.m, p.d)}_${k}`, who: [who], tab: 'dog', body: `☔ צפוי גשם בטיול של ${t[2]}. כדאי לצאת עם לוני עכשיו` });
            else if (k === 'l' && tp >= 32) out.push({ key: `wxh_${ymd(p.y, p.m, p.d)}_${k}`, who: [who], tab: 'dog', body: `🥵 חם מאוד ב-12:30 (${Math.round(tp)}°). טיול קצר בצל, ומים ללוני` });
          }
        } catch (e) {}
      }
    }
  }

  // r2_morning (18/12/2026, הושלם 24/12): סיכום בוקר ב-07:00 לכל בת ולאמא – רק מה ששלה להיום: משימות, אירועים (גם חוגים קבועים) ומבחנים, תורנות של לוני.
  // אבא מקבל את שלו ב-08:00. מי שכיבתה בהגדרות (prefs/moff) לא מקבלת
  {
    const p = parts(now), t7 = localToUtc(p.y, p.m, p.d, 7, 0);
    if (t7 <= now && now - t7 <= WINDOW && p.wd !== 6) {
      const td = ymd(p.y, p.m, p.d), dw = p.wd;
      const ws = new Date(Date.UTC(p.y, p.m - 1, p.d) - ((dw - 5 + 7) % 7) * 864e5), wk0 = ymd(ws.getUTCFullYear(), ws.getUTCMonth() + 1, ws.getUTCDate());
      const [w, jl, cl] = await Promise.all([getDoc(`${F}/weeks/${wk0}`).catch(() => null), query('jobs', 'done', 'EQUAL', false).catch(() => []), list(F + '/cal').catch(() => [])]);
      const sl = (w && w.slots) || {}, e0 = localToUtc(p.y, p.m, p.d, 23, 59);
      const off = (await getDoc(F + '/prefs/moff').catch(() => null)) || {};
      let HY = null; try { HY = (await import('../data/hebcal.js')).hebYearly; } catch (e) {}
      const onDay = e => {
        if (!e.date || e.date > td || (e.until && e.until < td) || (e.skip || []).includes(td)) return false;
        if (!e.rep) return e.date === td;
        if (e.rep === 'w') return (Date.UTC(p.y, p.m - 1, p.d) - Date.parse(e.date + 'T00:00:00Z')) % (7 * 864e5) === 0;
        if (e.rep === 'y') return e.date.slice(5) === td.slice(5);
        return e.rep === 'h' && HY ? [...HY(e.date, td, td)].includes(td) : false;
      };
      for (const k of [...KIDS, 'mom']) {
        if (off[k] === true) continue;
        const L = [];
        const js = jl.filter(j => (j.to === k || j.claim === k) && (!j.due || Number(j.due) <= e0)).length; if (js) L.push(`📋 ${js} משימות`);
        const ev = cl.filter(e => onDay(e) && (e.fam || (Array.isArray(e.who) && e.who.includes(k)))).sort((a, b) => (a.kind === 'exam' ? 0 : 1) - (b.kind === 'exam' ? 0 : 1) || String(a.time || '').localeCompare(String(b.time || '')));
        ev.slice(0, 4).forEach(e => L.push((e.kind === 'exam' ? '📝 ' : '📅 ') + (e.time ? e.time + ' ' : '') + String(e.title || '').slice(0, 30)));
        const ws2 = Object.keys(sl).filter(x => +x.split('_')[0] === dw && sl[x] === k).map(x => DOGT[x.split('_')[1]] ? DOGT[x.split('_')[1]][2] : ''); if (ws2.length) L.push('🐾 ' + ws2.join(', '));
        const mk = `mo_${td}_${k}`; if (sent.has(mk)) continue;
        const nq = ((await niceLoad()).q[k] || []).map(i => String(i.b)); // r38_pushcap
        if (L.length || nq.length) out.push({ key: mk, who: [k], tab: 'today', nq: k, body: '☀️ בוקר טוב!' + (L.length ? ' היום: ' + L.join(' · ') : '') + (nq.length ? '\nגם: ' + nq.join(' · ').slice(0, 300) : '') });
      }
    }
  }

  // r19_askdad (הושלם 24/12/2026): שאלה של השבוע – ההורה מקבל התראה כששאלו אותו, והבת כשענו לה
  if (full) try {
    const q = await getDoc(F + '/prefs/askdad').catch(() => null), NM = { dad: 'אבא', mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    for (const [k, v] of Object.entries((q && q.q) || {})) {
      if (!v || !KIDS.includes(k) || !(v.to === 'dad' || v.to === 'mom')) continue;
      if (!v.ans && now - Number(v.at) < 6 * 3600e3) out.push({ key: `aq_${q.wk}_${k}`, who: [v.to], tab: 'today', body: `❓ ${NM[k]} שואלת: ${String(v.q || '').slice(0, 100)}` });
      if (v.ans && now - Number(v.ansAt) < 6 * 3600e3) out.push({ key: `aa_${q.wk}_${k}`, who: [k], tab: 'today', body: `💬 ${NM[v.to]} ענ${v.to === 'mom' ? 'תה' : 'ה'} על השאלה שלך` });
    }
  } catch (e) { console.log('שאלת השבוע: לא נשלח', e.message || e); }

  // r16_pdecide (הושלם 24/12/2026): החלטות פתוחות של ההורים – תזכורת ב-18:00, יום לפני תאריך היעד וביום עצמו
  {
    const p = parts(now), t18 = localToUtc(p.y, p.m, p.d, 18, 0);
    if (t18 <= now && now - t18 <= WINDOW) {
      const d = await getDoc(F + '/prefs/pdec').catch(() => null); let L = []; try { L = JSON.parse((d && d.j) || '[]'); } catch (e) {}
      const td = ymd(p.y, p.m, p.d), x = new Date(Date.UTC(p.y, p.m - 1, p.d) + 864e5), tm = ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
      for (const i of L) if (i && !i.done && (i.due === td || i.due === tm)) out.push({ key: `pc_${i.at}_${i.due}_${i.due === td ? 0 : 1}`, who: ['dad', 'mom'], tab: 'set', body: `🤔 ${i.due === td ? 'היום' : 'מחר'} מחליטים: ${String(i.t || '').slice(0, 80)}` });
    }
  }

  // סבב 37 (24/12/2026): "ביחד". התורות ושעת הצילום מחושבות בדיוק כמו באפליקציה (momMin, chefKid, ooPar)
  try {
    const p = parts(now), td = ymd(p.y, p.m, p.d), at = (h, m) => { const t = localToUtc(p.y, p.m, p.d, h, m); return t <= now && now - t <= WINDOW; };
    const NM = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' }, fr = new Date(Date.UTC(p.y, p.m - 1, p.d) - ((p.wd - 5 + 7) % 7) * 864e5);
    const wk = ymd(fr.getUTCFullYear(), fr.getUTCMonth() + 1, fr.getUTCDate()), wn = Math.floor((fr.getTime() + 36e6) / 6048e5);
    // הרגע שלנו: ראשון–חמישי, בשעה מפתיעה בין 15:30 ל-18:30
    if (p.wd < 5) { let x = 7; for (const c of td) x = (x * 31 + c.charCodeAt(0)) >>> 0; const m = 930 + Math.floor((x % 181) / 5) * 5;
      if (at(Math.floor(m / 60), m % 60)) out.push({ key: 'mm_' + td, who: ['dad', 'mom', ...KIDS], tab: 'fun_mom', body: '📸 הרגע שלנו! מה עושים עכשיו? יש שעתיים לצלם' }); }
    if (p.wd === 0 && at(17, 0)) {
      const c = KIDS[(wn + 2) % 4], d = await getDoc(`${F}/recipes/${wk}_${c}`).catch(() => null);
      if (!d) out.push({ key: 'ch_' + wk, who: [c], tab: 'fun_chef', body: `👩‍🍳 ${NM[c]}, השבוע את שפית הערב! בוחרים מתכון ויום` });
    }
    // זמן לשניים: ב-1 בחודש הבנות בוחרות (בשישי או בשבת: בראשון שאחרי). כל ערב ב-19:00 ההורה מקבל פעם אחת מי בחרה
    const mon = td.slice(0, 7), mi = p.y * 12 + p.m - 1, d1 = new Date(Date.UTC(p.y, p.m - 1, 1)).getUTCDay(), first = d1 === 5 ? 3 : d1 === 6 ? 2 : 1;
    if (p.d === first && at(16, 45)) for (const k of KIDS) out.push({ key: `oo_${mon}_${k}`, who: [k], tab: 'fun_two', body: `💞 החודש יש לך זמן לבד עם ${(mi + KIDS.indexOf(k)) % 2 ? 'אמא' : 'אבא'}. מה בא לך לעשות?` });
    if (at(19, 0)) for (const k of KIDS) {
      const d = await getDoc(`${F}/own/${k}/items/oo_${mon}`).catch(() => null);
      if (d && d.what && !d.day) out.push({ key: `op_${mon}_${k}_${d.at}`, who: [(mi + KIDS.indexOf(k)) % 2 ? 'mom' : 'dad'], tab: 'fun_two', body: `💞 ${NM[k]} בחרה: ${String(d.what).slice(0, 60)}. למצוא שעה?` });
    }
    // עונה חדשה בכל חודש עברי, ויומיים לפני סופו: המופע של לוני
    if (at(16, 15)) {
      const f = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', timeZone: 'UTC' }), hd = n => Object.fromEntries(f.formatToParts(new Date(Date.UTC(p.y, p.m - 1, p.d + n, 12))).map(x => [x.type, x.value]));
      if (hd(0).day === '1') out.push({ key: 'sn_' + td, who: ['dad', 'mom', ...KIDS], tab: 'fun_season', body: '🌙 חודש חדש, עונה חדשה! האתגר המשפחתי מחכה' });
      if (hd(3).day === '1') out.push({ key: 'tr_' + td, who: KIDS, tab: 'fun_trick', body: '🎪 עוד יומיים המופע של לוני! מתאמנים 5 דקות?' });
    }
    // צילומים נמחקים אחרי שבוע
    if (at(4, 0)) for (let n = 7; n <= 9; n++) { const x = new Date(Date.UTC(p.y, p.m - 1, p.d) - n * 864e5), k = ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
      for (const y of await list(`${F}/reveal/m_${k}/by`).catch(() => [])) await del(`${F}/reveal/m_${k}/by/${y.id}`); }
  } catch (e) { console.log('סבב 37: לא נשלח', e.message || e); }

  // סבב 40 (25/12/2026): הגינה, טלפון שבור, הסיפור האמיתי, צנצנת ההרפתקאות, מראה טובה. אותם חישובים כמו באפליקציה (mirKid, stPar, funWk)
  try {
    const p = parts(now), td = ymd(p.y, p.m, p.d), at = (h, m) => { const t = localToUtc(p.y, p.m, p.d, h, m); return t <= now && now - t <= WINDOW; };
    const NM = { dad: 'אבא', mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' }, ALL = ['dad', 'mom', ...KIDS], dk = t => { const q = parts(t); return ymd(q.y, q.m, q.d); };
    const fr = new Date(Date.UTC(p.y, p.m - 1, p.d) - ((p.wd - 5 + 7) % 7) * 864e5), wk = ymd(fr.getUTCFullYear(), fr.getUTCMonth() + 1, fr.getUTCDate()), wn = Math.floor((fr.getTime() + 36e6) / 6048e5);
    // הגינה: סופרים כל יום שעבר פעם אחת (last), עד 15 יום אחורה. sp = העונה שבה צמח כל צמח
    if (at(0, 5) || at(6, 0) || at(12, 0)) {
      const g = (await getDoc(F + '/prefs/garden')) || {}, D = n => { const x = new Date(Date.UTC(p.y, p.m - 1, p.d) - n * 864e5); return ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };
      const days = []; for (let n = 15; n >= 1; n--) if (D(n) > (g.last || '')) days.push(D(n));
      if (days.length) {
        const [jl, th] = await Promise.all([query('jobs', 'done', 'EQUAL', true), list(F + '/thanks')]), c = {}, add = (t, n) => { if (t) { const k = dk(Number(t)); c[k] = (c[k] || 0) + n; } };
        jl.forEach(j => add(j.doneAt, 1)); th.forEach(x => add(x.at, 2));
        const wks = new Set(days.map(k => { const [y, m, d] = k.split('-').map(Number), u = Date.UTC(y, m - 1, d), w = new Date(u).getUTCDay(), f = new Date(u - ((w + 2) % 7) * 864e5); return ymd(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate()); }));
        for (const w of wks) { const x = await getDoc(`${F}/weeks/${w}`); Object.values((x && x.done) || {}).forEach(v => { if (v && v.by) add(v.at, 1); }); }
        let n = Number(g.n) || 0, sp = String(g.sp || '');
        for (const k of days) { n += c[k] || 0; const m = +k.slice(5, 7), s = m <= 2 || m === 12 ? 'w' : m <= 5 ? 'p' : m <= 8 ? 's' : 'a'; while (sp.length < Math.floor(n / 10)) sp += s; }
        await put(F + '/prefs/garden', { n, sp, last: days[days.length - 1] });
      }
    }
    // טלפון שבור: ב-16:30 למי שעוד לא שיחק היום. שרשראות נמחקות אחרי שבועיים
    if (p.wd < 5 && at(16, 30)) {
      const c = await getDoc(`${F}/chains/${td}`).catch(() => null), s = Object.values((c && c.s) || {}), who = ALL.filter(id => !s.some(x => x.by === id));
      if (s.length < 6 && who.length) out.push({ key: 'dr_' + td, who, tab: 'fun_draw', body: s.length ? `✏️ טלפון שבור: ${s.length === 1 ? 'כבר שיחק אחד' : 'כבר שיחקו ' + s.length}. עכשיו תורך, זו דקה` : '✏️ טלפון שבור: מי מתחיל את השרשרת של היום?' });
    }
    if (at(4, 0)) for (const c of await list(F + '/chains').catch(() => [])) if (c.id < ymd(...(x => [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()])(new Date(Date.UTC(p.y, p.m - 1, p.d) - 14 * 864e5)))) await del(`${F}/chains/${c.id}`);
    // הסיפור האמיתי: תזכורת להורה שתורו ביום ראשון, הודעה לבנות על סיפור חדש, וחשיפה ב-20:00
    if (p.wd === 0 && at(12, 30) && !(await getDoc(`${F}/stories/${wk}`).catch(() => null))) out.push({ key: 'st_' + wk, who: [wn % 2 ? 'mom' : 'dad'], tab: 'fun_story', body: '📖 השבוע תורך לספר סיפור אמיתי מהחיים, עם פרט אחד חסר' });
    if (full) for (const x of await query('stories', 'at', 'GREATER_THAN_OR_EQUAL', now - 12 * 3600e3).catch(() => [])) if (!x.ans && x.by) out.push({ key: `sy_${x.id}`, who: KIDS, tab: 'fun_story', body: `📖 סיפור אמיתי חדש מ${NM[x.by] || 'ההורים'}. מה הפרט החסר?` });
    if (p.wd < 5 && at(20, 0)) {
      const pf = new Date(fr.getTime() - 7 * 864e5);
      for (const w of [wk, ymd(pf.getUTCFullYear(), pf.getUTCMonth() + 1, pf.getUTCDate())]) {
        const x = await getDoc(`${F}/stories/${w}`).catch(() => null); if (!x || x.ans || !x.revd || x.revd > td) continue;
        const L = await list(`${F}/reveal/st_${w}/by`), a = L.find(y => y.id === x.by); if (!a || !a.a) continue;
        if (await patch(`${F}/stories/${w}`, { ans: String(a.a), gs: JSON.stringify(Object.fromEntries(L.filter(y => KIDS.includes(y.id) && y.g).map(y => [y.id, String(y.g)]))) })) out.push({ key: `sr_${w}`, who: KIDS, tab: 'fun_story', body: '💡 התשובה של הסיפור נחשפה! מי ניחשה נכון?' });
      }
    }
    // צנצנת ההרפתקאות: יום אחרי "זמן לשניים" (ראשון–חמישי), אם עוד לא שלפו החודש
    const d2 = new Date(Date.UTC(p.y, p.m - 1, 2)).getUTCDay(), jd = d2 === 5 ? 4 : d2 === 6 ? 4 : 2;
    if (p.d === jd && at(17, 30)) { const j = await getDoc(F + '/prefs/jarpick').catch(() => null); if (!j || j.m !== td.slice(0, 7)) out.push({ key: 'jr_' + td, who: ALL, tab: 'fun_jar', body: '🫙 הגיע הזמן לשלוף הרפתקה מהצנצנת!' }); }
    // מראה טובה: יום שני 17:30 לכל מי שעוד לא כתב, ורביעי 19:00 לבת של השבוע
    const mk = KIDS[wn % 4];
    if ((p.wd === 1 && at(17, 30)) || (p.wd === 3 && at(19, 0))) {
      const d = await getDoc(`${F}/strengths/${wk}`).catch(() => null), v = (d && d.v) || {};
      if (p.wd === 1) { const who = ALL.filter(id => id !== mk && !v[id]); if (who.length) out.push({ key: 'mr_' + wk, who, tab: 'fun_mirror', body: `🪞 מראה טובה ל${NM[mk]}: מה חזק אצלה?` }); }
      else if (Object.keys(v).length) out.push({ key: 'mv_' + wk, who: [mk], tab: 'fun_mirror', body: `🪞 ${NM[mk]}, המשפחה כתבה עלייך משהו 💜` });
    }
  } catch (e) { console.log('סבב 40: לא נשלח', e.message || e); }

  // r3_weekplan (18/12/2026): במוצאי שבת ב-20:00 – תזכורת לאבא ולאמא לפתוח את "תכנון השבוע"
  {
    const p = parts(now), t20 = localToUtc(p.y, p.m, p.d, 20, 0);
    if (p.wd === 6 && t20 <= now && now - t20 <= WINDOW) out.push({ key: `wp_${ymd(p.y, p.m, p.d)}`, who: ['dad', 'mom'], tab: 'today', body: '📅 תכנון השבוע מחכה: מבחנים, חוגים, הסעות ולוני' });
  }

  // r11_care (18/12/2026): טיפולים של לוני – תזכורת לאבא ולאמא שבוע לפני (ב-18:00), ושוב ביום עצמו
  {
    const p = parts(now), t18 = localToUtc(p.y, p.m, p.d, 18, 0);
    if (t18 <= now && now - t18 <= WINDOW) {
      const c = await getDoc(`${F}/prefs/care`).catch(() => null);
      const CR = { vac: ['💉 חיסונים', 365], flea: ['🦟 פרעושים וקרציות', 30], groom: ['✂️ תספורת', 45], nails: ['🐾 ציפורניים', 30] };
      const td = Date.UTC(p.y, p.m - 1, p.d);
      for (const k in CR) {
        const x = c && c[k]; if (!x || !x.last) continue;
        const [y, m, d] = String(x.last).split('-').map(Number), due = Date.UTC(y, m - 1, d) + (Number(x.every) || CR[k][1]) * 864e5, days = Math.round((due - td) / 864e5);
        if (days === 7 || days === 0) out.push({ key: `cr_${k}_${x.last}_${days}`, who: ['dad', 'mom'], tab: 'dog', body: `🩺 לוני: ${CR[k][0]} ${days ? 'בעוד שבוע' : 'היום'}` });
      }
    }
  }

  // בקשות החלפה בתורנות של לוני: הודעה למי שביקשו ממנה, ולמבקשת כשענו לה
  {
    const sw = await query('swaps', 'at', 'GREATER_THAN_OR_EQUAL', now - 12 * 3600e3).catch(() => []);
    const NM = { dad: 'אבא', mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    for (const x of sw) {
      const at = Number(x.at) || 0;
      if (!at || now - at > 12 * 3600e3 || !x.to || !x.from) continue;
      if (x.status === 'pending') out.push({ key: `s_${x.id}`, who: [x.to], tab: 'dog', body: `🐾 ${NM[x.from] || ''} מבקש${x.from === 'dad' ? '' : 'ת'} להחליף איתך תורנות של לוני. נכנסים לאשר או לסרב.` });
      else if (x.status === 'approved' || x.status === 'declined') {
        const m = x.to === 'dad', ok = x.status === 'approved';
        out.push({ key: `s_${x.id}_${x.status}`, who: [x.from], tab: 'dog', body: `🐾 ${NM[x.to] || ''} ${ok ? (m ? 'אישר' : 'אישרה') + ' את ההחלפה. הלוח עודכן.' : (m ? 'לא יכול' : 'לא יכולה') + ' להחליף. אפשר לבקש ממישהו אחר.'}` });
      }
    }
  }

  // אוכל: תזכורת אחת ב-20:30 לבנות שעוד לא הזמינו ארוחת עשר וצהרון למחר (לא בליל שבת).
  // אין תזכורות חוזרות. אבא או אמא יכולים לשלוח תזכורת נוספת מהאפליקציה (pings)
  {
    const p = parts(now);
    const t2030 = localToUtc(p.y, p.m, p.d, 20, 30);
    const nx = new Date(Date.UTC(p.y, p.m - 1, p.d) + 864e5);
    const nk = ymd(nx.getUTCFullYear(), nx.getUTCMonth() + 1, nx.getUTCDate());
    // r21_daytype (18/12/2026): מחר חופש של משרד החינוך → אין תזכורת אוכל
    const offTmr = p.wd !== 5 && t2030 <= now && now - t2030 <= WINDOW && await schoolOff(F, nk);
    if (p.wd !== 5 && t2030 <= now && now - t2030 <= WINDOW && !offTmr) {
      const fd = await getDoc(`${F}/food/${nk}`);
      const ord = (fd && fd.orders) || {}, pls = (fd && fd.plans) || {};
      const pl = id => pls[id] && pls[id].at && pls[id].st ? pls[id] : null;
      // שישי (17/12/2026): זיו, רוני והילי לא צריכות אוכל, רק שעת השכמה
      const nf = id => p.wd === 4 && NOFOOD_FRI.includes(id);
      const wb = (fd && fd.wakeBy) || {};
      const who = KIDS.filter(id => !nf(id) && !pl(id) && !(ord[id] && ord[id].at));
      if (who.length) out.push({ key: `f_${nk}`, who, tab: 'food', body: '🍽️ מה להכין לך מחר? בוחרים ארוחת עשר, צהרון ושעת השכמה' });
      const wo = KIDS.filter(id => nf(id) && !(ord[id] && ord[id].at) && !(wb[id] && wb[id].at));
      if (wo.length) out.push({ key: `fwo_${nk}`, who: wo, tab: 'food', body: '⏰ מתי להעיר אותך מחר? בוחרים שעת השכמה' });
      const wp = KIDS.filter(id => !nf(id) && pl(id) && pl(id).st === 'wait');
      if (wp.length) out.push({ key: `fw_${nk}`, who: wp, tab: 'food', body: '🍽️ מחכה לך תכנון אוכל למחר. מאשרים או מבקשים משהו אחר' });
    }
  }

  // תזכורת או הודעה מתפרצת שאבא/אמא שלחו מהאפליקציה לבת (pings). נשלחת פעם אחת, עד 6 שעות אחרי
  {
    const pgs = await query('pings', 'at', 'GREATER_THAN', now - 6 * 3600e3).catch(() => []);
    for (const x of pgs) {
      if (x.seen || !KIDS.includes(x.to)) continue;
      const fromT = x.from === 'mom' ? 'אמא' : 'אבא';
      // r21_knock: דפיקה בדלת – רק בשעה הראשונה, ולא בלילה (22:30–06:30)
      if (x.kind === 'knock') {
        const q = parts(now), mm = q.h * 60 + q.mi;
        if (now - Number(x.at) > 3600e3 || mm >= 1350 || mm < 390) continue;
        out.push({ key: `pg_${x.id}`, who: [x.to], tab: 'today', body: `🚪 ${fromT}: ${String(x.text || '').slice(0, 60)}` });
        continue;
      }
      const nfx = parts(now).wd === 4 && NOFOOD_FRI.includes(x.to);
      const body = x.kind === 'food' ? `${nfx ? '⏰' : '🍽️'} ${fromT} מזכיר${x.from === 'mom' ? 'ה' : ''}: עוד לא בחרת ${nfx ? '' : 'אוכל ו'}שעת השכמה למחר` : `📣 ${fromT}: ${String(x.text || '').slice(0, 200)}`;
      out.push({ key: `pg_${x.id}`, who: [x.to], tab: x.kind === 'food' ? 'food' : 'today', body });
    }
  }

  // r38_goodguess (24/12/2026): שעה לפני ארוחת הערב (prefs/goodcfg.time, נקבע ע"י ההורים) – למי שעוד לא כתב. לא בשישי ובשבת
  try {
    const p = parts(now), td = ymd(p.y, p.m, p.d), t6 = localToUtc(p.y, p.m, p.d, 6, 0);
    // המשפטים נמחקים למחרת בבוקר
    if (t6 <= now && now - t6 <= WINDOW) for (const x of await list(F + '/good').catch(() => [])) if (String(x.day) < td) await del(`${F}/good/${x.id}`);
    // r37_word: תוצאות "המילה של היום" נמחקות אחרי יומיים (עוברים על 3 ימים, למקרה שהשרת פספס בוקר)
    if (t6 <= now && now - t6 <= WINDOW) for (const n of [2, 3, 4]) {
      const x = new Date(Date.UTC(p.y, p.m - 1, p.d) - n * 864e5), c = `${F}/reveal/word_${ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate())}/by`;
      for (const y of await list(c).catch(() => [])) await del(`${c}/${y.id}`);
    }
    if (full && p.wd !== 5 && p.wd !== 6 && p.h >= 11 && !sent.has('gg_' + td)) {
      const gc = await getDoc(F + '/prefs/goodcfg').catch(() => null), hm = /^(\d\d):(\d\d)$/.exec(String((gc && gc.time) || ''));
      if (hm) {
        const T = localToUtc(p.y, p.m, p.d, +hm[1], +hm[2]), t = T - 3600e3;
        if (t <= now && now - t <= WINDOW && now < T - 5 * 60e3) {
          const wrote = (await list(F + '/good').catch(() => [])).filter(x => x.day === td).map(x => x.id);
          const who = ['dad', 'mom', ...KIDS].filter(id => !wrote.includes(id));
          if (who.length) out.push({ key: 'gg_' + td, who, tab: 'good', body: '🍽️ מה היה טוב היום? כותבים משפט אחד, ובארוחה מנחשים מי כתב 😉' });
        }
      }
    }
  } catch (e) { console.log('משחק הארוחה: לא נשלח', e.message || e); }

  // r37_editor (24/12/2026): יום ראשון 16:00 – הבת שהטאבלט שלה השבוע. אותו סדר כמו באפליקציה (edWho), מ-27/12/2026
  {
    const p = parts(now), t = localToUtc(p.y, p.m, p.d, 16, 0), n = Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(2026, 11, 27)) / (7 * 864e5));
    const NME = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    if (p.wd === 0 && n >= 0 && t <= now && now - t <= WINDOW) out.push({ key: `ed_${ymd(p.y, p.m, p.d)}`, who: [KIDS[n % 4]], tab: 'editor', body: `🎨 ${NME[KIDS[n % 4]]}, השבוע הטאבלט שלך! בדיחה, ציור, סקר או המלצה – מה תבחרי?` });
  }

  // r38_yearpush (24/12/2026): התראה אחת לכל בת ש"השנה שלי" מוכנה. 25/12 ב-13:00, ואם זו שבת – למחרת
  {
    const p = parts(now);
    if (p.m === 12 && (p.d === 25 || p.d === 26)) {
      const d = new Date(Date.UTC(p.y, 11, 25)).getUTCDay() === 6 ? 26 : 25, t = localToUtc(p.y, 12, d, 13, 0);
      const NMY = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
      if (t <= now && now - t <= WINDOW) for (const k of KIDS) out.push({ key: `yr_${p.y}_${k}`, who: [k], tab: 'year', body: `🎉 ${NMY[k]}, ${p.y} שלך ב-yaya מוכנה! בואי לראות מה עשית השנה 💜` });
    }
  }

  // מילה טובה (קיר תודה): 5 דקות אחרי שנכתבה, התראה לכל המשפחה חוץ ממי שכתב. פעם אחת, עד 6 שעות אחרי
  if (full) {
    const tys = await query('thanks', 'at', 'GREATER_THAN', now - 6 * 3600e3).catch(() => []);
    const NMA = { dad: 'אבא', mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    for (const x of tys) {
      if (!NMA[x.by] || typeof x.t !== 'string' || !x.t.trim() || Number(x.at) > now - 5 * 60e3) continue;
      const to = x.to === 'luni' ? 'ללוני' : x.to === 'fam' ? 'לכל המשפחה' : NMA[x.to] ? 'ל' + NMA[x.to] : '';
      out.push({ key: `ty_${x.id}`, who: ['dad', 'mom', ...KIDS].filter(id => id !== x.by), tab: 'today', body: `💛 מילה טובה מ${NMA[x.by]} ${to}: ${x.t.trim().slice(0, 90)}` });
    }
  }

  // אבא: כל יום ב-21:00 מי מהבנות עוד לא מילאה אוכל או שעת השכמה למחר.
  // וברגע שהאחרונה סיימה למלא הכול, הודעה אחת ש"הכול מוכן למחר"
  {
    const p = parts(now);
    const t21q = localToUtc(p.y, p.m, p.d, 21, 0);
    if (p.h >= 6 && p.wd !== 5 && (full || (t21q <= now && now - t21q < 6 * 60e3))) {
      const nx = new Date(Date.UTC(p.y, p.m - 1, p.d) + 864e5);
      const nk = ymd(nx.getUTCFullYear(), nx.getUTCMonth() + 1, nx.getUTCDate());
      const [fd, wdef] = await Promise.all([getDoc(`${F}/food/${nk}`), getDoc(`${F}/prefs/wake`)]);
      const ord = (fd && fd.orders) || {}, pls = (fd && fd.plans) || {}, wks = (fd && fd.wakes) || {}, wb = (fd && fd.wakeBy) || {}, wd = wdef || {};
      const NM = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
      const lack = id => {
        const o = ord[id] && ord[id].at ? ord[id] : null, pl = pls[id] && pls[id].at && pls[id].st ? pls[id] : null;
        const food = (p.wd === 4 && NOFOOD_FRI.includes(id)) || o || (pl && pl.st !== 'wait') ? '' : pl ? 'לא אישרה את תכנון האוכל' : 'אוכל';
        const wake = (wks[id] && wb[id] && wb[id].at) || (o && o.wake) || (pl && pl.alt && pl.alt.wake) || wd[id];
        return [food, wake ? '' : 'שעת השכמה'].filter(Boolean);
      };
      const miss = KIDS.map(id => [id, lack(id)]).filter(([, l]) => l.length);
      const t21 = localToUtc(p.y, p.m, p.d, 21, 0);
      if (miss.length && t21 <= now && now - t21 <= WINDOW)
        out.push({ key: `fm_${nk}`, who: ['dad'], tab: 'food', body: '🍽️ עוד חסר למחר: ' + miss.map(([id, l]) => NM[id] + ' – ' + l.join(' ו')).join(' · ') });
      if (!miss.length) out.push({ key: `fall_${nk}`, who: ['dad'], tab: 'food', body: '🍽️ הכול מוכן למחר: כל הבנות בחרו אוכל ושעת השכמה ✓' });
    }
  }

  // אבא: כל יום ב-08:00 תזכורת שפותחת את "המשימות של אבא"
  {
    const p = parts(now), t8 = localToUtc(p.y, p.m, p.d, 8, 0);
    if (t8 <= now && now - t8 <= WINDOW)
      out.push({ key: `am_${ymd(p.y, p.m, p.d)}`, who: ['dad'], tab: 'today', body: '☀️ בוקר טוב! המשימות של אבא להיום' });
  }

  // r30_alert (אבא, 15/12/2026): ב-08:00, אם משהו לא תקין, אבא מקבל התראה אחת. בשבת לא נשלח (כמו כל ההתראות)
  if (full && monOk && on('r30_alert')) {
    const p = parts(now), t8 = localToUtc(p.y, p.m, p.d, 8, 0);
    if (t8 <= now && now - t8 <= WINDOW) {
      const iss = [], per = {};
      for (const x of Object.values(pok)) if (x && x.w) { const q = per[x.w] = per[x.w] || { ok: 0, f: 0 }; q.ok = Math.max(q.ok, Number(x.ok) || 0); q.f = Math.max(q.f, Number(x.f) || 0); }
      const NM30 = { dad: 'אבא', mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
      const failed = Object.keys(per).filter(w => per[w].f > per[w].ok && NM30[w]);
      if (failed.length) iss.push('התראה נכשלה אצל ' + failed.map(w => NM30[w]).join(', '));
      if (Number(mon.gap || monUp.gap) > now - 864e5) iss.push('השרת עצר ליותר משעה');
      const bk = await getDoc(F + '/prefs/bkmark').catch(() => null), bkAt = Number(bk && bk.at) || 0, bkf = Number(mon.bkfail || monUp.bkfail) || 0;
      if (bkf > bkAt || now - bkAt > 30 * 3600e3) iss.push('הגיבוי הלילי לא נשמר');
      // r28_rulesled: הבדיקה הלילית מצאה שהכללים לא פורסמו
      const rb = Number(mon.rbad || monUp.rbad) || 0, ro = Number(mon.rok || monUp.rok) || 0;
      if (rb > ro) iss.push('הכללים ב-Firebase לא פורסמו');
      // r23_safetyreport: עדכון שנכשל בבדיקה האוטומטית
      try {
        const ci = JSON.parse(mon.ci || monUp.ci || '{}') || {};
        for (const [k, nm] of [['yaya', 'yaya'], ['tm', 'teach-me']]) {
          const c = ci[k];
          if (c && c.ok === false) iss.push(`העדכון האחרון של ${nm} נכשל בבדיקה` + (c.live ? `, הבנות עם הגרסה מ-${c.live}` : ''));
        }
      } catch (e) {}
      // r10_away: מי שלא נכנסה לאפליקציה 3 ימים
      try {
        const ppl = await list(F + '/people').catch(() => []);
        const aw = ppl.filter(x => NM30[x.id] && x.id !== 'dad' && Number(x.seen) && now - Number(x.seen) > 3 * 864e5).map(x => NM30[x.id]);
        if (aw.length) iss.push('לא נכנסו 3 ימים: ' + aw.join(', '));
      } catch (e) {}
      // r28_pushstale: טלפון שלא קיבל אף התראה 48 שעות
      const stale = Object.keys(per).filter(w => NM30[w] && per[w].ok && now - per[w].ok > 48 * 3600e3 && !failed.includes(w));
      if (stale.length) iss.push('אין התראה 48 שעות אצל ' + stale.map(w => NM30[w]).join(', ') + ' (בטלפון שלה/שלו: הגדרות ← חיבור מחדש להתראות)');
      if (iss.length) out.push({ key: `mon_${ymd(p.y, p.m, p.d)}`, who: ['dad'], tab: 'set', body: '🩺 ' + iss.join(' · ') + '. פרטים בהגדרות ← ניטור' });
    }
  }

  // צלצול השכמה בבוקר: רק לאבא, בשעת ההשכמה שנקבעה לכל בת ולאמא (כדי שיעיר אותן).
  // אותה שעה לכמה אנשים = התראה אחת. השעה הקבועה לא חלה בשבת, רק שעה שנקבעה במיוחד לאותו יום.
  // התראה שאיחרה ביותר מ-20 דקות לא נשלחת (כבר לא רלוונטית)
  {
    const p = parts(now);
    if (p.h >= 4 && p.h < 13) {
      const td = ymd(p.y, p.m, p.d);
      const [fd, wdef] = await Promise.all([getDoc(`${F}/food/${td}`), getDoc(`${F}/prefs/wake`)]);
      const ord = (fd && fd.orders) || {}, pls = (fd && fd.plans) || {}, wks = (fd && fd.wakes) || {}, wb = (fd && fd.wakeBy) || {};
      // r21_daytype: ביום חופש השעה הקבועה לא חלה (רק שעה שנקבעה במיוחד)
      const wd = p.wd === 6 || await schoolOff(F, td) ? {} : (wdef || {});
      const ok = t => typeof t === 'string' && /^\d\d:\d\d$/.test(t) ? t : '';
      // אותו סדר עדיפויות כמו באפליקציה: מה שההורה קבע או מה שהבת בחרה (החדש מביניהם), ואם אין, השעה הקבועה
      const kidWake = id => {
        const pw = wks[id] && wb[id] && wb[id].at ? { t: wks[id], at: Number(wb[id].at) } : null;
        const o = ord[id] && ord[id].at ? ord[id] : null, pl = pls[id] && pls[id].at && pls[id].st ? pls[id] : null;
        const own = o && o.wake ? { t: o.wake, at: Number(o.at) } : (pl && pl.st === 'alt' && pl.alt && pl.alt.wake ? { t: pl.alt.wake, at: Number(pl.alt.at) || 0 } : null);
        if (pw && (!own || pw.at >= own.at)) return ok(pw.t);
        if (own) return ok(own.t);
        return ok(wd[id]);
      };
      const NM = { mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
      const byT = {};
      for (const id of [...KIDS, 'mom']) {
        const t = id === 'mom' ? ok(wks.mom) || ok(wd.mom) : kidWake(id);
        if (t) (byT[t] = byT[t] || []).push(id);
      }
      for (const t in byT) {
        const [hh, mm] = t.split(':').map(Number), at = localToUtc(p.y, p.m, p.d, hh, mm);
        if (at > now || now - at > 20 * 60e3) continue;
        const names = byT[t].map(id => NM[id]);
        const txt = names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' ו' + names[names.length - 1];
        out.push({ key: `wk_${td}_${t.replace(':', '')}`, who: ['dad'], tab: 'food', body: `⏰ ${t} · זמן להעיר את ${txt}` });
      }
    }
  }

  // תכנון אוכל של אבא/אמא לבנות: הודעה לבת על תכנון חדש, להורים על בקשה למשהו אחר, ולבת על התשובה
  if (full) {
    const p = parts(now);
    const NM = { dad: 'אבא', mom: 'אמא', ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
    const ks = [0, 1].map(n => { const x = new Date(Date.UTC(p.y, p.m - 1, p.d) + n * 864e5); return ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); });
    const docs = await Promise.all(ks.map(k => getDoc(`${F}/food/${k}`)));
    const mt = (o, mk) => [...((o && o[mk]) || []), ...(o && o[mk + 'X'] ? [o[mk + 'X']] : [])].join(', ') || '—';
    const fresh = t => t && now - Number(t) < 12 * 3600e3;
    ks.forEach((k, i) => {
      const pls = (docs[i] && docs[i].plans) || {};
      const when = i ? 'מחר' : 'היום';
      // שעת השכמה שאבא או אמא קבעו לבת
      const wks = (docs[i] && docs[i].wakes) || {}, wb = (docs[i] && docs[i].wakeBy) || {};
      for (const id of KIDS) {
        const b = wb[id], t = wks[id];
        if (t && b && fresh(b.at)) out.push({ key: `fwk_${k}_${id}_${b.at}`, who: [id], tab: 'food', body: `⏰ ${b.by === 'mom' ? 'אמא קבעה' : 'אבא קבע'} לך השכמה ל${when} ב-${t}` });
      }
      for (const id of KIDS) {
        const x = pls[id]; if (!x || !x.at || !x.st) continue;
        const pm = x.by === 'mom';
        if (x.st === 'wait' && fresh(x.at)) out.push({ key: `fp_${k}_${id}_${x.at}`, who: [id], tab: 'food', body: `🍽️ ${pm ? 'אמא תכננה' : 'אבא תכנן'} לך אוכל ל${when}. מאשרים או מבקשים משהו אחר` });
        if (x.st === 'alt' && x.alt && fresh(x.alt.at)) out.push({ key: `fa_${k}_${id}_${x.alt.at}`, who: ['dad', 'mom'], tab: 'food', body: `🍽️ ${NM[id]} ביקשה משהו אחר ל${when}: ארוחת עשר – ${mt(x.alt, 'ten')}, צהרון – ${mt(x.alt, 'lunch')}` });
        if ((x.st === 'altok' || x.st === 'kept') && fresh(x.dt)) {
          const dm = (x.dby || x.by) === 'mom';
          out.push({ key: `fd_${k}_${id}_${x.dt}`, who: [id], tab: 'food', body: x.st === 'altok' ? `🍽️ ${dm ? 'אמא אישרה' : 'אבא אישר'} את הבקשה שלך` : `🍽️ ${dm ? 'אמא השאירה' : 'אבא השאיר'} את התכנון ל${when}` });
        }
      }
    });
  }

  // לוח משפחתי: תזכורות לאירועים (ולבחינות מ-teach-me שהוגדרה להן תזכורת). אין הגדרה = אין תזכורת
  {
    // בכל הרצה: רק אירועים שהוגדרה להם תזכורת. ב-16:00 (תזכורת בחינות): כל הלוח
    const p16 = parts(now), t16a = localToUtc(p16.y, p16.m, p16.d, 16, 0), examRun = t16a <= now && now - t16a <= WINDOW;
    const [evs, tmo] = examRun
      ? await Promise.all([list(F + '/cal'), list(F + '/caltm')])
      : await calRem(full);
    const ALL = ['dad', 'mom', ...KIDS];
    const KN = { cls: ['חוג', '🎨'], exam: ['בחינה', '📝'], event: ['אירוע', '🎉'], bday: ['יום הולדת', '🎂'], appt: ['תור', '🩺'], other: ['אחר', '📌'] };
    const p = parts(now);
    const dk = n => { const x = new Date(Date.UTC(p.y, p.m - 1, p.d) + n * 864e5); return ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };
    const A = dk(-1), B = dk(8), T0 = dk(0), T1 = dk(1);
    const kd = k => { const a = k.split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2]); };
    const kOf = ms => { const x = new Date(ms); return ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };
    let HEBY = null; try { HEBY = (await import('../data/hebcal.js')).hebYearly; } catch (e) {}
    const occ = ev => {
      const o = [], skip = new Set(ev.skip || []);
      if (!ev.date) return o;
      if (!ev.rep) { if (ev.date >= A && ev.date <= B) o.push(ev.date); return o; }
      const end = ev.until && ev.until < B ? ev.until : B;
      if (ev.rep === 'w') {
        let d = kd(ev.date); const a = kd(A);
        if (d < a) d += Math.floor((a - d) / (7 * 864e5)) * 7 * 864e5;
        for (let i = 0; i < 4; i++, d += 7 * 864e5) { const k = kOf(d); if (k > end) break; if (k >= A && !skip.has(k)) o.push(k); }
      } else if (ev.rep === 'y') {
        const md = ev.date.slice(4);
        for (const y of new Set([+A.slice(0, 4), +B.slice(0, 4)])) { const k = y + md; if (k >= ev.date && k >= A && k <= end && !skip.has(k)) o.push(k); }
      } else if (ev.rep === 'h' && HEBY) {
        // r21_hebyear: כל שנה לפי התאריך העברי
        for (const k of HEBY(ev.date, A, end)) if (!skip.has(k)) o.push(k);
      }
      return o;
    };
    const remAt = (ev, k) => {
      const r = ev.rem; if (!r) return 0;
      const [y, m, d] = k.split('-').map(Number);
      if (ev.time) {
        const [hh, mm] = String(ev.time).split(':').map(Number);
        if (r[0] === 'm') return localToUtc(y, m, d, hh, mm) - Number(r.slice(1)) * 60e3;
        if (r[0] === 'd') { const x = new Date(kd(k) - Number(r.slice(1)) * 864e5); return localToUtc(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), hh, mm); }
        return localToUtc(y, m, d, hh, mm);
      }
      if (r[0] === 'd') { const x = new Date(kd(k) - Number(r.slice(1)) * 864e5); return localToUtc(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), 19, 0); }
      return localToUtc(y, m, d, 7, 30);
    };
    const items = evs.map(e => Object.assign({}, e));
    for (const o of tmo) if (o.rem && o.date && o.pid) items.push({ id: 'tm_' + o.id, kind: 'exam', title: o.title || 'בחינה', who: [o.pid], date: o.date, time: o.time || '', rem: o.rem, by: o.by || '' });
    for (const ev of items) {
      if (!ev.rem) continue;
      const who = new Set(ev.fam ? ALL : (ev.who || []));
      if (ev.by) who.add(ev.by);
      for (const k of occ(ev)) {
        const t = remAt(ev, k);
        if (!t || t > now || now - t > WINDOW) continue;
        const kn = KN[ev.kind] || KN.other;
        const when = k === T0 ? 'היום' : k === T1 ? 'מחר' : k.slice(8).replace(/^0/, '') + '.' + k.slice(5, 7).replace(/^0/, '');
        out.push({ key: `e_${ev.id}_${k}_${ev.rem}_${String(ev.time || '').replace(':', '')}`, who: [...who], tab: 'cal', body: kn[1] + ' ' + (ev.title || kn[0]) + ' · ' + when + (ev.time ? ' ב-' + ev.time : '') });
      }
    }

    // בחינות: תזכורת אחת לכל בת, יומיים לפני, ב-16:00 (בלי קשר לתזכורת שהוגדרה ביומן)
    if (examRun) {
      const D2 = dk(2), NMK = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
      let tm = null;
      try { tm = await tmExams(); console.log('בחינות מ-teach-me:', tm.length); }
      catch (e) {
        console.log('קריאה מ-teach-me נכשלה, משתמשים בעותק מהאפליקציה:', e.message || e);
        const m = await getDoc(F + '/prefs/tmex').catch(() => null);
        try { tm = JSON.parse((m && m.j) || '[]'); } catch (e2) { tm = []; }
      }
      const by = {}; // בת -> [{title, tm}]
      const add = (id, title, fromTm, raw) => { if (KIDS.includes(id)) (by[id] = by[id] || []).push({ title, tm: fromTm, raw: raw || '' }); };
      for (const x of tm || []) {
        const ov = tmo.find(o => o.id === x.id);
        if ((ov && ov.date ? ov.date : x.date) !== D2) continue;
        add(x.pid, x.subj === 'dict' ? 'הכתבה באנגלית' : TMSUBJ[x.subj] ? 'בחינה ב' + TMSUBJ[x.subj] : 'בחינה', x.subj || '*');
      }
      for (const ev of evs) {
        if (ev.kind !== 'exam' || !occ(ev).includes(D2)) continue;
        { const raw = String(ev.title || '').trim(); for (const id of ev.fam ? KIDS : (ev.who || [])) add(id, examWord(raw || 'בחינה'), '', raw); }
      }
      const rot = (await getDoc(F + '/prefs/examrot').catch(() => null)) || {}, nrot = {};
      const dd = new Date(kd(D2)), dayTxt = 'ביום ' + DAYN[dd.getUTCDay()];
      for (const id in by) {
        // אותה בחינה שנכתבה גם ביומן וגם ב-teach-me נספרת פעם אחת
        const tms = by[id].filter(e => e.tm), titles = [];
        for (const e of by[id]) {
          const generic = !/[א-תa-z]{2}/i.test(e.raw.replace(/בחינה|מבחן|בוחן/g, ''));
          if (!e.tm && tms.some(t => t.tm === '*' || generic || e.raw.includes(TMSUBJ[t.tm] || '@@'))) continue;
          if (!titles.includes(e.title)) titles.push(e.title);
        }
        if (!titles.length) continue;
        const x = titles.length === 1 ? titles[0] : (titles.length === 2 ? 'שתי בחינות: ' : titles.length + ' בחינות: ') + titles.join(' ו');
        const key = `x_${id}_${D2}`, n = Number(rot[id]) || 0;
        if (sent.has(key)) continue;
        nrot[id] = n + 1;
        out.push({ key, who: [id], tab: 'cal', body: '📝 ' + EXAM_MSG[n % EXAM_MSG.length](NMK[id], x, dayTxt) });
      }
      if (Object.keys(nrot).length) await put(F + '/prefs/examrot', Object.assign({}, rot, nrot));
    }
  }

  // מזג אוויר ובגדים (אבא, 14/12/2026): לבנות ולאבא ואמא ב-07:15 (להיום) וב-21:00 (למחר). פתח תקווה, Open-Meteo.
  // בבוקר (07–08): מתחת ל-15° מעיל, מתחת ל-18° סווטשירט. ביום (07–16): מעל 22° חם.
  // תוספות (כל אחת עם אישור/דחייה בהגדרות): מטריה, שכבה להוריד, מים וכובע, רוח
  try {
    const p = parts(now);
    const slots = [[7, 15, 0], [21, 0, 1]].filter(([h, mi]) => { const t = localToUtc(p.y, p.m, p.d, h, mi); return t <= now && now - t <= WINDOW; });
    for (const [, , add] of slots) {
      const x = new Date(Date.UTC(p.y, p.m - 1, p.d) + add * 864e5), dk = ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
      const key = `wx_${dk}_${add ? 'ev' : 'am'}`;
      if (sent.has(key)) continue;
      const r = await net('https://api.open-meteo.com/v1/forecast?latitude=32.0871&longitude=34.8875&hourly=temperature_2m,precipitation_probability,wind_speed_10m&timezone=Asia%2FJerusalem&forecast_days=3');
      if (!r.ok) throw new Error('תחזית ' + r.status);
      const body = wxWear(await r.json(), dk, add ? 'מחר' : 'היום', on);
      if (body) out.push({ key, who: ['dad', 'mom', ...KIDS], tab: 'today', body });
    }
  } catch (e) { console.log('מזג אוויר: לא נשלח', e.message || e); }

  // ראש חודש (אבא, 11/12/2026): לכל המשפחה, יום לפני ב-19:00 ובבוקר של ראש החודש ב-07:30.
  // התזכורת של יום לפני שנופלת בשבת: בשישי זזה ל-12:00, ובשבת לאחרי צאת השבת. בוקר ראש חודש שחל בשבת: אין (בשבת אין התראות)
  try {
    const H = await import('../data/hebcal.js');
    const ALLF = ['dad', 'mom', ...KIDS], p = parts(now);
    const dk = n => { const x = new Date(Date.UTC(p.y, p.m - 1, p.d) + n * 864e5); return ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };
    for (const e of H.hebEvents(dk(-1), dk(2)).filter(x => x.rc)) {
      const [y, m, d] = e.date.split('-').map(Number);
      const tm = localToUtc(y, m, d, 7, 30);
      if (tm <= now && now - tm <= WINDOW)
        out.push({ key: `rc_${e.date}_am`, who: ALLF, tab: 'cal', body: '🌙 היום ' + e.title + '. חודש טוב!' });
      if (!e.first) continue;
      const pv = new Date(Date.UTC(y, m - 1, d) - 864e5), py = pv.getUTCFullYear(), pm = pv.getUTCMonth() + 1, pd = pv.getUTCDate();
      let te = localToUtc(py, pm, pd, 19, 0);
      if (shabbatAt(te)) te = pv.getUTCDay() === 5 ? localToUtc(py, pm, pd, 12, 0) : sunsetMs(py, pm, pd) + SH_OUT + 10 * 60e3;
      if (te <= now && now - te <= WINDOW)
        out.push({ key: `rc_${e.date}_ev`, who: ALLF, tab: 'cal', body: '🌙 ' + (e.days === 2 ? 'מחר ומחרתיים' : 'מחר') + ' ראש חודש ' + e.month });
    }
  } catch (e) { console.log('ראש חודש: לא חושב', e.message || e); }

  // r29_g08 (15/12/2026): אתגר בזק – פעם בשבוע, ביום ובשעה אקראיים (קבועים לכל שבוע): ראשון–חמישי, 16:00–19:30. 30 דקות, הראשונה זוכה
  try {
    if (on('r29_g08')) {
      const p = parts(now), sun = new Date(Date.UTC(p.y, p.m - 1, p.d) - p.wd * 864e5);
      const wk = ymd(sun.getUTCFullYear(), sun.getUTCMonth() + 1, sun.getUTCDate());
      let x = 0; for (const c of 'flash' + wk + CODE) x = (x * 31 + c.codePointAt(0)) | 0; x = x >>> 0;
      const sd = new Date(sun.getTime() + (x % 5) * 864e5), mins = 16 * 60 + (Math.floor(x / 5) % 8) * 30;
      const t = localToUtc(sd.getUTCFullYear(), sd.getUTCMonth() + 1, sd.getUTCDate(), Math.floor(mins / 60), mins % 60);
      if (t <= now && now - t <= 60 * 60e3 && !shabbatAt(now)) {
        const fl = await getDoc(F + '/prefs/flash').catch(() => null);
        if (!fl || fl.wk !== wk) {
          const L = ['לסדר את שידת הסלון', 'לקפל סל כביסה אחד', 'לסדר את כל הנעליים בכניסה', 'לרוקן את המדיח', 'לאסוף את כל הכוסות בבית למטבח', 'לסדר את ארון המעילים', 'לנגב את שולחן האוכל והכיסאות', 'לסדר מדף אחד במקרר'];
          const task = L[Math.floor(x / 40) % L.length], due = now + 30 * 60e3, dp = parts(due);
          const hm = String(dp.h).padStart(2, '0') + ':' + String(dp.mi).padStart(2, '0');
          if (fl && fl.wk) { const old = await getDoc(`${F}/jobs/flash_${fl.wk}`).catch(() => null); if (old && !old.done && !old.claim) await del(`${F}/jobs/flash_${fl.wk}`); }
          if (await put(`${F}/jobs/flash_${wk}`, { text: '⚡ אתגר בזק עד ' + hm + ': ' + task + ' · 🎁 הראשונה בוחרת שירים בארוחת שבת', due, hasT: false, by: 'dad', at: now, claim: null, done: false, ok: false, pts: 20, to: 'all', flash: true })) {
            await put(F + '/prefs/flash', { wk, at: now });
            out.push({ key: `fl_${wk}`, who: KIDS, tab: 'jobs', body: '⚡ אתגר בזק! 30 דקות: ' + task + '. מי ראשונה?' });
          }
        }
      }
    }
  } catch (e) { console.log('אתגר בזק: לא נוצר', e.message || e); }

  // r29_g15 (15/12/2026): דחיסה בראש חודש עברי, רק אחרי שהגיבוי הלילי של אותו לילה נשמר.
  // שבועות של לוני ומשימות שבוצעו, שעברו יותר מ-400 יום, נשמרים כסיכום חודשי ב-prefs/hist ורק אז נמחקים
  try {
    if (on('r29_g15')) {
      const p = parts(now), td = ymd(p.y, p.m, p.d);
      const hd = parseInt(new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: TZ, day: 'numeric' }).format(new Date(now)), 10);
      if (hd === 1 && p.h >= 4 && p.h < 8) {
        const [mk, cp] = await Promise.all([getDoc(F + '/prefs/bkmark').catch(() => null), getDoc(F + '/prefs/compact').catch(() => null)]);
        if (mk && mk.date === td && (!cp || cp.date !== td)) {
          const lp = parts(now - 400 * 864e5), lim = ymd(lp.y, lp.m, lp.d);
          const h0 = await getDoc(F + '/prefs/hist').catch(() => null);
          let H = {}; try { H = JSON.parse((h0 && h0.j) || '{}') || {}; } catch (e) {}
          const M = m => (H[m] = H[m] || { walks: {}, jobs: {} }), gone = [];
          for (const w of await list(F + '/weeks')) {
            if (!/^\d{4}-\d\d-\d\d$/.test(w.id) || w.id >= lim) continue;
            const m = M(w.id.slice(0, 7));
            for (const k in (w.done || {})) { const by = w.done[k] && w.done[k].by; if (by) m.walks[by] = (m.walks[by] || 0) + 1; }
            gone.push(`${F}/weeks/${w.id}`);
          }
          for (const j of await query('jobs', 'due', 'LESS_THAN', now - 400 * 864e5)) {
            if (!j.done) continue;
            const d = parts(j.due), m = M(ymd(d.y, d.m, 1).slice(0, 7)), who = j.doneBy || j.claim || j.to || '';
            m.jobs[who] = (m.jobs[who] || 0) + 1; gone.push(`${F}/jobs/${j.id}`);
          }
          if (!gone.length || await put(F + '/prefs/hist', { j: JSON.stringify(H), at: now })) {
            for (const g of gone) await del(g);
            await put(F + '/prefs/compact', { date: td, at: now, n: gone.length });
            console.log('דחיסה חודשית:', gone.length, 'מסמכים');
          }
        }
      }
    }
  } catch (e) { console.log('דחיסה: לא בוצעה', e.message || e); }

  // r31_prep (אבא, 16/12/2026): הכנות למחר שהורה שלח באופן יזום (prefs/prep). לכל בת ההודעה שלה
  try {
    const pp = await getDoc(F + '/prefs/prep').catch(() => null), at = Number(pp && pp.at) || 0;
    if (at && now - at < 30 * 60e3 && pp.j) {
      const M = JSON.parse(pp.j) || {}, tp = parts(now), td = ymd(tp.y, tp.m, tp.d);
      const head = `🌙 הכנות ${String(pp.day) === td ? 'להיום' : 'למחר'} ${pp.by === 'mom' ? 'מאמא' : 'מאבא'}:`;
      for (const id of KIDS) {
        const L = M[id];
        if (Array.isArray(L) && L.length) out.push({ key: `prep_${at}_${id}`, who: [id], tab: 'today', body: head + '\n' + L.slice(0, 10).map(String).join('\n') });
      }
    }
  } catch (e) { console.log('הכנות: לא נשלח', e.message || e); }

  // r32_prepnudge + r32_preppoints (אבא, 16/12/2026): תזכורת עדינה ב-21:00 לבת שלא סימנה הכול, ב-21:30 לאבא מי לא סיימה,
  // ונקודה קטנה (prefs/preppts) לבת שסיימה עד 21:30. פעם ביום לכל בת. בשבת לא נשלח (הסינון הכללי למטה)
  try {
    const pp = await getDoc(F + '/prefs/prep').catch(() => null), at = Number(pp && pp.at) || 0;
    if (at && pp.j && pp.day) {
      const M = JSON.parse(pp.j) || {}, tp = parts(now), td = ymd(tp.y, tp.m, tp.d);
      const tm = new Date(Date.UTC(tp.y, tp.m - 1, tp.d) + 864e5), tmk = ymd(tm.getUTCFullYear(), tm.getUTCMonth() + 1, tm.getUTCDate());
      const kids = KIDS.filter(id => Array.isArray(M[id]) && M[id].length), left = kids.filter(id => !pp['ok_' + id]);
      const NM = { ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' };
      // ההכנות נשלחו היום, בשביל מחר
      if (String(pp.day) === tmk && at >= localToUtc(tp.y, tp.m, tp.d, 0, 0)) {
        const t21 = localToUtc(tp.y, tp.m, tp.d, 21, 0), t2130 = localToUtc(tp.y, tp.m, tp.d, 21, 30);
        if (on('r32_prepnudge') && at < t21 && t21 <= now && now - t21 <= WINDOW)
          for (const id of left) out.push({ key: `prepn_${at}_${id}`, who: [id], tab: 'today', body: '🌙 עוד כמה הכנות קטנות למחר. מסמנים ✓ ואפשר לנוח 💜' });
        if (on('r32_prepnudge') && at < t2130 && t2130 <= now && now - t2130 <= WINDOW && left.length)
          out.push({ key: `prepd_${at}`, who: ['dad'], tab: 'today', body: '🌙 עוד לא סיימו את ההכנות למחר: ' + left.map(id => NM[id]).join(', ') });
      }
      if (on('r32_preppoints')) {
        const pd = await getDoc(F + '/prefs/preppts').catch(() => null);
        let P = {}; try { P = JSON.parse((pd && pd.j) || '{}') || {}; } catch (e) {}
        let ch = !pd;
        for (const id of kids) {
          const ok = Number(pp['ok_' + id]) || 0, k = pp.day + '_' + id;
          if (!ok || P[k]) continue;
          const op = parts(ok), okd = ymd(op.y, op.m, op.d), dl = localToUtc(op.y, op.m, op.d, 21, 30);
          // סיימה ביום ששלחו (או ביום עצמו) ועד 21:30
          if ((okd === String(pp.day) || String(pp.day) > okd) && ok <= dl) { P[k] = ok; ch = true; }
        }
        for (const k in P) if (now - Number(P[k]) > 70 * 864e5) { delete P[k]; ch = true; }
        if (ch) await put(F + '/prefs/preppts', { j: JSON.stringify(P), at: now });
      }
    }
  } catch (e) { console.log('הכנות 21:00: לא בוצע', e.message || e); }

  if (ptest && ptest.who && now - Number(ptest.at) < 30 * 60e3)
    out.push({ key: `t_${ptest.at}`, who: [String(ptest.who)], tab: 'today', body: '🔔 בדיקה: ההתראות של yaya מגיעות לטלפון הזה ✓' });

  // המאגר פומבי: בדוח לא נכתבים תוכן ההודעות או שמות (r7_logs)
  let nSent = 0, nPh = 0, nFail = 0, changed = !slDoc;
  const saveLog = async () => {
    for (const k in sentMap) if (now - Number(sentMap[k]) > 3 * 864e5) { delete sentMap[k]; changed = true; }
    if (changed) await put(F + '/prefs/sentlog', { j: JSON.stringify(sentMap), at: now });
    changed = false;
  };
  // r3_quiet (18/12/2026): שעות שקט 22:30–06:30. עוברות רק התראות של לוני (תורנות 22:00 ותזכורת על טיול שלא סומן), צלצול השכמה, דפיקה בדלת ובדיקה.
  // כל השאר נשמר בצד (prefs/quietq) ונשלח ב-06:30
  const qp = parts(now), qmm = qp.h * 60 + qp.mi, quiet = qmm >= 1350 || qmm < 390;
  const QOK = /^(d_|dm_|wk_|t_|pg_|wxw_)/;
  let quietQ = [];
  if (!quiet && (full || qmm < 420)) { const qd = await getDoc(F + '/prefs/quietq').catch(() => null); let q = []; try { q = JSON.parse((qd && qd.j) || '[]'); } catch (e) {} if (q.length) { q.forEach(x => out.push(Object.assign({}, x, { key: x.key + '_q' }))); await put(F + '/prefs/quietq', { j: '[]', at: now }).catch(() => {}); console.log('שעות שקט: נשלחות ' + q.length + ' התראות שחיכו'); } }
  try {
    const shabbat = shabbatAt(now), ttl = Math.min(3600, secsToShabbat(now));
    if (shabbat) console.log('שבת: לא נשלחות התראות');
    for (const n of out) {
      if (sent.has(n.key)) continue;
      sent.add(n.key);
      if (quiet && !shabbat && !QOK.test(n.key)) { quietQ.push({ key: n.key, who: n.who, tab: n.tab, body: n.body }); sentMap[n.key] = now; changed = true; continue; }
      // בשבת: נרשם כאילו נשלח, כדי שלא יישלח גם אחרי צאת שבת
      if (shabbat) { sentMap[n.key] = now; changed = true; continue; }
      let who = n.who;
      if (NICE.test(n.key)) {
        const st = await niceLoad();
        who = who.filter(id => {
          if (!KIDS.includes(id)) return true;
          if ((st.c[id] || 0) < NICE_MAX) { st.c[id] = (st.c[id] || 0) + 1; niceCh = true; return true; }
          if (!NICE_NOW.test(n.key)) { (st.q[id] = st.q[id] || []).push({ b: String(n.body).slice(0, 120), at: now }); niceCh = true; }
          return false;
        });
      }
      if (n.nq && nice && nice.q[n.nq]) { delete nice.q[n.nq]; niceCh = true; }
      await loadSubs();
      const targets = subs.filter(s => who.includes(s.who));
      for (const s of targets) {
        const payload = JSON.stringify({ title: 'yaya', body: n.body, tab: n.tab, tag: n.key });
        if (DRY) { console.log('DRY', s.who, n.body); continue; }
        try { await webpush.sendNotification(JSON.parse(s.sub), payload, { TTL: ttl, urgency: 'high' }); nPh++; pok[s.id] = Object.assign({}, pok[s.id], { w: s.who, ok: now }); pokCh = true; }
        catch (e) {
          if (e.statusCode === 404 || e.statusCode === 410) { await del(`${F}/push/${s.id}`); delete pok[s.id]; }
          else pok[s.id] = Object.assign({}, pok[s.id], { w: s.who, f: now });
          pokCh = true;
          nFail++; console.log('שליחה נכשלה:', e.statusCode || 'שגיאה');
        }
      }
      sentMap[n.key] = now; changed = true; nSent++;
      if (nSent % 5 === 0) await saveLog();
    }
  } finally {
    if (quietQ.length) { const qd = await getDoc(F + '/prefs/quietq').catch(() => null); let q = []; try { q = JSON.parse((qd && qd.j) || '[]'); } catch (e) {} await put(F + '/prefs/quietq', { j: JSON.stringify(q.concat(quietQ).slice(-40)), at: now }).catch(() => {}); console.log('שעות שקט: ' + quietQ.length + ' התראות יישלחו ב-06:30'); }
    await saveLog();
    if (niceCh) await put(F + '/prefs/nicecnt', { j: JSON.stringify(nice), at: now }).catch(() => {});
    if (pokCh) await put(F + '/prefs/pushok', { j: JSON.stringify(pok), at: now }).catch(() => {});
  }
  console.log('נשלחו ' + nSent + ' התראות (' + nPh + ' טלפונים' + (nFail ? ', ' + nFail + ' נכשלו' : '') + ')');
  await healthDone(nFail > 0 && nPh === 0, { fail: nFail });
}

// r49_quotaguard (אבא, 26/12/2026): כשהמכסה היומית נגמרה, מייל אחד מ-GitHub ולא אחד לכל ריצה.
// הכישלון הראשון ביום המכסה נשאר "נכשל" (זה המייל). אם כבר יש כישלון כזה, הריצה מסתיימת בשקט
async function quotaMailed() {
  try {
    const r = await fetch('https://api.github.com/repos/asyiphone1-glitch/Top-five-family/actions/workflows/push.yml/runs?status=failure&per_page=5', { headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + process.env.GH_TOKEN } });
    if (!r.ok) return false;
    const d = quotaDay(Date.now());
    return ((await r.json()).workflow_runs || []).some(x => String(x.id) !== RUN && quotaDay(Date.parse(x.created_at)) === d);
  } catch (e) { return false; }
}
main().catch(async e => {
  console.error(e.message || e);
  if (QUOTA) {
    // כתיבות נספרות בנפרד מקריאות, ולכן אפשר לסמן את זה. patch: שאר מצב השרת לא נמחק
    await patch(`families/${CODE}/prefs/health`, { at: Date.now(), err: 1, quota: Date.now() }).catch(() => {});
    console.log('המכסה היומית של Firebase נגמרה. חוזרת בחצות של קליפורניה (בערך 10:00 בישראל)');
    process.exit(await quotaMailed() ? 0 : 1);
  }
  await healthDone(true, { crash: Date.now() }); process.exit(1);
});
