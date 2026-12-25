// r42_chatcal (אבא, 25/12/2026): אירוע שאבא כותב בצ'אט נכנס לבד ללוח של yaya.
// הצ'אט מצפין את האירוע (seal) ומפעיל את add.yml. השרת, שהוא מכשיר מאושר, פותח (open) ורושם.
// המאגר פומבי: בלוגים ובקלט יש רק טקסט מוצפן. ההפעלה עצמה אפשרית רק למי שיש לו הרשאת כתיבה למאגר.
import crypto from 'node:crypto';
import fs from 'node:fs';
export const VAPID_PUB = /const VAPID_PUB = '([^']+)'/.exec(fs.readFileSync(new URL('./send.mjs', import.meta.url), 'utf8'))[1];
const MAX_AGE = 20 * 60e3;
const kdf = (z, eph) => Buffer.from(crypto.hkdfSync('sha256', z, eph, 'yaya-cal-v1', 32));
export function seal(o, pub = VAPID_PUB) {
  const e = crypto.createECDH('prime256v1'), eph = e.generateKeys(), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', kdf(e.computeSecret(Buffer.from(pub, 'base64url')), eph), iv);
  const b = Buffer.concat([c.update(JSON.stringify({ ...o, ts: Date.now() }), 'utf8'), c.final()]);
  return Buffer.concat([eph, iv, c.getAuthTag(), b]).toString('base64url');
}
export function open(s, priv) {
  const b = Buffer.from(String(s), 'base64url'), e = crypto.createECDH('prime256v1'); e.setPrivateKey(Buffer.from(priv, 'base64url'));
  const eph = b.subarray(0, 65), d = crypto.createDecipheriv('aes-256-gcm', kdf(e.computeSecret(eph), eph), b.subarray(65, 77));
  d.setAuthTag(b.subarray(77, 93));
  const o = JSON.parse(Buffer.concat([d.update(b.subarray(93)), d.final()]).toString('utf8'));
  // הרצה חוזרת של בקשה ישנה לא תחזיר אירוע שנמחק
  if (!(Math.abs(Date.now() - Number(o.ts)) < MAX_AGE)) throw new Error('הבקשה ישנה');
  return o;
}
const WHO = ['dad', 'mom', 'ziv', 'roni', 'hili', 'aviv'];
// בונה מסמך אירוע באותו מבנה כמו saveCal באפליקציה
export function event(o) {
  const s = (v, n) => String(v || '').trim().slice(0, n), T = /^([01]\d|2[0-3]):[0-5]\d$/, now = Date.now();
  const title = s(o.title, 80), date = s(o.date, 10), time = s(o.time, 5), end = s(o.end, 5), fam = o.fam === true, who = fam ? [] : [...new Set(o.who || [])];
  if (!title) throw new Error('חסרה כותרת');
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date) throw new Error('תאריך לא תקין');
  if (time && !T.test(time) || end && (!T.test(end) || !time || end <= time)) throw new Error('שעה לא תקינה');
  if (!fam && (!who.length || who.some(w => !WHO.includes(w)))) throw new Error('חסר של מי האירוע');
  const rem = s(o.rem, 4); if (rem && !(time ? ['m0', 'm10', 'm30', 'm60', 'm120', 'd1', 'd2', 'd7'] : ['a0', 'd1', 'd2', 'd7']).includes(rem)) throw new Error('תזכורת לא תקינה');
  return { title, kind: 'event', fam, who, date, time, end, rep: '', cd: false, until: '', place: s(o.place, 80), note: s(o.note, 200), rem, up: now, by: 'dad', at: now, skip: [] };
}
