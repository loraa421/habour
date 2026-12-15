// Harbor Demo Bank: zero-dependency Node server (DEMO ONLY: fake data, no real money)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,DIR=process.env.DATA_DIR||path.join(__dirname,'data'),F=path.join(DIR,'db.json');
const today=()=>new Date().toISOString().slice(0,10);
const addM=m=>{const d=new Date();d.setMonth(d.getMonth()+m);return d.toISOString().slice(0,10)};
const hash=(p,s=crypto.randomBytes(8).toString('hex'))=>s+':'+crypto.scryptSync(p,s,32).toString('hex');
const check=(p,h)=>{const a=Buffer.from(hash(p,h.split(':')[0])),b=Buffer.from(h);return a.length===b.length&&crypto.timingSafeEqual(a,b)};
class E extends Error{constructor(m,code=400,extra={}){super(m);this.code=code;this.extra=extra}}
let D,pool=null,saving=false,dirty=false;const sess=new Map();
async function flush(){if(saving)return;saving=true;try{while(dirty){dirty=false;await pool.query('insert into store(id,data) values(1,$1) on conflict(id) do update set data=excluded.data',[JSON.stringify(D)])}}catch(e){console.error('db save failed',e.message)}saving=false}
const save=()=>{if(pool){dirty=true;flush();return}try{fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(F,JSON.stringify(D))}catch(e){console.error('save failed',e.message)}};
function migrate(){D.cards=D.cards||[];D.loans=D.loans||[];D.fdrs=D.fdrs||[];D.tickets=D.tickets||[];D.notes=D.notes||[];D.templates=D.templates||[];
 D.ext=D.ext||[];D.files=D.files||{};D.set=Object.assign({wireFee:25,cryptoPct:1.5,loanApr:8,fdrApr:5,idleHours:24,payInfo:'',prices:{BTC:65000,ETH:3400,USDT:1,SOL:150}},D.set);
 D.users.forEach(u=>{if(u.role==='sub'&&!u.perms)u.perms=allPerms();if(!u.hold)u.hold={BTC:0,ETH:0,USDT:0,SOL:0};if(u.activated===undefined)u.activated=true;if(!u.created)u.created=Date.now();if(!u.chkNo){u.chkNo=rnd(10);u.savNo=rnd(10)}})}
async function init(){
 if(process.env.DATABASE_URL){try{const{Pool}=require('pg');pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.PGSSL==='off'?false:{rejectUnauthorized:false}});
  await pool.query('create table if not exists store(id int primary key,data jsonb not null)');const r=await pool.query('select data from store where id=1');if(r.rows[0])D=r.rows[0].data;console.log('Using Postgres storage')}
  catch(e){console.error('Postgres unavailable, falling back to file storage:',e.message);pool=null}}
 if(!D){try{D=JSON.parse(fs.readFileSync(F))}catch{seed()}}
 migrate();sweep();setInterval(sweep,36e5).unref();save()}
const U=id=>D.users.find(u=>u.id==id);
const pub=u=>{const{pw,...r}=u;return r};
const log=(u,m)=>{D.audit.unshift({at:new Date().toISOString(),by:u.username,m});D.audit.length=Math.min(D.audit.length,500)};
const kill=id=>{for(const[k,v]of sess)if(v==id)sess.delete(k)};
const rnd=n=>String(crypto.randomInt(0,10**n)).padStart(n,'0');
const mk=o=>{const u={id:++D.n,created:Date.now(),activated:o.role!=='customer',active:true,ownerId:null,chk:0,sav:0,cry:0,hold:{BTC:0,ETH:0,USDT:0,SOL:0},chkNo:rnd(10),savNo:rnd(10),kyc:{s:'none'},freeze:null,name:'',email:'',phone:'',dob:'',address:'',...o,pw:hash(o.pw)};D.users.push(u);return u};
const addTx=(uid,desc,amt,acct,status='posted')=>{const t={id:++D.n,uid,date:today(),desc,amt:+amt.toFixed(2),acct,kind:acct==='cry'?'crypto':'bank',status};D.tx.unshift(t);const u=U(uid);u[acct]=+(u[acct]+t.amt).toFixed(2);if(t.amt>0&&status==='posted')u.activated=true;return t.id};
function seed(){D={n:0,users:[],tx:[],reqs:[],audit:[],set:{}};migrate();
 mk({role:'super',username:'superadmin',pw:'Super@123',name:'Super Admin'});
 const s=mk({role:'sub',username:'subadmin',pw:'Sub@123',name:'Sam Sub-Admin',expires:addM(3),perms:allPerms()});
 const a=mk({role:'customer',username:'alex',pw:'Alex@123',name:'Alex Morgan',email:'alex@example.com',phone:'555-0100',dob:'1990-04-12',address:'12 Demo St, Dallas TX',ownerId:s.id});
 addTx(a.id,'Opening deposit',5200,'chk');addTx(a.id,'Savings deposit',12000,'sav');addTx(a.id,'Grocery store',-84.2,'chk');save()}

const num=(x,min=0.01,max=1e9)=>{x=Number(x);if(!Number.isFinite(x)||x<min||x>max)throw new E('Enter a valid amount.');return Math.round(x*100)/100};
const str=(x,max=200)=>String(x==null?'':x).trim().slice(0,max);
const scope=u=>D.users.filter(c=>c.role==='customer'&&(u.role==='super'||c.ownerId==u.id));
const owns=(u,id)=>{const c=U(id);if(!c||c.role!=='customer'||(u.role!=='super'&&c.ownerId!=u.id))throw new E('Not allowed.',403);return c};
const A={};const def=(n,lvl,fn)=>A[n]={lvl,fn};
const BILLERS=['Electric','Water','Internet','Phone','Rent','Credit card','Insurance'];
const PERMS=['kyc','xfer','cry','checks','loans','tickets','users','funds','editTx','freeze','import'];
const allPerms=()=>Object.fromEntries(PERMS.map(k=>[k,true]));
const need=(u,k)=>{if(u.role==='sub'&&u.perms&&u.perms[k]===false)throw new E('Your role does not include this area.',403)};
const note=(uid,text)=>{D.notes.unshift({id:++D.n,uid,at:new Date().toISOString(),text,read:false});if(D.notes.length>2000)D.notes.length=2000};
const noFreeze=u=>{if(u.freeze)throw new E('Account frozen.',423,{frozen:u.freeze})};
const pendTx=(uid,desc,amt)=>{const t={id:++D.n,uid,date:today(),desc,amt,acct:'chk',kind:'bank',status:'pending'};D.tx.unshift(t);return t.id};


def('login','pub',(_,b,res)=>{const x=D.users.find(v=>v.username===str(b.username,40).toLowerCase());const staff=b.portal==='staff';
 if(!x||!check(String(b.password||''),x.pw)||staff===(x.role==='customer'))throw new E('Invalid username or password for this portal.',401);
 if(x.pendingPay)throw new E('Your sub-admin account is waiting for payment confirmation. '+(D.set.payInfo||''),403);if(!x.active)throw new E('This account is deactivated. Please contact support.',403);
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
 if(u.role==='customer'){s.tx=D.tx.filter(t=>t.uid==u.id);s.reqs=D.reqs.filter(r=>r.uid==u.id);s.cards=D.cards.filter(x=>x.uid==u.id);s.loans=D.loans.filter(x=>x.uid==u.id);s.fdrs=D.fdrs.filter(x=>x.uid==u.id);s.tickets=D.tickets.filter(x=>x.uid==u.id);s.notes=D.notes.filter(x=>x.uid==u.id).slice(0,60);s.billers=BILLERS;s.ext=D.ext.filter(x=>x.uid==u.id)}
 else{const cs=scope(u),ids=new Set(cs.map(c=>c.id));s.users=cs.map(pub);s.tx=D.tx.filter(t=>ids.has(t.uid));s.reqs=D.reqs.filter(r=>ids.has(r.uid));s.cards=D.cards.filter(x=>ids.has(x.uid));s.loans=D.loans.filter(x=>ids.has(x.uid));s.fdrs=D.fdrs.filter(x=>ids.has(x.uid));s.tickets=D.tickets.filter(x=>ids.has(x.uid));s.tpl=D.templates.filter(t=>u.role==='super'||t.ownerId==u.id);s.ext=D.ext.filter(x=>ids.has(x.uid));
  if(u.role==='super'){s.subs=D.users.filter(x=>x.role==='sub').map(pub);s.audit=D.audit.slice(0,200)}}
 s.tx.sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);return s});

// ---- customer actions
def('kyc','cust',(u,b)=>{if(u.kyc.s==='pending'||u.kyc.s==='approved')throw new E('KYC already submitted.');
 const d={name:str(b.name,80),dob:str(b.dob,12),addr:str(b.addr,160),idt:str(b.idt,30),idn:str(b.idn,30),ssn:str(b.ssn,4)};
 if(!d.name||!d.dob||!d.addr||!d.idn)throw new E('Please fill in all KYC fields.');
 const okImg=x=>typeof x==='string'&&x.length<1.2e6&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(x);
 if(!okImg(b.front)||!okImg(b.back))throw new E('Please upload a photo of the front and the back of your ID.');
 if(u.kyc.d&&u.kyc.d.front){delete D.files[u.kyc.d.front];delete D.files[u.kyc.d.back]}
 const fid=()=>'f'+crypto.randomBytes(8).toString('hex');d.front=fid();d.back=fid();D.files[d.front]={uid:u.id,data:b.front};D.files[d.back]={uid:u.id,data:b.back};
 u.kyc={s:'pending',d,at:today()};log(u,'KYC submitted')});
def('request','cust',(u,b)=>{noFreeze(u);const k=b.kind,a=num(b.amt),st=D.set;let f=0,r='—',ids;
 if(k==='ACH'||k==='ACHPULL'){const x=D.ext.find(e=>e.id==b.extId&&e.uid==u.id);if(!x)throw new E('Choose an external account first.');r=`${x.bank} ••${x.acct.slice(-4)}`}
 else if(k==='WIRE'){f=st.wireFee;r=str(b.rcp,80);if(!r)throw new E('Enter the wire recipient details.')}
 else if(k==='BUY'||k==='SELL'){f=+(a*st.cryptoPct/100).toFixed(2);needKyc(u)}else throw new E('Bad request.');
 if(k==='ACH'||k==='WIRE'){if(a+f>u.chk)throw new E('Insufficient checking balance.');ids=[addTx(u.id,`${k} to ${r}`,-a,'chk','pending')];if(f)ids.push(addTx(u.id,`${k} fee`,-f,'chk','pending'))}
 else if(k==='ACHPULL'){ids=[pendTx(u.id,`ACH pull from ${r} (pending)`,a)]}
 else if(k==='BUY'){if(a+f>u.chk)throw new E('Insufficient checking balance.');ids=[addTx(u.id,'Add funds to crypto wallet',-a,'chk','pending'),addTx(u.id,'Crypto wallet fee',-f,'chk','pending'),addTx(u.id,'Crypto wallet funded',a,'cry','pending')]}
 else{if(a>u.cry)throw new E('Insufficient crypto wallet balance.');ids=[addTx(u.id,'Withdraw crypto wallet',-a,'cry','pending'),addTx(u.id,'Crypto withdrawal proceeds',+(a-f).toFixed(2),'chk','pending')]}
 D.reqs.unshift({id:++D.n,uid:u.id,kind:k,amt:a,fee:f,rcp:r,s:'pending',date:today(),ids});log(u,`${k} request $${a}`)});

// ---- staff actions (sub-admin: own customers only; super: all)
def('decideKyc','staff',(u,b)=>{need(u,'kyc');const c=owns(u,b.id);if(c.kyc.s!=='pending')throw new E('Not pending.');c.kyc.s=b.ok?'approved':'declined';note(c.id,`Your KYC was ${c.kyc.s}.`);log(u,`KYC ${c.kyc.s}: ${c.username}`)});
def('decideReq','staff',(u,b)=>{const r=D.reqs.find(x=>x.id==b.id);if(!r)throw new E('Not found.',404);const c=owns(u,r.uid);need(u,{ACH:'xfer',WIRE:'xfer',BUY:'cry',SELL:'cry',CHECK:'checks',LOAN:'loans',ACHPULL:'xfer',CSEND:'cry'}[r.kind]);if(r.s!=='pending')throw new E('Already decided.');
 if(r.kind==='CHECK'||r.kind==='LOAN'||r.kind==='ACHPULL'){const t=D.tx.find(x=>x.id==r.ids[0]);if(b.ok){t.status='posted';t.desc=t.desc.replace(/ \((pending|processing)\)/,'');c.chk=+(c.chk+r.amt).toFixed(2);c.activated=true;
   if(r.kind==='LOAN'){const tot=+(r.amt*(1+r.apr/100*r.months/12)).toFixed(2);D.loans.push({id:++D.n,uid:c.id,principal:r.amt,apr:r.apr,months:r.months,monthly:+(tot/r.months).toFixed(2),total:tot,paid:0,start:today(),status:'active'})}}else t.status='declined'}
 else if(r.kind==='CSEND'){const t=D.tx.find(x=>x.id==r.ids[0]);if(b.ok){t.status='posted';t.desc=t.desc.replace(' (pending)','')}else{t.status='declined';c.hold[r.asset]=+((c.hold[r.asset]||0)+r.qty).toFixed(8)}}
 else r.ids.forEach(i=>{const t=D.tx.find(x=>x.id==i);if(!t)return;if(b.ok)t.status='posted';else{t.status='declined';c[t.acct]=+(c[t.acct]-t.amt).toFixed(2)}});
 r.s=b.ok?'approved':'declined';note(c.id,`Your ${{ACH:'ACH transfer',WIRE:'wire transfer',BUY:'crypto purchase',SELL:'crypto sale',CHECK:'check deposit',LOAN:'loan application',ACHPULL:'ACH pull',CSEND:'crypto send'}[r.kind]} of $${r.amt} was ${r.s}.`);log(u,`${r.kind} #${r.id} ${r.s}`)});
def('addUser','staff',(u,b)=>{need(u,'users');const un=str(b.username,20).toLowerCase(),pw=String(b.password||'');
 if(!/^[a-z0-9_]{3,20}$/.test(un))throw new E('Username: 3-20 letters, numbers or underscore.');if(pw.length<6)throw new E('Password must be at least 6 characters.');
 if(!str(b.name))throw new E('Full name is required.');if(D.users.some(v=>v.username===un))throw new E('That username is taken.');
 let o=u.id;if(u.role==='super'&&b.ownerId){const s=U(b.ownerId);if(s&&(s.role==='sub'||s.role==='super'))o=s.id}
 mk({role:'customer',username:un,pw,name:str(b.name,80),email:str(b.email,80),phone:str(b.phone,30),dob:str(b.dob,12),address:str(b.address,160),ownerId:o});log(u,'Added user '+un)});
def('editUser','staff',(u,b)=>{need(u,'users');const c=owns(u,b.id);['name','email','phone','dob','address'].forEach(k=>{if(b[k]!==undefined)c[k]=str(b[k],k==='address'?160:80)});
 if(b.password){if(String(b.password).length<6)throw new E('Password must be at least 6 characters.');c.pw=hash(String(b.password))}log(u,'Edited user '+c.username)});
def('toggleActive','staff',(u,b)=>{need(u,'users');const c=owns(u,b.id);c.active=!c.active;if(!c.active)kill(c.id);log(u,(c.active?'Reactivated ':'Deactivated ')+c.username)});
def('delUser','staff',(u,b)=>{need(u,'users');const c=owns(u,b.id);purge(c.id);log(u,'Deleted user '+c.username)});
def('adjust','staff',(u,b)=>{need(u,'funds');const c=owns(u,b.id);if(!['chk','sav','cry'].includes(b.acct))throw new E('Bad account.');const a=num(b.amt),d=str(b.desc,100)||'Manual adjustment',sg=b.dir<0?-1:1;
 addTx(c.id,(sg>0?'Admin deposit: ':'Admin withdrawal: ')+d,sg*a,b.acct);log(u,`${sg>0?'Added':'Subtracted'} $${a} ${b.acct} for ${c.username}`)});
def('editTx','staff',(u,b)=>{need(u,'editTx');const t=D.tx.find(x=>x.id==b.id);if(!t)throw new E('Not found.',404);const c=owns(u,t.uid);
 if(b.field==='amt'){const v=Number(b.value);if(!Number.isFinite(v))throw new E('Invalid amount.');if(!t.noBal&&['chk','sav','cry'].includes(t.acct))c[t.acct]=+(c[t.acct]+v-t.amt).toFixed(2);t.amt=v}
 else if(b.field==='desc')t.desc=str(b.value,100);else if(b.field==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(b.value))t.date=b.value;
 else if(b.field==='status'&&['posted','pending','declined'].includes(b.value))t.status=b.value;else throw new E('Bad field.');log(u,`Edited tx #${t.id} (${b.field})`)});
def('delTx','staff',(u,b)=>{need(u,'editTx');const t=D.tx.find(x=>x.id==b.id);if(!t)throw new E('Not found.',404);const c=owns(u,t.uid);if(!t.noBal&&['chk','sav','cry'].includes(t.acct))c[t.acct]=+(c[t.acct]-t.amt).toFixed(2);D.tx=D.tx.filter(x=>x.id!=t.id);log(u,'Deleted tx #'+t.id)});
def('freeze','staff',(u,b)=>{need(u,'freeze');const c=owns(u,b.id);const f={head:str(b.head,80),title:str(b.title,120),body:str(b.body,2000)};if(!f.title||!f.body)throw new E('Title and message are required.');c.freeze=f;note(c.id,'Your account has been restricted: '+f.title);log(u,'Froze '+c.username)});
def('unfreeze','staff',(u,b)=>{need(u,'freeze');const c=owns(u,b.id);c.freeze=null;note(c.id,'Your account restriction was lifted.');log(u,'Unfroze '+c.username)});

// ---- super admin only
def('addSub','super',(u,b)=>{const un=str(b.username,20).toLowerCase();if(!/^[a-z0-9_]{3,20}$/.test(un)||D.users.some(v=>v.username===un))throw new E('Invalid or taken username.');
 if(String(b.password||'').length<6)throw new E('Password must be at least 6 characters.');const m=Math.min(+b.months||1,60);
 mk({role:'sub',username:un,pw:String(b.password),name:str(b.name,80)||un,expires:addM(m),perms:allPerms()});log(u,`Added sub-admin ${un} (${m} mo)`)});
def('subExpiry','super',(u,b)=>{const s=U(b.id);if(!s||s.role!=='sub')throw new E('Not found.',404);s.expires=addM(Math.min(+b.months||1,60));s.active=true;log(u,`Sub-admin ${s.username} access until ${s.expires}`)});
def('subActive','super',(u,b)=>{const s=U(b.id);if(!s||s.role!=='sub')throw new E('Not found.',404);s.active=!s.active;if(!s.active)kill(s.id);log(u,(s.active?'Reactivated ':'Deactivated ')+'sub-admin '+s.username)});
def('settings','super',(u,b)=>{const P={};for(const k of Object.keys(D.set.prices)){const v=(b.prices&&b.prices[k]!==undefined)?Number(b.prices[k]):D.set.prices[k];if(!Number.isFinite(v)||v<=0)throw new E('Invalid price for '+k);P[k]=v}
 const pk=(k,mx)=>b[k]===undefined?D.set[k]:num(b[k],0,mx);D.set={wireFee:pk('wireFee',1000),cryptoPct:pk('cryptoPct',20),loanApr:pk('loanApr',100),fdrApr:pk('fdrApr',100),idleHours:pk('idleHours',720),payInfo:b.payInfo===undefined?D.set.payInfo:str(b.payInfo,400),prices:P};log(u,'Updated settings')});

// ===== Stage 2 =====
def('p2p','cust',(u,b)=>{noFreeze(u);const a=num(b.amt),to=D.users.find(x=>x.role==='customer'&&x.active&&x.username===str(b.to,20).toLowerCase());
 if(!to||to.id===u.id)throw new E('Recipient username not found.');if(a>u.chk)throw new E('Insufficient checking balance.');
 addTx(u.id,'Sent to '+to.name,-a,'chk');addTx(to.id,'Received from '+u.name,a,'chk');note(to.id,`${u.name} sent you $${a.toFixed(2)}.`);log(u,`P2P $${a} to ${to.username}`)});
def('bill','cust',(u,b)=>{noFreeze(u);const a=num(b.amt);if(!BILLERS.includes(b.biller))throw new E('Choose a biller.');if(a>u.chk)throw new E('Insufficient checking balance.');addTx(u.id,'Bill payment: '+b.biller,-a,'chk');log(u,`Bill $${a} ${b.biller}`)});
def('check','cust',(u,b)=>{const a=num(b.amt,1,50000);D.reqs.unshift({id:++D.n,uid:u.id,kind:'CHECK',amt:a,fee:0,rcp:'Check #'+(str(b.no,20)||'n/a'),s:'pending',date:today(),ids:[pendTx(u.id,'Check deposit (processing)',a)]});log(u,`Check deposit $${a}`)});
def('loanApply','cust',(u,b)=>{const a=num(b.amt,100,50000),m=+b.months;if(![6,12,24,36].includes(m))throw new E('Pick a loan term.');
 D.reqs.unshift({id:++D.n,uid:u.id,kind:'LOAN',amt:a,fee:0,months:m,apr:D.set.loanApr,rcp:`${m} mo @ ${D.set.loanApr}% APR`,s:'pending',date:today(),ids:[pendTx(u.id,'Loan disbursement (pending)',a)]});log(u,`Loan application $${a}`)});
def('loanPay','cust',(u,b)=>{noFreeze(u);const l=D.loans.find(x=>x.id==b.id&&x.uid==u.id&&x.status==='active');if(!l)throw new E('Loan not found.',404);const a=num(b.amt),left=+(l.total-l.paid).toFixed(2);
 if(a>u.chk)throw new E('Insufficient checking balance.');if(a>left)throw new E('That is more than the remaining balance ($'+left+').');
 addTx(u.id,'Loan repayment',-a,'chk');l.paid=+(l.paid+a).toFixed(2);if(l.paid>=l.total-0.005)l.status='paid';log(u,`Loan repayment $${a}`)});
def('fdrOpen','cust',(u,b)=>{noFreeze(u);const a=num(b.amt,10),m=+b.months;if(![3,6,12].includes(m))throw new E('Pick a term.');if(a>u.sav)throw new E('Insufficient savings balance.');
 const i=+(a*D.set.fdrApr/100*m/12).toFixed(2);addTx(u.id,`Fixed deposit locked (${m} mo)`,-a,'sav');D.fdrs.push({id:++D.n,uid:u.id,amt:a,rate:D.set.fdrApr,months:m,start:today(),maturity:addM(m),interest:i,status:'active'});log(u,`Fixed deposit $${a} ${m}mo`)});
def('fdrRedeem','cust',(u,b)=>{const f=D.fdrs.find(x=>x.id==b.id&&x.uid==u.id&&x.status==='active');if(!f)throw new E('Not found.',404);const m=f.maturity<=today();
 addTx(u.id,m?'Fixed deposit matured (with interest)':'Fixed deposit closed early (no interest)',m?+(f.amt+f.interest).toFixed(2):f.amt,'sav');f.status='closed';log(u,'Fixed deposit redeemed')});
def('fdrMature','staff',(u,b)=>{need(u,'funds');const f=D.fdrs.find(x=>x.id==b.id);if(!f)throw new E('Not found.',404);owns(u,f.uid);f.maturity=today();log(u,'Matured fixed deposit (demo)')});
def('cardNew','cust',u=>{if(D.cards.some(c=>c.uid==u.id&&c.status!=='closed'))throw new E('You already have a card.');const r=n=>String(crypto.randomInt(0,10**n)).padStart(n,'0');
 D.cards.push({id:++D.n,uid:u.id,num:'4000'+r(12),cvv:r(3),exp:addM(36).slice(5,7)+'/'+addM(36).slice(2,4),status:'active'});log(u,'Created virtual card')});
def('cardToggle','cust',(u,b)=>{const c=D.cards.find(x=>x.id==b.id&&x.uid==u.id);if(!c)throw new E('Not found.',404);if(c.status==='blocked')throw new E('This card was blocked by the bank. Please contact support.');c.status=c.status==='active'?'frozen':'active'});
def('cardSpend','cust',(u,b)=>{noFreeze(u);const c=D.cards.find(x=>x.id==b.id&&x.uid==u.id);if(!c||c.status!=='active')throw new E('Card is not active.');const a=num(b.amt);if(a>u.chk)throw new E('Insufficient checking balance.');addTx(u.id,'Card purchase: '+(str(b.merchant,40)||'Merchant'),-a,'chk')});
def('cardBlock','staff',(u,b)=>{need(u,'users');const c=D.cards.find(x=>x.id==b.id);if(!c)throw new E('Not found.',404);owns(u,c.uid);c.status=c.status==='blocked'?'active':'blocked';note(c.uid,`Your card was ${c.status==='blocked'?'blocked':'unblocked'} by the bank.`);log(u,'Card '+c.status)});
def('ticketNew','cust',(u,b)=>{const s=str(b.subject,100),t=str(b.text,1500);if(!s||!t)throw new E('Subject and message are required.');D.tickets.unshift({id:++D.n,uid:u.id,subject:s,status:'open',msgs:[{by:u.name,role:'customer',text:t,at:new Date().toISOString()}]})});
def('ticketReply','any',(u,b)=>{const t=D.tickets.find(x=>x.id==b.id);if(!t)throw new E('Not found.',404);const x=str(b.text,1500);if(!x)throw new E('Write a message.');
 if(u.role==='customer'){if(t.uid!==u.id)throw new E('Not allowed.',403);t.status='open'}else{need(u,'tickets');owns(u,t.uid);t.status='answered';note(t.uid,'Support replied to your ticket: '+t.subject)}
 t.msgs.push({by:u.name,role:u.role==='customer'?'customer':'staff',text:x,at:new Date().toISOString()})});
def('ticketClose','staff',(u,b)=>{need(u,'tickets');const t=D.tickets.find(x=>x.id==b.id);if(!t)throw new E('Not found.',404);owns(u,t.uid);t.status='closed'});
def('notesRead','cust',u=>{D.notes.forEach(n=>{if(n.uid===u.id)n.read=true})});
def('broadcast','staff',(u,b)=>{need(u,'users');const t=str(b.text,500);if(!t)throw new E('Write a message.');const ids=b.to==='all'?scope(u).map(c=>c.id):[owns(u,b.to).id];ids.forEach(id=>note(id,t));log(u,`Message sent to ${ids.length} customer(s)`)});
def('tplSave','staff',(u,b)=>{need(u,'freeze');const n=str(b.name,40);if(!n||!str(b.title)||!str(b.body))throw new E('Template needs a name, title and message.');D.templates.push({id:++D.n,ownerId:u.id,name:n,head:str(b.head,80),title:str(b.title,120),body:str(b.body,2000)})});
def('tplDel','staff',(u,b)=>{D.templates=D.templates.filter(t=>!(t.id==b.id&&(u.role==='super'||t.ownerId==u.id)))});
def('subPerms','super',(u,b)=>{const s=U(b.id);if(!s||s.role!=='sub')throw new E('Not found.',404);s.perms=Object.fromEntries(PERMS.map(k=>[k,!!(b.perms||{})[k]]));log(u,'Updated permissions for '+s.username)});

// ===== Stage 3 =====
function purge(id){const u=U(id);if(!u)return;kill(id);if(u.role==='sub'){const sp=D.users.find(x=>x.role==='super');D.users.forEach(c=>{if(c.ownerId==id)c.ownerId=sp.id})}
 D.users=D.users.filter(x=>x.id!=id);['tx','reqs','cards','loans','fdrs','tickets','notes','ext'].forEach(k=>{D[k]=D[k].filter(x=>x.uid!=id)});
 D.templates=D.templates.filter(t=>t.ownerId!=id);Object.keys(D.files).forEach(k=>{if(D.files[k].uid==id)delete D.files[k]})}
function sweep(){const h=D.set.idleHours;if(!h)return;const cut=Date.now()-h*36e5;const dead=D.users.filter(u=>!u.activated&&u.role!=='super'&&u.created&&u.created<cut);
 dead.forEach(u=>purge(u.id));if(dead.length){D.audit.unshift({at:new Date().toISOString(),by:'system',m:`Auto-removed ${dead.length} unactivated account(s)`});save()}}
const qn=x=>{x=Number(x);if(!Number.isFinite(x)||x<=0||x>1e12)throw new E('Enter a valid amount.');return Math.round(x*1e8)/1e8};
const needKyc=u=>{if(u.kyc.s!=='approved')throw new E('KYC approval required for crypto.')};
def('editMe','any',(u,b)=>{const n=str(b.name,80);if(!n)throw new E('Name is required.');u.name=n;u.email=str(b.email,80);u.phone=str(b.phone,30);if(u.role==='customer'){u.dob=str(b.dob,12);u.address=str(b.address,160)}log(u,'Edited own profile')});
def('changePassword','any',(u,b)=>{if(!check(String(b.cur||''),u.pw))throw new E('Current password is incorrect.');if(String(b.pw||'').length<6)throw new E('New password must be at least 6 characters.');u.pw=hash(String(b.pw));log(u,'Changed password')});
def('extAdd','cust',(u,b)=>{const bank=str(b.bank,60),rt=String(b.routing||'').trim(),ac=String(b.acct||'').trim();if(!bank)throw new E('Enter the bank name.');if(!/^\d{9}$/.test(rt))throw new E('Routing number must be 9 digits.');if(!/^\d{4,17}$/.test(ac))throw new E('Account number must be 4-17 digits.');
 if(D.ext.filter(e=>e.uid==u.id).length>=10)throw new E('Maximum 10 external accounts.');D.ext.push({id:++D.n,uid:u.id,bank,routing:rt,acct:ac,type:b.type==='Savings'?'Savings':'Checking',nick:str(b.nick,40),status:'verified'});log(u,'Added external account')});
def('extDel','cust',(u,b)=>{D.ext=D.ext.filter(e=>!(e.id==b.id&&e.uid==u.id))});
def('convert','cust',(u,b)=>{noFreeze(u);needKyc(u);const P=D.set.prices,fa=b.from,ta=b.to;if(fa===ta||!(fa==='USD'||P[fa])||!(ta==='USD'||P[ta]))throw new E('Pick two different assets.');
 const a=fa==='USD'?num(b.amt):qn(b.amt),px=x=>x==='USD'?1:P[x],have=fa==='USD'?u.cry:(u.hold[fa]||0);if(a>have+1e-12)throw new E('Insufficient '+fa+' balance.');
 const usd=a*px(fa),fee=+(usd*D.set.cryptoPct/100).toFixed(2),out=(usd-fee)/px(ta);
 if(fa==='USD')u.cry=+(u.cry-a).toFixed(2);else u.hold[fa]=+((u.hold[fa]||0)-a).toFixed(8);
 if(ta==='USD')u.cry=+(u.cry+out).toFixed(2);else u.hold[ta]=+((u.hold[ta]||0)+out).toFixed(8);
 const d=+((fa==='USD'?-a:0)+(ta==='USD'?out:0)).toFixed(2),f2=x=>x==='USD'?2:8;
 D.tx.unshift({id:++D.n,uid:u.id,date:today(),desc:`Convert ${a.toFixed(f2(fa))} ${fa} to ${out.toFixed(f2(ta))} ${ta} (fee $${fee})`,amt:d,acct:'cry',kind:'crypto',status:'posted',noBal:true});log(u,`Convert ${fa}>${ta}`)});
def('csend','cust',(u,b)=>{noFreeze(u);needKyc(u);const as=b.asset,P=D.set.prices;if(!P[as])throw new E('Pick an asset.');const q=qn(b.qty),addr=str(b.addr,90);
 if(addr.length<10)throw new E('Enter a valid wallet address.');if(q>(u.hold[as]||0)+1e-12)throw new E('Insufficient '+as+' balance.');
 const fee=q*D.set.cryptoPct/100;u.hold[as]=+((u.hold[as]||0)-q).toFixed(8);const id=++D.n;
 D.tx.unshift({id,uid:u.id,date:today(),desc:`Send ${q} ${as} to ${addr.slice(0,12)}... (pending)`,amt:0,acct:'cry',kind:'crypto',status:'pending',noBal:true});
 D.reqs.unshift({id:++D.n,uid:u.id,kind:'CSEND',amt:+(q*P[as]).toFixed(2),fee:+(fee*P[as]).toFixed(2),rcp:`${q} ${as} to ${addr}`,asset:as,qty:q,s:'pending',date:today(),ids:[id]});log(u,`Crypto send ${q} ${as}`)});
def('adjustAsset','staff',(u,b)=>{need(u,'funds');const c=owns(u,b.id);if(!D.set.prices[b.asset])throw new E('Bad asset.');const q=qn(b.qty),sg=b.dir<0?-1:1;
 if(sg<0&&q>(c.hold[b.asset]||0)+1e-12)throw new E('Customer does not have that much '+b.asset+'.');c.hold[b.asset]=+((c.hold[b.asset]||0)+sg*q).toFixed(8);if(sg>0)c.activated=true;
 D.tx.unshift({id:++D.n,uid:c.id,date:today(),desc:`${sg>0?'Received':'Withdrawn'} ${q} ${b.asset}: ${str(b.desc,80)||'Admin adjustment'}`,amt:0,acct:'cry',kind:'crypto',status:'posted',noBal:true});log(u,`${sg>0?'Added':'Subtracted'} ${q} ${b.asset} for ${c.username}`)});
def('importTx','staff',(u,b)=>{need(u,'import');const c=owns(u,b.id),apply=!!b.apply;const lines=String(b.csv||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 if(!lines.length)throw new E('Paste or upload some transactions first.');if(lines.length>5000)throw new E('Maximum 5000 lines per import.');
 const iso=s=>{let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(m)return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?`${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`:null};
 const errs=[],rows=[];
 lines.forEach((l,i)=>{const m=l.match(/^([^,]+),(.*),\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*(chk|sav|cry))?$/i);if(!m){if(i>0||/\d/.test(l.split(',')[0]))errs.push('line '+(i+1));return}
  const d=iso(m[1].trim());if(!d||isNaN(new Date(d))){errs.push('line '+(i+1)+' (date)');return}rows.push({d,desc:str(m[2],100),amt:+(+m[3]).toFixed(2),acct:(m[4]||'chk').toLowerCase()})});
 rows.forEach(r=>{D.tx.push({id:++D.n,uid:c.id,date:r.d,desc:r.desc,amt:r.amt,acct:r.acct,kind:r.acct==='cry'?'crypto':'bank',status:'posted',imported:true,noBal:!apply});if(apply){c[r.acct]=+(c[r.acct]+r.amt).toFixed(2);if(r.amt>0)c.activated=true}});
 log(u,`Imported ${rows.length} historical transaction(s) for ${c.username}${apply?' (applied to balances)':''}`);return{imported:rows.length,skipped:errs.length,errors:errs.slice(0,5)}});
def('subSignup','pub',(_,b)=>{const un=str(b.username,20).toLowerCase(),pw=String(b.password||''),m=+b.months;if(!/^[a-z0-9_]{3,20}$/.test(un))throw new E('Username: 3-20 letters, numbers or underscore.');
 if(pw.length<6)throw new E('Password must be at least 6 characters.');if(!str(b.name))throw new E('Full name is required.');if(![1,3,6,12].includes(m))throw new E('Choose a plan.');if(D.users.some(v=>v.username===un))throw new E('That username is taken.');
 mk({role:'sub',username:un,pw,name:str(b.name,80),email:str(b.email,80),phone:str(b.phone,30),active:false,pendingPay:true,activated:false,plan:m,perms:allPerms()});
 D.audit.unshift({at:new Date().toISOString(),by:un,m:`Sub-admin sign-up (${m} mo plan) awaiting payment`});return{payInfo:D.set.payInfo,hours:D.set.idleHours}});
def('subConfirm','super',(u,b)=>{const s=U(b.id);if(!s||s.role!=='sub'||!s.pendingPay)throw new E('Not found.',404);s.pendingPay=false;s.active=true;s.activated=true;s.expires=addM(s.plan||1);log(u,'Confirmed payment for sub-admin '+s.username)});
def('subDel','super',(u,b)=>{const s=U(b.id);if(!s||s.role!=='sub')throw new E('Not found.',404);const n=s.username;purge(s.id);log(u,'Deleted sub-admin '+n)});

const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const send=(res,c,o)=>{res.writeHead(c,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(o))};
const body=(req,lim=1e5)=>new Promise((ok,no)=>{let d='';req.on('data',c=>{d+=c;if(d.length>lim){no(new E('Too large',413));req.destroy()}});req.on('end',()=>{try{ok(d?JSON.parse(d):{})}catch{no(new E('Bad JSON'))}})});
const handler=async(req,res)=>{try{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
 if(req.method==='POST'&&req.url.startsWith('/api/')){const a=A[req.url.slice(5).split('?')[0]];if(!a)return send(res,404,{error:'Not found'});
  const sid=((req.headers.cookie||'').match(/sid=(\w+)/)||[])[1];const u=U(sess.get(sid));const b=await body(req,req.url==='/api/kyc'?3e6:1e5);
  if(a.lvl!=='pub'){if(!u)return send(res,401,{error:'Please log in.'});
   if(!u.active)return send(res,403,{error:'Account deactivated.'});
   if(u.role==='sub'&&u.expires<today())return send(res,403,{error:'Your Sub-Admin access has expired. Contact the Super Admin to renew it.',expired:true});
   if((a.lvl==='staff'&&u.role==='customer')||(a.lvl==='super'&&u.role!=='super')||(a.lvl==='cust'&&u.role!=='customer'))return send(res,403,{error:'Not allowed.'})}
  const out=a.fn(u,b,res,sid)||{ok:1};if(req.url!=='/api/state')save();return send(res,200,out)}
 if(req.method==='GET'&&req.url.startsWith('/files/')){const f=D.files[req.url.slice(7).split('?')[0]],sid=((req.headers.cookie||'').match(/sid=(\w+)/)||[])[1],u=U(sess.get(sid));let okk=false;
  if(f&&u&&u.active){if(u.id===f.uid||u.role==='super')okk=true;else if(u.role==='sub'&&u.expires>=today()){const c=U(f.uid);okk=!!c&&c.ownerId==u.id&&!(u.perms&&u.perms.kyc===false)}}
  if(!okk){res.writeHead(404);return res.end('Not found')}const m=f.data.match(/^data:(image\/\w+);base64,(.*)$/);res.writeHead(200,{'Content-Type':m[1],'Cache-Control':'private, no-store'});return res.end(Buffer.from(m[2],'base64'))}
 let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(__dirname,'public',path.normalize(p));
 if(!f.startsWith(path.join(__dirname,'public'))||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('Not found')}
 res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
}catch(e){if(e instanceof E)return send(res,e.code,{error:e.message,...e.extra});console.error(e);send(res,500,{error:'Server error'})}};init().then(()=>http.createServer(handler).listen(PORT,()=>console.log('Harbor Demo Bank on http://localhost:'+PORT)));
