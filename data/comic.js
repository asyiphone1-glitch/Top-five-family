/* r9_comic, גרסה שלישית (25/12/2026, בקשת אבא): קומיקס אמיתי. עמוד אחד = סיפור אחד עם דיאלוג ופאנץ', מתוך מה שקרה השבוע עם לוני.
   story(f)  בוחר סיפור לפי העובדות של השבוע (אותו סיפור בכל הטלפונים). טקסט של משימות ותודות לא נכנס לכאן, כדי לא לגלות הפתעות.
   draw(...) מצייר על canvas. אותו ציור לטלפון, לטאבלט ולשמירה כתמונה. */

/* ============ סיפורים ============
   כל משבצת: bg רקע, a דמויות [מי, מיקום 0–1 מימין לשמאל, {אפשרויות}], b בועות [מי, טקסט, סוג], cap כיתוב, sfx אפקט [טקסט, x, y, זווית, צבע]
   סוגי בועות: ריק = דיבור, t = מחשבה, s = צעקה */
const L='luni';
const STORIES={
  cover:f=>f.cover&&(({a,b,day,slot,at})=>({t:'המחליפה',fact:`${a.n} החליפה את ${b.n} עם לוני ביום ${day}, ${slot}`,p:[
    {bg:'living',cap:`יום ${day}, ${slot}`,a:[[b.id,.2],[a.id,.78,{e:'?'}]],b:[[b.id,`${a.n}, תוציאי את לוני במקומי?`],[a.id,'ומה אני מקבלת?']]},
    {bg:'burst',c:['#FFD84D','#FFC21A'],a:[[b.id,.5,{z:'close',e:'hearts'}]],b:[[b.id,'את תודתי הנצחית!']]},
    {bg:'dots',c:'#BFE3F5',a:[[L,.5,{z:'close',x:'side'}]],b:[[L,'סליחה, מישהו שאל אותי?','t']]},
    {bg:'park',speed:1,a:[[a.id,.24,{r:.1,e:'sweat'}],[L,.72,{x:'happy',pose:'run',leash:1}]],b:[[a.id,'לוני! לאאאט!','s'],[L,'היא אמרה "סיבוב קצר". חמודה.','t']],sfx:['פששששש!',.5,.86,-.08,'#FF5A3C']},
    {bg:'door',a:[[b.id,.26],[a.id,.74,{e:'sweat',r:-.05}]],b:[[b.id,'נו, הוצאת אותה?'],[a.id,'היא הוציאה אותי.']]},
    {bg:'dots',c:'#FFD3DF',a:[[L,.5,{z:'close',x:'smug'}]],b:[[L,'מחר באותה שעה. תביאי נעלי ספורט.','t']]}]}))(f.cover),

  night:f=>f.night&&(({a,day})=>({t:'סיור לילה',fact:`${a.n} הוציאה את לוני ב־22:00 ביום ${day}`,p:[
    {bg:'nightroom',cap:`יום ${day}, 22:00`,a:[[a.id,.24],[L,.74,{x:'happy'}]],b:[[a.id,'לוני, זריז. דקה וחוזרות.'],[L,'דקה. בטח.','t']]},
    {bg:'street',a:[[a.id,.3,{e:'?'}],[L,.76,{x:'side',s:.8}]],b:[[a.id,'זה אותו עץ מאתמול!']],sfx:['סניף סניף',.68,.9,.05,'#FFE14D']},
    {bg:'dots',c:'#C9C2F5',a:[[L,.5,{z:'close',x:'smug'}]],b:[[L,'אותו עץ. חדשות אחרות.','t']]},
    {bg:'street',cap:'עשרים דקות אחר כך…',a:[[a.id,.24,{e:'sweat',r:-.04}],[L,.74,{x:'side'}]],b:[[a.id,'את קוראת את כל העיתון?!'],[L,'הגעתי רק לספורט.','t']]},
    {bg:'door',a:[['dad',.26,{e:'?'}],[a.id,.75]],b:[['dad','מה לקח לכן כל כך הרבה זמן?'],[a.id,'היא הייתה באמצע כתבה.']]},
    {bg:'nightroom',a:[[L,.5,{pose:'sleep',s:1.12}]],b:[[L,'מחר יוצא גיליון חדש…','t']],sfx:['חררררר…',.24,.6,-.2,'#FFFFFF']}]}))(f.night),

  champ:f=>f.champ&&(({a,b})=>{const tie=a.w===b.w;return {t:'אלופת השבוע',fact:tie?`${a.n} ו${b.n} הוציאו את לוני ${a.w} פעמים כל אחת`:`${a.n} הוציאה את לוני ${a.w} פעמים, ${b.n} ${b.w===1?'פעם אחת':b.w+' פעמים'}`,p:[
    {bg:'living',cap:'סוף השבוע. סופרים טיולים.',a:[[a.id,.22,{e:'spark'}],[b.id,.78]],b:[[a.id,`הוצאתי את לוני ${a.w} פעמים!`],[b.id,tie?`גם אני ${b.w}. אבל ברגש.`:`אני ${b.w===1?'פעם אחת':b.w}. אבל ברגש.`]]},
    {bg:'burst',c:['#FF9F6B','#FF8A4C'],a:[[a.id,.5,{z:'close',e:'!'}]],b:[[a.id,'אין ניקוד על רגש!','s']]},
    {bg:'dots',c:'#D5E8C4',a:[['dad',.5,{z:'close',e:'sweat'}]],b:[['dad','אולי פשוט נשאל את לוני?']]},
    {bg:'park',a:[[a.id,.15,{r:.07}],[L,.5,{x:'side',s:.8}],[b.id,.85,{r:-.07}]],b:[[a.id,'לוני, אליי!','s'],[b.id,'לא, אליי!','s']]},
    {bg:'kitchen',a:[['mom',.27,{e:'!'}],[L,.7,{pose:'run',x:'happy',s:.8,f:1}]],b:[['mom','רק פתחתי את המקרר…']],sfx:['זינוק!',.72,.4,-.12,'#FF3D6E']},
    {bg:'dots',c:'#FFE3A6',a:[[L,.5,{z:'close',x:'happy'}]],b:[[L,'זה לא אישי. זה נקניק.','t']]}]};})(f.champ),

  extra:f=>f.extra&&(({a,day})=>({t:'עיניים גדולות',fact:`${a.n} הוציאה את לוני מעבר לתכנון ביום ${day}`,p:[
    {bg:'living',cap:`יום ${day}. לפי הלוח, אין עכשיו טיול.`,a:[[a.id,.24],[L,.74,{x:'side'}]],b:[[a.id,'לא עכשיו, לוני. זה לא בלוח.'],[L,'הלוח טועה.','t']]},
    {bg:'burst',c:['#BDE6FF','#94D4FB'],a:[[L,.5,{z:'close',x:'wide'}]],b:[[L,'שלב ראשון: עיניים.','t']]},
    {bg:'dots',c:'#FFC9B8',a:[[a.id,.5,{z:'close',e:'sweat'}]],b:[[a.id,'לא. לא. אל תסתכלי עליי ככה.']]},
    {bg:'park',cap:'שלוש שניות אחר כך…',a:[[a.id,.24],[L,.72,{pose:'run',x:'happy',leash:1}]],b:[[a.id,'רק סיבוב אחד, ברור?'],[L,'שלב שני: פארק.','t']]},
    {bg:'door',a:[['mom',.26,{e:'?'}],[a.id,.75]],b:[['mom','אבל זה לא היה התור שלך!'],[a.id,'היא ביקשה יפה.']]},
    {bg:'dots',c:'#D9CCFA',a:[[L,.5,{z:'close',x:'smug'}]],b:[[L,'עובד כל פעם.','t']]}]}))(f.extra),

  morning:f=>f.morning&&(({a,day})=>({t:'בוקר טוב, לוני',fact:`${a.n} הוציאה את לוני בבוקר ביום ${day}`,p:[
    {bg:'living',cap:`יום ${day}, מוקדם מדי`,a:[[a.id,.24],[L,.7,{pose:'sleep'}]],b:[[a.id,'לוני… קומי… יוצאות!']],sfx:['חררררר…',.68,.42,-.12,'#7A6BE0']},
    {bg:'dots',c:'#FFE3A6',a:[[a.id,.5,{z:'close',e:'?'}]],b:[[a.id,'רגע. לא את אמורה להעיר אותי?']]},
    {bg:'burst',c:['#FFB3C7','#FF94B1'],a:[[L,.5,{z:'close',x:'wide'}]],b:[[L,'זה הצליל של הרצועה?!','t']],sfx:['קליק!',.2,.52,-.2,'#2456D6']},
    {bg:'park',speed:1,a:[[a.id,.24,{r:.12,e:'!'}],[L,.72,{pose:'run',x:'happy',leash:1}]],b:[[a.id,'חכייי! אני עוד לא ערה!','s']],sfx:['פששששש!',.5,.86,-.08,'#FF5A3C']},
    {bg:'door',a:[['dad',.26],[a.id,.75,{e:'sweat',r:-.05}]],b:[['dad','איזה יופי, כבר חזרתן!'],[a.id,'כבר? עברנו מרתון.']]},
    {bg:'living',a:[[L,.5,{pose:'sleep',s:1.12}]],b:[[L,'בוקר טוב? לילה טוב.','t']]}]}))(f.morning),

  dad:f=>f.dad&&(({w,a,b})=>({t:'המספרים לא משקרים',fact:`אבא הוציא את לוני ${w} פעמים השבוע`,p:[
    {bg:'living',cap:'אבא מבקש את תשומת הלב.',a:[['dad',.2,{e:'spark'}],[a.id,.62],[b.id,.87]],b:[['dad',`הוצאתי את לוני ${w} פעמים השבוע!`],[a.id,'וואו. מישהו סופר?']]},
    {bg:'burst',c:['#A9E2B5','#86D398'],a:[['dad',.5,{z:'close',e:'spark'}]],b:[['dad','ברור. הכנתי גרף!','s']]},
    {bg:'dots',c:'#FFE3A6',a:[[L,.5,{z:'close',x:'side'}]],b:[[L,'אני בגרף?','t']]},
    {bg:'living',a:[['dad',.22,{e:'!'}],[b.id,.78]],b:[[b.id,'אבא, יש אפליקציה לזה.'],['dad','אני בניתי אותה!!','s']]},
    {bg:'dots',c:'#BFE3F5',a:[[a.id,.27,{e:'?'}],['dad',.74]],b:[[a.id,'אז מי מוציא אותה עכשיו?'],['dad','רגע, אני בודק בלוח…']]},
    {bg:'door',a:[[L,.5,{x:'smug',s:1.1}]],b:[[L,'דקה עשירית ליד הדלת.','t']]}]}))(f.dad),

  team:f=>f.team&&(()=>({t:'לא אני!',fact:'השבוע כל ארבע הבנות הוציאו את לוני',p:[
    {bg:'living',cap:'ישיבת חירום בסלון',a:[['ziv',.13],['roni',.4],['hili',.64],['aviv',.88]],b:[['ziv','מי לוקחת את הסיבוב הבא?'],['hili','אני בדיוק באמצע משהו.']]},
    {bg:'dots',c:'#D9CCFA',a:[['aviv',.5,{z:'close',e:'spark'}]],b:[['aviv','ואני הכי קטנה!']]},
    {bg:'dots',c:'#FFE3A6',a:[[L,.5,{z:'close',x:'side'}]],b:[[L,'אני שומעת הכול, כן?','t']]},
    {bg:'burst',c:['#FFD84D','#FFC21A'],a:[['roni',.16,{r:.05}],['hili',.5],['aviv',.84,{r:-.05}]],b:[['roni','לא אני!','s'],['hili','לא אני!','s'],['aviv','לא אני!','s']]},
    {bg:'door',a:[['ziv',.5,{e:'sweat'}]],b:[['ziv','טוב, אני. לוני, בואי, יוצאות!']]},
    {bg:'living',a:[[L,.5,{pose:'sleep',s:1.12,x:'smug'}]],b:[[L,'לא אני.','t']]}]}))(),

  challah:()=>({t:'תעלומת החלה',fact:'',p:[
    {bg:'kitchen',cap:'יום שישי, רגע לפני שבת',a:[['mom',.2,{e:'?'}],['roni',.6],['hili',.86]],b:[['mom','מישהי ראתה את החלה?'],['hili','אני לא!']]},
    {bg:'dots',c:'#BFE3F5',a:[['dad',.5,{z:'close',e:'sweat'}]],b:[['dad','היא הייתה פה לפני דקה!']]},
    {bg:'dots',c:'#FFD3DF',a:[[L,.5,{z:'close',x:'side',crumbs:1}]],b:[[L,'מה זאת חלה?','t']]},
    {bg:'kitchen',a:[['ziv',.22,{e:'!'}],[L,.72,{x:'wide',crumbs:1}]],b:[['ziv','לוני, מה זה על השפם שלך?!','s'],[L,'שלג.','t']]},
    {bg:'burst',c:['#C8F0D8','#A5E4BE'],a:[['aviv',.5,{z:'close',e:'?'}]],b:[['aviv','שלג? במטבח?']]},
    {bg:'kitchen',a:[['mom',.27],[L,.75,{x:'wide',crumbs:1,s:.9}]],b:[['mom','טוב שקניתי שתיים.'],[L,'שתיים?!','t']]}]})
};
const ORDER=['night','champ','challah','cover','dad','extra','team','morning'];
/* 01/01/2027, בקשת אבא: "עוד 3 קריקטורות מצחיקות לשבת". סיפורים שלא תלויים בנתונים של השבוע.
   בטאבלט בשישי ובשבת הם מתחלפים עם הסיפור של השבוע, ובטלפון מופיעים מתחתיו. לסבב הבא: להחליף את BONUS */
const BONUS={
  clock:()=>({t:'שעון שבת',fact:'',p:[
    {bg:'living',cap:'ליל שבת, 20:59',a:[['dad',.22,{e:'spark'}],['ziv',.78]],b:[['dad','כיוונתי את שעון השבת. הכול מושלם!'],['ziv','אתה בטוח, אבא?']]},
    {bg:'nightroom',cap:'21:00',a:[['roni',.24,{e:'!'}],['hili',.76,{e:'?'}]],b:[['roni','מי כיבה את האור?!','s'],['hili','באמצע הקינוח?!']],sfx:['קליק!',.5,.9,-.1,'#FFE14D']},
    {bg:'dots',c:'#C9C2F5',a:[['dad',.5,{z:'close',e:'sweat'}]],b:[['dad','זאת לא תקלה. זאת… הפתעה.']]},
    {bg:'dots',c:'#FFD3DF',a:[[L,.5,{z:'close',x:'smug',crumbs:1}]],b:[[L,'בחושך אף אחד לא רואה מי גומרת את העוגה.','t']]},
    {bg:'nightroom',a:[['mom',.26,{e:'?'}],['dad',.75,{e:'sweat'}]],b:[['mom','רגע, גם הפלטה כבתה?'],['dad','אז… חמין קר זה מנה חדשה?']]},
    {bg:'nightroom',a:[[L,.5,{pose:'sleep',s:1.12}]],b:[[L,'שעון השבת של אבא. הכי טוב בעולם.','t']],sfx:['חררררר…',.24,.6,-.2,'#FFFFFF']}]}),

  shalom:()=>({t:'שלום עליכם, לאט',fact:'',p:[
    {bg:'table',cap:'ליל שבת, לפני הקידוש',a:[['dad',.22],['aviv',.78,{e:'?'}]],b:[['dad','ועכשיו "שלום עליכם". לאט, ובכוונה.'],['aviv','כמה לאט?']]},
    {bg:'burst',c:['#FFD84D','#FFC21A'],a:[['dad',.5,{z:'close',e:'spark'}]],b:[['dad','שלוווום עליייכם… מלאאאכי…']]},
    {bg:'table',cap:'עשר דקות אחר כך…',a:[['roni',.24,{e:'sweat'}],['hili',.76]],b:[['roni','הוא עדיין בבית הראשון?'],['hili','אני שומעת את הקציצות קוראות לי.']]},
    {bg:'dots',c:'#FFE3A6',a:[[L,.5,{z:'close',x:'wide'}]],b:[[L,'עוד בית אחד, והחלה שלי.','t']]},
    {bg:'table',a:[['ziv',.24],['dad',.76,{e:'!'}]],b:[['ziv','אבא, גם המלאכים כבר רעבים.'],['dad','נשארו רק עוד שלושה בתים!','s']]},
    {bg:'dots',c:'#D9CCFA',a:[[L,.5,{z:'close',x:'smug'}]],b:[[L,'אני לא מלאך. אבל אני מחכה מתחת לשולחן.','t']]}]}),

  nap:()=>({t:'מנוחת שבת',fact:'',p:[
    {bg:'living',cap:'שבת, 14:00',a:[['dad',.22],['mom',.78,{e:'?'}]],b:[['dad','אני רק עוצם עיניים לחמש דקות.'],['mom','חמש דקות. בטח.']]},
    {bg:'living',a:[['hili',.25],['aviv',.75,{e:'?'}]],b:[['aviv','אבא נרדם?'],['hili','ששששש! כולן בשקט!','s']]},
    {bg:'dots',c:'#BFE3F5',a:[['dad',.5,{z:'close'}]],b:[['dad','אני לא ישן. אני רק נח עם העיניים.','t']],sfx:['חררררר!!',.74,.86,-.12,'#7A6BE0']},
    {bg:'dots',c:'#FFE3A6',a:[[L,.5,{z:'close',x:'wide'}]],b:[[L,'וואו. אפילו אני לא נוחרת ככה.','t']]},
    {bg:'living',a:[['ziv',.24,{e:'?'}],['roni',.76]],b:[['ziv','מה זה הרעש הזה? רעידת אדמה?'],['roni','לא. זה אבא נח.']]},
    {bg:'nightroom',cap:'כמה שעות אחר כך…',a:[['dad',.24,{e:'spark'}],['mom',.76]],b:[['dad','אמרתי לכן, רק חמש דקות!'],['mom','יופי. עכשיו הבדלה.']]}]})
};
const BONUS_ORDER=['shalom','clock','nap'];
export const bonus=()=>BONUS_ORDER.map(k=>BONUS[k]());
/* הסיפור מתחלף כל שבוע, רק מתוך מה שבאמת קרה */
export function story(f,wk){for(let i=0;i<ORDER.length;i++){const s=STORIES[ORDER[(wk+i)%ORDER.length]](f);if(s)return s;}return STORIES.challah(f);}
export const allStories=f=>ORDER.map(k=>STORIES[k](f)).filter(Boolean);
export const asText=s=>s.t+'. '+s.p.map(p=>p.b.map(x=>(x[0]===L?'לוני':NAMES[x[0]])+': '+x[1]).join(' ')).join(' ')+(s.fact?' מבוסס על סיפור אמיתי: '+s.fact:'');
const NAMES={dad:'אבא',mom:'אמא',ziv:'זיו',roni:'רוני',hili:'הילי',aviv:'אביב'};

/* ============ ציור ============
   גופנים: Fredoka ו-Karantina, ברישיון SIL Open Font License 1.1 */
const INK='#221B2E',F1='Playpen Comic',F2='Karantina Comic';
let loadP=null;const IM={};
export function load(base='',v='?v=3'){
  if(loadP)return loadP;
  const ff=(n,u,r)=>{const x=new FontFace(n,`url(${base}data/${u}.woff2)`,{weight:'700',unicodeRange:r});document.fonts.add(x);return x.load().catch(()=>{});};
  const he='U+0590-05FF,U+200F',nu='U+0020-003F,U+2013,U+2026';
  const im=(k,u)=>new Promise(r=>{const i=new Image();i.onload=()=>{IM[k]=i;r();};i.onerror=()=>r();i.src=base+'img/'+u+'.webp'+v;});
  loadP=Promise.all([ff(F1,'comic-he',he),ff(F1,'comic-num',nu),ff(F2,'comic-title',he),ff(F2,'comic-title-num',nu),
    ...Object.keys(NAMES).flatMap(k=>[im(k,k+'-full'),im(k+'_h',k)])]);
  loadP.then(()=>{if(Object.keys(IM).length<12)loadP=null;});
  return loadP;
}
const TAU=Math.PI*2;
/* מספר אקראי קבוע, כדי שהציור ייצא אותו דבר בכל מכשיר */
const rng=s=>()=>{s=(s*16807)%2147483647;return s/2147483647;};
function fs(x,fill,stroke,w){if(fill){x.fillStyle=fill;x.fill();}if(stroke){x.strokeStyle=stroke;x.lineWidth=w||4;x.lineJoin='round';x.lineCap='round';x.stroke();}}
function rect(x,a,b,w,h,fill,st,lw){x.beginPath();x.rect(a,b,w,h);fs(x,fill,st,lw);}
function rr(x,a,b,w,h,r,fill,st,lw){x.beginPath();x.roundRect?x.roundRect(a,b,w,h,r):x.rect(a,b,w,h);fs(x,fill,st,lw);}
function el(x,a,b,rx,ry,fill,st,lw,rot){x.beginPath();x.ellipse(a,b,rx,ry,rot||0,0,TAU);fs(x,fill,st,lw);}
function ln(x,pts,st,lw){x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));fs(x,null,st,lw);}
function puff(x,cx,cy,rx,ry,n,fill,st,lw,k){
  x.beginPath();for(let i=0;i<=n;i++){const a=i/n*TAU,m=(i-.5)/n*TAU,px=cx+Math.cos(a)*rx,py=cy+Math.sin(a)*ry;if(!i)x.moveTo(px,py);else x.quadraticCurveTo(cx+Math.cos(m)*rx*(k||1.32),cy+Math.sin(m)*ry*(k||1.32),px,py);}x.closePath();fs(x,fill,st,lw);}
function halftone(x,w,h,c,up){const s=13;x.fillStyle=c;for(let r=0,y=0;y<h+s;y+=s*.86,r++){const q=up?1-y/h:y/h,rad=Math.max(0,(q-.35)*s*.62);if(rad<.6)continue;for(let a=(r%2)*s/2;a<w+s;a+=s){x.beginPath();x.arc(a,y,rad,0,TAU);x.fill();}}}

/* ---------- לוני ---------- */
const FUR='#F1D9B4',FUR2='#E2C08F',FUR3='#FBEBD2',FL='#5B4030';
function curls(x,pts){pts.forEach(([a,b,r,q])=>{x.beginPath();x.arc(a,b,r,q,q+2.6);x.strokeStyle='#CFA974';x.lineWidth=2.6;x.lineCap='round';x.stroke();});}
function luniHead(x,ex,o={}){
  puff(x,-60,20,20,42,9,FUR2,FL,4);puff(x,60,20,20,42,9,FUR2,FL,4);curls(x,[[-62,8,8,.4],[-58,34,8,2],[62,8,8,.4],[60,34,8,2]]);
  puff(x,0,4,52,47,15,FUR,FL,4,1.2);puff(x,0,-46,38,29,10,FUR3,FL,4);curls(x,[[-16,-54,9,.6],[12,-58,10,2.4],[2,-38,9,4.2],[-24,-38,7,2.2],[25,-41,7,.2]]);
  /* עיניים */
  const eye=(s)=>{const a=s*23,b=-1;
    if(ex==='sleep'){x.beginPath();x.arc(a,b-3,10,.25,Math.PI-.25);fs(x,null,INK,4.5);return;}
    if(ex==='happy'){x.beginPath();x.arc(a,b+6,11,Math.PI+.2,TAU-.2);fs(x,null,INK,5);return;}
    if(ex==='wide'){el(x,a,b-1,17,19,'#fff',INK,3.5);el(x,a,b+1,12.5,14.5,'#3B2417');el(x,a,b+2,8,9.5,'#120A08');el(x,a-4.5,b-6,5,5.5,'#fff');el(x,a+4.5,b+6,2.6,2.6,'#fff');return;}
    el(x,a,b,12.5,13,'#fff',INK,3.5);const dx=ex==='side'?6:ex==='smug'?4:0;el(x,a+dx,b+(ex==='smug'?2.5:1),7,8.5,'#1B100C');el(x,a+dx-2.4,b-2,2.5,2.8,'#fff');
    if(ex==='smug'||ex==='side'){x.save();x.beginPath();x.ellipse(a,b,14.4,15,0,0,TAU);x.clip();rect(x,a-18,b-20,36,ex==='smug'?18:11,FUR2);x.restore();const ly=ex==='smug'?b-2:b-9;ln(x,[[a-13,ly],[a+13,ly]],INK,4);}
  };eye(-1);eye(1);
  if(ex==='wide'){ln(x,[[-34,-27],[-17,-32]],FL,4.5);ln(x,[[34,-27],[17,-32]],FL,4.5);}
  else if(ex==='smug'){ln(x,[[-34,-17],[-14,-19]],FL,4.5);x.beginPath();x.arc(24,-14,13,Math.PI+.4,TAU-.4);fs(x,null,FL,4.5);}
  /* לסת, אף ופה */
  puff(x,0,30,27,19,10,FUR3,FL,3.2,1.16);
  if(ex==='happy'){x.beginPath();x.moveTo(-15,32);x.quadraticCurveTo(0,40,15,32);x.quadraticCurveTo(13,56,0,57);x.quadraticCurveTo(-13,56,-15,32);x.closePath();fs(x,'#7A1F33',INK,3.5);x.save();x.clip();el(x,0,54,10,11,'#FF7F9C');x.restore();}
  else if(ex==='smug'){x.beginPath();x.moveTo(-9,37);x.quadraticCurveTo(6,45,18,31);fs(x,null,INK,4);}
  else if(ex==='wide'){x.beginPath();x.moveTo(-9,41);x.quadraticCurveTo(0,33,9,41);fs(x,null,INK,4);}
  else{x.beginPath();x.moveTo(-10,35);x.quadraticCurveTo(-5,42,0,35);x.quadraticCurveTo(5,42,10,35);fs(x,null,INK,3.6);}
  x.beginPath();x.moveTo(-11,17);x.quadraticCurveTo(0,11,11,17);x.quadraticCurveTo(9,27,0,28);x.quadraticCurveTo(-9,27,-11,17);x.closePath();fs(x,'#2A1A18',INK,2);el(x,-3.5,18,3.2,1.9,'#B79C98');
  el(x,-37,20,8,5,'rgba(255,120,120,.35)');el(x,37,20,8,5,'rgba(255,120,120,.35)');
  if(o.crumbs)[[-20,40,5],[-8,49,4],[12,48,5],[23,37,4],[-29,31,4],[30,52,4],[2,56,3]].forEach(([a,b,r])=>puff(x,a,b,r,r*.8,5,'#D98A2B','#8A4E12',2));
}
function collar(x,y,w,c){x.beginPath();x.moveTo(-w,y-5);x.quadraticCurveTo(0,y+17,w,y-5);x.strokeStyle=INK;x.lineWidth=17;x.lineCap='round';x.stroke();x.strokeStyle=c;x.lineWidth=10;x.stroke();el(x,0,y+17,8.5,8.5,'#FFC933',INK,3);}
/* ראשית הצירים: אמצע הכפות. גובה בישיבה: בערך 275 */
function luni(x,o){
  const c=o.c||'#E0475E',ex=o.x||'normal';
  if(o.pose==='sleep'){
    puff(x,98,-40,20,19,8,FUR3,FL,4);puff(x,18,-44,84,40,17,FUR,FL,4,1.17);curls(x,[[40,-58,11,.4],[66,-40,10,2],[20,-36,10,4],[48,-24,9,1],[8,-66,9,3]]);puff(x,-8,-12,24,12,8,FUR3,FL,4,1.2);
    x.save();x.translate(-56,-52);x.rotate(-.13);x.scale(.86,.86);luniHead(x,o.x||'sleep',o);x.restore();return;}
  if(o.pose==='run'){
    const leg=(a,b,p,q)=>{ln(x,[[a,b],[p,q]],FL,24);ln(x,[[a,b],[p,q]],FUR,16);puff(x,p,q,15,12,8,FUR3,FL,4,1.25);};
    ln(x,[[78,-108],[104,-142]],FL,16);ln(x,[[78,-108],[104,-142]],FUR,8);puff(x,110,-152,19,18,8,FUR3,FL,4);
    leg(56,-70,104,-34);leg(-46,-66,-92,-22);
    puff(x,8,-86,72,34,15,FUR,FL,4,1.17);puff(x,54,-84,34,32,11,FUR3,FL,4,1.2);puff(x,-46,-90,37,36,11,FUR3,FL,4,1.2);curls(x,[[52,-94,10,.5],[62,-74,9,2.5],[6,-88,9,1],[-34,-74,9,4]]);
    leg(66,-62,126,-14);leg(-52,-60,-116,-46);
    x.save();x.translate(-66,-118);x.rotate(-.1);collar(x,0,31,c);x.restore();
    x.save();x.translate(-78,-176);x.rotate(-.1);luniHead(x,ex,o);x.restore();return;}
  puff(x,72,-52,19,18,8,FUR3,FL,4);
  puff(x,0,-62,50,52,14,FUR,FL,4,1.18);puff(x,-42,-12,21,12,8,FUR3,FL,4,1.2);puff(x,42,-12,21,12,8,FUR3,FL,4,1.2);
  [-17,17].forEach(a=>{ln(x,[[a,-62],[a,-16]],FL,25);ln(x,[[a,-64],[a,-16]],FUR,17);puff(x,a,-11,17,12,8,FUR3,FL,4,1.2);});
  puff(x,0,-98,39,30,12,FUR3,FL,4,1.2);curls(x,[[-14,-92,9,.6],[14,-96,9,2.4],[0,-80,8,4],[-34,-52,9,1.4],[36,-54,9,.2]]);
  collar(x,-129,33,c);x.save();x.translate(0,-184);luniHead(x,ex,o);x.restore();
}

/* ---------- רקעים ---------- */
const R=(x,w,h,c1,c2)=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,c1);g.addColorStop(1,c2);x.fillStyle=g;x.fillRect(0,0,w,h);};
function burst(x,w,h,[a,b]){x.fillStyle=a;x.fillRect(0,0,w,h);x.fillStyle=b;const n=18,r=w+h,cy=h*.62;for(let i=0;i<n;i++){const t=i/n*TAU;x.beginPath();x.moveTo(w/2,cy);x.lineTo(w/2+Math.cos(t)*r,cy+Math.sin(t)*r);x.lineTo(w/2+Math.cos(t+TAU/n/2)*r,cy+Math.sin(t+TAU/n/2)*r);x.closePath();x.fill();}halftone(x,w,h,'rgba(255,255,255,.4)',1);}
function cloud(x,a,b,s){x.save();x.translate(a,b);x.scale(s,s);x.beginPath();x.arc(-34,0,20,Math.PI*.5,Math.PI*1.5);x.arc(-8,-18,26,Math.PI,TAU*.93);x.arc(28,-4,20,Math.PI*1.4,Math.PI*.5);x.closePath();fs(x,'#fff');x.restore();}
function tree(x,a,b,s,c,st){x.save();x.translate(a,b);x.scale(s,s);x.beginPath();x.moveTo(-11,0);x.quadraticCurveTo(-5,-50,-9,-90);x.lineTo(9,-90);x.quadraticCurveTo(5,-50,13,0);x.closePath();fs(x,st?'#3B3154':'#9A6237',INK,4);puff(x,0,-132,58,54,11,c,INK,4,1.28);puff(x,-16,-148,26,20,8,'rgba(255,255,255,.17)');x.restore();}
const BG={
  dots(x,w,h,p){x.fillStyle=p.c;x.fillRect(0,0,w,h);halftone(x,w,h,'rgba(255,255,255,.55)');},
  burst(x,w,h,p){burst(x,w,h,p.c);},
  living(x,w,h,p,n){
    const fl=h*.78;R(x,w,fl,n?'#39406F':'#FFE9BE',n?'#4B4F82':'#FFD993');x.fillStyle=n?'rgba(255,255,255,.035)':'rgba(255,255,255,.32)';for(let a=0;a<w;a+=56)x.fillRect(a,0,28,fl);
    /* חלון */
    const wx=w*.5-68,wy=h*.2,ww=136,wh=h*.3;rr(x,wx-9,wy-9,ww+18,wh+18,6,n?'#6C6EA2':'#fff',INK,4);R2(x,wx,wy,ww,wh,n?['#101638','#27306A']:['#7FD0F7','#D6F2FF']);
    if(n){el(x,wx+ww*.7,wy+wh*.35,15,15,'#FFF1B8');[[.2,.3],[.35,.65],[.5,.2],[.85,.75]].forEach(([a,b])=>el(x,wx+ww*a,wy+wh*b,2.4,2.4,'#fff'));}else{x.save();x.beginPath();x.rect(wx,wy,ww,wh);x.clip();cloud(x,wx+ww*.62,wy+wh*.52,.75);x.restore();}
    ln(x,[[wx+ww/2,wy],[wx+ww/2,wy+wh]],n?'#6C6EA2':'#fff',9);rect(x,wx,wy,ww,wh,null,INK,3.5);
    R2(x,0,fl,w,h-fl,n?['#4A3E63','#352C4C']:['#D79A5E','#BE7F45']);ln(x,[[0,fl],[w,fl]],INK,4);
    /* ספה */
    const sc=n?['#5A4A8E','#6B59A6']:['#3FA7A0','#54BDB5'],sx=w*.5-Math.min(230,w*.42),sw=Math.min(460,w*.84),sy=fl-92;
    rr(x,sx,sy,sw,120,26,sc[0],INK,4);rr(x,sx+34,sy+56,sw/2-36,46,14,sc[1],INK,4);rr(x,sx+sw/2+2,sy+56,sw/2-36,46,14,sc[1],INK,4);rr(x,sx-14,sy+34,48,92,20,sc[1],INK,4);rr(x,sx+sw-34,sy+34,48,92,20,sc[1],INK,4);
    if(n)halftone(x,w,h,'rgba(10,8,40,.22)');},
  nightroom(x,w,h,p){BG.living(x,w,h,p,1);},
  kitchen(x,w,h){
    const fl=h*.82;x.fillStyle='#E3F4EE';x.fillRect(0,0,w,fl);x.strokeStyle='#C4E3D8';x.lineWidth=3;for(let a=0;a<w;a+=46){x.beginPath();x.moveTo(a,0);x.lineTo(a,fl);x.stroke();}for(let b=0;b<fl;b+=46){x.beginPath();x.moveTo(0,b);x.lineTo(w,b);x.stroke();}
    R2(x,0,fl,w,h-fl,['#C9896B','#AE6E52']);
    const cw=w/3.2,ct=fl-120;for(let a=0;a<w;a+=cw){rr(x,a+3,ct,cw-6,124,4,'#F7845F',INK,4);rr(x,a+16,ct+20,cw-32,86,6,'#FF9B78',INK,3);el(x,a+cw/2,ct+32,6,6,'#FFD84D',INK,3);}
    rr(x,-10,ct-18,w+20,24,4,'#FFF4DC',INK,4);
    /* מקרר */
    const fw=128,fh=h*.62;rr(x,w*.5-fw/2,fl-fh,fw,fh+6,12,'#DDE9F2',INK,4);ln(x,[[w*.5-fw/2,fl-fh*.62],[w*.5+fw/2,fl-fh*.62]],INK,4);ln(x,[[w*.5+44,fl-fh*.55],[w*.5+44,fl-fh*.34]],INK,7);ln(x,[[w*.5+44,fl-fh*.86],[w*.5+44,fl-fh*.72]],INK,7);rect(x,w*.5-42,fl-fh*.5,34,30,'#FFE14D',INK,2.5);rect(x,w*.5-20,fl-fh*.4,30,28,'#FF9FBC',INK,2.5);
    ln(x,[[0,fl+4],[w,fl+4]],INK,4);},
  door(x,w,h){
    const fl=h*.84;R(x,w,fl,'#CDE7F3','#A9D3E8');halftone(x,w,fl,'rgba(255,255,255,.35)');R2(x,0,fl,w,h-fl,['#C78E5C','#AC7443']);ln(x,[[0,fl],[w,fl]],INK,4);rect(x,0,fl-18,w,18,'#fff',INK,3);
    const dw=Math.min(190,w*.5),dh=fl*.72;rr(x,w/2-dw/2-13,fl-dh-13,dw+26,dh+13,5,'#fff',INK,4);rr(x,w/2-dw/2,fl-dh,dw,dh,3,'#E8663F',INK,4);[[.1,.08],[.54,.08],[.1,.55],[.54,.55]].forEach(([a,b])=>rr(x,w/2-dw/2+dw*a,fl-dh+dh*b,dw*.36,dh*.37,4,'#F27E58',INK,3));el(x,w/2-dw*.41,fl-dh*.48,7,7,'#FFD84D',INK,3);
    el(x,w/2,fl+(h-fl)*.45,dw*.72,(h-fl)*.26,'#4F9E77',INK,4);},
  park(x,w,h){
    R(x,w,h,'#7CCDF6','#D9F4FF');cloud(x,w*.16,h*.4,1.1);cloud(x,w*.85,h*.34,.9);el(x,w*.5,h*.98,w*.85,h*.42,'#A7DB7C',INK,4);
    tree(x,w*.03,h*.8,1.15,'#5DB865');tree(x,w*.34,h*.72,.78,'#74C96F');tree(x,w*.97,h*.8,1.2,'#5DB865');
    x.beginPath();x.moveTo(-9,h*.86);x.quadraticCurveTo(w*.5,h*.72,w+9,h*.86);x.lineTo(w+9,h+9);x.lineTo(-9,h+9);x.closePath();fs(x,'#F0D9A8',INK,4);halftone(x,w,h,'rgba(120,80,20,.10)');},
  /* 01/01/2027: שולחן שבת, נרות, חלה וגביע */
  table(x,w,h){
    const fl=h*.7;R(x,w,fl,'#F7D8A6','#EDB877');x.fillStyle='rgba(255,255,255,.22)';for(let a=0;a<w;a+=56)x.fillRect(a,0,28,fl);
    const wx=w*.78-50,wy=h*.12,ww=100,wh=h*.26;rr(x,wx-8,wy-8,ww+16,wh+16,6,'#fff',INK,4);R2(x,wx,wy,ww,wh,['#101638','#27306A']);el(x,wx+ww*.66,wy+wh*.34,11,11,'#FFF1B8');[[.2,.3],[.4,.7],[.82,.78]].forEach(([a,b])=>el(x,wx+ww*a,wy+wh*b,2.2,2.2,'#fff'));ln(x,[[wx+ww/2,wy],[wx+ww/2,wy+wh]],'#fff',7);rect(x,wx,wy,ww,wh,null,INK,3.5);
    /* מפה */
    x.beginPath();x.moveTo(-10,fl);x.lineTo(w+10,fl);x.lineTo(w+10,h+10);x.lineTo(-10,h+10);x.closePath();fs(x,'#FFFFFF',INK,4);ln(x,[[0,fl+16],[w,fl+16]],'#C9D8F2',5);
    const gl=x.createRadialGradient(w*.5,fl-70,4,w*.5,fl-70,150);gl.addColorStop(0,'rgba(255,236,150,.55)');gl.addColorStop(1,'rgba(255,236,150,0)');x.fillStyle=gl;x.fillRect(0,0,w,fl);
    /* נרות */
    [w*.44,w*.56].forEach(c=>{el(x,c,fl+2,22,7,'#D8DEE8',INK,3);rr(x,c-5,fl-36,10,36,3,'#D8DEE8',INK,3);rr(x,c-8,fl-96,16,62,3,'#FFFFFF',INK,3);
      x.beginPath();x.moveTo(c,fl-134);x.bezierCurveTo(c+15,fl-110,c+11,fl-98,c,fl-98);x.bezierCurveTo(c-11,fl-98,c-15,fl-110,c,fl-134);x.closePath();fs(x,'#FFC83D',INK,3);el(x,c,fl-106,4,7,'#FFF6C2');});
    /* חלה */
    const hx=w*.2;el(x,hx,fl+3,62,9,'#B97A45',INK,3);[[-36,0],[-12,-6],[12,-6],[36,0]].forEach(([a,b])=>el(x,hx+a,fl-14+b,20,16,'#D99A4E',INK,3));[[-24,-14],[0,-18],[24,-14]].forEach(([a,b])=>el(x,hx+a,fl-14+b,6,4,'#F2C27E'));
    /* גביע */
    const gx=w*.8;x.beginPath();x.moveTo(gx-20,fl-64);x.lineTo(gx+20,fl-64);x.quadraticCurveTo(gx+19,fl-30,gx,fl-28);x.quadraticCurveTo(gx-19,fl-30,gx-20,fl-64);x.closePath();fs(x,'#D8DEE8',INK,3);
    x.beginPath();x.moveTo(gx-17,fl-58);x.lineTo(gx+17,fl-58);x.quadraticCurveTo(gx+15,fl-34,gx,fl-33);x.quadraticCurveTo(gx-15,fl-34,gx-17,fl-58);x.closePath();fs(x,'#B3243C');rect(x,gx-4,fl-28,8,20,'#D8DEE8',INK,3);el(x,gx,fl-4,17,5,'#D8DEE8',INK,3);
    halftone(x,w,fl,'rgba(255,255,255,.18)',1);},
  street(x,w,h){
    R(x,w,h,'#151B45','#3D3F86');const r=rng(7);for(let i=0;i<26;i++)el(x,r()*w,r()*h*.45,1.2+r()*1.8,1.2+r()*1.8,'#fff');el(x,w*.88,h*.36,30,30,'#FFF1B8');el(x,w*.88-12,h*.36-6,25,25,'#2A2F69');
    let a=-20;while(a<w){const bw=78+r()*46,bh=h*(.32+r()*.2);rect(x,a,h*.86-bh,bw,bh,'#262958',INK,4);for(let q=a+13;q<a+bw-18;q+=25)for(let b=h*.86-bh+15;b<h*.8;b+=30)rect(x,q,b,12,16,r()>.6?'#FFD96B':'#3B3F78');a+=bw+4;}
    R2(x,0,h*.84,w,h*.16,['#5B5D93','#45477A']);ln(x,[[0,h*.84],[w,h*.84]],INK,4);tree(x,w*.52,h*.87,1,'#3E7A6C',1);halftone(x,w,h,'rgba(8,8,40,.25)');}
};
function R2(x,a,b,w,h,c){const g=x.createLinearGradient(0,b,0,b+h);g.addColorStop(0,c[0]);g.addColorStop(1,c[1]);x.fillStyle=g;x.fillRect(a,b,w,h);}

/* ---------- סימני הבעה ---------- */
function emote(x,e,cx,ty,s){
  x.save();x.translate(cx,ty);x.scale(s,s);
  if(e==='sweat')[[64,30,1],[82,66,.75]].forEach(([a,b,k])=>{x.beginPath();x.moveTo(a,b-22*k);x.bezierCurveTo(a+18*k,b+2*k,a+13*k,b+18*k,a,b+18*k);x.bezierCurveTo(a-13*k,b+18*k,a-18*k,b+2*k,a,b-22*k);x.closePath();fs(x,'#6CC8FF',INK,4);el(x,a-4*k,b+6*k,3,5,'#fff');});
  if(e==='!'||e==='?'){x.rotate(.16);x.font=`700 84px "${F1}"`;x.textAlign='center';x.textBaseline='alphabetic';x.lineJoin='round';x.strokeStyle=INK;x.lineWidth=17;x.strokeText(e==='!'?'!!':'?',86,56);x.fillStyle=e==='!'?'#FF4B3E':'#FFD21F';x.fillText(e==='!'?'!!':'?',86,56);}
  if(e==='hearts')[[-84,24,.8],[80,8,1.1],[98,72,.7]].forEach(([a,b,k])=>{x.beginPath();x.moveTo(a,b+20*k);x.bezierCurveTo(a-38*k,b-8*k,a-16*k,b-32*k,a,b-12*k);x.bezierCurveTo(a+16*k,b-32*k,a+38*k,b-8*k,a,b+20*k);x.closePath();fs(x,'#FF4B73',INK,4);});
  if(e==='spark')[[-82,18,1],[82,2,1.2],[98,58,.7]].forEach(([a,b,k])=>{x.beginPath();for(let i=0;i<8;i++){const t=i/8*TAU,r=(i%2?7:26)*k;x.lineTo(a+Math.cos(t)*r,b+Math.sin(t)*r);}x.closePath();fs(x,'#FFF27A',INK,3.5);});
  x.restore();
}

/* ---------- בועות ---------- */
function wrap(x,t,mw){const out=[];let l='';for(const w of t.split(' ')){const n=l?l+' '+w:w;if(l&&x.measureText(n).width>mw){out.push(l);l=w;}else l=n;}out.push(l);return out;}
/* אותו מספר שורות ברוחב הקטן ביותר, כדי שהשורות ייצאו מאוזנות */
function balance(x,t,mw){let L0=wrap(x,t,mw),n=L0.length,lo=mw*.35;for(let w=mw;w>lo;w-=6){const q=wrap(x,t,w);if(q.length>n||q.some(s=>x.measureText(s).width>w))break;L0=q;}return L0;}
function bubPath(x,b){
  const {cx,cy,w,h}=b,n=60;x.beginPath();
  if(b.k==='s'){const m=Math.max(14,Math.round((w+h)/42))*2,r=rng(Math.round(w*7+h));for(let i=0;i<m;i++){const t=i/m*TAU,c=Math.cos(t),s=Math.sin(t),q=Math.pow(Math.pow(Math.abs(c),3)+Math.pow(Math.abs(s),3),-1/3),o=i%2?0:13+r()*9;x.lineTo(cx+c*q*(w/2)+c*o,cy+s*q*(h/2)+s*o);}x.closePath();return;}
  if(b.k==='t'){const P=[],m=Math.max(9,Math.round((w+h)/52));for(let i=0;i<=m;i++){const t=i/m*TAU;P.push([Math.cos(t),Math.sin(t),(i-.5)/m*TAU]);}
    const pt=(c,s,g)=>{const q=Math.pow(Math.pow(Math.abs(c),3)+Math.pow(Math.abs(s),3),-1/3);return [cx+c*q*(w/2+g),cy+s*q*(h/2+g)];};P.forEach(([c,s,m2],i)=>{const e=pt(c,s,0);if(!i)x.moveTo(...e);else{const k=pt(Math.cos(m2),Math.sin(m2),25);x.quadraticCurveTo(k[0],k[1],e[0],e[1]);}});x.closePath();return;}
  for(let i=0;i<n;i++){const t=i/n*TAU,c=Math.cos(t),s=Math.sin(t),q=Math.pow(Math.pow(Math.abs(c),3.2)+Math.pow(Math.abs(s),3.2),-1/3.2);x.lineTo(cx+c*q*w/2,cy+s*q*h/2);}x.closePath();
}
function tail(b){
  /* זנב מעוקל אל הפה */
  const [mx,my]=b.to,bx=Math.max(b.cx-b.w*.28,Math.min(b.cx+b.w*.28,mx)),by=b.cy+b.h*.40,d=Math.hypot(mx-bx,my-by)||1,k=Math.min(1,Math.max(26,Math.min(d,110))/d);
  const tx=bx+(mx-bx)*k,ty=by+(my-by)*k;return {bx,by,tx,ty,q:(tx-bx)*.2};
}
function bubble(x,b,F){
  x.save();const t=tail(b);
  const T=()=>{x.beginPath();x.moveTo(t.bx-15,t.by);x.quadraticCurveTo(t.bx-6+t.q,(t.by+t.ty)/2,t.tx,t.ty);x.quadraticCurveTo(t.bx+16+t.q,(t.by+t.ty)/2,t.bx+17,t.by);x.closePath();};
  if(b.k==='t'){bubPath(x,b);fs(x,'#fff',INK,5);const y0=b.cy+b.h/2+16,dx=t.tx-t.bx;[[.25,10],[.75,6.5]].forEach(([q,r])=>el(x,t.bx+dx*q,y0+q*28,r*1.2,r,'#fff',INK,4));}
  else{T();fs(x,null,INK,10);bubPath(x,b);fs(x,'#fff',INK,b.k==='s'?6:5);T();fs(x,'#fff');}
  x.fillStyle=INK;x.font=b.f;x.textAlign='center';x.textBaseline='middle';b.L.forEach((s,i)=>x.fillText(s,b.cx,b.cy+(i-(b.L.length-1)/2)*F*1.2+F*.04));x.restore();
}

/* ---------- משבצת ---------- */
function panel(x,p,X,Y,W,H,F0,o){
  x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();x.translate(X,Y);BG[p.bg](x,W,H,p);
  const Ax=a=>W*(1-a[1]);
  /* כיתוב */
  let top=16;x.direction='rtl';
  if(p.cap){const f=F0*.86;x.font=`700 ${f}px "${F1}", Heebo, sans-serif`;const w=x.measureText(p.cap).width+34;p._cap=[W-w-0,0,w,f*1.75,f];top=f*1.75+12;}
  /* בועות: גודל ומיקום. הדוברת הראשונה למעלה */
  let F=F0,B,bot;
  for(let g=0;g<14;g++){
    B=[];const n=p.b.length;let ok=true;
    p.b.forEach(([who,t,k],i)=>{
      const a=p.a.find(q=>q[0]===who),wide=W/H>1.25,f=k==='s'?F*1.08:F;const font=`700 ${f}px "${F1}", Heebo, sans-serif`;x.font=font;
      const L1=balance(x,t,W*(n>2?.25:n===2?(wide?.36:.66):(wide?.5:.74))),tw=Math.max(...L1.map(s=>x.measureText(s).width)),w=tw+F*(k==='t'?1.5:1.55),h=L1.length*f*1.2+F*(k==='t'?.8:k==='s'?1.15:.85);
      const m=k==='s'?26:k==='t'?20:12;let cx=Ax(a);if(n===1&&!wide)cx=cx*.35+W/2*.65;cx=Math.max(w/2+m,Math.min(W-w/2-m,cx));
      let y=top+(k==='s'?14:k==='t'?8:0);
      B.forEach(q=>{if(Math.abs(q.cx-cx)<(q.w+w)/2+14)y=Math.max(y,q.cy+q.h/2+(k||q.k?22:9));});
      B.push({who,k,f:font,L:L1,cx,cy:y+h/2,w,h,a});});
    bot=Math.max(0,...B.map(b=>b.cy+b.h/2+(b.k==='t'?40:36)));if(bot<=H*.53)break;F*=.965;ok=false;
  }
  const hy=Math.max(bot,H*.3);
  if(p.speed){x.save();const r=rng(11);for(let i=0;i<34;i++){const y=r()*H,l=W*(.1+r()*.3),a=r()*W;x.globalAlpha=.75;ln(x,[[a,y],[a+l,y]],'#fff',2+r()*5);}x.restore();}
  /* דמויות: הראש מתחיל מתחת לבועות, והגוף נחתך במסגרת */
  const av=H-hy,mouth={};let hand=null;
  p.a.forEach(a=>{
    const [id,,q={}]=a,cx=Ax(a);
    if(id===L){
      x.save();
      if(q.z==='close'){const s=av/212;x.translate(cx,hy+92*s);x.save();x.scale(s,s);puff(x,0,120,86,56,15,FUR3,FL,4,1.18);rr(x,-30,30,60,44,8,FUR2);curls(x,[[-34,104,10,.6],[30,108,10,2.4]]);collar(x,66,38,o.collar);luniHead(x,q.x,q);x.restore();x.restore();mouth[id]=[cx,hy+10];return;}
      const base=q.pose==='sleep'?150:q.pose==='run'?262:272,s=Math.min((av-14)/base,H/330,W/(q.pose==='sleep'?300:290))*(q.s||1),y=H-14;
      if(q.leash)q._l=[cx+20*s,y-122*s];
      x.translate(cx,y);x.scale(q.f?-s:s,s);el(x,8,2,q.pose?112:66,10,'rgba(30,15,40,.25)');luni(x,Object.assign({c:o.collar},q));x.restore();
      mouth[id]=q.pose==='sleep'?[cx-50*s,y-138*s]:q.pose==='run'?[cx-78*s,y-250*s]:[cx,y-262*s];return;}
    if(q.z==='close'){const im=IM[id+'_h'];const s=av*1.03;if(im)x.drawImage(im,cx-s/2,H-s+2,s,s);mouth[id]=[cx+s*.06,hy+14];if(q.e)emote(x,q.e,cx,H-s*.9,s/210);return;}
    const im=IM[id];const ih=av/(W/H>1.25?.45:.5),iw=ih*(im?im.width/im.height:.3),hx=(HX[id]||.5);
    x.save();x.translate(cx,H);x.rotate(q.r||0);if(im)x.drawImage(im,-iw*hx,-av,iw,ih);
    const ac=o.acc&&o.acc(id);if(ac){const u=ih/240;x.font=ac.z*u+'px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(ac.t,iw*(.5-hx)+(ac.x-100)*u,-av+ac.y*u);}
    if(q.e)emote(x,q.e,0,-av,ih/720);x.restore();
    mouth[id]=[cx+(q.r||0)*av,hy+10];if(!hand)hand=[cx-iw*.35,H-av*.18];
  });
  /* רצועה */
  p.a.forEach(a=>{const q=a[2]||{};if(q._l&&hand){x.beginPath();x.moveTo(hand[0],hand[1]);x.quadraticCurveTo((hand[0]+q._l[0])/2,Math.max(hand[1],q._l[1])+26,q._l[0],q._l[1]);x.strokeStyle=INK;x.lineWidth=11;x.lineCap='round';x.stroke();x.strokeStyle=o.collar;x.lineWidth=5;x.stroke();}});
  if(p.sfx){const [t,a,b,r,c]=p.sfx;x.save();x.translate(W*(1-a),H*b);x.rotate(r);x.font=`700 ${F0*2.2}px "${F2}", Heebo, sans-serif`;x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';x.strokeStyle=INK;x.lineWidth=F0*.44;x.strokeText(t,0,0);x.lineWidth=F0*.22;x.strokeStyle=c==='#FFFFFF'?'#7A6BE0':'#fff';x.strokeText(t,0,0);x.fillStyle=c;x.fillText(t,0,0);x.restore();}
  B.forEach(b=>{b.to=mouth[b.who]||[b.cx,b.cy+b.h];bubble(x,b,parseFloat(b.f.split(' ')[1]));});
  if(p._cap){const [a,b,w,h,f]=p._cap;rect(x,a,b-6,w+6,h+6,'#FFE14D',INK,5);x.font=`700 ${f}px "${F1}", Heebo, sans-serif`;x.fillStyle=INK;x.textAlign='center';x.textBaseline='middle';x.fillText(p.cap,a+w/2,h/2+2);}
  x.restore();x.lineJoin='miter';x.strokeStyle=INK;x.lineWidth=7;x.strokeRect(X,Y,W,H);
}
/* איפה הראש בתמונה המלאה (חלק מהרוחב) */
const HX={aviv:.42,dad:.55,hili:.47,mom:.45,roni:.48,ziv:.47};

/* ---------- עמוד ---------- */
const LAY={
  page:{w:900,h:2178,f:34,p:(()=>{const m=26,g=20,W=848,s=(W-g)/2,A=440,Q=478,y0=168;const y=[y0,y0+A+g,y0+A+g+Q+g,y0+2*A+Q+3*g];const D=[[m,y[0],W,A],[m+s+g,y[1],s,Q],[m,y[1],s,Q],[m,y[2],W,A],[m+s+g,y[3],s,Q],[m,y[3],s,Q]];return D;})()},
  tv:{w:1920,h:1060,f:31,p:(()=>{const m=22,g=18,W=1876,a=796,s=(W-a-2*g)/2,y=122,H=(1060-y-76-g)/2,b=y+H+g,r=m+W;return [[r-a,y,a,H],[r-a-g-s,y,s,H],[m,y,s,H],[r-a,b,a,H],[r-a-g-s,b,s,H],[m,b,s,H]];})()}
};
export function draw(cv,s,o={}){
  const l=LAY[o.layout||'page'],k=o.scale||1.5;cv.width=Math.round(l.w*k);cv.height=Math.round(l.h*k);
  const x=cv.getContext('2d');x.setTransform(k,0,0,k,0,0);x.direction='rtl';o=Object.assign({collar:'#E0475E'},o);if(!o.collar)o.collar='#E0475E';
  x.fillStyle='#FFFDF6';x.fillRect(0,0,l.w,l.h);
  /* כותרת */
  const top=l.p[0][1]-20,tv=o.layout==='tv',m=l.p[2][0];
  x.save();rect(x,m,20,l.w-2*m,top-20,'#7C4DFF',INK,7);x.beginPath();x.rect(m,20,l.w-2*m,top-20);x.clip();x.translate(m,20);burst(x,l.w-2*m,top-20,['#8B5CF6','#7C3AED']);x.restore();
  const ts=(top-20)*.98;x.save();x.translate(l.w/2,20+(top-20)*.53);x.rotate(-.012);x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';let fz=ts*.86;x.font=`700 ${fz}px "${F2}", Heebo, sans-serif`;while(x.measureText(s.t).width>l.w*.56)x.font=`700 ${fz*=.95}px "${F2}", Heebo, sans-serif`;
  x.strokeStyle=INK;x.lineWidth=ts*.17;x.strokeText(s.t,3,4);x.fillStyle='#FFE14D';x.fillText(s.t,0,0);x.restore();
  x.save();x.font=`700 ${ts*.23}px "${F1}", Heebo, sans-serif`;x.fillStyle='#fff';x.textBaseline='middle';x.textAlign='right';x.fillText('הקומיקס',l.w-m-22,20+(top-20)*.36);x.fillText('של השבוע',l.w-m-22,20+(top-20)*.66);x.textAlign='left';x.direction='rtl';if(o.date)x.fillText('\u2066'+o.date+'\u2069',m+22,20+(top-20)*.5);x.restore();
  s.p.forEach((p,i)=>panel(x,Object.assign({},p,{a:p.a.map(a=>[a[0],a[1],Object.assign({},a[2])])}),...l.p[i],l.f,o));
  /* שורת סיום */
  const by=l.p[5][1]+l.p[5][3],bh=l.h-by;x.textAlign='center';x.textBaseline='middle';x.fillStyle=INK;let t=s.fact?'מבוסס על סיפור אמיתי: '+s.fact:'שבת שלום מכולנו, וגם מלוני',z=tv?30:29;x.font=`700 ${z}px "${F1}", Heebo, sans-serif`;
  const L1=tv?[t]:balance(x,t,l.w-90);L1.forEach((q,i)=>x.fillText(q,l.w/2,by+bh/2+(i-(L1.length-1)/2)*z*1.3));
  return cv;
}
