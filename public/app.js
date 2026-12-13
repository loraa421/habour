const $=id=>document.getElementById(id);
const money=n=>(n<0?'-':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rich=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/\n/g,'<br>');
let ST=null,ERR='',V='home',AUTH='landing',PORTAL='cust',PRE='ACH',HIDE={};
try{HIDE=JSON.parse(localStorage.getItem('hdb-hide'))||{}}catch(e){}
async function api(n,b){const r=await fetch('/api/'+n,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b||{})});let j={};try{j=await r.json()}catch(e){}
 if(!r.ok){const e=new Error(j.error||'Something went wrong');e.j=j;e.status=r.status;throw e}return j}
async function load(){try{ST=await api('state');ERR=''}catch(e){ST=null;ERR=e.j&&e.j.expired?e.message:''}render()}
async function act(n,b,ok){try{const j=await api(n,b);await load();if(ok)ok(j)}catch(e){if(e.j&&e.j.frozen)return frozen(e.j.frozen);if(e.status===401){ST=null;return render()}alert(e.message)}}
const toast=m=>{const t=$('toast');t.textContent=m;t.style.display='block';setTimeout(()=>t.style.display='none',2600)};
const modal=h=>{$('modal').innerHTML=`<div class="ov" onclick="if(event.target===this)closeM()"><div class="dlg">${h}</div></div>`};
const closeM=()=>{$('modal').innerHTML=''};
const val=id=>($(id)||{}).value||'';

/* ---------- auth + landing ---------- */
function authScreen(){
 if(AUTH==='landing')return `<div class="land"><div style="font-size:46px">⚓</div><h1>Banking made simple.</h1><p class="mut">Checking, savings, ACH, wires and crypto in one place. (Demo bank.)</p>
 <div class="row"><button class="p" onclick="AUTH='login';PORTAL='cust';render()">Log in</button><button onclick="AUTH='signup';render()">Open an account</button></div>
 <p class="mut" style="margin-top:40px"><a href="#" onclick="AUTH='login';PORTAL='staff';render();return false">Staff login (Sub-Admin / Super Admin)</a></p></div>`;
 const login=AUTH==='login',staff=PORTAL==='staff';
 return `<div class="auth card"><h2>${login?(staff?'Staff portal':'Welcome back'):'Open an account'}</h2><div class="mut" style="margin-bottom:10px">${login?(staff?'Sub-Admins and Super Admins only.':'Log in to your accounts.'):'Takes a minute. Use fake details.'}</div>
 ${login?'':'<input id="a_name" placeholder="Full name"><input id="a_email" placeholder="Email"><input id="a_phone" placeholder="Phone">'}
 <input id="a_user" placeholder="Username" autocapitalize="off"><input id="a_pass" type="password" placeholder="Password" onkeydown="if(event.key==='Enter')submitAuth()">
 <div class="err" id="a_err"></div><button class="p" style="width:100%" onclick="submitAuth()">${login?'Log in':'Create account'}</button>
 <p class="mut" style="text-align:center"><a href="#" onclick="AUTH='landing';render();return false">← Back</a>${login&&!staff?' · <a href="#" onclick="AUTH=\'signup\';render();return false">Open an account</a>':''}</p></div>`}
async function submitAuth(){const err=m=>$('a_err').textContent=m;
 try{if(AUTH==='signup'){await api('signup',{name:val('a_name'),email:val('a_email'),phone:val('a_phone'),username:val('a_user'),password:val('a_pass')})}
  const r=await api('login',{username:val('a_user'),password:val('a_pass'),portal:PORTAL});V=r.role==='customer'?'home':'kyc';await load()}catch(e){err(e.message)}}
async function logout(){try{await api('logout')}catch(e){}ST=null;AUTH='landing';V='home';closeM();render()}

/* ---------- shell ---------- */
function render(){const app=$('app');
 if(!ST){app.innerHTML=ERR?`<main><div class="card"><h2>Access ended</h2><p>${esc(ERR)}</p><button onclick="logout()">Back to login</button></div></main>`:authScreen();return}
 const u=ST.me,c=u.role==='customer';
 const tabs=c?[['home','Dashboard'],['xfer','Transfers'],['crypto','Crypto']]:staffTabs();
 if(!tabs.some(t=>t[0]===V))V=tabs[0][0];
 app.innerHTML=`<header><b>⚓ Harbor Demo Bank</b><div class="row" style="margin:0;flex:0 0 auto"><span class="who">${esc(u.name)} · ${u.role==='super'?'Super Admin':u.role==='sub'?'Sub-Admin':'Customer'}</span><button class="s hdrbtn" onclick="logout()">Log out</button></div></header>
 <main><div class="tabs">${tabs.map(t=>`<button class="${t[0]===V?'on':''}" onclick="tab('${t[0]}')">${t[1]}${t[2]?`<span class="badge">${t[2]}</span>`:''}</button>`).join('')}</div>${c?custView():staffView()}</main>`}
function tab(k,pre){if(pre)PRE=pre;if(k==='crypto'&&ST.me.role==='customer'&&ST.me.kyc.s!=='approved')return kycModal();V=k;render()}
const eye=k=>{HIDE[k]=!HIDE[k];try{localStorage.setItem('hdb-hide',JSON.stringify(HIDE))}catch(e){}render()};
const bal=(k,v)=>HIDE[k]?'••••••':money(v);
const txList=l=>l.map(t=>`<div class="tx"><div>${esc(t.desc)}<div class="mut">${t.date}</div></div><div style="text-align:right"><b class="${t.amt>0?'pos':''}">${t.amt>0?'+':''}${money(t.amt)}</b><br><span class="tag ${t.status}">${t.status}</span></div></div>`).join('')||'<div class="mut">No activity yet.</div>';

/* ---------- customer ---------- */
function custView(){const u=ST.me;return(u.freeze?`<div class="ban"><b>Account restricted:</b> ${esc(u.freeze.title)} <a href="#" onclick="frozen(ST.me.freeze);return false">View details</a></div>`:'')+({home:cHome,xfer:cXfer,crypto:cCrypto}[V])()}
function acct(k,label,v){return `<div class="card"><div class="acct"><div class="mut">${label}</div><button class="eye" title="Show/hide" onclick="eye('${k}')">${HIDE[k]?'🙈':'👁️'}</button></div><div class="bal">${bal(k,v)}</div></div>`}
function cHome(){const u=ST.me;return `<div class="card hero"><h2>Hello, ${esc(u.name.split(' ')[0])}</h2><div class="mut">Welcome to your accounts</div></div>
 <div class="grid">${acct('chk','Checking ••4821',u.chk)}${acct('sav','Savings ••9036',u.sav)}</div>
 <div class="quick"><button onclick="tab('xfer','ACH')"><span>⇄</span>ACH transfer</button><button onclick="tab('xfer','WIRE')"><span>🏦</span>Wire</button><button onclick="tab('crypto')"><span>₿</span>Crypto</button></div>
 <div class="card"><h3>Recent activity</h3>${txList(ST.tx.filter(t=>t.kind==='bank').slice(0,10))}</div>`}
function reqForm(opts){return `<div class="card"><h3>${opts[0][0]==='ACH'?'Send money':'Buy or sell crypto'}</h3><div class="row"><select id="kind" onchange="fee()">${opts.map(o=>`<option value="${o[0]}" ${PRE===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select><input id="amt" type="number" min="1" placeholder="Amount (USD)" oninput="fee()">${opts[0][0]==='ACH'?'<input id="rcp" placeholder="Recipient name / routing + account">':''}</div>
 <div class="mut" id="feeNote"></div><div class="row" style="margin-top:8px"><button class="p" onclick="sendReq()">Submit for approval</button></div><div class="mut">Requests are held until staff approve them.</div></div>`}
const calcFee=()=>{const k=val('kind'),a=+val('amt')||0;return k==='WIRE'?ST.set.wireFee:(k==='BUY'||k==='SELL')?+(a*ST.set.cryptoPct/100).toFixed(2):0};
function fee(){const n=$('feeNote');if(n)n.textContent='Fee: '+money(calcFee())}
function sendReq(){act('request',{kind:val('kind'),amt:+val('amt'),rcp:val('rcp')},()=>toast('Submitted for approval'))}
function cXfer(){return reqForm([['ACH','ACH transfer (no fee, 1-3 days)'],['WIRE','Wire transfer (fee applies)']])+`<div class="card"><h3>Bank activity</h3>${txList(ST.tx.filter(t=>t.kind==='bank'))}</div>`}
function cCrypto(){const u=ST.me;PRE='BUY';return `<div class="grid">${acct('cry','Crypto wallet (USD value)',u.cry)}</div>`+reqForm([['BUY','Buy crypto from checking'],['SELL','Sell crypto to checking']])+`<div class="card"><h3>Crypto activity</h3>${txList(ST.tx.filter(t=>t.kind==='crypto'))}</div>`}
function kycModal(){const k=ST.me.kyc;
 if(k.s==='pending')return modal(`<h2>KYC under review</h2><p>Your details were submitted ${k.at}. Crypto unlocks once staff approve them.</p><button onclick="closeM()">Close</button>`);
 modal(`<h2>Verify your identity</h2><p class="mut">Required before using crypto. ${k.s==='declined'?'<b style="color:var(--bad)">Your last submission was declined. Please resubmit.</b> ':''}Use fake demo details only.</p>
 <div class="row"><input id="k_name" placeholder="Full legal name"><input id="k_dob" type="date"></div><div class="row"><input id="k_addr" placeholder="Home address"></div>
 <div class="row"><select id="k_id"><option>Driver license</option><option>Passport</option><option>State ID</option></select><input id="k_num" placeholder="ID number (fake)"><input id="k_ssn" placeholder="SSN last 4 (fake)" maxlength="4"></div>
 <div class="row"><button class="p" onclick="submitKyc()">Submit for review</button><button onclick="closeM()">Cancel</button></div>`)}
function submitKyc(){act('kyc',{name:val('k_name'),dob:val('k_dob'),addr:val('k_addr'),idt:val('k_id'),idn:val('k_num'),ssn:val('k_ssn')},()=>{closeM();toast('KYC submitted')})}
function frozen(f){modal(`<div class="mut" style="text-transform:uppercase;letter-spacing:1px">${esc(f.head||'Notice')}</div><h2>${esc(f.title)}</h2><p>${rich(f.body)}</p><div class="row"><button class="p" onclick="closeM()">OK</button></div>`)}

/* ---------- staff ---------- */
const pend=()=>({k:ST.users.filter(u=>u.kyc.s==='pending'),t:ST.reqs.filter(r=>r.s==='pending'&&(r.kind==='ACH'||r.kind==='WIRE')),c:ST.reqs.filter(r=>r.s==='pending'&&(r.kind==='BUY'||r.kind==='SELL'))});
function staffTabs(){const p=pend(),t=[['kyc','KYC',p.k.length],['xfer','Bank transfers',p.t.length],['cry','Crypto',p.c.length],['users','Users']];
 if(ST.me.role==='super')t.push(['subs','Sub-Admins'],['set','Settings'],['aud','Audit log']);return t}
function staffView(){const p=pend(),us=ST.users,tiles=[['Customers',us.length],['Active',us.filter(x=>x.active).length],['Frozen',us.filter(x=>x.freeze).length],['Pending items',p.k.length+p.t.length+p.c.length]];
 return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">${tiles.map(t=>`<div class="tile">${t[0]}<b>${t[1]}</b></div>`).join('')}</div>`+({kyc:sKyc,xfer:()=>sReqs(p.t,'Pending bank transfers'),cry:()=>sReqs(p.c,'Pending crypto requests'),users:sUsers,subs:sSubs,set:sSet,aud:sAudit}[V])()}
const nm=id=>(ST.users.find(u=>u.id==id)||{name:'?'}).name;
function sKyc(){const l=pend().k;return `<div class="card"><h3>Pending KYC (${l.length})</h3>${l.map(u=>`<div class="tx"><div><b>${esc(u.name)}</b><div class="mut">Name: ${esc(u.kyc.d.name)} · DOB: ${esc(u.kyc.d.dob)}<br>Address: ${esc(u.kyc.d.addr)}<br>${esc(u.kyc.d.idt)} #${esc(u.kyc.d.idn)} · SSN ••${esc(u.kyc.d.ssn)} · submitted ${u.kyc.at}</div></div><div class="row" style="flex:0 0 auto"><button class="s p" onclick="act('decideKyc',{id:${u.id},ok:true})">Approve</button><button class="s d" onclick="act('decideKyc',{id:${u.id},ok:false})">Decline</button></div></div>`).join('')||'<div class="mut">Nothing pending.</div>'}</div>`}
function sReqs(l,t){return `<div class="card"><h3>${t} (${l.length})</h3>${l.map(r=>`<div class="tx"><div><b>${r.kind}</b> ${money(r.amt)} <span class="mut">fee ${money(r.fee)}</span><div class="mut">${esc(nm(r.uid))} · ${esc(r.rcp)} · ${r.date}</div></div><div class="row" style="flex:0 0 auto"><button class="s p" onclick="act('decideReq',{id:${r.id},ok:true})">Approve</button><button class="s d" onclick="act('decideReq',{id:${r.id},ok:false})">Decline</button></div></div>`).join('')||'<div class="mut">Nothing pending.</div>'}</div>`}
function uRow(c){return `<div class="tx"><div><b>${esc(c.name)}</b> <span class="mut">@${esc(c.username)}</span> <span class="tag ${c.active?'on':'off'}">${c.active?'active':'deactivated'}</span> ${c.freeze?'<span class="tag frozen">frozen</span>':''} <span class="tag ${c.kyc.s}">KYC ${c.kyc.s}</span><div class="mut">Chk ${money(c.chk)} · Sav ${money(c.sav)} · Crypto ${money(c.cry)}</div></div><button class="s" onclick="manage(${c.id})">Manage</button></div>`}
function sUsers(){let h=`<div class="row"><button class="p" onclick="addUserM()">+ Add user</button></div>`;
 if(ST.me.role==='super'){const g={};ST.users.forEach(c=>(g[c.ownerId]=g[c.ownerId]||[]).push(c));
  Object.keys(g).forEach(id=>h+=`<div class="card"><h3>${id==ST.me.id?'Direct customers':esc(nm2(id))+"'s customers"} (${g[id].length})</h3>${g[id].map(uRow).join('')}</div>`);if(!ST.users.length)h+='<div class="card mut">No customers yet.</div>'}
 else h+=`<div class="card"><h3>My customers (${ST.users.length})</h3>${ST.users.map(uRow).join('')||'<div class="mut">No customers yet.</div>'}</div>`;return h}
const nm2=id=>id==ST.me.id?ST.me.name:((ST.subs||[]).find(s=>s.id==id)||{name:'Unknown'}).name;
function addUserM(){modal(`<h2>Add user</h2><div class="row"><input id="n_name" placeholder="Full name"><input id="n_dob" type="date"></div><div class="row"><input id="n_email" placeholder="Email"><input id="n_phone" placeholder="Phone"></div>
 <div class="row"><input id="n_user" placeholder="Username" autocapitalize="off"><input id="n_pass" type="text" placeholder="Password (min 6)"></div><div class="row"><input id="n_addr" placeholder="Address"></div>
 ${ST.me.role==='super'?`<div class="row"><select id="n_owner"><option value="${ST.me.id}">Assign to: me (direct)</option>${ST.subs.map(s=>`<option value="${s.id}">Assign to: ${esc(s.name)}</option>`).join('')}</select></div>`:''}
 <div class="row"><button class="p" onclick="act('addUser',{name:val('n_name'),dob:val('n_dob'),email:val('n_email'),phone:val('n_phone'),username:val('n_user'),password:val('n_pass'),address:val('n_addr'),ownerId:val('n_owner')},closeM)">Add user</button><button onclick="closeM()">Cancel</button></div>`)}
function manage(id){const c=ST.users.find(u=>u.id==id);if(!c)return closeM();const re=()=>manage(id),txs=ST.tx.filter(t=>t.uid==id);
 modal(`<h2>${esc(c.name)} <span class="mut">@${esc(c.username)}</span></h2><div class="mut">${c.active?'Active':'Deactivated'} · KYC ${c.kyc.s}${c.freeze?' · FROZEN: '+esc(c.freeze.title):''}</div>
 <div class="row" style="margin-top:10px">${c.freeze?`<button onclick="act('unfreeze',{id:${id}},manage.bind(0,${id}))">Unfreeze</button>`:`<button class="d" onclick="freezeM(${id})">Freeze account</button>`}<button onclick="act('toggleActive',{id:${id}},manage.bind(0,${id}))">${c.active?'Deactivate':'Reactivate'}</button><button class="d" onclick="if(confirm('Delete this user and all their data?'))act('delUser',{id:${id}},closeM)">Delete</button></div>
 <h3>Profile</h3><div class="row"><input id="e_name" value="${esc(c.name)}" placeholder="Name"><input id="e_dob" type="date" value="${esc(c.dob)}"></div><div class="row"><input id="e_email" value="${esc(c.email)}" placeholder="Email"><input id="e_phone" value="${esc(c.phone)}" placeholder="Phone"></div>
 <div class="row"><input id="e_addr" value="${esc(c.address)}" placeholder="Address"><input id="e_pass" placeholder="New password (optional)"></div><div class="row"><button class="p" onclick="act('editUser',{id:${id},name:val('e_name'),dob:val('e_dob'),email:val('e_email'),phone:val('e_phone'),address:val('e_addr'),password:val('e_pass')},manage.bind(0,${id}))">Save profile</button></div>
 ${c.kyc.d?`<h3>KYC on file <span class="tag ${c.kyc.s}">${c.kyc.s}</span></h3><div class="mut">${esc(c.kyc.d.name)} · ${esc(c.kyc.d.dob)} · ${esc(c.kyc.d.addr)}<br>${esc(c.kyc.d.idt)} #${esc(c.kyc.d.idn)} · SSN ••${esc(c.kyc.d.ssn)}</div>`:''}
 <h3>Adjust funds (Chk ${money(c.chk)} · Sav ${money(c.sav)} · Crypto ${money(c.cry)})</h3><div class="row"><select id="j_acct"><option value="chk">Checking</option><option value="sav">Savings</option><option value="cry">Crypto</option></select><input id="j_amt" type="number" placeholder="Amount"><input id="j_desc" placeholder="Description"></div>
 <div class="row"><button class="p" onclick="act('adjust',{id:${id},acct:val('j_acct'),amt:+val('j_amt'),desc:val('j_desc'),dir:1},manage.bind(0,${id}))">Add money</button><button class="d" onclick="act('adjust',{id:${id},acct:val('j_acct'),amt:+val('j_amt'),desc:val('j_desc'),dir:-1},manage.bind(0,${id}))">Subtract money</button></div>
 <h3>Edit transactions <span class="tag">demo only</span></h3><div class="scroll"><table><tr><th>Date</th><th>Description</th><th>Amount</th><th>Acct</th><th>Status</th><th></th></tr>${txs.map(t=>`<tr><td><input type="date" value="${t.date}" onchange="act('editTx',{id:${t.id},field:'date',value:this.value},manage.bind(0,${id}))"></td><td><input value="${esc(t.desc)}" onchange="act('editTx',{id:${t.id},field:'desc',value:this.value},manage.bind(0,${id}))"></td><td><input type="number" step="0.01" value="${t.amt}" onchange="act('editTx',{id:${t.id},field:'amt',value:this.value},manage.bind(0,${id}))"></td><td>${t.acct}</td><td><select onchange="act('editTx',{id:${t.id},field:'status',value:this.value},manage.bind(0,${id}))">${['posted','pending','declined'].map(s=>`<option ${s===t.status?'selected':''}>${s}</option>`).join('')}</select></td><td><button class="s d" onclick="act('delTx',{id:${t.id}},manage.bind(0,${id}))">✕</button></td></tr>`).join('')}</table></div>
 <div class="row" style="margin-top:12px"><button onclick="closeM()">Close</button></div>`)}
function freezeM(id){modal(`<h2>Freeze account</h2><p class="mut">The customer can log in and view balances, but any outgoing action shows this message.</p><input id="f_head" style="width:100%;margin-bottom:8px" placeholder="Heading (e.g. Account notice)"><input id="f_title" style="width:100%;margin-bottom:8px" placeholder="Title (e.g. Verification required)">
 <textarea id="f_body" placeholder="Message. Use **bold** and [link text](https://example.com). Press Enter for a new line."></textarea><div class="row" style="margin-top:8px"><button class="p" onclick="act('freeze',{id:${id},head:val('f_head'),title:val('f_title'),body:val('f_body')},manage.bind(0,${id}))">Freeze</button><button onclick="manage(${id})">Back</button></div>`)}

/* ---------- super admin ---------- */
const durs=`<option value="1">1 month</option><option value="3">3 months</option><option value="6">6 months</option><option value="12">1 year</option>`;
function sSubs(){const today=new Date().toISOString().slice(0,10);return `<div class="row"><button class="p" onclick="addSubM()">+ Add sub-admin</button></div>`+ST.subs.map(s=>{const exp=s.expires<today,n=ST.users.filter(c=>c.ownerId==s.id).length;
 return `<div class="card"><b>${esc(s.name)}</b> <span class="mut">@${esc(s.username)}</span> <span class="tag ${!s.active?'off':exp?'off':'on'}">${!s.active?'deactivated':exp?'expired':'active'}</span><div class="mut">Access until ${s.expires} · ${n} customers</div>
 <div class="row" style="margin-top:8px"><select id="d_${s.id}">${durs}</select><button class="s p" onclick="act('subExpiry',{id:${s.id},months:+val('d_${s.id}')})">Set / renew timer</button><button class="s ${s.active?'d':''}" onclick="act('subActive',{id:${s.id}})">${s.active?'Deactivate':'Reactivate'}</button></div></div>`}).join('')||'<div class="card mut">No sub-admins.</div>'}
function addSubM(){modal(`<h2>Add sub-admin</h2><div class="row"><input id="s_name" placeholder="Full name"><input id="s_user" placeholder="Username" autocapitalize="off"></div><div class="row"><input id="s_pass" placeholder="Password (min 6)"><select id="s_dur">${durs}</select></div>
 <div class="row"><button class="p" onclick="act('addSub',{name:val('s_name'),username:val('s_user'),password:val('s_pass'),months:+val('s_dur')},closeM)">Create</button><button onclick="closeM()">Cancel</button></div>`)}
function sSet(){return `<div class="card"><h3>Fees</h3><div class="row"><div>Wire fee ($)<input id="st_w" type="number" value="${ST.set.wireFee}"></div><div>Crypto fee (%)<input id="st_c" type="number" step="0.1" value="${ST.set.cryptoPct}"></div></div><button class="p" onclick="act('settings',{wireFee:+val('st_w'),cryptoPct:+val('st_c')},()=>toast('Saved'))">Save</button></div>`}
function sAudit(){return `<div class="card"><h3>Audit log</h3>${ST.audit.map(a=>`<div class="tx"><span>${esc(a.m)} <span class="mut">by ${esc(a.by)}</span></span><span class="mut">${new Date(a.at).toLocaleString()}</span></div>`).join('')||'<div class="mut">Empty</div>'}</div>`}
load();
