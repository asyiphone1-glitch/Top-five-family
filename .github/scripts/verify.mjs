// r28_verifyscript + r25_verify (17/12/2026): בדיקה של ההחלטות מול הקוד.
// לכל המלצה שאושרה (✓) ועוד לא מסומנת "יושם" ב-BUILT_AT בודקים אם המזהה שלה מופיע בקוד עצמו
// (index.html, push/send.mjs, sw.js, firestore.rules), מחוץ לרשימות ההחלטות. כך נבנה כל פיצ'ר: עם הערה שמזכירה את המזהה.
//   קיים  = המזהה בקוד ומסומן "יושם"
//   חלקי  = המזהה מופיע בקוד, אבל לא מסומן "יושם" (צריך לבדוק ולסמן)
//   חסר   = אושר, אין לו זכר בקוד
// רק מדווח. לא נכשל ולא משנה כלום. הדוח נכתב ל-dev/verify.md
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = rd('index.html');
const code = [html, rd('push/send.mjs'), rd('sw.js'), rd('firestore.rules')].join('\n')
  .split('\n').filter(l => !/const (ADV|BUILT_AT)|^\s*r\d+_\w+:'20\d\d-/.test(l)).join('\n');

const dec = {};
for (const m of html.matchAll(/const (ADV\w*)=\{([^}]*)\}/g))
  for (const [, k, v] of m[2].matchAll(/(\w+):'(\w+)'/g)) dec[k] = v;
const bi = html.indexOf('const BUILT_AT'), be = html.indexOf('const BUILT=');
const built = new Set([...html.slice(bi, be).matchAll(/(r\w+):'20\d\d/g)].map(m => m[1]));
const recs = {};
for (const m of rd('data/adv.js').matchAll(/\{id:'(\w+)',w:'\w+',t:'((?:[^'\\]|\\.)*)'/g)) recs[m[1]] = m[2].replace(/\\'/g, "'");

const yes = Object.keys(dec).filter(k => dec[k] === 'yes');
const row = k => `| ${k} | ${recs[k] || ''} |`;
const inCode = k => new RegExp('\\b' + k + '\\b').test(code);
const ok = yes.filter(k => built.has(k));
const part = yes.filter(k => !built.has(k) && inCode(k));
const miss = yes.filter(k => !built.has(k) && !inCode(k));
const ghost = [...built].filter(k => dec[k] !== 'yes' && dec[k]);

const out = [
  `# yaya – בדיקת החלטות מול הקוד (${new Date().toISOString().slice(0, 10)})`, '',
  `אושרו: ${yes.length} · קיים: ${ok.length} · חלקי: ${part.length} · חסר: ${miss.length}`, '',
  '## חלקי (בקוד, לא מסומן "יושם")', '| מזהה | המלצה |', '|---|---|', ...part.map(row), '',
  '## חסר', '| מזהה | המלצה |', '|---|---|', ...miss.map(row), '',
  ...(ghost.length ? ['## מסומן "יושם" אבל ההחלטה היא לא ✓', ...ghost.map(k => `- ${k} (${dec[k]})`), ''] : []),
  'הערה: החלטות שנשמרו רק באפליקציה (Firestore) ולא נכנסו לקוד לא נבדקות כאן.'
].join('\n');
fs.mkdirSync(path.join(ROOT, 'dev'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'dev/verify.md'), out + '\n');
console.log(`בדיקת החלטות: אושרו ${yes.length} · קיים ${ok.length} · חלקי ${part.length} · חסר ${miss.length}`);
if (part.length) console.log('חלקי: ' + part.join(', '));
