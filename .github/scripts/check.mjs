// בדיקה אוטומטית לפני שהגרסה נשארת באוויר (r15_gate / r18_gate)
import fs from 'fs';
import { execFileSync } from 'child_process';
const fail = [];
const html = fs.readFileSync('index.html', 'utf8');
if (!/<\/html>\s*$/i.test(html)) fail.push('index.html לא נגמר ב-</html>');
const mods = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (!mods.length) fail.push('לא נמצא הקוד הראשי ב-index.html');
mods.forEach((js, i) => {
  const f = `/tmp/yaya-mod-${i}.mjs`; fs.writeFileSync(f, js);
  try { execFileSync('node', ['--check', f], { stdio: 'pipe' }); } catch (e) { fail.push('שגיאת תחביר ב-index.html: ' + String(e.stderr).split('\n').slice(0, 4).join(' ')); }
});
for (const f of ['push/send.mjs', 'push/calbox.mjs', 'push/add.mjs', 'push/addcal.mjs', 'sw.js', 'tm.js', 'data/adv.js', 'data/parashot.js', 'data/hebcal.js', 'data/tv.js', 'data/dvar.js', 'data/fun.js', 'data/comic.js']) {
  if (!fs.existsSync(f)) continue;
  try { execFileSync('node', ['--check', f], { stdio: 'pipe' }); } catch (e) { fail.push('שגיאת תחביר ב-' + f + ': ' + String(e.stderr).split('\n').slice(0, 4).join(' ')); }
}
try { JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8')); } catch (e) { fail.push('manifest.webmanifest לא תקין'); }
if (!/match \/families\/\{code\}/.test(fs.readFileSync('firestore.rules', 'utf8'))) fail.push('firestore.rules חסר');
for (const [f, n] of [['data/adv.js', 'RECS'], ['data/parashot.js', 'PARASHOT'], ['data/tv.js', 'RIDDLES'], ['data/tv.js', 'DINQ'], ['data/words.js', 'WORDS'], ['data/fun.js', 'SEASONS'], ['data/fun.js', 'TRICKS']]) {
  if (!fs.existsSync(f)) { fail.push('חסר הקובץ ' + f); continue; }
  try { const m = await import(process.cwd() + '/' + f); if (!m[n] || !Object.keys(m[n]).length) fail.push(f + ' ריק'); } catch (e) { fail.push(f + ' לא נטען: ' + e.message); }
}
// r37_word: כל מילה 5 אותיות עבריות, בלי כפילויות
try {
  const { WORDS } = await import(process.cwd() + '/data/words.js');
  const odd = WORDS.filter((w, i) => !/^[א-ת]{5}$/.test(w) || WORDS.indexOf(w) !== i);
  if (odd.length) fail.push('data/words.js: מילים לא תקינות: ' + odd.slice(0, 5).join(', '));
} catch (e) { fail.push('data/words.js לא נטען: ' + e.message); }
// לוח השנה העברי: בדיקת תאריכים ידועים
try {
  const H = await import(process.cwd() + '/data/hebcal.js');
  const L = H.hebEvents('2026-12-01', '2027-10-31'), has = (d, t) => L.some(e => e.date === d && e.title.startsWith(t));
  for (const [d, t] of [['2026-12-05', 'חנוכה'], ['2026-12-10', 'ראש חודש טבת'], ['2027-03-23', 'פורים'], ['2027-04-22', 'פסח'], ['2027-05-11', 'יום הזיכרון'], ['2027-05-12', 'יום העצמאות'], ['2027-10-02', 'ראש השנה'], ['2027-10-11', 'יום כיפור']])
    if (!has(d, t)) fail.push('לוח עברי: חסר ' + t + ' ב-' + d);
} catch (e) { fail.push('data/hebcal.js לא נטען: ' + e.message); }
// r21_daytype + r58_warpause: ימי חופש. בזמן ההפסקה של המלחמה כל יום חופש, ו"יום לימודים בכל זאת" מחזיר יום רגיל
try {
  const S = await import(process.cwd() + '/data/school.js'), k = '2027-01-05';
  if (!S.isOff('2026-12-06', null)) fail.push('data/school.js: חנוכה לא מסומן כחופש');
  if (S.isOff(k, { on: { [k]: true } })) fail.push('data/school.js: "יום לימודים בכל זאת" לא עובד');
  if (S.PAUSE && !S.isOff(k, null)) fail.push('data/school.js: ההפסקה דלוקה אבל יום רגיל לא מסומן כחופש');
  if (!S.PAUSE && S.isOff(k, null)) fail.push('data/school.js: יום לימודים רגיל מסומן כחופש');
} catch (e) { fail.push('data/school.js לא נטען: ' + e.message); }
if (fail.length) { console.log('❌ הבדיקה נכשלה:\n- ' + fail.join('\n- ')); process.exit(1); }
console.log('✅ הבדיקה עברה');
