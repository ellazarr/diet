import {getStore} from "@netlify/blobs";
import crypto from "node:crypto";
import {sendMail,reminderHtml} from "../../lib/mail.mjs";
import {hebLabel} from "../../lib/heb.mjs";
import {pushEach,vapidPublic,cleanPrefs,ALLOWED_HOST,DEFAULT_PREFS,notifyChatMsg} from "../../lib/push.mjs";
import {deliverDue} from "../../lib/sched.mjs";
export const deps={store:()=>getStore({name:"diet",consistency:"strong"})};
export const config={path:"/api/*"};
const R2=x=>Math.round(x*100)/100,rnd=()=>crypto.randomBytes(5).toString("hex");
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"content-type":"application/json","cache-control":"no-store"}});
const H=(p,s)=>crypto.scryptSync(p,s,32).toString("hex");
const eq=(a,b)=>a.length===b.length&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const PHOTO=/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{1,40000}$/,COL=["#e07a5f","#3d85c6","#2f9e6e","#a26bd4","#e0a030","#d6559a","#3aa7b5","#7a8f3a"];
const PEOPLE=[["ima","אמא","#e07a5f",17],["elazar","אלעזר","#3d85c6",26.54],["yosi","יוסי","#2f9e6e",16],["rachel","רחלי","#a26bd4",15.4]];
const HIST=[["2026-08-21","ח׳ אלול",[null,2.94,3.15,null]],["2026-08-28","ט״ו אלול",[1.11,.34,0,null]],["2026-09-04","כ״ב אלול",[.44,1.42,2.92,1.52],2,"החלטה יחידה בשביל לחסוך מלחמה"],["2026-09-11","כ״ט אלול",[2.33,.88,.58,1],0,"גם בשבת להיות עם 'יד על הדופק'..."],["2026-09-18","ז׳ תשרי",[0,.1,.7,0],2,"תשובה ותפילה וצדקה מעבירין את רוע הגזירה!!!"],["2026-09-25","י״ד תשרי",[null,.1,-.35,null],1,"הכנה טובה לפני, כדי לשחרר יותר בחגים"],["2026-10-02","כ״א תשרי",[null,-1.86,null,null]],["2026-10-16","ה׳ חשוון",[-1.33,.44,-1.29,null]]];
const RX=["👏", "👍", "❤️", "😂", "🔥", "💪", "🎉", "😮", "😢", "🙏", "💯", "🤩", "😍", "👌", "🏆", "🌟"];
const FT={"image/jpeg":1,"image/png":1,"image/webp":1,"image/gif":1,"audio/webm":2,"audio/ogg":2,"audio/mp4":2,"audio/mpeg":2,"audio/aac":2,"audio/x-m4a":2,"audio/wav":2,"application/pdf":0,"text/plain":0,"application/zip":0,"application/msword":0,"application/vnd.openxmlformats-officedocument.wordprocessingml.document":0,"application/vnd.ms-excel":0,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":0};
const POINTS_FROM="2026-10-23";
const ADMINS=String((typeof process!=="undefined"&&process.env&&process.env.ADMIN_IDS)||"elazar").split(",").map(x=>x.trim()).filter(Boolean);
const HEB_M=["תשרי","חשוון","כסלו","טבת","שבט","אדר","אדר א׳","אדר ב׳","ניסן","אייר","סיוון","תמוז","אב","אלול"];
const cleanDate=d=>{if(!d)return null;
 if(d.k==="h"){const dd=Math.round(Number(d.d)),m=String(d.m||""),y=d.y===""||d.y==null?null:Math.round(Number(d.y));
  if(!(dd>=1&&dd<=30)||!HEB_M.includes(m))return null;return{k:"h",d:dd,m,y:y&&y>=3000&&y<=6000?y:null}}
 if(d.k==="g"){const s=String(d.date||"");if(!/^\d{4}-\d\d-\d\d$/.test(s)||isNaN(new Date(s+"T12:00:00Z").getTime()))return null;return{k:"g",date:s}}
 return null};
const PATCH=[["2026-10-16","ima",-1.33],["2026-10-16","yosi",-1.29]];
const SEED=()=>{const p={members:{},weeks:{},entries:{}};PEOPLE.forEach(([id,name,c,g])=>p.members[id]={name,c,goalPct:g,claimed:false});
 HIST.forEach(([wk,label,v,q,t])=>{p.weeks[wk]={label};if(t)p.weeks[wk].quote={by:PEOPLE[q][0],text:t};v.forEach((x,i)=>{if(x!==null)p.entries[wk+"__"+PEOPLE[i][0]]=x})});return p};
const tot=(pub,id)=>Object.entries(pub.entries).reduce((s,[k,v])=>k.endsWith("__"+id)?s+(v||0):s,0);
const cw=p=>{const k=Object.keys(p.hist).filter(k=>p.hist[k]!==null).sort();return k.length?p.hist[k[k.length-1]]:R2(p.start-p.base)};
const migrate=p=>{if(p.v>=2)return false;let w=R2(p.start-p.base);Object.keys(p.hist).sort().forEach(k=>{if(p.hist[k]!==null){w=R2(w-p.hist[k]);p.hist[k]=w}});p.v=2;return true};
const recompute=(pub,id,p)=>{const aw=p.anchor?p.anchor.wk:"";let prev=p.anchor?p.anchor.w:R2(p.start-p.base);const out={};
 Object.keys(p.hist).sort().forEach(k=>{const w=p.hist[k];
  if(k<=aw){if(k===aw&&w!==null){prev=w;p.anchor.w=w}return}
  if(w===null){pub.entries[k+"__"+id]=null;return}
  pub.entries[k+"__"+id]=R2((prev-w)/prev*100);out[k]={prev,w};prev=w});return out};
const legacyW=(pub,id,p)=>{
 if(!p.anchor)return{w:{},start:null};
 const ks=Object.keys(pub.entries).filter(k=>k.endsWith("__"+id)).map(k=>k.split("__")[0]).filter(wk=>wk<=p.anchor.wk&&pub.entries[wk+"__"+id]!==null).sort();
 const out={};let w=p.anchor.w;
 for(let i=ks.length-1;i>=0;i--){const wk=ks[i],pc=pub.entries[wk+"__"+id];
  if(wk in p.hist&&p.hist[wk]!==null)w=p.hist[wk];
  out[wk]=R2(w);const d=1-pc/100;if(d>0.05)w=w/d}
 return{w:out,start:ks.length?R2(w):null}};
const mig3=(pub,id,p)=>{if(p.v>=3)return false;p.v=3;
 const seed=SEED(),ks=Object.keys(seed.entries).filter(k=>k.endsWith("__"+id));
 if(!ks.length||!pub.members[id]||!pub.members[id].claimed)return true;
 const last=ks.map(k=>k.split("__")[0]).sort().pop(),hw=p.hist[last];
 p.anchor={wk:last,w:hw!=null?hw:R2(p.start-p.base)};
 ks.forEach(k=>{const wk=k.split("__")[0];if(wk<=last&&wk in p.hist)pub.entries[k]=seed.entries[k]});
 recompute(pub,id,p);return true};
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem"}).format(new Date());
const closed=wk=>{const t=new Date(wk+"T00:00:00Z");t.setUTCDate(t.getUTCDate()+2);return today()>=t.toISOString().slice(0,10)};
const isPaused=m=>!!(m&&m.pause&&today()<=m.pause);
const info=(pub,wk)=>{const cl=Object.keys(pub.members).filter(i=>pub.members[i].claimed&&!isPaused(pub.members[i])),v={};
 Object.keys(pub.entries).forEach(k=>{if(k.startsWith(wk+"__"))v[k.slice(wk.length+2)]=pub.entries[k]});
 const a=Object.entries(v).filter(e=>e[1]!==null);let win=[],low=[];
 if(a.length>=1){const mx=Math.max(...a.map(e=>e[1])),mn=Math.min(...a.map(e=>e[1]));win=a.filter(e=>e[1]===mx).map(e=>e[0]);low=a.length<2||mx===mn?[]:a.filter(e=>e[1]===mn).map(e=>e[0])}
 return{done:closed(wk)||(cl.length>0&&cl.every(i=>i in v)),win,low}};
export default async req=>{
 const st=deps.store(),act=new URL(req.url).pathname.replace(/^\/api\//,"");
 if(req.method==="GET"&&act.startsWith("file/")){
  const fid=act.slice(5);if(!/^[a-f0-9]{32}$/.test(fid))return J({err:"לא נמצא"},404);
  const r=await st.getWithMetadata("file:"+fid,{type:"arrayBuffer"});if(!r)return J({err:"לא נמצא"},404);
  const md=r.metadata||{},img=!!md.img;
  return new Response(r.data,{headers:{"content-type":md.type||"application/octet-stream","content-disposition":img?"inline":"attachment; filename*=UTF-8''"+encodeURIComponent(md.name||"file"),"x-content-type-options":"nosniff","cache-control":"private, max-age=86400"}})}
 if(req.method==="GET"&&act==="pushkey")return J({key:await vapidPublic(st)});
 const pub=(await st.get("public",{type:"json"}))||SEED();
 if(req.method==="GET"&&act==="family")return J({family:pub.family||[]});
 const priv=(await st.get("priv",{type:"json"}))||{};let dirty=false;
 Object.entries(priv).forEach(([id,p])=>{if(migrate(p))dirty=true;if(mig3(pub,id,p))dirty=true});
 PATCH.forEach(([wk,id,v])=>{const k=wk+"__"+id;if(pub.members[id]&&!pub.members[id].claimed&&!(k in pub.entries)){pub.entries[k]=v;dirty=true}});
 const save=()=>Promise.all([st.setJSON("public",pub),st.setJSON("priv",priv)]);
 const hasEnt=wk=>Object.keys(pub.entries).some(k=>k.startsWith(wk+"__"));
 const betAgg=()=>{const cnt={},ok={};
  Object.entries(pub.preds||{}).forEach(([wk,g])=>{cnt[wk]={};Object.values(g).forEach(x=>{cnt[wk][x]=(cnt[wk][x]||0)+1});
   const w=info(pub,wk),np=Object.keys(pub.entries).filter(k=>k.startsWith(wk+"__")&&pub.entries[k]!==null).length;
   if(wk>=POINTS_FROM&&today()>=wk&&w.done&&w.win.length&&np>=2)Object.values({...g}).length&&Object.entries(g).forEach(([u,x])=>{if(w.win.includes(x))ok[u]=(ok[u]||0)+1})});
  return{cnt,ok}};
 if(act==="state"){if(dirty)await save();const{preds,poll,...rest}=pub,agg=betAgg(),td=today(),rev={};
  Object.entries(preds||{}).forEach(([wk,g])=>{const w=info(pub,wk);if(td>=wk)rev[wk]=g});
  return J({...rest,betcnt:agg.cnt,betok:agg.ok,betrev:rev})}
 if(req.method!=="POST")return J({err:"bad"},405);
 const b=await req.json().catch(()=>({}));
 let sec=await st.get("secret");if(!sec){sec=rnd()+rnd();await st.set("secret",sec)}
 const sig=s=>crypto.createHmac("sha256",sec).update(s).digest("hex");
 const tok=id=>{const e=Date.now()+30*864e5;return id+"."+e+"."+sig(id+"."+e)};
 const who=t=>{const[i,e,s]=String(t||"").split(".");return s&&+e>Date.now()&&eq(sig(i+"."+e),s)&&priv[i]?i:null};
 const bad=(m,s=400)=>J({err:m},s),pw=String(b.password||"");
 if(act==="register"){
  const{claim,start,goal}=b;let name=String(b.name||"").trim().slice(0,20);
  if(!name||!(start>0)||!(goal>0)||goal>=start||pw.length<4)return bad("נתונים לא תקינים");
  if(claim&&(!pub.members[claim]||pub.members[claim].claimed))return bad("המשתמש כבר נתפס");
  const id=claim||"m"+rnd(),old=pub.members[id],salt=rnd();
  let base=claim?R2(start*tot(pub,id)/100):0;
  if(claim&&Number(b.current)>20&&Number(b.current)<400)base=R2(start-Number(b.current));
  priv[id]={salt,hash:H(pw,salt),start,goal,base,hist:{},v:3};
  const lw=claim?Object.keys(pub.entries).filter(k=>k.endsWith("__"+id)&&pub.entries[k]!==null).map(k=>k.split("__")[0]).sort().pop():null;
  if(lw)priv[id].anchor={wk:lw,w:R2(start-base)};
  pub.members[id]={c:old?old.c:COL[Object.keys(pub.members).length%COL.length],name:old?old.name:name,av:String(b.av||"").slice(0,4),photo:PHOTO.test(b.photo||"")?b.photo:null,goalPct:R2((start-goal)/start*100),claimed:true};
  await save();return J({id,token:tok(id)})}
 if(act==="login"||act==="reset"){
  const p=priv[b.id];if(!p)return bad("לא נמצא",404);
  if((p.lock||0)>Date.now())return bad("יותר מדי נסיונות, נסו בעוד כמה דקות",429);
  const ok=act==="login"?eq(H(pw,p.salt),p.hash):+b.start===p.start&&String(b.newPassword||"").length>=4;
  if(!ok){p.f=(p.f||0)+1;if(p.f>=6){p.lock=Date.now()+3e5;p.f=0}await save();return bad(act==="login"?"סיסמה שגויה":"הפרטים לא תואמים",401)}
  if(act==="reset"){p.salt=rnd();p.hash=H(String(b.newPassword),p.salt)}
  p.f=0;await save();return J({token:tok(b.id)})}
 const id=who(b.token);if(!id)return bad("יש להיכנס מחדש",401);const p=priv[id];
 const metaGet=async()=>(await st.get("chatmeta",{type:"json"}))||{typing:{},seen:{}};
 const notifyChat=msg=>notifyChatMsg(st,pub,msg);
 const mkQ=(m,qid)=>{const o=qid?m.find(x=>x.id===qid):null;return o&&!o.del?{id:o.id,by:o.by,text:(o.text||"").slice(0,120),f:o.f?o.f.name:undefined}:undefined};
 if(act==="chat"){try{await deliverDue(st)}catch(e){}const meta=await metaGet(),now=Date.now();
  return J({msgs:((await st.get("chat",{type:"json"}))||[]).filter((x,i,arr)=>arr.findIndex(y=>y.id===x.id)===i).slice(b.all?-300:-150),typing:Object.entries(meta.typing||{}).filter(([k,v])=>k!==id&&now-v<6000).map(e=>e[0]),seen:meta.seen||{}})}
 if(act==="typing"){const meta=await metaGet();meta.typing=meta.typing||{};meta.typing[id]=Date.now();await st.setJSON("chatmeta",meta);return J({ok:1})}
 if(act==="seen"){const meta=await metaGet();meta.seen=meta.seen||{};meta.seen[id]=Math.max(meta.seen[id]||0,Math.min(Number(b.ts)||0,Date.now()));await st.setJSON("chatmeta",meta);return J({ok:1})}
 if(act==="edit"||act==="delmsg"||act==="pin"){
  const m=(await st.get("chat",{type:"json"}))||[],msg=m.find(x=>x.id===b.mid);
  if(!msg||msg.del)return bad("הודעה לא נמצאה",404);
  if(act==="pin"){if(msg.pin)delete msg.pin;else msg.pin={by:id,ts:Date.now()}}
  else{
   if(msg.by!==id)return bad("אפשר לשנות רק הודעות שלך",403);
   if(act==="edit"){const t=String(b.text||"").trim().slice(0,300);if(!t&&!msg.f)return bad("הודעה ריקה");msg.text=t;msg.ed=Date.now()}
   else{
    if(msg.f){try{await st.delete("file:"+msg.f.id)}catch(e){}}
    m.forEach(x=>{if(x.q&&x.q.id===msg.id)x.q={id:msg.id,by:msg.by,text:"",gone:true}});
    delete msg.text;delete msg.f;delete msg.r;delete msg.q;delete msg.pin;msg.del=true}}
  await st.setJSON("chat",m);return J({ok:1})}
 if(act==="react"){
  const e=String(b.emoji);if(!RX.includes(e))return bad("אימוג'י לא נתמך");
  const m=(await st.get("chat",{type:"json"}))||[],msg=m.find(x=>x.id===b.mid);if(!msg||msg.del)return bad("הודעה לא נמצאה",404);
  msg.r=msg.r||{};const arr=msg.r[e]||[],k=arr.indexOf(id);if(k>=0)arr.splice(k,1);else arr.push(id);
  if(arr.length)msg.r[e]=arr;else delete msg.r[e];
  await st.setJSON("chat",m);return J({ok:1})}
 if(act==="upload"){
  const type=String(b.type||""),name=String(b.name||"file").slice(0,80);
  if(!(type in FT))return bad("סוג קובץ לא נתמך");
  const buf=Buffer.from(String(b.data||""),"base64");
  if(!buf.length||buf.length>4*1024*1024)return bad("הקובץ גדול מדי (עד 4MB)");
  const fid=crypto.randomBytes(16).toString("hex");
  await st.set("file:"+fid,buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),{metadata:{type,name,img:FT[type]>0}});
  const m=(await st.get("chat",{type:"json"}))||[];
  const nm1={id:rnd(),by:id,ts:Date.now(),q:mkQ(m,b.q),text:String(b.text||"").trim().slice(0,300),f:{id:fid,name,type,size:buf.length,img:FT[type]===1,aud:FT[type]===2,dur:Math.min(600,Math.max(0,Math.round(Number(b.dur)||0)))}};m.push(nm1);
  await st.setJSON("chat",m.slice(-300));await notifyChat(nm1);return J({ok:1})}
 if(act.startsWith("push")){
  const ps=(await st.get("push",{type:"json"}))||{},e=ps[id];
  if(act==="pushstate")return J({prefs:e?e.prefs:null,devices:e?e.subs.length:0,endpoints:e?e.subs.map(s=>s.sub.endpoint):[]});
  if(act==="pushsub"){const sub=b.sub;
   if(!sub||typeof sub.endpoint!=="string"||!ALLOWED_HOST.test(sub.endpoint)||!sub.keys||!sub.keys.p256dh||!sub.keys.auth)return bad("מנוי לא תקין");
   const x=ps[id]=ps[id]||{subs:[],prefs:{...DEFAULT_PREFS}};
   x.subs=x.subs.filter(s=>s.sub.endpoint!==sub.endpoint);x.subs.push({sub:{endpoint:sub.endpoint,keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth}},ts:Date.now()});x.subs=x.subs.slice(-5);
   x.prefs=cleanPrefs(b.prefs,x.prefs);await st.setJSON("push",ps);return J({ok:1})}
  if(!e)return bad("ההתראות לא הופעלו",404);
  if(act==="pushprefs"){e.prefs=cleanPrefs(b.prefs,e.prefs);await st.setJSON("push",ps);return J({ok:1,prefs:e.prefs})}
  if(act==="pushoff"){e.subs=e.subs.filter(s=>s.sub.endpoint!==b.endpoint);if(!e.subs.length)delete ps[id];await st.setJSON("push",ps);return J({ok:1})}
  if(act==="pushtest"){const n=await pushEach(st,{kind:"test",only:[id],mk:()=>({important:true,payload:{title:"🔔 בדיקת התראות",body:"ההתראות עובדות במכשיר הזה!",tag:"test",url:"/"}})});return J({ok:1,sent:n})}}
 if(act==="pause"){
  const u=b.until,m=pub.members[id];
  if(!u)delete m.pause;
  else{if(!/^\d{4}-\d\d-\d\d$/.test(String(u))||u<today())return bad("תאריך לא תקין");m.pause=String(u);
   Object.keys(pub.preds||{}).forEach(wk=>{if(wk>=today()){Object.keys(pub.preds[wk]).forEach(x=>{if(pub.preds[wk][x]===id)delete pub.preds[wk][x]});if(!Object.keys(pub.preds[wk]).length)delete pub.preds[wk]}})}
  await save();return J({ok:1})}
 if(act==="schedule"||act==="schedlist"||act==="schedcancel"){
  const sch=(await st.get("chatsched",{type:"json"}))||[];
  if(act==="schedlist")return J({list:sch.filter(x=>x.by===id).sort((x,y)=>x.at-y.at).map(x=>({id:x.id,at:x.at,text:x.text}))});
  if(act==="schedcancel"){const n=sch.filter(x=>!(x.id===b.sid&&x.by===id));await st.setJSON("chatsched",n);return J({ok:1,removed:sch.length-n.length})}
  const t=String(b.text||"").trim().slice(0,300),at=Number(b.at);
  if(!t)return bad("הודעה ריקה");
  if(!(at>Date.now()+20000)||at>Date.now()+30*864e5)return bad("אפשר לתזמן מ-30 שניות ועד 30 יום קדימה");
  if(sch.filter(x=>x.by===id).length>=10)return bad("אפשר לתזמן עד 10 הודעות בו זמנית");
  sch.push({id:rnd(),by:id,at,text:t,q:b.q?String(b.q).slice(0,40):undefined,created:Date.now()});
  await st.setJSON("chatsched",sch);return J({ok:1,at})}
 if(act==="famsave"||act==="famdel"){
  const fam=pub.family=pub.family||[];
  if(act==="famdel"){const x=fam.find(p=>p.id===b.id);if(!x)return bad("לא נמצא",404);
   if(x.photoId){try{await st.delete("file:"+x.photoId)}catch(e){}}
   pub.family=fam.filter(p=>p.id!==b.id);
   pub.family.forEach(p=>{if(p.father===b.id)delete p.father;if(p.mother===b.id)delete p.mother;if(p.spouse===b.id){delete p.spouse;delete p.anniv}});
   await save();return J({ok:1})}
  const q=b.p||{},name=String(q.name||"").trim().slice(0,40);if(!name)return bad("נא למלא שם");
  let me=q.id?fam.find(p=>p.id===q.id):null;
  if(!me){if(fam.length>=120)return bad("אפשר עד 120 בני משפחה");me={id:"f"+rnd()};fam.push(me)}
  const ref=v=>{v=String(v||"");return v&&v!==me.id&&fam.some(p=>p.id===v)?v:undefined};
  me.name=name;me.gender=q.gender==="m"||q.gender==="f"?q.gender:"";me.dead=!!q.dead;me.birth=cleanDate(q.birth)||undefined;
  me.father=ref(q.father);me.mother=ref(q.mother);
  const oldSp=me.spouse,newSp=ref(q.spouse);
  if(oldSp&&oldSp!==newSp){const o=fam.find(p=>p.id===oldSp);if(o&&o.spouse===me.id){delete o.spouse;delete o.anniv}}
  me.spouse=newSp;me.anniv=newSp?(cleanDate(q.anniv)||undefined):undefined;
  if(newSp){const o=fam.find(p=>p.id===newSp);
   if(o.spouse&&o.spouse!==me.id){const o2=fam.find(p=>p.id===o.spouse);if(o2&&o2.spouse===o.id){delete o2.spouse;delete o2.anniv}}
   o.spouse=me.id;o.anniv=me.anniv}
  if(q.photo&&PHOTO.test(q.photo)){const buf=Buffer.from(q.photo.split(",")[1],"base64");
   if(me.photoId){try{await st.delete("file:"+me.photoId)}catch(e){}}
   const fid=crypto.randomBytes(16).toString("hex");
   await st.set("file:"+fid,buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),{metadata:{type:"image/jpeg",name:"p.jpg",img:true}});me.photoId=fid}
  else if(q.rmPhoto&&me.photoId){try{await st.delete("file:"+me.photoId)}catch(e){}delete me.photoId}
  Object.keys(me).forEach(k=>me[k]===undefined&&delete me[k]);
  await save();return J({ok:1,id:me.id})}
 if(act==="mybets")return J({admin:ADMINS.includes(id),mine:Object.fromEntries(Object.entries(pub.preds||{}).filter(([k,v])=>v[id]).map(([k,v])=>[k,v[id]]))});
 if(act==="unpredict"){
  const wk=String(b.wk),td=today(),addD=(d,n)=>{const t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
  if(!/^\d{4}-\d\d-\d\d$/.test(wk)||new Date(wk+"T12:00:00Z").getUTCDay()!==5||!(addD(wk,-7)<=td&&td<wk))return bad("אי אפשר לבטל: ההימורים לשבוע הזה סגורים");
  if(pub.preds&&pub.preds[wk]&&pub.preds[wk][id]){delete pub.preds[wk][id];if(!Object.keys(pub.preds[wk]).length)delete pub.preds[wk];await save()}
  return J({ok:1})}
 if(act==="predict"){
  const wk=String(b.wk),g=String(b.guess);
  if(!/^\d{4}-\d\d-\d\d$/.test(wk)||!pub.members[g]||!pub.members[g].claimed)return bad("נתונים לא תקינים");
  if(isPaused(pub.members[g]))return bad("המשתתף מושהה כרגע ואי אפשר להמר עליו");
  const td=today(),addD=(d,n)=>{const t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
  if(new Date(wk+"T12:00:00Z").getUTCDay()!==5||!(addD(wk,-7)<=td&&td<wk))return bad("ההימורים לשבוע הזה סגורים. אפשר להמר עד יום חמישי בחצות (00:00 ליל שישי)");
  pub.preds=pub.preds||{};(pub.preds[wk]=pub.preds[wk]||{})[id]=g;
  await save();return J({ok:1})}
 if(act==="say"){
  const t=String(b.text||"").trim().slice(0,300);if(!t)return bad("הודעה ריקה");
  const m=(await st.get("chat",{type:"json"}))||[];const nm0={id:rnd(),by:id,ts:Date.now(),text:t,q:mkQ(m,b.q)};m.push(nm0);
  await st.setJSON("chat",m.slice(-300));await notifyChat(nm0);return J({ok:1})}
 if(act==="me")return J({start:p.start,goal:p.goal,kg:cw(p),hist:p.hist,legacy:legacyW(pub,id,p),admin:ADMINS.includes(id),mypreds:Object.fromEntries(Object.entries(pub.preds||{}).filter(([k,v])=>v[id]).map(([k,v])=>[k,v[id]])),email:p.email||"",remind:!!p.remind});
 if(act==="week"){
  const wk=String(b.wk);if(!/^\d{4}-\d\d-\d\d$/.test(wk))return bad("תאריך לא תקין");
  if(b.skip)p.hist[wk]=null;
  else{const w=Number(b.weight);if(b.weight===""||b.weight==null||!isFinite(w)||w<20||w>400)return bad("נא להזין משקל תקין");p.hist[wk]=R2(w)}
  pub.weeks[wk]=pub.weeks[wk]||{label:String(b.label||wk).slice(0,20)};
  const x=recompute(pub,id,p)[wk];
  await save();return J({ok:1,lost:x?R2(x.prev-x.w):null,pct:x?pub.entries[wk+"__"+id]:null})}
 if(act==="pct"){
  const wk=String(b.wk),k=wk+"__"+id;
  if(!(k in pub.entries)||wk in p.hist)return bad("אי אפשר לערוך שבוע זה כאן");
  if(b.del)delete pub.entries[k];
  else{const x=Number(b.pct);if(b.pct===""||b.pct==null||!isFinite(x)||Math.abs(x)>30)return bad("אחוז לא תקין");pub.entries[k]=R2(x)}
  await save();return J({ok:1})}
 if(act==="del"){const wk=String(b.wk);delete p.hist[wk];if(!p.anchor||wk>p.anchor.wk)delete pub.entries[wk+"__"+id];recompute(pub,id,p);await save();return J({ok:1})}
 if(act==="settings"){
  const{start,goal}=b,m=pub.members[id],name=String(b.name||"").trim().slice(0,20);
  if(!name||!(start>0)||!(goal>0)||goal>=start)return bad("נתונים לא תקינים");
  if(pw){if(pw.length<4)return bad("הסיסמה קצרה מדי");p.salt=rnd();p.hash=H(pw,p.salt)}
  const em=String(b.email||"").trim().slice(0,100);
  if(em&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em))return bad("כתובת מייל לא תקינה");
  p.email=em;p.remind=!!b.remind&&!!em;
  p.start=start;p.goal=goal;recompute(pub,id,p);m.name=name;m.av=String(b.av||m.av||"").slice(0,4);m.goalPct=R2((start-goal)/start*100);
  if(PHOTO.test(b.photo||""))m.photo=b.photo;
  if(b.rmPhoto&&!PHOTO.test(b.photo||""))m.photo=null;
  await save();return J({ok:1})}
 if(act==="testmail"){
  if(!p.email)return bad("לא הוגדר מייל");
  try{await sendMail(p.email,"⚖️ מייל לדוגמה מתחרות הדיאטה",reminderHtml(hebLabel(new Date(),"Asia/Jerusalem"),process.env.URL||""))}catch(e){return bad("השליחה נכשלה. בדקו שהוגדרו משתני הסביבה של המייל ב-Netlify",500)}
  return J({ok:1})}
 if(act==="post"){
  const rw=Object.keys(pub.weeks).sort().slice(-2),wk=String(b.wk||rw[rw.length-1]),w=info(pub,wk),kind=b.kind==="joke"?"joke":"quote",text=String(b.text||"").trim().slice(0,140);
  if(!text||!rw.includes(wk)||!w.done||!(kind==="quote"?w.win:w.low).includes(id)||pub.weeks[wk][kind])return bad("אין הרשאה",403);
  pub.weeks[wk][kind]={by:id,text};await save();return J({ok:1})}
 return bad("לא קיים",404)};
