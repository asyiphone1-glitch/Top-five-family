// בדיקת ניווט אוטומטית (r20_navtest): 6 טאבים × 6 פרופילים, בדפדפן אמיתי עם Firebase מדומה.
// בודק: אין שגיאות JS, כל לשונית נפתחת, הבנות לא רואות קניות/ניהול/הבנות היום,
// וכל קישור ישן מהתראות (?tab=...) פותח את המקום הנכון (r20_links).
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const FAKE = fs.readFileSync(path.join(ROOT, '.github/scripts/fakefb.js'), 'utf8');
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => fs.existsSync(f));
const PROFILES = ['dad', 'mom', 'ziv', 'roni', 'hili', 'aviv'];
const ADULT = p => p === 'dad' || p === 'mom';
const ORIGIN = 'http://yaya.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json', '.json': 'application/json' };

// מה כל כפתור פותח: [כפתור בסרגל התחתון, לשונית פנימית או null, מסך tab-*]
const WALK = [
  ['nv-today', null, 'today'],
  ['nb-house', 'nv-jobs', 'jobs'],
  ['nb-dog', 'nv-dog', 'dog'],
  ['nb-wake', 'nv-food', 'food'],
  ['nb-wake', 'nv-wake', 'wake', 'kid'],
  // r27_inline: אצל ההורים ההשכמה נקבעת מ"כולם במבט אחד", ו"שעת השכמה" מובילה לשם
  ['nb-wake', 'nv-wake', 'food', 'adult'],
  ['nb-plan', 'nv-cal', 'cal'],
  ['nb-plan', 'nv-radar', 'radar', 'adult'],
  ['nb-family', 'nv-kids', 'kids', 'adult'],
  ['nb-family', 'nv-thanks', 'thanks'],
  ['nb-family', 'nv-wheel', 'wheel'],
  // r29_g03: "חדר המפגש" רק לבנות
  ['nb-family', 'nv-room', 'room', 'kid'],
  // r33_ux_msgtab + r33_ux_msgkids: טאב "הודעות" לכולם
  ['nb-msgs', null, 'msgs']
];
// קישורים ישנים מהתראות -> מסך + כפתור תחתון פעיל
const LINKS = { today: ['today', 'nv-today'], jobs: ['jobs', 'nb-house'], food: ['food', 'nb-wake'], wake: ['wake', 'nb-wake'], dog: ['dog', 'nb-dog'], cal: ['cal', 'nb-plan'], taxi: ['today', 'nv-today'], set: ['set', null] };
const KID_HIDDEN = ['pingOpen', 'nv-shop', 'nv-home', 'nv-kids', 'nv-radar', 'msHome', 'msWall'];
const KID_NEVER = ['shop', 'home', 'kids', 'radar'];

function seed(pid) {
  const F = 'families/testfamily01';
  const s = {};
  s[F + '/prefs/meta'] = { created: 1 };
  s[F + '/dev/test-uid'] = { ok: true, pid, at: 1, kind: 'מחשב' };
  PROFILES.forEach(p => { s[F + '/people/' + p] = { name: p }; });
  return s;
}

const fails = [];
const bad = (p, m) => fails.push(p + ': ' + m);

const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
async function open(pid, query, width) {
  const ctx = await browser.newContext({ viewport: { width: width || 390, height: 844 }, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', serviceWorkers: 'block' });
  await ctx.addInitScript(([pid, sd]) => {
    window.__SEED = sd;
    try {
      localStorage.setItem('tff.code', 'testfamily01');
      localStorage.setItem('tff.me', pid);
      localStorage.setItem('tff.pinask.' + pid, '1');
      if (pid !== 'dad' && pid !== 'mom') localStorage.setItem('yaya.lock', pid);
    } catch (e) {}
  }, [pid, seed(pid)]);
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname === 'www.gstatic.com' && u.pathname.includes('firebasejs')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE });
    if (u.origin === ORIGIN) {
      let f = decodeURIComponent(u.pathname); if (f === '/' || f === '') f = '/index.html';
      const fp = path.join(ROOT, f);
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) return route.fulfill({ status: 200, contentType: TYPES[path.extname(fp)] || 'application/octet-stream', body: fs.readFileSync(fp) });
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({ status: 503, body: '' }); // בלי רשת חיצונית בבדיקה
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
  await page.goto(ORIGIN + '/' + (query || ''));
  await page.waitForSelector('#s-main:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(1600);
  return { ctx, page, errs };
}
async function tap(page, id) { const ok = await page.evaluate(id => { const e = document.getElementById(id); if (!e) return false; e.click(); return true; }, id); return ok; }
const visTab = page => page.evaluate(() => { const t = [...document.querySelectorAll('#s-main [id^="tab-"]')].filter(e => !e.hidden).map(e => e.id.slice(4)); return t.join(','); });
const visible = (page, id) => page.evaluate(id => { const e = document.getElementById(id); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, id);

// r12_schedtest (18/12/2026): 200 שבועות מדומים של שיבוץ לוני
{
  const { ctx, page } = await open('dad');
  const sb = await page.evaluate(() => window.__yayaSched ? window.__yayaSched(200) : ['__yayaSched חסר']);
  if (sb.length) bad('שיבוץ לוני', sb.slice(0, 5).join(' | ') + (sb.length > 5 ? ' ועוד ' + (sb.length - 5) : ''));
  else console.log('✅ שיבוץ לוני: 200 שבועות מדומים בלי הפרות');
  const sw = await page.evaluate(() => window.__yayaSchedWarn || []);
  if (sw.length) console.log('⚠️ שיבוץ לוני (רק דיווח): ' + sw.length + ' שבועות שבהם אבא עושה יותר מ-4 מעל בת. למשל: ' + sw[0]);
  await ctx.close();
}
// r36_rel_test (21/12/2026): משימה של 60 תווים מוצגת במלואה, וה-✕ מוסתר עד החלקה
{
  const { ctx, page, errs } = await open('dad');
  const lt = await page.evaluate(() => window.__yayaLongTask ? window.__yayaLongTask() : ['__yayaLongTask חסר']);
  if (lt.length) bad('משימה ארוכה', lt.join(' | '));
  else console.log('✅ משימה ארוכה: 60 תווים מוצגים במלואם');
  if (errs.length) bad('משימה ארוכה', 'שגיאות JS: ' + errs[0]);
  await ctx.close();
}
// r23_lazytablet (18/12/2026): בדיקה מלאה של הטאבלט – נפתח, תוכן השקופיות נטען מהקובץ הנפרד, וכל שקופית נבנית בלי שגיאה
{
  const { ctx, page, errs } = await open('dad', '?tab=tv', 1280);
  await page.waitForTimeout(2500);
  const tvVis = await page.evaluate(() => { const t = document.getElementById('tv'); return !!t && !t.hidden && !!document.querySelector('#tvStage .tvs'); });
  if (!tvVis) bad('טאבלט', 'מצב טאבלט לא נפתח או שאין שקופית');
  const r = await page.evaluate(() => window.__yayaTvTest ? window.__yayaTvTest() : { errs: ['__yayaTvTest חסר'], shown: [], data: 0 });
  if (r.errs.length) bad('טאבלט', r.errs.slice(0, 5).join(' | '));
  if (!r.data) bad('טאבלט', 'קובץ התוכן data/tv.js לא נטען');
  if (errs.length) bad('טאבלט', 'שגיאות JS: ' + errs.slice(0, 3).join(' | '));
  if (!r.errs.length && r.data && tvVis && !errs.length) console.log('✅ טאבלט: ' + r.shown.length + ' שקופיות הוצגו בלי שגיאות, התוכן נטען מקובץ נפרד');
  await ctx.close();
}
for (const pid of PROFILES) {
  const { ctx, page, errs } = await open(pid);
  // 6 כפתורים בסרגל התחתון, תמיד (15/12/2026: לוני והשכמה בנפרד)
  const n6 = await page.evaluate(() => [...document.querySelectorAll('nav.nav > button:not(.fabr)')].filter(b => !b.hidden).length);
  // r33_ux_msgkids: לכולם יש טאב שביעי, "הודעות"
  const want = 7;
  if (n6 !== want) bad(pid, 'בסרגל התחתון ' + n6 + ' כפתורים במקום ' + want);
  if ((await visTab(page)) !== 'today') bad(pid, 'מסך הפתיחה הוא לא "היום"');
  for (const [nb, seg, t, only] of WALK) {
    if (only === 'adult' && !ADULT(pid)) continue;
    if (only === 'kid' && ADULT(pid)) continue;
    if (!(await tap(page, nb))) { bad(pid, 'חסר ' + nb); continue; }
    if (seg) {
      // לשונית יחידה: אין סרגל לשוניות, הכפתור התחתון פותח אותה ישר
      if (!(await visible(page, seg))) { if ((await visTab(page)) !== t) bad(pid, 'הלשונית ' + seg + ' לא מוצגת'); continue; }
      if (!(await tap(page, seg))) { bad(pid, 'חסר ' + seg); continue; }
    }
    await page.waitForTimeout(150);
    const v = await visTab(page);
    if (v !== t) bad(pid, nb + (seg ? ' › ' + seg : '') + ' פתח "' + v + '" במקום "' + t + '"');
    const on = await page.evaluate(nb => !!document.getElementById(nb)?.classList.contains('on'), nb);
    if (!on) bad(pid, nb + ' לא מסומן כפעיל');
  }
  // אווטאר: חלונית עם הגדרות
  await tap(page, 'gearBtn');
  if (!(await visible(page, 'meSheet'))) bad(pid, 'לחיצה על האווטאר לא פתחה חלונית');
  else {
    await tap(page, 'msSet'); await page.waitForTimeout(150);
    if ((await visTab(page)) !== 'set') bad(pid, 'הגדרות מהאווטאר לא נפתחו');
    if (ADULT(pid)) {
      await tap(page, 'gearBtn'); await tap(page, 'msHome'); await page.waitForTimeout(150);
      if ((await visTab(page)) !== 'home') bad(pid, 'ניהול מהאווטאר לא נפתח');
    }
  }
  // FAB
  await tap(page, 'nv-today');
  if (!(await visible(page, 'fabBtn'))) bad(pid, 'כפתור + לא מוצג');
  else {
    await tap(page, 'fabBtn');
    if (!(await visible(page, 'fabSheet'))) bad(pid, 'כפתור + לא פתח חלונית');
    const acts = await page.evaluate(() => [...document.querySelectorAll('#fabSheet .fsact')].filter(b => !b.hidden).length);
    if (acts < 3 || acts > 6) bad(pid, 'בחלונית + יש ' + acts + ' פעולות');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    if (await visible(page, 'fabSheet')) bad(pid, 'החלונית לא נסגרה ב-Escape');
  }
  // פעולות מהירות באמת שומרות: משימה לעצמי + "נגמר לי!"
  try {
    await tap(page, 'fabBtn');
    await page.evaluate(() => document.querySelector('#fabActs [data-a=task]').click());
    await page.evaluate(() => { const c = document.querySelector('#fabSub .chips .chip'); if (c) c.click(); });
    await page.evaluate(() => { document.querySelector('#fabSub input').value = 'בדיקה אוטומטית'; document.querySelector('#fabSub .btn.pri').click(); });
    await page.waitForTimeout(1400);
    const ok = await page.evaluate(p => { const v = (window.__FS || {})['families/testfamily01/people/' + p]; return !!v && JSON.stringify(v).includes('בדיקה אוטומטית'); }, pid);
    if (!ok && !ADULT(pid)) bad(pid, 'משימה מהירה לא נשמרה');
    await tap(page, 'fabBtn');
    await page.evaluate(() => document.querySelector('#fabActs [data-a=shop]').click());
    await page.evaluate(() => { document.querySelector('#fabSub input').value = 'חלב בדיקה'; document.querySelector('#fabSub .btn.pri').click(); });
    await page.waitForTimeout(500);
    const sh = await page.evaluate(() => Object.keys(window.__FS || {}).some(k => k.includes('/shop/') && JSON.stringify(window.__FS[k]).includes('חלב בדיקה')));
    if (!sh) bad(pid, '"נגמר לי!" לא נשמר');
  } catch (e) { bad(pid, 'פעולה מהירה קרסה: ' + String(e.message || e).slice(0, 80)); }
  // "היום": עד 4 כרטיסים
  const cards = await page.evaluate(() => [...document.querySelectorAll('#todayCards > .tcard')].filter(e => !e.hidden).length);
  if (cards > 4) bad(pid, 'ב"היום" ' + cards + ' כרטיסים (מותר עד 4)');
  // פרטיות לבנות
  if (!ADULT(pid)) {
    for (const id of KID_HIDDEN) if (await visible(page, id)) bad(pid, 'הבת רואה את ' + id);
    for (const t of KID_NEVER) if ((await visTab(page)) === t) bad(pid, 'הבת נמצאת במסך ' + t);
    if (await visible(page, 'weekCard')) bad(pid, 'הבת רואה את הסיכום השבועי');
  }
  if (errs.length) bad(pid, 'שגיאות JS: ' + errs.slice(0, 3).join(' | '));
  await ctx.close();
}

// קישורים מהתראות (r20_links)
for (const pid of ['dad', 'ziv']) {
  for (const [q, [t, nb]] of Object.entries(LINKS)) {
    const { ctx, page, errs } = await open(pid, '?tab=' + q);
    const v = await visTab(page);
    const t2 = q === 'wake' && ADULT(pid) ? 'food' : t;
    if (v !== t2) bad(pid, '?tab=' + q + ' פתח "' + v + '" במקום "' + t2 + '"');
    if (nb && !(await page.evaluate(nb => !!document.getElementById(nb)?.classList.contains('on'), nb))) bad(pid, '?tab=' + q + ': ' + nb + ' לא מסומן');
    if (errs.length) bad(pid, '?tab=' + q + ' שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  // קישור למסך אסור לבת מחזיר ל"היום"
  if (!ADULT(pid)) for (const q of ['shop', 'home', 'kids']) {
    const { ctx, page } = await open(pid, '?tab=' + q);
    if ((await visTab(page)) !== 'today') bad(pid, '?tab=' + q + ' פתח מסך אסור');
    await ctx.close();
  }
}

// מסך רחב: אותם 4 יעדים בצד ימין (Rail), בלי סרגל תחתון בנוסף
{
  const { ctx, page, errs } = await open('dad', '', 1000);
  const rail = await page.evaluate(() => { const n = document.querySelector('nav.nav'); const r = n.getBoundingClientRect(); return { right: Math.round(innerWidth - r.right), w: Math.round(r.width), h: Math.round(r.height) }; });
  if (!(rail.right <= 2 && rail.w < 140 && rail.h > 300)) bad('tablet', 'הניווט במסך רחב אינו Rail בצד ימין ' + JSON.stringify(rail));
  if (errs.length) bad('tablet', 'שגיאות JS: ' + errs[0]);
  await ctx.close();
}

await browser.close();
if (fails.length) { console.log('❌ בדיקת הניווט נכשלה:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('✅ בדיקת הניווט עברה (6 פרופילים, ' + WALK.length + ' לשוניות, ' + Object.keys(LINKS).length + ' קישורים)');
