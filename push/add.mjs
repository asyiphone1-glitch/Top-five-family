// r42_chatcal: רץ ב-GitHub (add.yml). מוסיף אירוע אחד ללוח, או מוחק אירוע שנוסף מהצ'אט (מזהה cl_). לא כותב תוכן ללוג
import fs from 'node:fs';
import crypto from 'node:crypto';
import { open, event } from './calbox.mjs';
const src = fs.readFileSync(new URL('./send.mjs', import.meta.url), 'utf8'), API_KEY = /const API_KEY = '([^']+)'/.exec(src)[1], PROJECT = /const PROJECT = '([^']+)'/.exec(src)[1];
const CODE = String(process.env.FAMILY_CODE || '').trim().toLowerCase().replace(/\s+/g, ''), PRIV = String(process.env.VAPID_PRIVATE || '').trim();
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/families/${encodeURIComponent(CODE)}`;
const enc = v => Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) };
try {
  if (!CODE || !PRIV) throw new Error('חסרים סודות');
  const o = open(process.env.ITEM, PRIV), id = String(o.id || '');
  if (o.op !== 'wake' && o.op !== 'brk' && !/^cl_[a-z0-9]{12,30}$/.test(id)) throw new Error('מזהה לא תקין');
  const b = Buffer.from(fs.readFileSync(new URL('./rt.enc', import.meta.url), 'utf8').trim(), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update('yaya-rt:' + PRIV).digest(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
  const rt = Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  let r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rt) });
  if (!r.ok) throw new Error('כניסה נכשלה ' + r.status);
  const H = { Authorization: 'Bearer ' + (await r.json()).id_token, 'Content-Type': 'application/json' };
  if (o.op === 'brk') {
    // ארוחת בוקר של בת ליום אחד, בטבלה "כולם במבט אחד" (food/{date}: brk). טקסט ריק מוחק
    const pid = String(o.pid || ''), date = String(o.date || ''), t = String(o.text || '').trim().slice(0, 80);
    if (!['ziv', 'roni', 'hili', 'aviv'].includes(pid) || !/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error('ארוחת בוקר לא תקינה');
    r = await fetch(`${BASE}/food/${date}?updateMask.fieldPaths=brk.${pid}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: t ? { brk: { mapValue: { fields: { [pid]: enc(t) } } } } : {} }) });
    if (!r.ok) throw new Error('כתיבה נכשלה ' + r.status);
    r = await fetch(`${BASE}/food/${date}`, { headers: H }); if (!r.ok) throw new Error('קריאה נכשלה ' + r.status);
    const got = ((((await r.json()).fields || {}).brk || {}).mapValue || {}).fields || {};
    if (t ? !(got[pid] && got[pid].stringValue === t) : got[pid]) throw new Error('ארוחת הבוקר לא נמצאה אחרי הכתיבה');
    console.log('RESULT added brk');
  } else if (o.op === 'wake') {
    // שעת השכמה של בת ליום אחד, כמו שאבא קובע באפליקציה (food/{date}: wakes + wakeBy)
    const pid = String(o.pid || ''), date = String(o.date || ''), t = String(o.time || '');
    if (!['ziv', 'roni', 'hili', 'aviv'].includes(pid) || !/^\d{4}-\d\d-\d\d$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error('השכמה לא תקינה');
    const now = Date.now(), m = f => ({ mapValue: { fields: f } });
    r = await fetch(`${BASE}/food/${date}?updateMask.fieldPaths=wakes.${pid}&updateMask.fieldPaths=wakeBy.${pid}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { wakes: m({ [pid]: enc(t) }), wakeBy: m({ [pid]: m({ by: enc('dad'), at: enc(now) }) }) } }) });
    if (!r.ok) throw new Error('כתיבה נכשלה ' + r.status);
    r = await fetch(`${BASE}/food/${date}`, { headers: H }); if (!r.ok) throw new Error('קריאה נכשלה ' + r.status);
    const f = (await r.json()).fields || {}, got = (((f.wakes || {}).mapValue || {}).fields || {})[pid];
    if (!got || got.stringValue !== t) throw new Error('ההשכמה לא נמצאה אחרי הכתיבה');
    console.log('RESULT added wake');
  } else if (o.op === 'del') {
    r = await fetch(`${BASE}/cal/${id}`, { method: 'DELETE', headers: H }); if (!r.ok) throw new Error('מחיקה נכשלה ' + r.status);
    console.log('RESULT deleted');
  } else {
    const ev = event(o);
    r = await fetch(`${BASE}:runQuery`, { method: 'POST', headers: H, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'cal' }], where: { fieldFilter: { field: { fieldPath: 'date' }, op: 'EQUAL', value: enc(ev.date) } } } }) });
    if (!r.ok) throw new Error('קריאה נכשלה ' + r.status);
    const S = f => (f && f.stringValue || '').trim(), day = (await r.json()).filter(x => x.document).map(x => x.document.fields || {});
    if (day.some(f => S(f.title) === ev.title && S(f.time) === ev.time)) console.log('RESULT exists');
    else {
      r = await fetch(`${BASE}/cal?documentId=${id}`, { method: 'POST', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(ev).map(([k, v]) => [k, enc(v)])) }) });
      if (!r.ok) throw new Error('כתיבה נכשלה ' + r.status);
      // קוראים חזרה, כדי לא לדווח "נוסף" בלי שזה באמת שם
      r = await fetch(`${BASE}/cal/${id}`, { headers: H }); if (!r.ok) throw new Error('האירוע לא נמצא אחרי הכתיבה ' + r.status);
      console.log('RESULT added');
    }
  }
} catch (e) { console.log('RESULT failed: ' + (e.message || e)); process.exit(1); }
