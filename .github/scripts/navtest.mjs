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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json', '.json': 'application/json', '.woff2': 'font/woff2' };

// מה כל כפתור פותח: [כפתור בסרגל התחתון, לשונית פנימית או null, מסך tab-*]
const WALK = [
  ['nv-today', null, 'today'],
  ['nb-house', 'nv-jobs', 'jobs'],
  ['nb-dog', 'nv-dog', 'dog'],
  ['nb-wake', 'nv-food', 'food'],
  ['nb-wake', 'nv-wake', 'wake', 'kid'],
  // r27_inline: אצל ההורים ההשכמה נקבעת מ"כולם במבט אחד", ו"שעת השכמה" מובילה לשם
  ['nb-wake', 'nv-wake', 'food', 'adult'],
  // אבא, 28/12/2026: לקניות לשונית משלה בסרגל התחתון, רק להורים
  ['nb-shop', null, 'shop', 'adult'],
  ['nb-plan', 'nv-cal', 'cal'],
  ['nb-plan', 'nv-radar', 'radar', 'adult'],
  ['nb-family', 'nv-kids', 'kids', 'adult'],
  // r59_weekgoals (2/1/2027): "המטרות שלנו השבוע"
  ['nb-family', 'nv-goals', 'goals'],
  ['nb-family', 'nv-thanks', 'thanks'],
  ['nb-family', 'nv-wheel', 'wheel'],
  // סבב 37 (24/12/2026): "ביחד"
  ['nb-family', 'nv-fun', 'fun'],
  // r29_g03: "חדר המפגש" רק לבנות
  ['nb-family', 'nv-room', 'room', 'kid'],
  // r33_ux_msgtab + r33_ux_msgkids: טאב "הודעות" לכולם
  ['nb-msgs', null, 'msgs']
];
// קישורים ישנים מהתראות -> מסך + כפתור תחתון פעיל
const LINKS = { today: ['today', 'nv-today'], jobs: ['jobs', 'nb-house'], food: ['food', 'nb-wake'], wake: ['wake', 'nb-wake'], dog: ['dog', 'nb-dog'], cal: ['cal', 'nb-plan'], taxi: ['today', 'nv-today'], set: ['set', null] };
const KID_HIDDEN = ['pingOpen', 'nv-shop', 'nb-shop', 'nv-home', 'nv-kids', 'nv-radar', 'msHome', 'msWall'];
const KID_NEVER = ['shop', 'home', 'kids', 'radar'];

function seed(pid) {
  const F = 'families/testfamily01';
  const s = {};
  s[F + '/prefs/meta'] = { created: 1 };
  s[F + '/dev/test-uid'] = { ok: true, pid, at: 1, kind: 'מחשב' };
  PROFILES.forEach(p => { s[F + '/people/' + p] = { name: p }; });
  return s;
}

let WXFAKE = null; // תחזית מדומה, רק לבדיקה של מסך הבוקר
const fails = [];
const bad = (p, m) => fails.push(p + ': ' + m);

const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
async function open(pid, query, width, extra, at) {
  const ctx = await browser.newContext({ viewport: { width: width || 390, height: 844 }, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', serviceWorkers: 'block' });
  // סיור ההיכרות מכסה את המסך, ולכן הבדיקות רצות כאילו כבר עברו אותו
  await ctx.addInitScript(p => { try { localStorage.setItem('yaya.tour.' + p, '1'); } catch (e) {} }, pid);
  if (at) await ctx.clock.install({ time: new Date(at) });
  await ctx.addInitScript(([pid, sd]) => {
    window.__SEED = sd;
    try {
      localStorage.setItem('tff.code', 'testfamily01');
      localStorage.setItem('tff.me', pid);
      localStorage.setItem('tff.pinask.' + pid, '1');
      if (pid !== 'dad' && pid !== 'mom') localStorage.setItem('yaya.lock', pid);
    } catch (e) {}
  }, [pid, Object.assign(seed(pid), extra || {})]);
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname === 'www.gstatic.com' && u.pathname.includes('firebasejs')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE });
    if (u.origin === ORIGIN) {
      let f = decodeURIComponent(u.pathname); if (f === '/' || f === '') f = '/index.html';
      const fp = path.join(ROOT, f);
      // r58_warpause: בדיקות ימי הלימודים רצות כמו בלי ההפסקה של המלחמה. ההפסקה עצמה נבדקת ב-check.mjs
      if (f === '/data/school.js' && fs.existsSync(fp)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(fp, 'utf8').replace(/export const PAUSE = true;/, 'export const PAUSE = false;') });
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) return route.fulfill({ status: 200, contentType: TYPES[path.extname(fp)] || 'application/octet-stream', body: fs.readFileSync(fp) });
      return route.fulfill({ status: 404, body: '' });
    }
    if (WXFAKE && u.hostname === 'api.open-meteo.com') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(WXFAKE) });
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

// (אבא, 1/1/2027): כותרות Ynet בטאבלט – מופיעות ביום חול, לא בשבת, וכותרות ישנות לא מוצגות. בשבת: הפודיום של teach-me במקום של יאיא
{
  const N = 'כותרות Ynet', P = 'families/testfamily01/prefs/news';
  const mk = at => ({ [P]: { j: JSON.stringify([{ t: 'כותרת ראשונה לבדיקה', at: Date.parse(at) - 6e5 }, { t: 'כותרת שנייה', at: Date.parse(at) - 12e5 }, { t: 'כותרת שלישית', at: Date.parse(at) - 18e5 }]), at: Date.parse(at) } });
  const SHOT = process.env.SHOTS;
  for (const [at, want, lbl, w] of [['2027-01-03T10:00:00+02:00', true, 'יום ראשון', 1280], ['2027-01-03T10:00:00+02:00', true, 'יום ראשון לאורך', 800], ['2027-01-02T10:00:00+02:00', false, 'שבת', 1280]]) {
    const o = await open('dad', '?tab=tv', w, mk(at), at); await o.page.clock.runFor(3000); await o.page.waitForTimeout(500);
    const txt = await o.page.evaluate(() => window.__yayaTvNews ? window.__yayaTvNews() : 'חסר');
    if (want !== /כותרת ראשונה/.test(txt)) bad(N, lbl + ': ' + (want ? 'השקף לא הוצג' : 'השקף הוצג בשבת') + ' ' + txt.slice(0, 60));
    if (SHOT && want) { await o.page.waitForTimeout(800); await o.page.screenshot({ path: SHOT + '/news' + w + '.png' }); }
    const r = await o.page.evaluate(() => window.__yayaTvTest());
    if (!want && (r.shown.includes('tvNews') || r.shown.includes('tvPod'))) bad(N, 'בשבת: ' + r.shown.filter(x => x === 'tvNews' || x === 'tvPod').join());
    if (want && r.shown.includes('tvTmPod')) bad(N, 'הפודיום של teach-me מופיע ביום חול');
    if (r.errs.length || o.errs.length) bad(N, lbl + ': ' + [...r.errs, ...o.errs].slice(0, 2).join(' | '));
    await o.ctx.close();
  }
  { const at = '2027-01-03T10:00:00+02:00', o = await open('dad', '?tab=tv', 1280, mk('2027-01-03T06:00:00+02:00'), at); await o.page.clock.runFor(3000);
    if (await o.page.evaluate(() => window.__yayaTvNews())) bad(N, 'כותרות ישנות (4 שעות) הוצגו'); await o.ctx.close(); }
  if (!fails.some(f => f.startsWith(N))) console.log('✅ כותרות Ynet: ביום חול לאורך ולרוחב, לא בשבת, בלי כותרות ישנות');
}
// r59_weekgoals (2/1/2027): "המטרות שלנו השבוע". יום שלישי, השבוע של ראשון 3/1.
// בת רואה את המשותפת ואת שלה (גם "רק לי"), לא רואה "רק לי" של אחות, ומסמנת בנגיעה.
// הטאבלט מציג את המטרות בלי "רק לי". במוצאי שבת מתחיל שבוע חדש
{
  const N = 'המטרות שלנו השבוע', W = 'families/testfamily01/wgoals/2027-01-03_', at = '2027-01-05T10:00:00+02:00';
  const sd = {
    [W + 'fam']: { w: '2027-01-03', pid: 'fam', t: 'ארוחות ערב ביחד', n: 3, prize: 'פיצה' },
    [W + 'roni']: { w: '2027-01-03', pid: 'roni', g: [{ id: 'a', t: 'לקרוא ספר', n: 1, c: 0 }, { id: 'b', t: 'מטרה סודית של רוני', n: 1, c: 0, pr: true }], shc: 1 },
    [W + 'ziv']: { w: '2027-01-03', pid: 'ziv', g: [{ id: 'c', t: 'מטרה סודית של זיו', n: 2, c: 1, pr: true }, { id: 'd', t: 'לתרגל פסנתר', n: 4, c: 2 }] },
    ['families/testfamily01/wgoals/2026-12-27_roni']: { w: '2026-12-27', pid: 'roni', g: [{ id: 'e', t: 'מטרה מהשבוע שעבר', n: 1, c: 0 }] }
  };
  const o = await open('roni', '?tab=goals', 390, sd, at); await o.page.clock.runFor(2000); await o.page.waitForTimeout(400);
  const txt = await o.page.evaluate(() => document.getElementById('goalsBox').textContent);
  for (const w of ['ארוחות ערב ביחד', 'לקרוא ספר', 'מטרה סודית של רוני', 'לתרגל פסנתר', 'מטרה מהשבוע שעבר']) if (!txt.includes(w)) bad(N, 'חסר: ' + w);
  if (txt.includes('מטרה סודית של זיו')) bad(N, 'בת רואה "רק לי" של אחות');
  await o.page.evaluate(() => { const b = [...document.querySelectorAll('#goalsBox .wgrow')].find(r => r.textContent.includes('לקרוא ספר')); b && b.querySelector('.wgc').click(); });
  await o.page.waitForTimeout(300);
  const g = await o.page.evaluate(w => (window.__FS[w] || {}).g, W + 'roni');
  if (!g || !g[0] || g[0].c !== 1) bad(N, 'הסימון לא נשמר: ' + JSON.stringify(g));
  const sist = await o.page.evaluate(() => [...document.querySelectorAll('#goalsBox .wgp')].filter(c => c.textContent.includes('לתרגל פסנתר')).map(c => c.querySelector('.wgc').disabled));
  if (sist[0] !== true) bad(N, 'בת יכולה לסמן מטרה של אחות');
  if (o.errs.length) bad(N, o.errs.slice(0, 2).join(' | '));
  await o.ctx.close();
  const t = await open('dad', '?tab=tv', 1280, sd, at); await t.page.clock.runFor(2000); await t.page.waitForTimeout(400);
  const tv = await t.page.evaluate(() => window.__yayaTvGoals ? window.__yayaTvGoals() : 'חסר');
  if (!/ארוחות ערב ביחד/.test(tv) || !/לתרגל פסנתר/.test(tv)) bad(N, 'הטאבלט לא מציג: ' + tv.slice(0, 80));
  if (/סודית/.test(tv)) bad(N, 'הטאבלט מציג "רק לי"');
  const r = await t.page.evaluate(() => window.__yayaTvTest());
  if (r.errs.length || t.errs.length) bad(N, [...r.errs, ...t.errs].slice(0, 2).join(' | '));
  await t.ctx.close();
  const m = await open('dad', '', 390, {}, '2027-01-09T21:30:00+02:00'); await m.page.clock.runFor(2000);
  const k = await m.page.evaluate(() => window.__yayaWg().key);
  if (k !== '2027-01-10') bad(N, 'במוצאי שבת השבוע החדש לא התחיל: ' + k);
  await m.ctx.close();
  if (!fails.some(f => f.startsWith(N))) console.log('✅ המטרות שלנו השבוע: בת, אחות, "רק לי", סימון, טאבלט ומוצאי שבת');
}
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
// r45_shabfew (25/12/2026): בשבת בלי תמונות משפחה, וכל שקופית ציור פעם אחת בסבב. ביום חול אין שינוי
{
  const get = async at => { const { ctx, page, errs } = await open('dad', '?tab=tv', 1280, null, at); await page.waitForTimeout(1500); const r = await page.evaluate(() => window.__yayaTvFew()); const vis = await page.evaluate(() => !!document.querySelector('#tvStage .tvs')); await ctx.close(); return { ...r, errs, vis }; };
  const sh = await get('2026-12-25T18:00:00+02:00'), wd = await get('2026-12-28T18:00:00+02:00');
  if (!sh.nopic || sh.left.length !== new Set(sh.left).size) bad('טאבלט בשבת', JSON.stringify(sh));
  if (wd.nopic || wd.left.length <= sh.left.length) bad('טאבלט ביום חול', JSON.stringify(wd));
  if (!sh.vis || sh.errs.length) bad('טאבלט בשבת', 'אין שקופית או שגיאת JS ' + (sh.errs[0] || ''));
  if (sh.nopic && sh.vis && !sh.errs.length) console.log('✅ טאבלט בשבת: בלי תמונות משפחה, ' + sh.left.length + ' שקופיות ציור במקום ' + wd.left.length);
}
// r46_dvar (25/12/2026): דבר תורה בשבת, לפחות 45 שניות לכל אחד, ומופיע תוך כמה שקופיות
{
  const { ctx, page, errs } = await open('dad', '?tab=tv', 1280, null, '2026-12-25T18:00:00+02:00');
  const L = await page.evaluate(() => window.__yayaDvar());
  if (!L.length || L.some(x => !x[0] || !(x[1] >= 45000)) || errs.length) bad('דבר תורה', JSON.stringify(L) + (errs[0] || ''));
  let seen = false; for (let i = 0; i < 14 && !seen; i++) { await ctx.clock.runFor(41000); seen = await page.evaluate(() => !!document.querySelector('#tvStage .tvdv')); }
  if (!seen) bad('דבר תורה', 'לא הופיע בסבב'); else console.log('✅ דבר תורה בשבת: ' + L.length + ' (בלי פרשה), מופיע בסבב');
  await ctx.close();
}
// r38_goodguess + r38_yearpush (24/12/2026): משחק הארוחה וסיכום השנה בטאבלט, עם שעון מדומה
{
  const F = 'families/testfamily01', SHOT = process.env.SHOTS;
  const shot = async (page, n) => { if (SHOT) await page.screenshot({ path: SHOT + '/' + n + '.png' }); };
  const cfg = { [F + '/prefs/goodcfg']: { time: '19:30' } };
  // בת: ההתראה פותחת את חלון הכתיבה, והמשפט נשמר בשמה
  {
    const { ctx, page, errs } = await open('ziv', '?tab=good', 390, cfg, '2026-12-28T18:40:00+02:00');
    if (!(await visible(page, 'goodTx'))) bad('משחק הארוחה', 'חלון הכתיבה לא נפתח מההתראה');
    else {
      await shot(page, 'kid');
      await page.fill('#goodTx', 'קיבלתי מאה במבחן');
      await page.evaluate(() => document.querySelector('#askIn .fok').click());
      await page.waitForTimeout(300);
      const d = await page.evaluate(p => window.__FS[p], F + '/good/ziv');
      if (!d || d.t !== 'קיבלתי מאה במבחן' || d.day !== '2026-12-28') bad('משחק הארוחה', 'המשפט לא נשמר');
    }
    if (errs.length) bad('משחק הארוחה', 'שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  // בת מחוץ לשעה: אין כפתור
  {
    const { ctx, page } = await open('ziv', '', 390, cfg, '2026-12-28T15:00:00+02:00');
    if (await page.evaluate(() => document.getElementById('m8Bar').textContent.includes('מה היה טוב'))) bad('משחק הארוחה', 'הכפתור מופיע לפני הזמן');
    await ctx.close();
  }
  // הורה קובע שעה
  {
    const { ctx, page, errs } = await open('mom', '', 390, {}, '2026-12-28T15:00:00+02:00');
    await page.evaluate(() => [...document.querySelectorAll('#planBar8 button')].find(b => b.textContent.includes('משחק הארוחה')).click());
    await shot(page, 'cfg');
    await page.fill('#askIn input[type=time]', '20:00');
    await page.evaluate(() => [...document.querySelectorAll('#askIn button')].find(b => b.textContent === 'שמירה').click());
    await page.waitForTimeout(300);
    if ((await page.evaluate(p => (window.__FS[p] || {}).time, F + '/prefs/goodcfg')) !== '20:00') bad('משחק הארוחה', 'שעת הארוחה לא נשמרה');
    if (errs.length) bad('משחק הארוחה', 'שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  // טאבלט: בשעת הארוחה עובר למשחק, מגלה מי כתב, ומסיים. גם במצב קיר
  for (const wall of [false, true]) {
    const day = '2026-12-28', g = { ...cfg };
    [['ziv', 'קיבלתי מאה במבחן בחשבון'], ['aviv', 'לוני ישנה עליי כל אחר הצהריים'], ['dad', 'סיימתי פרויקט ארוך בעבודה וחזרתי מוקדם הביתה לשחק עם כולן']].forEach(([w, t]) => { g[F + '/good/' + w] = { t, day, at: 1 }; });
    g[F + '/good/roni'] = { t: 'ישן מאתמול', day: '2026-12-27', at: 1 };
    const { ctx, page, errs } = await open('dad', '?tab=tv', 1280, g, '2026-12-28T19:28:30+02:00');
    if (wall) await page.evaluate(() => localStorage.setItem('yaya.wall', '1'));
    for (let i = 0; i < 9; i++) { await page.clock.runFor(15000); }
    const N = wall ? 'משחק הארוחה (קיר)' : 'משחק הארוחה (טאבלט)';
    if (!(await page.evaluate(() => !!document.querySelector('#tvStage .tvgg .ggb')))) bad(N, 'הטאבלט לא עבר למשחק בשעת הארוחה');
    else {
      await page.clock.runFor(1500);
      if (!wall) await shot(page, 'tvstart');
      await page.evaluate(() => { const l = document.querySelectorAll('#tvStage .tvgg .ggb'); l[l.length - 1].click(); });
      const seen = [];
      for (let i = 0; i < 3; i++) {
        const q = await page.evaluate(() => ({ q: document.querySelector('#gg .ggq').textContent, n: document.querySelectorAll('#gg .ggc').length }));
        if (q.n !== 3) bad(N, 'מוצגות ' + q.n + ' דמויות במקום 3');
        if (!wall && !i) await shot(page, 'tvq');
        await page.evaluate(() => document.querySelector('#gg .ggb').click());
        if (!wall && !i) await shot(page, 'tvreveal');
        seen.push(q.q + '=' + await page.evaluate(() => document.querySelector('#gg .ggc.win b').textContent));
        await page.clock.runFor(20000);
        if (!(await page.evaluate(() => !!document.getElementById('gg')))) { bad(N, 'המשחק נסגר באמצע'); break; }
        await page.evaluate(() => document.querySelector('#gg .ggb').click());
      }
      if (!seen.some(x => x.includes('בחשבון') && x.endsWith('זיו')) || !seen.some(x => x.includes('לוני') && x.endsWith('אביב')) || seen.some(x => x.includes('ישן'))) bad(N, 'גילוי שגוי: ' + seen.join(' | '));
      await page.evaluate(() => document.querySelector('#gg .ggb').click());
      await page.clock.runFor(2000);
      if (await page.evaluate(() => !!document.getElementById('gg') || !!document.querySelector('#tvStage .tvs.on.tvgg'))) bad(N, 'המשחק לא נסגר בסוף');
    }
    if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  // 31/12 בערב: "השנה שלנו" בטאבלט
  {
    const at = +new Date('2026-12-10T12:00:00+02:00'), y = { [F + '/weeks/2026-12-04']: { slots: {}, done: { '0_a': { by: 'ziv', at }, '1_c': { by: 'roni', at }, '2_n': { by: 'dad', at } } }, [F + '/quotes/q1']: { t: 'לוני היא האחות החמישית', who: 'aviv', at } };
    const { ctx, page, errs } = await open('dad', '?tab=tv', 1280, y, '2026-12-31T18:05:00+02:00');
    const seen = new Set();
    for (let i = 0; i < 60; i++) {
      await page.clock.runFor(10000);
      const t = await page.evaluate(() => { const e = document.querySelector('#tvStage .tvyear'); return e ? e.innerText : ''; });
      if (t && !seen.has(t)) { seen.add(t); if (seen.size <= 4) { await page.clock.runFor(1500); await shot(page, 'year' + seen.size); } }
    }
    if (seen.size < 3) bad('השנה שלנו', 'הוצגו רק ' + seen.size + ' שקופיות');
    if (errs.length) bad('השנה שלנו', 'שגיאות JS: ' + errs[0]);
    if (process.env.SHOTS) console.log([...seen]);
    await ctx.close();
  }
  // r37_word: בת משחקת עד הסוף, התוצאה נשמרת בלי המילה, ורואים את מי שכבר סיים
  const { WORDS } = await import(ROOT + '/data/words.js'), norm = w => [...w].map(c => ({ 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' })[c] || c).join('');
  {
    const R = F + '/reveal/word_2026-12-28/by/', N = 'המילה של היום', w = WORDS[4];
    const { ctx, page, errs } = await open('roni', '', 390, { [R + 'dad']: { p: '01000|22222', ok: true, at: 1 } }, '2026-12-28T17:00:00+02:00');
    await tap(page, 'nb-family'); await page.waitForTimeout(150);
    if (!(await page.evaluate(() => { const b = [...document.querySelectorAll('#funBar button')].find(b => b.textContent.includes('המילה')); if (b) b.click(); return !!b; }))) bad(N, 'אין כפתור ב"משפחה"');
    await page.waitForSelector('.wdk', { timeout: 5000 }).catch(() => {});
    const type = async x => { for (const c of norm(x)) await page.evaluate(c => [...document.querySelectorAll('.wdk button')].find(b => b.textContent === c).click(), c); await page.evaluate(() => document.querySelector('.wdk .wgo').click()); await page.waitForTimeout(80); };
    const wrong = WORDS.filter(x => x !== w && [...norm(x)].some(c => norm(w).includes(c)));
    await type(wrong[0]); await type(wrong[1]); await shot(page, 'word1');
    if (await page.evaluate(() => document.querySelectorAll('#askIn .wdc').length)) bad(N, 'רואים אחרים לפני הסיום');
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.wdk').getBoundingClientRect().bottom > innerHeight);
    if (over) bad(N, 'המקלדת לא נכנסת במסך');
    await type(w); await page.waitForTimeout(400); await shot(page, 'word2');
    const d = await page.evaluate(p => window.__FS[p], R + 'roni');
    if (!d || !d.ok || d.p.split('|').length !== 3 || !d.p.endsWith('22222') || JSON.stringify(d).includes(w)) bad(N, 'התוצאה לא נשמרה נכון: ' + JSON.stringify(d));
    if ((await page.evaluate(() => document.querySelectorAll('#askIn .wdc').length)) !== 2) bad(N, 'אחרי הסיום לא רואים את כולם');
    const mk = await page.evaluate(() => [window.__yayaMark('שלשלת', 'שלושה').join(''), window.__yayaMark('אאבבג', 'באגגד').join('')]);
    if (mk.join() !== '22100,02101') bad(N, 'צביעה שגויה: ' + mk.join());
    if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  // בשבת: אין כפתור
  {
    const { ctx, page } = await open('roni', '', 390, {}, '2026-12-26T12:00:00+02:00');
    await tap(page, 'nb-family'); await page.waitForTimeout(100);
    if (await page.evaluate(() => /המילה|הטאבלט/.test(document.getElementById('funBar').textContent))) bad('המילה של היום', 'מופיע בשבת');
    await ctx.close();
  }
  // r37_editor: העורכת של השבוע (27/12 = זיו) מעלה בדיחה וסקר. אחות לא יכולה לערוך, ויכולה להצביע
  {
    const N = 'עורכת הטאבלט', O = F + '/own/ziv/items/2026-12-27_', at = '2026-12-28T17:00:00+02:00';
    const a = await open('ziv', '?tab=editor', 390, {}, at);
    const pick = t => a.page.evaluate(t => [...document.querySelectorAll('.edk button')].find(b => b.textContent.includes(t)).click(), t);
    const send = async () => { await a.page.evaluate(() => document.querySelector('#askIn > .fok').click()); await a.page.waitForTimeout(250); };
    await pick('בדיחה'); await a.page.fill('#askIn textarea', 'למה המחשב הלך לרופא?'); await a.page.fill('#askIn input', 'כי היה לו וירוס'); await shot(a.page, 'ed1'); await send();
    await pick('סקר'); const inp = await a.page.$$('#askIn input'); await inp[0].fill('מה אוכלים בחמישי?'); await inp[1].fill('פיצה'); await inp[2].fill('סושי'); await send();
    const got = await a.page.evaluate(O => [window.__FS[O + 'joke'], window.__FS[O + 'poll']], O);
    if (!got[0] || got[0].b !== 'כי היה לו וירוס' || !got[1] || got[1].o.length !== 2) bad(N, 'התוכן לא נשמר: ' + JSON.stringify(got));
    if (a.errs.length) bad(N, 'שגיאות JS: ' + a.errs[0]);
    await a.ctx.close();
    const b = await open('aviv', '?tab=editor', 390, { [O + 'poll']: got[1] || {} }, at);
    if (await b.page.evaluate(() => !!document.querySelector('.edk'))) bad(N, 'אחות יכולה לערוך');
    await b.page.evaluate(() => document.querySelector('#askIn .fx').click()); await b.page.waitForTimeout(200);
    await b.page.evaluate(() => { const x = [...document.querySelectorAll('#funBar button')].find(b => b.textContent.includes('חמישי')); if (x) x.click(); });
    await b.page.evaluate(() => { const x = [...document.querySelectorAll('#askIn .fok')][1]; if (x) x.click(); }); await b.page.waitForTimeout(250); await shot(b.page, 'edpoll');
    const v = await b.page.evaluate(p => window.__FS[p], F + '/prefs/edvote');
    if (!v || v.wk !== '2026-12-27' || v.v.aviv !== 1) bad(N, 'ההצבעה לא נשמרה: ' + JSON.stringify(v));
    if (b.errs.length) bad(N, 'שגיאות JS: ' + b.errs[0]);
    await b.ctx.close();
    // הטאבלט בערב: המילה והעורכת. המילה עצמה לא מתגלה כשלא כולם שיחקו
    const R = F + '/reveal/word_2026-12-28/by/', px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const t = await open('dad', '?tab=tv', 1280, { [O + 'joke']: got[0], [O + 'poll']: got[1], [O + 'pic']: { b64: px }, [O + 'rec']: { a: 'הארי פוטר', b: 'כי אי אפשר להפסיק לקרוא' }, [F + '/prefs/edvote']: v || {}, [R + 'dad']: { p: '01000|22222', ok: true }, [R + 'roni']: { p: '01000|00120|22222', ok: true } }, '2026-12-28T19:05:00+02:00');
    const seen = new Set(); let word = '';
    for (let i = 0; i < 90 && !(seen.size >= 4 && word); i++) {
      await t.page.clock.runFor(10000);
      const r = await t.page.evaluate(() => { const l = [...document.querySelectorAll('#tvStage .tvs')].pop(); return l ? [l.className, l.innerText] : ['', '']; });
      if (/tved/.test(r[0]) && !seen.has(r[1].slice(0, 8))) { seen.add(r[1].slice(0, 8)); await t.page.clock.runFor(1200); await t.page.waitForTimeout(900); await shot(t.page, 'tved' + seen.size); }
      if (/tvwd/.test(r[0]) && !word) { word = r[1]; await t.page.clock.runFor(1200); await t.page.waitForTimeout(900); await shot(t.page, 'tvword'); }
    }
    if (seen.size < 4) bad(N, 'בטאבלט הוצגו ' + [...seen].join(', '));
    if (!word || word.includes(WORDS[4])) bad('המילה של היום', word ? 'הטאבלט גילה את המילה' : 'לא הוצגה בטאבלט');
    if (t.errs.length) bad(N, 'שגיאות JS בטאבלט: ' + t.errs[0]);
    await t.ctx.close();
  }
  if (!fails.length) console.log('✅ המילה של היום ועורכת הטאבלט');
  if (!fails.length) console.log('✅ משחק הארוחה וסיכום השנה: כתיבה, שעה, טאבלט, קיר ו-31/12');
}
// סבב 37 + השלמות (24/12/2026): התורות ושעת הצילום קבועות, השקופיות החדשות נבנות, ותשובה ישנה נכנסת לספר
{
  const F = 'families/testfamily01', day = '2026-12-27', at = day + 'T19:30:00+02:00', N = 'ביחד';
  {
    const { ctx, page, errs } = await open('ziv', '?tab=fun_trick', 390, { [F + '/prefs/askdad']: { wk: '2026-12-18', q: { ziv: { q: 'מה אהבת?', to: 'dad', at: 1, ans: 'כדורגל', ansAt: 2 } } } }, at);
    const i = await page.evaluate(() => window.__yayaFun());
    if (i.mom !== 1075 || i.chef !== 'aviv' || i.mon.key !== '5787-Tevet' || i.mon.end !== '2027-01-08') bad(N, 'התורות או השעה לא תואמות לשרת: ' + JSON.stringify(i));
    await page.waitForTimeout(400);
    await page.evaluate(() => { const b = [...document.querySelectorAll('#funBox .fbig button')].find(b => b.textContent.includes('סיבוב')); if (b) b.click(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { const b = document.querySelector('#funBox .prepl'); if (b) b.click(); });
    await page.waitForTimeout(200);
    const d = await page.evaluate(p => window.__FS[p], F + '/own/ziv/items/trick');
    if (!d || d.id !== 'spin' || !d.st[0]) bad(N, 'הטריק לא נשמר: ' + JSON.stringify(d));
    if (!(await page.evaluate(p => window.__FS[p], F + '/askbook/2026-12-18_ziv'))) bad(N, 'התשובה לא נכנסה לספר');
    if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  {
    const { ctx, page, errs } = await open('dad', '?tab=tv', 1280, { [F + '/reveal/m_' + day + '/by/ziv']: { b64: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, [F + '/cal/b']: { title: 'יום הולדת', kind: 'bday', who: ['aviv'], date: '2015-' + day.slice(5), rep: 'y' } }, at);
    await page.clock.runFor(3000); await page.waitForTimeout(500);
    const r = await page.evaluate(() => window.__yayaTvTest());
    for (const f of ['tvSeason', 'tvMom', 'tvBday']) if (!r.shown.includes(f)) bad(N, 'השקופית ' + f + ' לא הוצגה');
    if (r.errs.length || errs.length) bad(N, 'שגיאות בטאבלט: ' + [...r.errs, ...errs].slice(0, 3).join(' | '));
    await ctx.close();
  }
  // סבב 40 (25/12/2026)
  {
    const SHOT = process.env.SHOTS, shot = async (pg, n) => { if (SHOT) await pg.screenshot({ path: SHOT + '/' + n + '.png' }); };
    const click = (pg, sel, t) => pg.evaluate(([sel, t]) => { const b = [...document.querySelectorAll(sel)].find(b => b.textContent.includes(t)); if (b) b.click(); return !!b; }, [sel, t]);
    const fs = (pg, k) => pg.evaluate(k => window.__FS[k], F + k), M = 'סבב 40', T = '2026-12-28T17:00:00+02:00';
    const st = JSON.stringify([[1, 9, 60, 200, 90, 90, 150, 50, 210, 90, 240, 200], [4, 4, 120, 140, 180, 140], [0, 9, 110, 110, 112, 112], [0, 9, 190, 110, 192, 112]]);
    const chain = { day: '2026-12-28', s: { 0: { k: 't', v: 'פינגווין מזמין פיצה', by: 'dad' } } };
    const garden = { n: 412, sp: 'a'.repeat(20) + 'w'.repeat(21), last: '2026-12-27' };
    const base = { [F + '/chains/2026-12-28']: chain, [F + '/prefs/garden']: garden, [F + '/stories/2026-12-25']: { wk: '2026-12-25', by: 'dad', t: 'כשהייתי בן 9 ברחתי מהגן של סבתא עם ____ מתחת לחולצה.', q: 'מה היה מתחת לחולצה?', revd: '2026-12-28', at: 1 } };
    const kid = await open('roni', '?tab=fun', 390, base, T), g = kid.page;
    await g.waitForTimeout(500); await shot(g, 'hub40');
    const y = await g.evaluate(() => window.__yayaFun40()); if (process.env.SHOTS) console.log('תורות', JSON.stringify(y));
    if (y.mir !== 'roni' || y.par !== 'mom' || y.units.n !== 412) bad(M, 'התורות לא תואמות לשרת: ' + JSON.stringify(y));
    await click(g, '#funBox button', 'כל האפשרויות'); await g.waitForTimeout(150);
    // טלפון שבור: ציור בעכבר, שליחה, ורואים רק את השלב הקודם
    await click(g, '#funBox .fbig button', 'טלפון שבור'); await click(g, '#funBox .fok', 'התור שלי'); await g.waitForTimeout(300);
    const c = await g.$('.drc');
    if (!c) bad(M, 'לוח הציור לא נפתח');
    else {
      await c.scrollIntoViewIfNeeded(); const r = await c.boundingBox();
      await g.mouse.move(r.x + 60, r.y + 60); await g.mouse.down(); await g.mouse.move(r.x + 150, r.y + 200, { steps: 8 }); await g.mouse.move(r.x + 260, r.y + 70, { steps: 8 }); await g.mouse.up();
      await shot(g, 'draw'); await click(g, '#funBox .fok', 'שליחה'); await g.waitForTimeout(300);
      const d = await fs(g, '/chains/2026-12-28');
      if (!d.s[1] || d.s[1].k !== 'd' || d.s[1].by !== 'roni' || JSON.parse(d.s[1].v)[0].length < 10 || d.s[0].by !== 'dad') bad(M, 'הציור לא נשמר: ' + JSON.stringify(d).slice(0, 200));
      if (await g.$('.drc')) bad(M, 'אפשר לשחק פעמיים');
    }
    // הסיפור: ניחוש, בלי לראות תשובה
    await click(g, '#funBox button', 'חזרה'); await click(g, '#funBox .fbig button', 'הסיפור'); await g.waitForTimeout(200);
    await g.fill('#stG', 'גור חתולים'); await shot(g, 'story'); await click(g, '#funBox .sform button', 'שליחה'); await g.waitForTimeout(300);
    if (((await fs(g, '/reveal/st_2026-12-25/by/roni')) || {}).g !== 'גור חתולים') bad(M, 'הניחוש לא נשמר');
    // רישיון
    await click(g, '#funBox button', 'חזרה'); await click(g, '#funBox .fbig button', 'רישיון'); await g.waitForTimeout(200);
    await click(g, '#funBox .prepl', 'הראו לי'); await g.waitForTimeout(200); await click(g, '#funBox .prepl', 'עשיתי לבד'); await g.waitForTimeout(300);
    const L = await fs(g, '/own/roni/items/lic'); if (!L || !L.sheets || !L.sheets.d) bad(M, 'הרישיון לא נשמר: ' + JSON.stringify(L));
    await g.waitForTimeout(3500); await shot(g, 'lic');
    // צנצנת: רעיון, ומראה: הבת של השבוע לא רואה לפני הזמן
    await click(g, '#funBox button', 'חזרה'); await click(g, '#funBox .fbig button', 'צנצנת'); await g.waitForTimeout(200);
    await g.fill('#jarT', 'לראות זריחה בים'); await click(g, '#funBox .btn', 'לצנצנת'); await g.waitForTimeout(300); await shot(g, 'jar');
    await click(g, '#funBox button', 'חזרה'); await click(g, '#funBox .fbig button', 'מראה'); await g.waitForTimeout(200);
    if (!(await g.evaluate(() => document.getElementById('funBox').textContent.includes('מתבשל')))) bad(M, 'הבת רואה את המראה לפני הזמן');
    await click(g, '#funBox button', 'חזרה'); await click(g, '#funBox .fbig button', 'הגינה'); await g.waitForTimeout(200); await shot(g, 'garden');
    if (kid.errs.length) bad(M, 'שגיאות JS: ' + kid.errs[0]);
    await kid.ctx.close();
    // הורה: כותב סיפור, בוחר חוזקה, שולף הרפתקה וקובע תאריך
    const jar = {}; ['א', 'ב', 'ג'].forEach((x, i) => { jar[F + '/jar/j' + i] = { t: 'רעיון ' + x, w: 'in', by: 'ziv', at: i }; });
    const mom = await open('mom', '?tab=fun_story', 390, jar, T), m = mom.page; await m.waitForTimeout(400);
    const inp = await m.$$('#funBox .card .field'); await inp[0].fill('הלכתי לאיבוד ב____'); await inp[1].fill('איפה?'); await inp[2].fill('בשוק'); await shot(m, 'storyw'); await click(m, '#funBox .fok', 'לפרסם'); await m.waitForTimeout(400);
    const s1 = await fs(m, '/stories/2026-12-25'), s2 = await fs(m, '/reveal/st_2026-12-25/by/mom');
    if (!s1 || s1.revd !== '2026-12-28' || JSON.stringify(s1).includes('בשוק') || !s2 || s2.a !== 'בשוק') bad(M, 'הסיפור לא נשמר נכון, או שהתשובה גלויה: ' + JSON.stringify([s1, s2]));
    await click(m, '#funBox button', 'חזרה'); await click(m, '#funBox button', 'כל האפשרויות'); await click(m, '#funBox .fbig button', 'מראה'); await m.waitForTimeout(300); await click(m, '#funBox .chip', 'אומץ'); await m.waitForTimeout(150);
    await m.fill('#mirX', 'דיברה מול כל הכיתה'); await shot(m, 'mirror'); await click(m, '#funBox .fok', 'שליחה'); await m.waitForTimeout(300);
    const v = await fs(m, '/strengths/2026-12-25'); if (!v || v.k !== 'roni' || v.v.mom.s !== 'אומץ' || !v.v.mom.x) bad(M, 'החוזקה לא נשמרה: ' + JSON.stringify(v));
    await click(m, '#funBox button', 'חזרה'); await click(m, '#funBox .fbig button', 'צנצנת'); await m.waitForTimeout(400); await click(m, '#funBox .fok', 'לשלוף'); await m.waitForTimeout(400);
    await click(m, '#funBox button', 'למצוא תאריך'); await m.waitForTimeout(300); await shot(m, 'jarpick');
    await m.evaluate(() => { const b = [...document.querySelectorAll('.jrp .btn.quiet')].find(b => /·/.test(b.textContent)); if (b) b.click(); }); await m.waitForTimeout(300);
    const j = await fs(m, '/prefs/jarpick'), e = await fs(m, '/cal/jar_2026-12'); if (!j || !j.day || !e || e.date !== j.day || !e.fam) bad(M, 'ההרפתקה לא נכנסה ליומן: ' + JSON.stringify([j, e]));
    if (mom.errs.length) bad(M, 'שגיאות JS אצל אמא: ' + mom.errs[0]);
    await mom.ctx.close();
    // טאבלט: יום רביעי בערב, אחרי החשיפה
    const D = '2026-12-30', tv = { [F + '/prefs/garden']: garden, [F + '/chains/' + D]: { day: D, s: { 0: { k: 't', v: 'פינגווין מזמין פיצה', by: 'dad' }, 1: { k: 'd', v: st, by: 'roni' }, 2: { k: 't', v: 'חתול כועס על עוגה', by: 'mom' }, 3: { k: 'd', v: st, by: 'aviv' } } },
      [F + '/stories/2026-12-25']: { ...base[F + '/stories/2026-12-25'], revd: D, ans: 'גור כלבים', gs: '{}' }, [F + '/strengths/2026-12-25']: { k: 'roni', v: { mom: { s: 'אומץ', x: 'דיברה מול כל הכיתה', at: 1 }, ziv: { s: 'הומור', x: '', at: 1 } } }, [F + '/own/aviv/items/lic']: { bus: { o: 1, t: 1, d: +new Date(D + 'T15:00:00+02:00') } } };
    const t = await open('dad', '?tab=tv', 1280, tv, D + 'T20:10:00+02:00'); await t.page.clock.runFor(3000); await t.page.waitForTimeout(500);
    const r = await t.page.evaluate(() => window.__yayaTvTest());
    for (const f of ['tvDraw', 'tvStory', 'tvMirror', 'tvLic']) if (!r.shown.includes(f)) bad(M, 'השקופית ' + f + ' לא הוצגה');
    // אבא, 1/1/2027: הגינה לא מוצגת בטאבלט בכלל
    if (r.shown.includes('tvGarden')) bad(M, 'הגינה עדיין מוצגת בטאבלט');
    if (r.errs.length || t.errs.length) bad(M, 'שגיאות בטאבלט: ' + [...r.errs, ...t.errs].slice(0, 3).join(' | '));
    if (SHOT) { const seen = {}; for (let i = 0; i < 160 && Object.keys(seen).length < 5; i++) { await t.page.clock.runFor(5000); const k = await t.page.evaluate(() => { const l = [...document.querySelectorAll('#tvStage .tvs')].pop(); const x = l && l.innerText || ''; return /טלפון שבור/.test(x) ? 'tvdraw' : /הגינה/.test(x) ? 'tvgarden' : /הסיפור/.test(x) ? 'tvstory' : /ככה אנחנו/.test(x) ? 'tvmirror' : /רישיון/.test(x) ? 'tvlic' : ''; });
      if (k && !seen[k]) { seen[k] = 1; await t.page.waitForTimeout(k === 'tvdraw' || k === 'tvstory' ? 12500 : 1200); await shot(t.page, k); } } }
    await t.ctx.close();
    if (!fails.length) console.log('✅ סבב 40: גינה, טלפון שבור, סיפור, רישיון, צנצנת, מראה וטאבלט');
  }
  // r44_picsbtn (25/12/2026): התמונות לטאבלט סגורות בהגדרות ונפתחות בלחיצה
  {
    const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const o = await open('dad', '?tab=set', 390, { [F + '/tvidx/main']: { v: 1, l: [{ id: 'a', who: 'ziv', t: px, at: 1 }, { id: 'b', who: 'fam', t: px, at: 2 }] } }), g = o.page; await g.waitForTimeout(400);
    await g.evaluate(() => { document.getElementById('gearBtn').click(); document.getElementById('msSet').click(); }); await g.waitForTimeout(300);
    const st = () => g.evaluate(() => { const b = document.getElementById('tvPicsBtn'), t = document.getElementById('tvThumbs'); return [b.offsetHeight > 0 && b.textContent.includes('(2)'), t.offsetHeight > 0, t.querySelectorAll('img').length].join(); });
    let x = await st(); if (x !== 'true,false,0') bad('תמונות בהגדרות', 'לא סגור: ' + x);
    await g.evaluate(() => document.getElementById('tvPicsBtn').click()); x = await st(); if (x !== 'true,true,2') bad('תמונות בהגדרות', 'לא נפתח: ' + x);
    await g.evaluate(() => document.getElementById('tvPicsBtn').click()); x = await st(); if (x !== 'true,false,0') bad('תמונות בהגדרות', 'לא נסגר: ' + x);
    if (process.env.SHOTS) { await g.evaluate(() => document.getElementById('tvCard').scrollIntoView()); await g.screenshot({ path: process.env.SHOTS + '/pics.png' }); }
    if (o.errs.length) bad('תמונות בהגדרות', o.errs[0]); await o.ctx.close();
  }
  // סבב 51 (26/12/2026): "היום" נקי, בלי כפילויות, "הוצאתי" בלחיצה אחת, ו"ביחד" מראה רק מה שמחכה עכשיו
  {
    const N = 'סבב 51', at = '2026-12-28T17:10:00+02:00', due = Date.parse('2026-12-28T23:59:00+02:00');
    const J = t => ({ text: t, to: 'roni', by: 'dad', done: false, ok: false, claim: null, hasT: false, at: 1, due, pts: 10 });
    const wk = { [F + '/weeks/2026-12-25']: { slots: { '1_a': 'roni' }, done: {} } }, js = { [F + '/jobs/a1']: J('לזרוק זבל'), [F + '/jobs/a2']: J('לקפל כביסה') };
    const o = await open('roni', '', 390, { ...wk, ...js }, at), g = o.page; await g.waitForTimeout(500);
    const r = await g.evaluate(() => ({ pop: !!document.querySelector('#pop:not([hidden]) .popwalk'), mood: !!document.querySelector('#moreBody .tmood'), out: document.querySelectorAll('#tcDyn .tmood,#tcDyn .tluni,#tcDyn .tyear').length, dup: document.getElementById('luniToday').innerText.includes('17:00'), jobs: document.getElementById('todayJobs').innerText, net: document.getElementById('net').hidden, add: [...document.querySelectorAll('#tasks>.addrow')].some(e => e.offsetHeight > 0) }));
    if (!r.pop || !r.mood || r.out || r.dup || !r.jobs.includes('זבל') || !r.jobs.includes('כביסה') || !r.net || r.add) bad(N, JSON.stringify(r));
    await g.evaluate(() => document.querySelector('.popwalk').click()); await g.waitForTimeout(700);
    const d = await g.evaluate(p => (window.__FS[p].done || {})['1_a'], F + '/weeks/2026-12-25'); if (!d || d.by !== 'roni') bad(N, 'ההוצאה לא נשמרה מהתזכורת');
    // עכשיו המשימה הראשונה בכרטיס למעלה, ורק השנייה ברשימה
    const q = await g.evaluate(() => [document.getElementById('nowCard').innerText, document.getElementById('todayJobs').innerText]);
    const n = ['זבל', 'כביסה'].filter(t => q[0].includes(t)); if (n.length !== 1 || q[1].includes(n[0]) || !q[1].includes(n[0] === 'זבל' ? 'כביסה' : 'זבל')) bad(N, 'כפילות: ' + JSON.stringify(q));
    await g.evaluate(() => document.querySelector('#nowCard button').click()); await g.waitForTimeout(900);
    await g.evaluate(() => document.querySelector('#nowCard button').click()); await g.waitForTimeout(900);
    if (await g.evaluate(F => ['a1', 'a2'].some(k => !window.__FS[F + '/jobs/' + k].done), F)) bad(N, 'משימה לא סומנה מהכרטיס');
    if (o.errs.length) bad(N, o.errs[0]); await o.ctx.close();
    const b = await open('roni', '?tab=dog', 390, wk, at); await b.page.waitForTimeout(400);
    const x = await b.page.evaluate(() => { const e = document.querySelector('#tab-dog .fbx'); return e && e.innerText; }); if (!x || !x.includes('הוצאתי · 17:00')) bad(N, 'הכפתור הגדול בלוני: ' + x); await b.ctx.close();
    const m = await open('dad', '?tab=food', 390, {}, at); if (await m.page.evaluate(() => !document.getElementById('segBar').hidden)) bad(N, 'כפתור בודד אצל אבא'); await m.ctx.close();
    if (!fails.length) console.log('✅ סבב 51: היום נקי, בלי כפילויות, "הוצאתי" מהתזכורת ומהמסך של לוני');
  }
  // תזכורת מסיכום הארוחות (27/12/2026): כפתור רק למי שלא מילאה, נשלח, ותזכורת מאתמול לא מוצגת
  {
    const N = 'תזכורת בסיכום', now = '2026-12-27T21:00:00+02:00', t = Date.parse(now);
    const d = { [F + '/food/2026-12-28']: { orders: { roni: { ten: ['חומוס'], lunch: ['אורז'], wake: '07:00', at: t - 1e6 } }, plans: { aviv: { ten: ['חומוס'], lunch: ['אורז'], by: 'dad', at: t - 1e6, st: 'wait' } } }, [F + '/pings/p1']: { to: 'ziv', from: 'dad', kind: 'food', at: t - 20 * 36e5 } };
    const { ctx, page: g, errs } = await open('dad', '?tab=food', 390, d, now);
    const L = () => g.evaluate(() => [...document.querySelectorAll('#foodBox [data-rem]')].map(b => b.dataset.rem + ':' + b.innerText));
    const a = await L(); if (a.map(x => x.split(':')[0]).sort().join() !== 'all,aviv,hili,ziv' || a.some(x => x.includes('נשלח'))) bad(N, a.join(' | '));
    if (process.env.SHOTS) await g.screenshot({ path: process.env.SHOTS + '/rem1.png', fullPage: true });
    await g.evaluate(() => document.querySelector('#foodBox [data-rem=ziv]').click()); await g.waitForTimeout(500);
    const p = await g.evaluate(() => Object.entries(window.__FS).filter(([k, v]) => k.includes('/pings/') && v && v.at > Date.now() - 6e4).map(([, v]) => v.to + v.kind).join());
    const b = await L(); if (p !== 'zivfood' || !b.some(x => x.startsWith('ziv:נשלח'))) bad(N, p + ' ' + b.join(' | '));
    if (process.env.SHOTS) await g.screenshot({ path: process.env.SHOTS + '/rem2.png', fullPage: true });
    await g.evaluate(() => [...document.querySelectorAll('#foodBox .fbig button')].find(e => e.innerText.includes('ההזמנות')).click()); await g.waitForTimeout(300);
    const c = await L(); if (c.length !== 3) bad(N, 'ההזמנות: ' + c.join(' | '));
    if (process.env.SHOTS) await g.screenshot({ path: process.env.SHOTS + '/rem3.png', fullPage: true });
    if (errs.length) bad(N, errs[0]); await ctx.close();
    // חמישי בערב: בשישי מי שההורה קבע לה השכמה לא מקבלת תזכורת על אוכל
    const f = await open('dad', '?tab=food', 390, { [F + '/food/2027-01-01']: { wakes: { ziv: '07:00' }, wakeBy: { ziv: { by: 'dad', at: 1 } } } }, '2026-12-31T21:00:00+02:00');
    const z = await f.page.evaluate(() => [...document.querySelectorAll('#foodBox [data-rem]')].map(b => b.dataset.rem)); if (z.includes('ziv') || !z.includes('roni')) bad(N, 'שישי: ' + z); await f.ctx.close();
    if (!fails.length) console.log('✅ תזכורת מסיכום הארוחות');
  }
  // בוקר ועשר הן ארוחה אחת (28/12/2026): עמודה אחת, ומה שנכתב כ"בוקר" לא הולך לאיבוד
  {
    const N = 'בוקר ועשר', now = '2026-12-28T21:00:00+02:00';
    const { ctx, page: g, errs } = await open('dad', '?tab=food', 390, { [F + '/food/2026-12-29']: { brk: { roni: 'טוסט שוקולד', ziv: 'דגנים' }, orders: { ziv: { ten: ['לחם מטוגן'], lunch: [], at: Date.parse(now) - 1e6 } } } }, now);
    const H = await g.evaluate(() => document.querySelector('.fsum thead').innerText), cell = (n, i) => g.evaluate(([n, i]) => [...document.querySelectorAll('.fsum tbody tr')].find(r => r.querySelector('.fsn b')?.textContent === n).children[i].textContent, [n, i]);
    if (H.includes('בוקר') || !H.includes('עשר')) bad(N, 'כותרות: ' + H);
    if (await cell('רוני', 2) !== 'טוסט שוקולד' || await cell('זיו', 2) !== 'לחם מטוגן') bad(N, 'תוכן: ' + await cell('רוני', 2) + ' | ' + await cell('זיו', 2));
    if (process.env.SHOTS) await g.screenshot({ path: process.env.SHOTS + '/brk.png', fullPage: true });
    // עריכת הצהרון של רוני שומרת גם את הטוסט בתוך ארוחת עשר
    await g.evaluate(() => [...document.querySelectorAll('.fsum tbody tr')].find(r => r.querySelector('.fsn b')?.textContent === 'רוני').children[3].click()); await g.waitForTimeout(200);
    await g.evaluate(() => { const i = document.querySelector('.fsed input.field'); i.value = 'אורז'; i.dispatchEvent(new Event('input')); document.querySelector('.fsed .btn.pri').click(); }); await g.waitForTimeout(400);
    const pl = await g.evaluate(k => ((window.__FS[k] || {}).plans || {}).roni || {}, F + '/food/2026-12-29');
    if (pl.tenX !== 'טוסט שוקולד' || pl.lunchX !== 'אורז') bad(N, 'שמירה: ' + JSON.stringify(pl));
    if (errs.length) bad(N, errs[0]); await ctx.close();
    if (!fails.length) console.log('✅ בוקר ועשר: ארוחה אחת');
  }
  // r51_board (27/12/2026): לוח מחיק בטאבלט: ציור נשמר ומוצג, פתק בן יומיים נעלם ונמחק, ובשבת אין לוח
  {
    const N = 'לוח מחיק', now = '2026-12-28T17:00:00+02:00', t = Date.parse(now), st = JSON.stringify([[1, 9, 40, 40, 200, 200, 340, 60]]), P = F + '/prefs/board', SHOT = process.env.SHOTS;
    const d = { [P]: { l: [{ id: 'old', v: st, at: t - 49 * 36e5 }, { id: 'new', v: st, at: t - 47 * 36e5 }] } };
    const o = await open('dad', '?tab=tv', 1280, d, now), g = o.page; await g.clock.runFor(17000); await g.waitForTimeout(400);
    if (!(await visible(g, 'tvPen'))) bad(N, 'אין כפתור עיפרון');
    if ((await g.evaluate(p => window.__FS[p].l.map(x => x.id).join(), P)) !== 'new') bad(N, 'פתק ישן לא נמחק');
    await g.click('#tvPen'); await g.waitForSelector('.bdc', { timeout: 5000 });
    const r = await (await g.$('.bdc')).boundingBox(); if (r.width < 300 || r.y + r.height > 846 || r.x < 0) bad(N, 'הלוח לא נכנס במסך: ' + JSON.stringify(r));
    if (Math.abs(r.width / r.height - 4 / 3) > .02) bad(N, 'יחס הלוח לא 4:3: ' + r.width + 'x' + r.height);
    await g.mouse.move(r.x + r.width * .25, r.y + r.height * .5); await g.mouse.down(); await g.mouse.move(r.x + r.width * .75, r.y + r.height * .5, { steps: 10 }); await g.mouse.up();
    if (SHOT) await g.screenshot({ path: SHOT + '/bd1.png' });
    await g.evaluate(() => document.querySelector('#bd .go').click()); await g.waitForTimeout(400); await g.clock.runFor(2500); await g.waitForTimeout(500);
    const l = await g.evaluate(p => window.__FS[p].l, P), q = l.length === 2 && JSON.parse(l[1].v)[0];
    if (!q || Math.abs(q[2] - 100) > 4 || Math.abs(q[3] - 150) > 4 || Math.abs(q[q.length - 2] - 300) > 4) bad(N, 'הציור לא נשמר במקום: ' + JSON.stringify(q));
    if (await g.evaluate(() => !!document.getElementById('bd') || document.querySelectorAll('#tvStage .tvbo .bdp').length !== 2)) bad(N, 'הפתק לא מוצג מיד אחרי ההדבקה');
    if (SHOT) await g.screenshot({ path: SHOT + '/bd2.png' });
    await g.click('#tvPen'); await g.evaluate(() => { const b = document.querySelector('.bdn button'); b.click(); b.click(); }); await g.waitForTimeout(400);
    if ((await g.evaluate(p => window.__FS[p].l.length, P)) !== 1) bad(N, 'מחיקת פתק לא עבדה');
    await g.clock.runFor(5 * 6e4); if (await g.evaluate(() => !!document.getElementById('bd'))) bad(N, 'הלוח לא נסגר לבד');
    if (SHOT) { await g.evaluate(() => { localStorage.setItem('yaya.wall', '1'); document.getElementById('tvNext').click(); }); await g.waitForTimeout(300); await g.screenshot({ path: SHOT + '/bd3.png' }); }
    if (o.errs.length) bad(N, o.errs[0]); await o.ctx.close();
    const w = await open('dad', '?tab=tv', 1280, { [P]: { l: [{ id: 'x', v: st, at: Date.parse('2026-12-26T09:00:00+02:00') }] } }, '2026-12-26T10:00:00+02:00'); await w.page.clock.runFor(4000);
    if (await visible(w.page, 'tvPen') || (await w.page.evaluate(() => window.__yayaTvTest())).shown.includes('tvBoard')) bad(N, 'מופיע בשבת'); await w.ctx.close();
    if (!fails.length) console.log('✅ לוח מחיק: ציור, הצגה, מחיקה, יומיים, ושבת');
  }
  // r41_twodays (25/12/2026): תודה ופתקים מוצגים יומיים בלבד, בטלפון ובטאבלט
  {
    const M = 'יומיים', now = '2026-12-30T10:00:00+02:00', ago = h => Date.parse(now) - h * 36e5;
    const d = { [F + '/thanks/a']: { by: 'dad', to: 'mom', t: 'תודה טרייה', at: ago(47) }, [F + '/thanks/b']: { by: 'aviv', to: 'luni', t: 'תודה ישנה', at: ago(49) }, [F + '/box/2026-12-26_dad']: { wk: '2026-12-26', by: 'dad', to: 'ziv', t: 'פתק ישן', at: ago(100) }, [F + '/box/2027-01-02_mom']: { wk: '2027-01-02', by: 'mom', to: 'ziv', t: 'פתק סגור', at: ago(1) } };
    const o = await open('ziv', '?tab=thanks', 390, d, now), g = o.page; await g.waitForTimeout(500);
    const txt = () => g.evaluate(() => document.getElementById('tab-thanks').innerText);
    let x = await txt(); if (!x.includes('תודה טרייה') || /תודה ישנה|פתק ישן|פתק סגור/.test(x)) bad(M, 'הקיר בטלפון: ' + x.slice(0, 300));
    await g.evaluate(() => { const b = document.getElementById('tyArchBtn'); if (b) b.click(); }); x = await txt();
    if (!x.includes('תודה ישנה') || !x.includes('פתק ישן') || x.includes('פתק סגור')) bad(M, 'הארכיון: ' + x.slice(0, 400));
    if (process.env.SHOTS) await g.screenshot({ path: process.env.SHOTS + '/ty.png', fullPage: true });
    if (o.errs.length) bad(M, o.errs[0]); await o.ctx.close();
    const n = await open('ziv', '?tab=thanks', 390, d, '2026-12-27T10:00:00+02:00'); await n.page.waitForTimeout(500);
    if (!(await n.page.evaluate(() => document.getElementById('tab-thanks').innerText)).includes('פתק ישן')) bad(M, 'פתק שנפתח אתמול לא מוצג'); await n.ctx.close();
    for (const [k, want] of [['a', true], ['b', false]]) {
      const t = await open('dad', '?tab=tv', 1280, { [F + '/thanks/' + k]: d[F + '/thanks/' + k] }, now); await t.page.clock.runFor(3000); await t.page.waitForTimeout(400);
      const r = await t.page.evaluate(() => window.__yayaTvTest()); if (r.shown.includes('tvThanks') !== want || r.errs.length) bad(M, 'טאבלט ' + k + ': ' + r.shown.includes('tvThanks') + ' ' + r.errs.slice(0, 2).join()); await t.ctx.close();
    }
  }
  // r34_moti_screens (25/12/2026): ההסכם על מסכים
  for (const [who, kind] of [['dad', 'none'], ['dad', 'empty'], ['dad', 'new'], ['dad', 'old'], ['roni', 'none'], ['roni', 'new']]) {
    const now = '2026-12-28T17:00:00+02:00', at = Date.parse(now) - (kind === 'old' ? 100 : 1) * 864e5;
    const o = await open(who, '?tab=fun', 390, kind === 'none' ? {} : { [F + '/prefs/screens']: { kids: kind === 'empty' ? [] : ['בלי טלפון בארוחה'], par: [], at, by: 'mom' } }, now), g = o.page; await g.waitForTimeout(500);
    await g.evaluate(() => { const b = document.getElementById('funMore'); if (b) b.click(); }); await g.waitForTimeout(150);
    const r = await g.evaluate(() => ({ hub: [...document.querySelectorAll('#funBox .fbig button')].some(b => b.textContent.includes('ההסכם')), today: ([...document.querySelectorAll('#m7Bar button')].find(b => b.textContent.includes('ההסכם')) || {}).textContent || '' }));
    const hub = kind === 'new' || kind === 'old', td = who !== 'dad' || kind === 'new' ? '' : kind === 'old' ? 'לרענן' : 'לכתוב';
    if (r.hub !== hub || (td ? !r.today.includes(td) : r.today)) bad('הסכם מסכים', who + '/' + kind + ': ' + JSON.stringify(r));
    if (hub) {
      await g.evaluate(() => [...document.querySelectorAll('#funBox .fbig button')].find(b => b.textContent.includes('ההסכם')).click()); await g.waitForTimeout(200);
      if (process.env.SHOTS) await g.screenshot({ path: process.env.SHOTS + '/scr_' + who + '.png' });
      if (!(await g.evaluate(() => { const p = document.getElementById('askPop'); return !p.hidden && (p.textContent + [...p.querySelectorAll('textarea')].map(t => t.value).join()).includes('בלי טלפון בארוחה'); }))) bad('הסכם מסכים', who + ': לא נפתח');
    }
    if (o.errs.length) bad('הסכם מסכים', o.errs[0]); await o.ctx.close();
  }
  if (!fails.length) console.log('✅ ביחד: טריק, ספר השאלות, תורות ושקופיות');
}
// r9_comic (25/12/2026): הקומיקס מצויר בטלפון ובטאבלט, גם בשבוע ריק, וכל הבועות של כל הסיפורים נכנסות
{
  const F = 'families/testfamily01', M = 'קומיקס', wk = { slots: {}, orig: { '2_c': 'roni', '3_n': 'ziv' }, done: { '2_c': { by: 'hili', at: 1 }, '3_n': { by: 'ziv', at: 1 }, '1_a': { by: 'ziv', at: 1 }, '0_m': { by: 'roni', at: 1 } } };
  for (const [who, q, w, d] of [['dad', '', 390, wk], ['aviv', '', 390, null], ['dad', '?tab=tv', 1280, wk]]) {
    const o = await open(who, q, w, d ? { [F + '/weeks/2026-12-18']: d } : {}, '2026-12-25T10:00:00+02:00'), g = o.page;
    if (q) {
      await g.evaluate(() => window.__yayaTvTest()); await g.waitForTimeout(500);
      const r = await g.evaluate(() => window.__yayaTvTest()); if (!r.shown.includes('tvComic') || r.errs.length) bad(M, 'טאבלט: ' + r.errs.slice(0, 2).join());
      if (process.env.SHOTS) { await g.evaluate(() => window.__yayaTvComic()); await g.waitForTimeout(1500); await g.screenshot({ path: process.env.SHOTS + '/comic_tv.png' }); }
    } else {
      const ok = await g.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('קומיקס השבוע')); if (b) b.click(); return !!b; });
      if (!ok) bad(M, who + ': אין כפתור');
      else {
        await g.waitForSelector('#askIn canvas[data-ok="1"]', { timeout: 10000 }).catch(() => bad(M, who + ': לא צויר'));
        if (process.env.SHOTS) await g.screenshot({ path: process.env.SHOTS + '/comic_' + who + '.png' });
        const t = await g.evaluate(() => (document.querySelector('#askIn canvas') || { getAttribute: () => '' }).getAttribute('aria-label')); console.log('   קומיקס ' + who + ': ' + t.slice(0, 60));
      }
    }
    if (o.errs.length) bad(M, o.errs[0]); await o.ctx.close();
  }
}
for (const pid of PROFILES) {
  const { ctx, page, errs } = await open(pid);
  // 6 כפתורים בסרגל התחתון, תמיד (15/12/2026: לוני והשכמה בנפרד)
  const n6 = await page.evaluate(() => [...document.querySelectorAll('nav.nav > button:not(.fabr)')].filter(b => !b.hidden).length);
  // r33_ux_msgkids: לכולם יש טאב שביעי, "הודעות"
  const want = ADULT(pid) ? 8 : 7;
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

// r49_phoneless: נטענות רק משימות פתוחות ומהזמן האחרון, היסטוריה לפי בקשה, וסימון "בוצע" לא נחשב מחיקה של משימה חוזרת
{
  const N = 'משימות חסכוניות', F = 'families/testfamily01', DAY = 864e5, now = Date.now();
  const td = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date()), rj = 'rep-r1-' + td;
  const J = (o) => Object.assign({ text: 'בדיקה', due: now + 36e5, hasT: false, by: 'dad', at: now, claim: null, done: false, ok: false, to: 'ziv' }, o);
  const x = {
    [F + '/rep/r1']: { text: 'חוזרת', to: 'ziv', rep: 'd', by: 'dad', from: td, at: 1 }, [F + '/jobs/' + rj]: J({ rep: 'r1' }),
    [F + '/jobs/open1']: J({ at: now - 90 * DAY, due: now - 90 * DAY }), [F + '/jobs/new1']: J({ done: true, ok: true, doneBy: 'ziv', doneAt: now - DAY, pts: 5 }),
    [F + '/jobs/old1']: J({ done: true, ok: true, doneBy: 'ziv', doneAt: now - 20 * DAY, pts: 5 }), [F + '/jobs/dead1']: J({ done: true, ok: true, doneBy: 'ziv', doneAt: now - 50 * DAY })
  };
  const { ctx, page, errs } = await open('dad', '', 390, x);
  const ids = () => page.evaluate(() => window.__yayaJobs().ids);
  let v = await ids(); if (v !== ['new1', 'open1', rj].sort().join()) bad(N, 'נטענו: ' + v);
  if (await page.evaluate(f => !!window.__FS[f + '/jobs/dead1'], F)) bad(N, 'משימה בת 50 יום לא נוקתה');
  await page.evaluate(() => window.__yayaJobs().full(25)); await page.waitForTimeout(150);
  v = await ids(); if (!v.includes('old1')) bad(N, 'היסטוריה לא נטענה: ' + v);
  const fb = (f, ...a) => page.evaluate(async ([f, a]) => { const m = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'); await m[f](m.doc({}, a[0]), a[1], { merge: true }); }, [f, a]);
  await fb('setDoc', F + '/jobs/' + rj, { done: true, doneBy: 'ziv', doneAt: now, ok: true }); await page.waitForTimeout(400);
  v = await ids(); if (!v.includes(rj)) bad(N, 'משימה שבוצעה נעלמה');
  const gone = () => page.evaluate(([f, id]) => !!((window.__FS[f + '/rep/r1'].gone || {})[id]), [F, rj]);
  if (await gone()) bad(N, 'סימון "בוצע" נרשם כמחיקה');
  await fb('setDoc', F + '/jobs/' + rj, { done: false, doneBy: null, doneAt: null, ok: false }); await page.waitForTimeout(400);
  if (!(await ids()).includes(rj) || await gone()) bad(N, 'ביטול סימון לא עבד');
  await fb('deleteDoc', F + '/jobs/' + rj); await page.waitForTimeout(400);
  if ((await ids()).includes(rj) || !(await gone())) bad(N, 'מחיקה של משימה חוזרת לא נרשמה');
  if (!((await page.evaluate(() => window.__yayaJobs().rd)) > 0)) bad(N, 'ספירת הקריאות לא עובדת');
  if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
  await ctx.close();
}

// r52_devbeat (30/12/2026): רישום הטלפון (dev) נכתב לכל היותר פעם ביום. כל כתיבה שלו עולה כ-100 קריאות מהמכסה
for (const p of ['dad', 'roni']) {
  const N = 'רישום הטלפון ' + p, D = 'families/testfamily01/dev/test-uid', P = 'families/testfamily01/people/' + p;
  const at = new Date('2026-12-30T12:00:00+02:00').getTime(), { ctx, page, errs } = await open(p, '', 390, null, at);
  const seen = k => page.evaluate(k => (window.__FS[k] || {}).seen || 0, k);
  await page.clock.runFor(3000); await page.waitForTimeout(200);
  const d1 = await seen(D), p1 = await seen(P); if (!d1) bad(N, 'לא נרשם בפתיחה');
  await page.clock.runFor(11 * 60e3); await page.waitForTimeout(300);
  if ((await seen(D)) !== d1) bad(N, 'נכתב שוב באותו יום');
  if (!((await seen(P)) > p1)) bad(N, '"פתוח עכשיו" לא מתעדכן');
  await page.clock.runFor(13 * 36e5); await page.waitForTimeout(500);
  if (!((await seen(D)) > d1)) bad(N, 'לא נכתב ביום הבא');
  if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
  await ctx.close();
}
// טלפון חדש של בת מקבל פרופיל מיד, בלי לחכות
{
  const D = 'families/testfamily01/dev/test-uid', { ctx, page } = await open('roni', '', 390, { [D]: { ok: true, at: 1 } });
  if ((await page.evaluate(k => window.__FS[k].pid, D)) !== 'roni') bad('רישום הטלפון', 'פרופיל של טלפון חדש לא נרשם');
  await ctx.close();
}

// r50_kidview (26/12/2026): "איך הן רואות" – אבא רואה את המסך של כל בת, ושום דבר לא נכתב לענן או לטלפון
{
  const N = 'איך הן רואות', SHOT = process.env.SHOTS, { ctx, page, errs } = await open('dad');
  await tap(page, 'nb-family'); await tap(page, 'nv-kids');
  if (!(await visible(page, 'pvOpen'))) bad(N, 'הכפתור לא מופיע');
  const keep = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /^tff\.|^yaya\.lock|ziv|roni|hili|aviv/.test(k) && !/dad/.test(k)).sort()));
  const before = await keep();
  await tap(page, 'pvOpen');
  for (const k of ['ziv', 'roni', 'hili', 'aviv']) {
    await page.evaluate(k => document.querySelector('.pvk[data-k=' + k + ']').click(), k);
    const f = await (await page.waitForSelector('#pvBox iframe')).contentFrame();
    await f.waitForSelector('#s-main:not([hidden])', { timeout: 15000 }); await f.waitForTimeout(1600);
    const s0 = await f.evaluate(() => JSON.stringify(window.__FS));
    if (SHOT) await page.screenshot({ path: SHOT + '/pv_' + k + '.png' });
    const st = await f.evaluate(() => ({ hi: document.getElementById('hello').textContent, dad: !document.getElementById('nv-kids').hidden, room: document.getElementById('nv-room').hidden }));
    if (!st.hi.includes({ ziv: 'זיו', roni: 'רוני', hili: 'הילי', aviv: 'אביב' }[k]) || st.dad || st.room) bad(N, k + ': ' + JSON.stringify(st));
    for (const b of ['nb-house', 'nb-dog', 'nb-wake', 'nb-plan', 'nb-family', 'nv-room', 'nb-msgs']) { await f.evaluate(b => document.getElementById(b).click(), b); await f.waitForTimeout(80); if (b === 'nv-room' && (await f.$('#roomIn'))) bad(N, 'חדר המפגש פתוח לאבא'); if (SHOT && k === 'ziv') await page.screenshot({ path: SHOT + '/pv_' + b + '.png' }); }
    // ניסיון כתיבה: קוד אישי
    await f.evaluate(() => { document.getElementById('newPin').value = '1234'; document.getElementById('pinSave').click(); }); await f.waitForTimeout(400);
    if ((await f.evaluate(() => JSON.stringify(window.__FS))) !== s0) bad(N, k + ': נכתב משהו לענן');
  }
  if ((await keep()) !== before) bad(N, 'הזיכרון של הטלפון השתנה');
  await page.evaluate(() => document.querySelector('.pvx').click());
  if (await page.$('#pvBox')) bad(N, 'החלון לא נסגר');
  if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
  await ctx.close();
  // בת לא יכולה לפתוח פרופיל של אחותה, וגם לא רואה את הכפתור. אמא בלי הכפתור
  for (const p of ['ziv', 'mom']) {
    const o = await open(p); await tap(o.page, 'nb-family');
    if (!(await o.page.evaluate(() => document.getElementById('pvOpen').hidden))) bad(N, 'הכפתור מופיע אצל ' + p);
    const hi = await o.page.evaluate(() => new Promise(r => { const f = document.createElement('iframe'); f.src = './#as=roni'; document.body.append(f); setTimeout(() => r(f.contentDocument.getElementById('hello').textContent), 2500); }));
    if (hi.includes('רוני')) bad(N, p + ' פתחה את הפרופיל של רוני');
    await o.ctx.close();
  }
  if (!fails.length) console.log('✅ איך הן רואות: 4 בנות, צפייה בלבד, רק אבא');
}

// 27/12/2026: הרשימה של אבא לא נעלמת כשהקריאה נפסקת, ולא נדרסת כשמוסיפים לפני שהיא נטענה
{
  const N = 'רשימה לא נעלמת', F = 'families/testfamily01', P = F + '/priv/dad';
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const extra = { [P]: { tasks: ['בית', 'חשבון חשמל', 'רכב'], done: [false, false, false], lv: [0, 1, 0], rm: [0, 0, 0], day } };
  const look = page => page.evaluate(() => ({ t: [...document.querySelectorAll('#tasks textarea')].map(x => x.value).join('|'), calm: document.getElementById('tcCalm').hidden ? '' : document.getElementById('tcCalm').textContent }));
  const ALL = 'בית|חשבון חשמל|רכב';
  {
    const { ctx, page, errs } = await open('dad', '', 390, extra);
    let v = await look(page); if (v.t !== ALL) bad(N, 'לא נטענה: ' + JSON.stringify(v));
    // השרת הפיל את הקריאה, ואז מישהו אחר עדכן משהו
    await page.evaluate(([P, F]) => { window.__DENY = { [P]: 1 }; window.__KILL(P); window.__FIRE(F + '/people/mom'); }, [P, F]); await page.waitForTimeout(500);
    v = await look(page); if (v.t !== ALL || v.calm) bad(N, 'נעלמה אחרי תקלה: ' + JSON.stringify(v));
    // חוזרת לבד
    await page.evaluate(P => { window.__DENY = {}; window.__FS[P].tasks.push('חדשה'); window.__FS[P].done.push(false); window.__FS[P].lv.push(0); window.__FS[P].rm.push(0); }, P); await page.waitForTimeout(6000);
    v = await look(page); if (v.t !== ALL + '|חדשה') bad(N, 'לא חזרה לבד: ' + JSON.stringify(v));
    // רישום הטלפון השתנה: הקריאה מתחילה מחדש
    await page.evaluate(([P, F]) => { window.__HOLD = { [P]: 1500 }; window.__FS[F + '/dev/test-uid'].pid = 'x'; window.__FIRE(F + '/dev/test-uid'); setTimeout(() => window.__FIRE(F + '/people/mom'), 100); }, [P, F]); await page.waitForTimeout(500);
    v = await look(page); if (v.t !== ALL + '|חדשה') bad(N, 'נעלמה בזמן טעינה מחדש: ' + JSON.stringify(v));
    if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  {
    const { ctx, page, errs } = await open('dad', '', 390, Object.assign({ __hold: 1 }, extra));
    await page.close();
    const pg = await ctx.newPage();
    await pg.addInitScript(P => { window.__HOLD = { [P]: 4000 }; }, P);
    await pg.goto(ORIGIN + '/'); await pg.waitForSelector('#s-main:not([hidden])'); await pg.waitForTimeout(800);
    let v = await look(pg); if (v.calm.includes('מסודר')) bad(N, '"הכול מסודר" לפני שהרשימה נטענה');
    if (await pg.$('#qaRow')) bad(N, 'שורת ההוספה חזרה ל"היום"');
    await pg.evaluate(() => { document.getElementById('fabBtn').click(); document.querySelector('#fabActs [data-a=task]').click(); [...document.querySelectorAll('#fabSub .chips button')].find(b => b.textContent.trim() === 'לי').click(); });
    await pg.fill('#fabSub input', 'להתקשר לשרברב'); await pg.press('#fabSub input', 'Enter'); await pg.waitForTimeout(6500);
    const w = await pg.evaluate(P => window.__FS[P].tasks.join('|'), P); v = await look(pg);
    // הסמן עוד בשדה ההוספה, ולכן נותנים לו לצאת
    if (w !== ALL + '|להתקשר לשרברב') { await pg.evaluate(() => document.activeElement.blur()); await pg.waitForTimeout(1500); }
    const w2 = await pg.evaluate(P => window.__FS[P].tasks.join('|'), P); v = await look(pg);
    if (w2 !== ALL + '|להתקשר לשרברב' || v.t !== w2) bad(N, 'הוספה מוקדמת דרסה את הרשימה: ' + w + ' / ' + w2 + ' / ' + v.t);
    // שורת ההוספה של הקניות: "לקנות חלב, ביצים" → שני פריטים
    if (process.env.SHOTS) await pg.screenshot({ path: process.env.SHOTS + '/today.png' });
    await pg.evaluate(() => document.getElementById('nv-shop').click());
    await pg.fill('#shopIn', 'לקנות חלב, ביצים'); await pg.press('#shopIn', 'Enter'); await pg.waitForTimeout(400);
    const sh = await pg.evaluate(() => Object.entries(window.__FS).filter(([k]) => k.includes('/shop/')).map(([, v]) => v.t).sort().join());
    if (sh !== 'ביצים,חלב' || !(await visible(pg, 'shopMic'))) bad(N, 'קניות: ' + sh);
    const seen = await pg.evaluate(() => document.getElementById('shopBox').textContent);
    if (!seen.includes('חלב') || !seen.includes('ביצים')) bad(N, 'פריט חדש לא מופיע ברשימת הקניות מיד');
    if (![...await pg.$$eval('#moreDyn button, #moreBody button', l => l.map(b => b.textContent))].some(t => t.includes('לרשימת הקניות'))) bad(N, 'אין כניסה לקניות מתוך "עוד"');
    if (process.env.SHOTS) await pg.screenshot({ path: process.env.SHOTS + '/shop.png' });
    // r57_autocart: "צא לקניות" פותח את Claude עם הבקשה ועם כל הרשימה, ומעתיק את אותה הודעה
    const go = await pg.evaluate(() => {
      const a = document.getElementById('shopGo'); let t = null;
      document.addEventListener('copy', () => { t = document.activeElement.value; }, { once: true });
      a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click();
      return { t, href: a.href, vis: a.getBoundingClientRect().height > 40 };
    });
    const goU = new URL(go.href), goQ = goU.searchParams.get('q') || '';
    if (goU.origin + goU.pathname !== 'https://claude.ai/new' || go.t !== goQ || goQ.split('הרשימה:\n')[1]?.split('\n').sort().join() !== 'ביצים,חלב' || !goQ.includes('אל תשלם') || !go.vis) bad(N, 'צא לקניות: ' + JSON.stringify(go));
    // r54_shopedit: עריכת מוצר קיים. אותו פריט, אותה מחלקה, בלי כפילות. יציאה מהשדה שומרת והלחיצה הבאה נקלטת
    const items = () => pg.evaluate(() => Object.entries(window.__FS).filter(([k]) => k.includes('/shop/')).map(([k, v]) => [k, v.t, v.c, !!v.got]));
    const b0 = (await items()).find(x => x[1] === 'חלב');
    const row = t => pg.locator('#shopBox .sitem', { hasText: t });
    await row('חלב').locator('button.tx').click();
    if (process.env.SHOTS) await pg.screenshot({ path: process.env.SHOTS + '/shopedit.png' });
    await pg.fill('#shopBox .txe', 'חלב 3% של תנובה'); await pg.press('#shopBox .txe', 'Enter'); await pg.waitForTimeout(300);
    let now = await items(), b1 = now.find(x => x[0] === b0[0]);
    if (now.length !== 2 || b1[1] !== 'חלב 3% של תנובה' || b1[2] !== b0[2] || !(await row('חלב 3% של תנובה').count())) bad(N, 'עריכת מוצר: ' + JSON.stringify(now));
    await row('ביצים').locator('button[aria-label^="עריכה"]').last().click();
    await pg.fill('#shopBox .txe', 'ביצים L'); await row('חלב 3%').locator('.chk').click(); await pg.waitForTimeout(600);
    now = await items();
    if (!now.some(x => x[1] === 'ביצים L') || !now.find(x => x[0] === b0[0])[3] || await pg.$('#shopBox .txe')) bad(N, 'יציאה משדה העריכה: ' + JSON.stringify(now));
    await row('ביצים L').locator('button.tx').click(); await pg.fill('#shopBox .txe', ''); await pg.press('#shopBox .txe', 'Enter'); await pg.waitForTimeout(300);
    if (!(await items()).some(x => x[1] === 'ביצים L')) bad(N, 'שדה ריק מחק את שם המוצר');
    if (process.env.SHOTS) await pg.screenshot({ path: process.env.SHOTS + '/shopedit2.png' });
    if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  if (!fails.length) console.log('✅ הרשימה לא נעלמת ולא נדרסת');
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

// r55_redblack (1/1/2027): אדום ושחור. אבא מחלק, 2 אדומים ו-4 שחורים, כל אחד רואה רק את שלו, ולא בטאבלט ולא בשבת
{
  const N = 'אדום ושחור', F = 'families/testfamily01', at = '2026-12-28T17:00:00+02:00';
  const roles = pg => pg.evaluate(() => Object.entries(window.__FS).filter(([k, v]) => k.includes('/pings/') && v && v.kind === 'role').map(([k, v]) => [k, v]));
  const { ctx, page, errs } = await open('dad', '', 390, {}, at);
  await tap(page, 'nb-family'); await tap(page, 'nv-fun'); await page.waitForTimeout(300);
  await page.evaluate(() => [...document.querySelectorAll('#funBar button')].find(b => b.textContent.includes('אדום ושחור')).click());
  const reds = new Set(); let last = [];
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => document.getElementById('rbGo').click()); await page.waitForTimeout(150); last = await roles(page);
    const r = last.filter(x => x[1].role === 'r').map(x => x[1].to).sort();
    if (last.length !== 6 || new Set(last.map(x => x[1].to)).size !== 6 || r.length !== 2) bad(N, 'חלוקה שגויה: ' + JSON.stringify(last));
    reds.add(r.join()); await page.clock.runFor(6000);
  }
  if (reds.size < 3) bad(N, 'ההגרלה לא משתנה: ' + [...reds].join(' | '));
  if (!(await visible(page, 'rbShow')) || /אתה/.test(await page.evaluate(() => document.getElementById('rbShow').textContent))) bad(N, 'הכרטיס לא קפץ הפוך אצל אבא');
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/rb1.png' });
  await tap(page, 'rbCard'); await page.waitForTimeout(150);
  const mine = last.find(x => x[1].to === 'dad')[1].role;
  if (!(await page.evaluate(() => document.getElementById('rbCard').textContent)).includes(mine === 'r' ? 'אתה אדום' : 'אתה שחור')) bad(N, 'תפקיד שגוי אצל אבא');
  await tap(page, 'rbOk'); await page.waitForTimeout(150);
  const panel = await page.evaluate(() => document.getElementById('askIn').textContent);
  if (/אדומה|שחורה|אתה/.test(panel) || !panel.includes('✅ ראה')) bad(N, 'המסך של אבא: ' + panel);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/rb2.png' });
  if (errs.length) bad(N, 'שגיאות JS: ' + errs[0]);
  await ctx.close();
  const sd = Object.fromEntries(last.map(([k, v]) => [k, Object.assign({}, v, { at: +new Date(at) - 1000, seen: null })]));
  for (const pid of ['mom', 'ziv', 'aviv']) {
    const g = await open(pid, '?tab=rb', 390, sd, at), role = last.find(x => x[1].to === pid)[1].role;
    if (!(await visible(g.page, 'rbShow'))) bad(N, pid + ': הכרטיס לא קפץ');
    await tap(g.page, 'rbCard'); await g.page.waitForTimeout(200);
    if (!(await g.page.evaluate(() => document.getElementById('rbCard').textContent)).includes(role === 'r' ? 'את אדומה' : 'את שחורה')) bad(N, pid + ': תפקיד שגוי');
    if (process.env.SHOTS) await g.page.screenshot({ path: process.env.SHOTS + '/rb_' + pid + '.png' });
    await tap(g.page, 'rbOk'); await tap(g.page, 'nb-family'); await tap(g.page, 'nv-fun'); await g.page.waitForTimeout(300);
    const t = await g.page.evaluate(() => document.getElementById('funBar').textContent);
    if (!t.includes('התפקיד שלי') || t.includes('אדום ושחור') || await visible(g.page, 'rbShow')) bad(N, pid + ': ' + t);
    if (g.errs.length) bad(N, 'שגיאות JS: ' + g.errs[0]);
    await g.ctx.close();
  }
  const tv = await open('dad', '?tab=tv', 1280, sd, at); if (await visible(tv.page, 'rbShow')) bad(N, 'התפקיד קפץ בטאבלט'); await tv.ctx.close();
  const sat = +new Date('2026-12-26T12:00:00+02:00'), ss = Object.fromEntries(Object.entries(sd).map(([k, v]) => [k, Object.assign({}, v, { at: sat - 1000 })]));
  const sh = await open('ziv', '', 390, ss, '2026-12-26T12:00:00+02:00'); if (await visible(sh.page, 'rbShow')) bad(N, 'קפץ בשבת'); await sh.ctx.close();
  if (!fails.length) console.log('✅ אדום ושחור: 2 אדומים ו-4 שחורים, כל אחד רואה רק את שלו');
}

// מסך הבוקר בטאבלט (אבא, 29/12/2026): 06:45-07:30 "כולם במבט אחד" לתצוגה בלבד, ומזג אוויר ל-08:00 ולשיא החום עם גשם ורוח
{
  const N = 'מסך הבוקר', F = 'families/testfamily01', D = '2026-12-29';
  const time = [], T = [], C = [], P = [], MM = [], W = [], G = [], DIR = [];
  for (let d = 0; d < 3; d++) for (let hh = 0; hh < 24; hh++) {
    const day = ['2026-12-29', '2026-12-30', '2026-12-31'][d];
    time.push(day + 'T' + String(hh).padStart(2, '0') + ':00'); T.push(hh === 13 && !d ? 21.4 : hh === 8 && !d ? 12.6 : 10 + (hh % 7)); C.push(hh === 8 ? 61 : 2);
    P.push(hh === 8 ? 60 : 0); MM.push(hh === 8 ? 1.2 : 0); W.push(hh === 8 ? 18 : 9); G.push(hh === 8 ? 35 : 12); DIR.push(270);
  }
  WXFAKE = { current: { temperature_2m: 11, apparent_temperature: 10, weather_code: 2, is_day: 1 }, hourly: { time, temperature_2m: T, weather_code: C, precipitation_probability: P, precipitation: MM, wind_speed_10m: W, wind_gusts_10m: G, wind_direction_10m: DIR }, daily: { time: ['2026-12-29', '2026-12-30', '2026-12-31'], weather_code: [61, 2, 2], temperature_2m_max: [21, 18, 18], temperature_2m_min: [9, 9, 9], precipitation_probability_max: [60, 0, 0] } };
  const food = { [F + '/food/' + D]: { wakes: { roni: '06:30', hili: '06:30', ziv: '06:45', aviv: '06:45', dad: '06:00' }, wakeBy: { roni: { by: 'dad', at: 1 }, hili: { by: 'dad', at: 1 }, ziv: { by: 'dad', at: 1 }, aviv: { by: 'dad', at: 1 } }, brk: { roni: 'טוסט שוקולד', hili: 'טוסט שוקולד' }, orders: { ziv: { ten: ['לחם מטוגן'], lunch: [], at: 1 } } },
    [F + '/cal/c1']: { title: 'חוג ג׳ודו', kind: 'cls', who: ['roni'], date: D, time: '16:30' }, [F + '/cal/c2']: { title: 'מבחן בחשבון', kind: 'exam', who: ['hili'], date: D }, [F + '/cal/c3']: { title: 'טיול שנתי', kind: 'event', who: ['aviv'], date: D } };
  for (const [w, at, want] of [[1280, D + 'T06:50:00+02:00', true], [800, D + 'T07:10:00+02:00', true], [1280, D + 'T06:40:00+02:00', false], [1280, D + 'T07:35:00+02:00', false], [1280, '2027-01-02T07:00:00+02:00', false]]) {
    const { ctx, page, errs } = await open('dad', '?tab=tv', w, food, at); if (w < 1000) await page.setViewportSize({ width: w, height: 1280 });
    await page.clock.runFor(3000); await page.waitForTimeout(600);
    const r = await page.evaluate(() => window.__yayaWakeTv && window.__yayaWakeTv());
    if (want) {
      if (!r) bad(N, at + ': הטאבלט לא הציג את מסך הבוקר');
      else {
        if (r.rows !== 6) bad(N, at + ': בטבלה ' + r.rows + ' שורות במקום 6');
        if (r.edit) bad(N, at + ': אפשר לערוך מהטאבלט');
        for (const x of ['טוסט שוקולד', 'לחם מטוגן', '06:45', '08:00', '13:00', 'סיכוי לגשם 60%', '1.2 מ״מ', 'משבים עד 35', 'רוח מערבית', '21°', 'אחר הצהריים', '16:30', 'חוג ג׳ודו', 'דגשים לבנות', 'הילי: מבחן בחשבון היום', 'טיול שנתי', 'מטריה']) if (!r.txt.includes(x)) bad(N, at + ': חסר "' + x + '"');
        if (r.wx !== 2) bad(N, at + ': ' + r.wx + ' תחזיות במקום 2');
        const fit = await page.evaluate(() => { const s = document.querySelector('#tvStage .tvwake .wk1'), c = s.querySelector('.fsumc'), a = c.getBoundingClientRect(), b = s.getBoundingClientRect(); return a.bottom <= b.bottom + 2 && a.left >= b.left - 2 && a.right <= b.right + 2 && a.width >= b.width * .6; });
        if (!fit) bad(N, at + ': הטבלה יוצאת מהמסך');
        if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/tvwake' + w + '.png' });
        const over = await page.evaluate(() => [...document.querySelectorAll('#tvStage .tvwake .wkb')].filter(b => b.scrollHeight > b.clientHeight + 4 || b.getBoundingClientRect().bottom > innerHeight + 2).length);
        if (over) bad(N, at + ': ' + over + ' קופסאות נחתכות');
      }
      // ב-07:30 חוזרים לתצוגה הרגילה
      await page.clock.runFor(45 * 60e3); await page.waitForTimeout(400);
      if (await page.evaluate(() => !!document.querySelector('#tvStage .tvwake'))) bad(N, at + ': מסך הבוקר לא נסגר אחרי 07:30');
    } else if (r) bad(N, at + ': מסך הבוקר הופיע מחוץ לשעות (או בשבת)');
    if (errs.length) bad(N, at + ' שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  // צלצול וחלון קטן בשעת ההשכמה (06:30 רוני והילי), גם לפני 06:45, ופעם אחת בלבד
  {
    const { ctx, page, errs } = await open('dad', '?tab=tv', 1280, food, D + 'T06:29:40+02:00');
    await page.clock.runFor(3000);
    if (await page.evaluate(() => !!document.getElementById('wkPop'))) bad(N, 'החלון הופיע לפני 06:30');
    await page.clock.runFor(40000); await page.waitForTimeout(300);
    const t = await page.evaluate(() => { const e = document.getElementById('wkPop'); return e ? e.innerText : ''; });
    if (!/זמן להעיר את רוני והילי/.test(t)) bad(N, 'אין חלון השכמה לרוני והילי ב-06:30 (' + t + ')');
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/tvwakepop.png' });
    await page.evaluate(() => document.getElementById('wkPop').click());
    await page.clock.runFor(60000);
    if (await page.evaluate(() => !!document.getElementById('wkPop'))) bad(N, 'החלון חזר אחרי שנסגר');
    await page.clock.runFor(15 * 60e3); await page.waitForTimeout(300);
    const t2 = await page.evaluate(() => { const e = document.getElementById('wkPop'); return e ? e.innerText : ''; });
    if (!/זיו ואביב/.test(t2)) bad(N, 'אין חלון השכמה לזיו ואביב ב-06:45 (' + t2 + ')');
    if (errs.length) bad(N, 'צלצול: שגיאות JS: ' + errs[0]);
    await ctx.close();
  }
  WXFAKE = null;
  if (!fails.some(f => f.startsWith(N))) console.log('✅ מסך הבוקר: 06:45-07:30 בטאבלט, לתצוגה בלבד, עם מזג אוויר, דגשים ואחר הצהריים, וצלצול בשעת ההשכמה');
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
