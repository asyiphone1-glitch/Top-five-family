/* לוח השנה העברי ביומן (אבא, 11/12/2026): ראשי חודשים, חגים, צומות וימים מיוחדים (לוח ארץ ישראל).
   מחושב בטלפון לפי לוח השנה העברי של הדפדפן, בלי רשת. גם שרת ההתראות משתמש בקובץ הזה (ראש חודש).
   hebEvents('2026-12-01','2027-01-31') → [{date, title, icon, rc, month, day, days, first}] */
const HM = { Tishri: 'תשרי', Heshvan: 'חשוון', Kislev: 'כסלו', Tevet: 'טבת', Shevat: 'שבט', 'Adar I': 'אדר א׳', 'Adar II': 'אדר ב׳', Adar: 'אדר', Nisan: 'ניסן', Iyar: 'אייר', Sivan: 'סיוון', Tamuz: 'תמוז', Av: 'אב', Elul: 'אלול' };
const ORDER = ['Tishri', 'Heshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar I', 'Adar', 'Adar II', 'Nisan', 'Iyar', 'Sivan', 'Tamuz', 'Av', 'Elul'];
const ABC = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ז׳', 'ח׳'];
let F = null;
const fmt = () => F || (F = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
const key = ms => { const d = new Date(ms); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
const ms = k => { const a = k.split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2], 12); };
const addK = (k, n) => key(ms(k) + n * 864e5);
const dow = k => new Date(ms(k)).getUTCDay();
function heb(t) {
  const p = fmt().formatToParts(new Date(t)), g = x => (p.find(q => q.type === x) || {}).value || '';
  return { d: parseInt(g('day'), 10), m: g('month'), y: parseInt(g('year'), 10) };
}
const yearMap = {}, yearEv = {};
/* כל הימים של שנה עברית אחת: "חודש-יום" → תאריך לועזי */
function days(Y) {
  if (yearMap[Y]) return yearMap[Y];
  const map = {}, g = Y - 3761;
  for (let t = Date.UTC(g, 7, 15, 12), i = 0; i < 420; i++, t += 864e5) {
    const h = heb(t);
    if (h.y === Y) map[h.m + '-' + h.d] = key(t);
    else if (h.y > Y) break;
  }
  return (yearMap[Y] = map);
}
function build(Y) {
  if (yearEv[Y]) return yearEv[Y];
  const M = days(Y), out = [];
  const get = (m, d) => M[m + '-' + d] || null;
  const add = (k, title, icon, x) => { if (k) out.push(Object.assign({ date: k, title, icon }, x || {})); };
  const leap = !!get('Adar II', 1), AD = leap ? 'Adar II' : 'Adar';
  const months = ORDER.filter(m => get(m, 1));
  /* ראשי חודשים: א׳ בחודש, ול׳ בחודש הקודם אם יש בו 30 יום. לא בתשרי (ראש השנה) */
  months.forEach((m, i) => {
    if (m === 'Tishri') return;
    const name = HM[m], k1 = get(m, 1), k0 = get(months[i - 1], 30);
    const base = { rc: true, month: name, days: k0 ? 2 : 1 };
    if (k0) { add(k0, 'ראש חודש ' + name + ' (יום א׳)', '🌙', Object.assign({ day: 1, first: true }, base)); add(k1, 'ראש חודש ' + name + ' (יום ב׳)', '🌙', Object.assign({ day: 2 }, base)); }
    else add(k1, 'ראש חודש ' + name, '🌙', Object.assign({ day: 1, first: true }, base));
  });
  /* צום שחל בשבת נדחה ליום ראשון */
  const fast = (m, d) => { const k = get(m, d); return k && dow(k) === 6 ? addK(k, 1) : k; };
  add(get('Tishri', 1), 'ראש השנה (יום א׳)', '🍎'); add(get('Tishri', 2), 'ראש השנה (יום ב׳)', '🍎');
  add(fast('Tishri', 3), 'צום גדליה', '🕯️');
  add(get('Tishri', 9), 'ערב יום כיפור', '🤍'); add(get('Tishri', 10), 'יום כיפור', '🤍');
  add(get('Tishri', 14), 'ערב סוכות', '🌿'); add(get('Tishri', 15), 'סוכות', '🌿');
  for (let d = 16; d <= 20; d++) add(get('Tishri', d), 'חול המועד סוכות', '🌿');
  add(get('Tishri', 21), 'הושענא רבה', '🌿'); add(get('Tishri', 22), 'שמיני עצרת ושמחת תורה', '📜');
  { const k = get('Kislev', 25); if (k) for (let i = 0; i < 8; i++) add(addK(k, i), 'חנוכה, נר ' + ABC[i], '🕎'); }
  add(get('Tevet', 10), 'צום עשרה בטבת', '🕯️');
  add(get('Shevat', 15), 'ט״ו בשבט', '🌳');
  { let k = get(AD, 13); if (k && dow(k) === 6) k = addK(k, -2); add(k, 'תענית אסתר', '🕯️'); }
  add(get(AD, 14), 'פורים', '🎭'); add(get(AD, 15), 'שושן פורים', '🎭');
  add(get('Nisan', 14), 'ערב פסח', '🍷'); add(get('Nisan', 15), 'פסח', '🍷');
  for (let d = 16; d <= 20; d++) add(get('Nisan', d), 'חול המועד פסח', '🍷');
  add(get('Nisan', 21), 'שביעי של פסח', '🍷');
  /* יום השואה: כ״ז בניסן. ביום שישי מוקדם לחמישי, ביום ראשון נדחה לשני */
  { let k = get('Nisan', 27); if (k) { const w = dow(k); if (w === 5) k = addK(k, -1); else if (w === 0) k = addK(k, 1); } add(k, 'יום השואה', '🕯️'); }
  /* יום העצמאות: ה׳ באייר. בשישי או בשבת מוקדם לחמישי, בשני נדחה לשלישי. יום הזיכרון יום לפניו */
  { let k = get('Iyar', 5); if (k) { const w = dow(k); if (w === 5) k = addK(k, -1); else if (w === 6) k = addK(k, -2); else if (w === 1) k = addK(k, 1); add(addK(k, -1), 'יום הזיכרון', '🕯️'); add(k, 'יום העצמאות', '🇮🇱'); } }
  add(get('Iyar', 18), 'ל״ג בעומר', '🔥');
  add(get('Iyar', 28), 'יום ירושלים', '🇮🇱');
  add(get('Sivan', 5), 'ערב שבועות', '🌾'); add(get('Sivan', 6), 'שבועות', '🌾');
  add(fast('Tamuz', 17), 'צום י״ז בתמוז', '🕯️');
  { const k = fast('Av', 9); add(addK(k, -1), 'ערב תשעה באב', '🕯️'); add(k, 'תשעה באב', '🕯️'); }
  add(get('Av', 15), 'ט״ו באב', '❤️');
  add(get('Elul', 29), 'ערב ראש השנה', '🍎');
  out.sort((a, b) => a.date.localeCompare(b.date) || (b.rc ? 1 : 0) - (a.rc ? 1 : 0));
  return (yearEv[Y] = out);
}
export function hebEvents(a, b) {
  try {
    const y0 = heb(ms(a)).y, y1 = heb(ms(b)).y, out = [];
    if (!y0 || !y1) return [];
    for (let Y = y0; Y <= y1 && Y < y0 + 5; Y++) build(Y).forEach(e => { if (e.date >= a && e.date <= b) out.push(e); });
    return out;
  } catch (e) { return []; }
}

/* r21_hebyear (18/12/2026): "כל שנה לפי התאריך העברי" – ימי הולדת עבריים ואזכרות.
   מחזיר את כל התאריכים הלועזיים בטווח [a,b] שבהם חל אותו יום וחודש עברי כמו k0.
   ל׳ בחודש שאין בו ל׳ → א׳ בחודש הבא. אדר בשנה רגילה → אדר ב׳ בשנה מעוברת. אדר א׳/ב׳ → אדר בשנה רגילה */
export function hebYearly(k0, a, b) {
  const h0 = heb(ms(k0)), out = [];
  if (!h0.y) return out;
  const ya = heb(ms(a)).y, yb = heb(ms(b)).y;
  for (let Y = Math.max(h0.y, ya); Y <= yb; Y++) {
    const M = days(Y), leap = !!M['Adar II-1'];
    let m = h0.m;
    if (m === 'Adar' && leap) m = 'Adar II';
    if ((m === 'Adar I' || m === 'Adar II') && !leap) m = 'Adar';
    let k = M[m + '-' + h0.d];
    if (!k && h0.d === 30) {
      const ms2 = ORDER.filter(x => M[x + '-1']), i = ms2.indexOf(m);
      if (i >= 0 && ms2[i + 1]) k = M[ms2[i + 1] + '-1'];
    }
    if (k && k >= a && k <= b && k >= k0) out.push(k);
  }
  return out;
}
/* התאריך העברי של יום, לתצוגה: "ט״ו בשבט" */
export function hebLabel(k) { const h = heb(ms(k)); return h.d + ' ב' + (HM[h.m] || h.m); }
