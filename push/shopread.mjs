// r54_shopcopy: Claude קורא את העותק המוצפן של רשימת הקניות (ענף shop-copy). קריאה בלבד.
// node push/shopread.mjs <מפתח-פרטי.pem> [--now]   (--now מבקש מהשרת עותק חדש ומחכה לו, עד 3 דקות)
// הפלט: JSON עם at ו-items (t שם, c מחלקה, got נקנה, by מי הוסיף)
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const [keyPath, flag] = process.argv.slice(2);
const REPO = 'repos/asyiphone1-glitch/top-five-family';
const gh = (...a) => execFileSync('gh', ['api', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const fetchEnc = () => { try { return JSON.parse(gh('-H', 'Accept: application/vnd.github.raw', `${REPO}/contents/shop.enc?ref=shop-copy`)); } catch (e) { return null; } };
let box = fetchEnc();
if (flag === '--now') {
  const was = box ? box.at : 0, t0 = Date.now();
  gh('-X', 'POST', `${REPO}/actions/workflows/push.yml/dispatches`, '-f', 'ref=main', '-f', 'inputs[tick]=shop');
  for (let i = 0; i < 36; i++) { await new Promise(r => setTimeout(r, 5000)); const b = fetchEnc(); if (b && b.at > was && b.at >= t0 - 60e3) { box = b; break; } }
  if (!box || box.at <= was) console.error('השרת לא הכין עותק חדש בזמן. מציג את העותק הקודם, אם יש.');
}
if (!box) { console.error('אין עדיין עותק בענף shop-copy.'); process.exit(1); }
const key = crypto.privateDecrypt({ key: fs.readFileSync(keyPath, 'utf8'), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(box.k, 'base64'));
const d = Buffer.from(box.d, 'base64'), dc = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.i, 'base64'));
dc.setAuthTag(d.subarray(d.length - 16));
const out = JSON.parse(Buffer.concat([dc.update(d.subarray(0, d.length - 16)), dc.final()]).toString('utf8'));
console.log(JSON.stringify(out, null, 1));
