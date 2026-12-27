// r42_chatcal: מריצים מהצ'אט. בודק, מצפין, שולח, ומחכה לתשובה.
// הוספה: node push/addcal.mjs '{"title":"...","date":"2027-01-31","time":"12:30","who":["dad","mom"]}'   (אפשר גם end, place, note, rem, fam:true)
// מחיקה של אירוע שנוסף מכאן: node push/addcal.mjs '{"op":"del","id":"cl_..."}'
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { seal, event } from './calbox.mjs';
const o = JSON.parse(process.argv[2]), R = ['-R', 'asyiphone1-glitch/Top-five-family'], gh = (...a) => execFileSync('gh', [...a, ...R], { encoding: 'utf8' });
if (o.op !== 'del' && o.op !== 'wake') { event(o); o.id = 'cl_' + crypto.randomBytes(8).toString('hex'); }
const list = () => JSON.parse(gh('run', 'list', '-w', 'add.yml', '-L', '5', '--json', 'databaseId,status,conclusion'));
const old = new Set(list().map(x => x.databaseId));
gh('workflow', 'run', 'add.yml', '--ref', process.env.YAYA_REF || 'main', '-f', 'item=' + seal(o));
for (let i = 0; i < 40; i++) {
  await new Promise(r => setTimeout(r, 4000));
  const x = list().find(x => !old.has(x.databaseId)); if (!x || x.status !== 'completed') continue;
  const m = /RESULT (.*)/.exec(gh('run', 'view', String(x.databaseId), '--log').split('\n').filter(l => /\bRESULT (added|exists|deleted|failed)/.test(l)).pop() || '');
  console.log(m ? m[1] : 'אין תשובה, ריצה ' + x.databaseId, o.id); process.exit(x.conclusion === 'success' ? 0 : 1);
}
console.log('לא התקבלה תשובה בזמן. לא לדווח שנוסף', o.id); process.exit(1);
