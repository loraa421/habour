// Harbor Demo Bank: zero-dependency Node server (DEMO ONLY: fake data, no real money)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,DIR=process.env.DATA_DIR||path.join(__dirname,'data'),F=path.join(DIR,'db.json');
const today=()=>new Date().toISOString().slice(0,10);
const addM=m=>{const d=new Date();d.setMonth(d.getMonth()+m);return d.toISOString().slice(0,10)};
const hash=(p,s=crypto.randomBytes(8).toString('hex'))=>s+':'+crypto.scryptSync(p,s,32).toString('hex');
const check=(p,h)=>{const a=Buffer.from(hash(p,h.split(':')[0])),b=Buffer.from(h);return a.length===b.length&&crypto.timingSafeEqual(a,b)};
class E extends Error{constructor(m,code=400,extra={}){super(m);this.code=code;this.extra=extra}}
let D;const sess=new Map();
const save=()=>{try{fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(F,JSON.stringify(D))}catch(e){console.error('save failed',e.message)}};
const U=id=>D.users.find(u=>u.id==id);
const pub=u=>{const{pw,...r}=u;return r};
const log=(u,m)=>{D.audit.unshift({at:new Date().toISOString(),by:u.username,m});D.audit.length=Math.min(D.audit.length,500)};
const kill=id=>{for(const[k,v]of sess)if(v==id)sess.delete(k)};
const mk=o=>{const u={id:++D.n,active:true,ownerId:null,chk:0,sav:0,cry:0,kyc:{s:'none'},freeze:null,name:'',email:'',phone:'',dob:'',address:'',...o,pw:hash(o.pw)};D.users.push(u);return u};
const addTx=(uid,desc,amt,acct,status='posted')=>{const t={id:++D.n,uid,date:today(),desc,amt:+amt.toFixed(2),acct,kind:acct==='cry'?'crypto':'bank',status};D.tx.unshift(t);const u=U(uid);u[acct]=+(u[acct]+t.amt).toFixed(2);return t.id};
function seed(){D={n:0,users:[],tx:[],reqs:[],audit:[],set:{wireFee:25,cryptoPct:1.5}};
 mk({role:'super',username:'superadmin',pw:'Super@123',name:'Super Admin'});
 const s=mk({role:'sub',username:'subadmin',pw:'Sub@123',name:'Sam Sub-Admin',expires:addM(3)});
 const a=mk({role:'customer',username:'alex',pw:'Alex@123',name:'Alex Morgan',email:'alex@example.com',phone:'555-0100',dob:'1990-04-12',address:'12 Demo St, Dallas TX',ownerId:s.id});
 addTx(a.id,'Opening deposit',5200,'chk');addTx(a.id,'Savings deposit',12000,'sav');addTx(a.id,'Grocery store',-84.2,'chk');save()}
try{D=JSON.parse(fs.readFileSync(F))}catch{seed()}

const num=(x,min=0.01,max=1e9)=>{x=Number(x);if(!Number.isFinite(x)||x<min||x>max)throw new E('Enter a valid amount.');return Math.round(x*100)/100};
const str=(x,max=200)=>String(x==null?'':x).trim().slice(0,max);
const scope=u=>D.users.filter(c=>c.role==='customer'&&(u.role==='super'||c.ownerId==u.id));
const owns=(u,id)=>{const c=U(id);if(!c||c.role!=='customer'||(u.role!=='super'&&c.ownerId!=u.id))throw new E('Not allowed.',403);return c};
const A={};const def=(n,lvl,fn)=>A[n]={lvl,fn};

def('login','pub',(_,b,res)=>{const x=D.users.find(v=>v.username===str(b.username,40).toLowerCase());const staff=b.portal==='staff';
 if(!x||!check(String(b.password||''),x.pw)||staff===(x.role==='customer'))throw new E('Invalid username or password for this portal.',401);
 if(!x.active)throw new E('This account is deactivated. Please contact support.',403);
 const sid=crypto.randomBytes(24).toString('hex');sess.set(sid,x.id);
 res.setHeader('Set-Cookie',`sid=${sid}; HttpOnly; SameSite=Lax; Path=/`);log(x,'Login');return{role:x.role}});
def('logout','any',(u,b,res,sid)=>{sess.delete(sid)});
def('signup','pub',(_,b,res)=>{const un=str(b.username,20).toLowerCase(),pw=String(b.password||'');
 if(!/^[a-z0-9_]{3,20}$/.test(un))throw new E('Username: 3-20 letters, numbers or underscore.');
 if(pw.length<6)throw new E('Password must be at least 6 characters.');if(!str(b.name))throw new E('Full name is required.');
 if(D.users.some(v=>v.username===un))throw new E('That username is taken.');
 const o=D.users.find(v=>v.role==='sub'&&v.active&&v.expires>=today())||D.users.find(v=>v.role==='super');
 const c=mk({role:'customer',username:un,pw,name:str(b.name,80),email:str(b.email,80),phone:str(b.phone,30),ownerId:o.id});log(c,'Signed up');return{ok:1}});
def('state','any',u=>{const s={me:pub(u),set:D.set};
 if(u.role==='customer'){s.tx=D.tx.filter(t=>t.uid==u.id);s.reqs=D.reqs.filter(r=>r.uid==u.id)}
 else{const cs=scope(u),ids=new Set(cs.map(c=>c.id));s.users=cs.map(pub);s.tx=D.tx.filter(t=>ids.has(t.uid));s.reqs=D.reqs.filter(r=>ids.has(r.uid));
  if(u.role==='super'){s.subs=D.users.filter(x=>x.role==='sub').map(pub);s.audit=D.audit.slice(0,200)}}
 return s});

// ---- customer actions
def('kyc','cust',(u,b)=>{if(u.kyc.s==='pending'||u.kyc.s==='approved')throw new E('KYC already submitted.');
 const d={name:str(b.name,80),dob:str(b.dob,12),addr:str(b.addr,160),idt:str(b.idt,30),idn:str(b.idn,30),ssn:str(b.ssn,4)};
 if(!d.name||!d.dob||!d.addr||!d.idn)throw new E('Please fill in all KYC fields.');u.kyc={s:'pending',d,at:today()};log(u,'KYC submitted')});
def('request','cust',(u,b)=>{if(u.freeze)throw new E('Account frozen.',423,{frozen:u.freeze});
 const k=b.kind,a=num(b.amt),s=D.set;let f=0;
 if(k==='WIRE')f=s.wireFee;else if(k==='BUY'||k==='SELL')f=+(a*s.cryptoPct/100).toFixed(2);else if(k!=='ACH')throw new E('Bad request.');
 if((k==='BUY'||k==='SELL')&&u.kyc.s!=='approved')throw new E('KYC approval required for crypto.');
 const r=str(b.rcp,80)||'—';let ids;
 if(k==='ACH'||k==='WIRE'){if(a+f>u.chk)throw new E('Insufficient checking balance.');ids=[addTx(u.id,`${k} to ${r}`,-a,'chk','pending')];if(f)ids.push(addTx(u.id,`${k} fee`,-f,'chk','pending'))}
 else if(k==='BUY'){if(a+f>u.chk)throw new E('Insufficient checking balance.');ids=[addTx(u.id,'Buy crypto',-a,'chk','pending'),addTx(u.id,'Crypto purchase fee',-f,'chk','pending'),addTx(u.id,'Crypto purchased',a,'cry','pending')]}
 else{if(a>u.cry)throw new E('Insufficient crypto balance.');ids=[addTx(u.id,'Sell crypto',-a,'cry','pending'),addTx(u.id,'Crypto sale proceeds',+(a-f).toFixed(2),'chk','pending')]}
 D.reqs.unshift({id:++D.n,uid:u.id,kind:k,amt:a,fee:f,rcp:r,s:'pending',date:today(),ids});log(u,`${k} request $${a}`)});

// ---- staff actions (sub-admin: own customers only; super: all)
def('decideKyc','staff',(u,b)=>{const c=owns(u,b.id);if(c.kyc.s!=='pending')throw new E('Not pending.');c.kyc.s=b.ok?'approved':'declined';log(u,`KYC ${c.kyc.s}: ${c.username}`)});
def('decideReq','staff',(u,b)=>{const r=D.reqs.find(x=>x.id==b.id);if(!r)throw new E('Not found.',404);owns(u,r.uid);if(r.s!=='pending')throw new E('Already decided.');
 r.ids.forEach(i=>{const t=D.tx.find(x=>x.id==i);if(!t)return;if(b.ok)t.status='posted';else{t.status='declined';const c=U(t.uid);c[t.acct]=+(c[t.acct]-t.amt).toFixed(2)}});
 r.s=b.ok?'approved':'declined';log(u,`${r.kind} #${r.id} ${r.s}`)});
def('addUser','staff',(u,b)=>{const un=str(b.username,20).toLowerCase(),pw=String(b.password||'');
 if(!/^[a-z0-9_]{3,20}$/.test(un))throw new E('Username: 3-20 letters, numbers or underscore.');if(pw.length<6)throw new E('Password must be at least 6 characters.');
 if(!str(b.name))throw new E('Full name is required.');if(D.users.some(v=>v.username===un))throw new E('That username is taken.');
 let o=u.id;if(u.role==='super'&&b.ownerId){const s=U(b.ownerId);if(s&&(s.role==='sub'||s.role==='super'))o=s.id}
 mk({role:'customer',username:un,pw,name:str(b.name,80),email:str(b.email,80),phone:str(b.phone,30),dob:str(b.dob,12),address:str(b.address,160),ownerId:o});log(u,'Added user '+un)});
def('editUser','staff',(u,b)=>{const c=owns(u,b.id);['name','email','phone','dob','address'].forEach(k=>{if(b[k]!==undefined)c[k]=str(b[k],k==='address'?160:80)});
 if(b.password){if(String(b.password).length<6)throw new E('Password must be at least 6 characters.');c.pw=hash(String(b.password))}log(u,'Edited user '+c.username)});
def('toggleActive','staff',(u,b)=>{const c=owns(u,b.id);c.active=!c.active;if(!c.active)kill(c.id);log(u,(c.active?'Reactivated ':'Deactivated ')+c.username)});
def('delUser','staff',(u,b)=>{const c=owns(u,b.id);kill(c.id);D.users=D.users.filter(x=>x.id!=c.id);D.tx=D.tx.filter(t=>t.uid!=c.id);D.reqs=D.reqs.filter(r=>r.uid!=c.id);log(u,'Deleted user '+c.username)});
def('adjust','staff',(u,b)=>{const c=owns(u,b.id);if(!['chk','sav','cry'].includes(b.acct))throw new E('Bad account.');const a=num(b.amt),d=str(b.desc,100)||'Manual adjustment',sg=b.dir<0?-1:1;
 addTx(c.id,(sg>0?'Admin deposit: ':'Admin withdrawal: ')+d,sg*a,b.acct);log(u,`${sg>0?'Added':'Subtracted'} $${a} ${b.acct} for ${c.username}`)});
def('editTx','staff',(u,b)=>{const t=D.tx.find(x=>x.id==b.id);if(!t)throw new E('Not found.',404);const c=owns(u,t.uid);
 if(b.field==='amt'){const v=Number(b.value);if(!Number.isFinite(v))throw new E('Invalid amount.');c[t.acct]=+(c[t.acct]+v-t.amt).toFixed(2);t.amt=v}
 else if(b.field==='desc')t.desc=str(b.value,100);else if(b.field==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(b.value))t.date=b.value;
 else if(b.field==='status'&&['posted','pending','declined'].includes(b.value))t.status=b.value;else throw new E('Bad field.');log(u,`Edited tx #${t.id} (${b.field})`)});
def('delTx','staff',(u,b)=>{const t=D.tx.find(x=>x.id==b.id);if(!t)throw new E('Not found.',404);const c=owns(u,t.uid);c[t.acct]=+(c[t.acct]-t.amt).toFixed(2);D.tx=D.tx.filter(x=>x.id!=t.id);log(u,'Deleted tx #'+t.id)});
def('freeze','staff',(u,b)=>{const c=owns(u,b.id);const f={head:str(b.head,80),title:str(b.title,120),body:str(b.body,2000)};if(!f.title||!f.body)throw new E('Title and message are required.');c.freeze=f;log(u,'Froze '+c.username)});
def('unfreeze','staff',(u,b)=>{const c=owns(u,b.id);c.freeze=null;log(u,'Unfroze '+c.username)});

// ---- super admin only
def('addSub','super',(u,b)=>{const un=str(b.username,20).toLowerCase();if(!/^[a-z0-9_]{3,20}$/.test(un)||D.users.some(v=>v.username===un))throw new E('Invalid or taken username.');
 if(String(b.password||'').length<6)throw new E('Password must be at least 6 characters.');const m=Math.min(+b.months||1,60);
 mk({role:'sub',username:un,pw:String(b.password),name:str(b.name,80)||un,expires:addM(m)});log(u,`Added sub-admin ${un} (${m} mo)`)});
def('subExpiry','super',(u,b)=>{const s=U(b.id);if(!s||s.role!=='sub')throw new E('Not found.',404);s.expires=addM(Math.min(+b.months||1,60));s.active=true;log(u,`Sub-admin ${s.username} access until ${s.expires}`)});
def('subActive','super',(u,b)=>{const s=U(b.id);if(!s||s.role!=='sub')throw new E('Not found.',404);s.active=!s.active;if(!s.active)kill(s.id);log(u,(s.active?'Reactivated ':'Deactivated ')+'sub-admin '+s.username)});
def('settings','super',(u,b)=>{D.set={wireFee:num(b.wireFee,0,1000),cryptoPct:num(b.cryptoPct,0,20)};log(u,'Updated settings')});

const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const send=(res,c,o)=>{res.writeHead(c,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(o))};
const body=req=>new Promise((ok,no)=>{let d='';req.on('data',c=>{d+=c;if(d.length>1e5){no(new E('Too large',413));req.destroy()}});req.on('end',()=>{try{ok(d?JSON.parse(d):{})}catch{no(new E('Bad JSON'))}})});
http.createServer(async(req,res)=>{try{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
 if(req.method==='POST'&&req.url.startsWith('/api/')){const a=A[req.url.slice(5).split('?')[0]];if(!a)return send(res,404,{error:'Not found'});
  const sid=((req.headers.cookie||'').match(/sid=(\w+)/)||[])[1];const u=U(sess.get(sid));const b=await body(req);
  if(a.lvl!=='pub'){if(!u)return send(res,401,{error:'Please log in.'});
   if(!u.active)return send(res,403,{error:'Account deactivated.'});
   if(u.role==='sub'&&u.expires<today())return send(res,403,{error:'Your Sub-Admin access has expired. Contact the Super Admin to renew it.',expired:true});
   if((a.lvl==='staff'&&u.role==='customer')||(a.lvl==='super'&&u.role!=='super')||(a.lvl==='cust'&&u.role!=='customer'))return send(res,403,{error:'Not allowed.'})}
  const out=a.fn(u,b,res,sid)||{ok:1};if(req.url!=='/api/state')save();return send(res,200,out)}
 let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(__dirname,'public',path.normalize(p));
 if(!f.startsWith(path.join(__dirname,'public'))||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('Not found')}
 res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
}catch(e){if(e instanceof E)return send(res,e.code,{error:e.message,...e.extra});console.error(e);send(res,500,{error:'Server error'})}}).listen(PORT,()=>console.log('Harbor Demo Bank on http://localhost:'+PORT));
