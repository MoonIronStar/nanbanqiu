/* ===================== 写个名字就加入（#2181 ③，开关 NBQ_NAMES_ON，默认关）=====================
 * /b/<码>：从微信群点进来的人和群主看的同一页。只有球局和座位：点空座位 = 加入（第一次写名字），点自己的座位 = 取消，群主点人 = 移出。
 * 不登录；认人靠服务器发的 cookie，前台只拿到「哪个座位是我的」。数据全部来自 GET /api/names，不进 GAMES，发现页和球局页不受影响。
 * 开着时 /b/ 归这一页，球局单（0650）让位；群主入口在「我的球局」顶部「微信群名单」，那里的「发到微信群」才发这个链接；单场分享不变，仍是 /g/。 */
const NBQ_NAMES_ON=nbqFF('NBQ_NAMES_ON',(()=>{if(typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging')return true;try{return localStorage.getItem('nbq_ff_names')==='1'}catch(_){return false}})());
const NM={code:NBQ_NAMES_ON&&typeof location!=='undefined'&&(location.pathname.match(/\/b\/([a-z0-9]{12})\/?$/)||[])[1]||null,mine:null,data:null,err:'',el:null,seq:0,busy:false,inApp:false,ask:null};
if(NM.code){BD.code=null;if(typeof NBQ_INTRO!=='undefined')NBQ_INTRO.deep=true}   // 从链接进来：不放引导条、不自动问定位
async function nmLoad(){if(!NM.code||!NBQ_NET)return;const seq=++NM.seq,r=await NBQ_NET.get('/api/names',{code:NM.code},ME?undefined:{noauth:true});if(seq!==NM.seq||!NM.code)return;
  const first=!NM.data;if(r.ok){NM.err='';NM.data=r.data}else if(r.status===404){NM.err='gone';NM.data=null}else if(!NM.data)NM.err='net';   // 断网：已经画出来的先留着
  nmRender();if(first&&r.ok)track('board_open',{games:r.data.games.length,own:r.data.own?1:0})}
// 群主自己的码：读完数据先取好，「发到微信群」要在点的那一下同步用上
async function nmMine(){if(!NBQ_NAMES_ON||!ME||!NBQ_NET)return null;if(NM.mine&&NM.mine.id===ME.id)return NM.mine.code;const id=ME.id,r=await NBQ_NET.post('/api/me/board');if(!r.ok||!ME||ME.id!==id)return null;NM.mine={id,code:r.data.code};return r.data.code}
const nmHosted=()=>api.mine().filter(c=>c.isHost&&!c.past&&c.status!=='cancelled'&&c.visibility!=='private'&&!(c.tags||[]).includes('women'));   // 和 GET /api/names 列的一样：没开打的公开场，女生局不列
function nmKeep(){if(NM.code)nmLoad();if(NBQ_NAMES_ON&&ME&&nmHosted().length)nmMine()}
const nmTitle=()=>bdTitle('',{host:{nickname:ME.name},games:bhMine()});
const nmEntry=()=>ME&&NBQ_NET?'<div style="display:flex;justify-content:flex-end;margin:0 0 8px"><button class="btn btn-s" data-nm="own" style="width:auto;height:34px;padding:0 14px;font-size:13px">微信群名单</button></div>':'';
async function nmOwn(){const code=await nmMine();if(!code){toast('没打开，再试一次');return}NM.code=code;NM.inApp=true;NM.data=null;nmBoot()}
function nmCss(){if(document.getElementById('nmCss'))return;const st=document.createElement('style');st.id='nmCss';st.textContent='.nm-page{display:flex;flex-direction:column;color:var(--ink,#1B2620)}.nm-top,.nm-body,.nm-act{width:100%;max-width:520px;margin:0 auto;box-sizing:border-box}.nm-top{padding:calc(6px + env(safe-area-inset-top)) 16px 2px}.nm-top button{display:flex;align-items:center;gap:6px;min-height:44px;border:0;background:none;padding:0;font:inherit;font-weight:800;font-size:16px;color:var(--g,#176B4D);cursor:pointer}.nm-top svg{width:22px;height:22px}.nm-body{flex:1;overflow-y:auto;padding:4px 16px calc(24px + env(safe-area-inset-bottom))}.nm-t{font-size:22px;font-weight:800;margin:4px 4px 14px}.nm-g{background:#fff;border-radius:22px;padding:16px 16px 14px;margin-bottom:12px;box-shadow:0 1px 2px rgba(16,24,40,.04)}.nm-h{display:flex;align-items:center;justify-content:space-between;min-height:28px}.nm-h b{font-size:21px;font-weight:800;letter-spacing:-.01em}.nm-h em{font-style:normal;font-size:13px;color:var(--mut,#5F6D66)}.nm-h button{position:relative;border:0;font:inherit;font-size:13px;font-weight:700;color:#fff;background:var(--g,#176B4D);border-radius:999px;padding:4px 12px;cursor:pointer}.nm-h button::after{content:"";position:absolute;inset:-10px}.nm-p{font-size:14px;color:var(--mut,#5F6D66);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nm-ss{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin-top:14px}.nm-s{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;border:0;background:none;padding:0;font:inherit;font-size:13px;font-weight:600;color:inherit}button.nm-s{cursor:pointer}.nm-s>span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nm-s .av,.nm-s i{width:52px;height:52px;border-radius:50%;flex:none}.nm-s i{display:grid;place-items:center;box-sizing:border-box;border:1.5px dashed #CDD3CD;font-style:normal;font-size:24px;font-weight:500}.nm-s i+span{color:var(--mut,#5F6D66);font-weight:500}.nm-s i.an{border:0;background:#E9ECE9;color:#98A29A}.nm-s i.an svg{width:26px;height:26px}.nm-s.go i{background:var(--g,#176B4D);border:0;color:#fff}.nm-s.go i+span{color:var(--g,#176B4D);font-weight:700}.nm-s.me .av{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--g,#176B4D)}.nm-busy .nm-body{opacity:.6;pointer-events:none}.nm-act{padding:12px 16px calc(12px + env(safe-area-inset-bottom))}.nm-note{text-align:center;color:var(--mut,#5F6D66);font-size:14px;margin:24px 0}.nm-ask{display:flex;flex-direction:column;align-items:center;gap:14px;padding-top:4px}.nm-ask .av,.nm-ask i{width:72px;height:72px;border-radius:50%}.nm-ask i{display:grid;place-items:center;box-sizing:border-box;border:1.5px dashed #BFC6BF;color:#B3BAB3;font-style:normal;font-size:28px}.nm-ask #nmName{width:100%;box-sizing:border-box;text-align:center;font-size:20px!important;font-weight:700;height:52px}.nm-ask .btn[disabled]{opacity:.35}.nm-e{margin:-6px 0 0;font-size:13px;color:var(--red,#D14343)}.nm-e:empty{display:none}';document.head.appendChild(st)}
function nmBoot(){if(!NM.code||NM.el)return;
  nmCss();
  const d=document.getElementById('detail'),el=NM.el=document.createElement('section');el.id='names';
  if(d){el.className='push show nm-page';d.parentNode.insertBefore(el,d)}   // 手机端：和详情同一层，排在它下面
  else{el.className='nm-page';el.style.cssText='position:fixed;inset:0;z-index:50;background:var(--bg,#F2F4F2)';document.body.appendChild(el)}
  nmRender();nmLoad()}
const nmHash=s=>[...s].reduce((h,c)=>(h*31+c.codePointAt(0))>>>0,7);
// 头像：有账号的用自己的印，写名字的按名字定颜色（同一个名字颜色不变）；名字不进 id，免得带进 SVG
const nmAv=(s,sz)=>{const id='nm'+nmHash(s.name),color=s.avatar_color?nbqColor(s.avatar_color):avcOf(id),ink=AV_INK.court;return `<span class="av st${color===PAPER?' paper':''}" style="--avk:${ink}">${avStamp({id,name:s.name,avatar_kind:s.avatar_kind||'letter',animal:s.avatar_animal||'tiger',color},sz)}</span>`};
const nmShort=n=>n.split(' ')[0];
function nmSeat(g,s,k){if(s.name===null)return '<div class="nm-s"><i class="an"><svg><use href="#i-user"/></svg></i><span>已有</span></div>';
  const act=s.mine?`data-nm="leave" aria-label="取消参加"`:NM.data.own&&(s.uid||s.nid)?`data-nm="kick" data-k="${k}" aria-label="移出 ${esc(s.name)}"`:'',tag=act?'button':'div';
  return `<${tag} class="nm-s${s.mine?' me':''}" ${act} data-g="${g.id}">${nmAv(s,52)}<span>${esc(s.avatar_kind?nmShort(s.name):s.name)}</span></${tag}>`}
function nmCard(g){const t=new Date(g.starts_at),mine=g.seats.some(s=>s.mine),can=!NM.data.own&&!mine,when=`${WD[cwOf(t).getDay()]} ${hm(t)}`;
  const open=Array.from({length:g.left},(_,k)=>!can?'<div class="nm-s"><i></i><span>空位</span></div>':k?`<button class="nm-s" data-nm="join" data-g="${g.id}" tabindex="-1" aria-hidden="true"><i></i><span>空位</span></button>`:`<button class="nm-s go" data-nm="join" data-g="${g.id}" aria-label="加入 ${when}"><i>+</i><span>加入</span></button>`);
  return `<section class="nm-g"><div class="nm-h"><b class="num">${when}</b>${mine?`<button data-nm="leave" data-g="${g.id}">已加入</button>`:g.left?'':'<em>满员</em>'}</div><div class="nm-p">${cwOf(t).getMonth()+1}月${cwOf(t).getDate()}日 · ${esc(g.venue)}</div><div class="nm-ss">${g.seats.map((s,k)=>nmSeat(g,s,k)).join('')+open.join('')}</div></section>`}
function nmRender(){const el=NM.el;if(!el)return;const D=NM.data,b=el.querySelector('.nm-body'),y=b?b.scrollTop:0;
  const h=NM.err==='gone'?'<div class="empty" style="padding-top:80px"><b>这个链接打不开了</b></div>':!D?(NM.err?'<div class="empty" style="padding-top:80px"><b>没读到，检查一下网络</b><br><button class="btn btn-s" data-nm="retry">重试</button></div>':'<p class="nm-note">正在读取</p>')
    :`<h1 class="nm-t">${D.own?'我的球局':esc(nmShort(D.host.name))+' 的球局'}</h1>`+(D.games.map(nmCard).join('')||'<div class="empty" style="padding-top:40px"><b>还没有球局</b></div>');
  el.innerHTML=`<div class="nm-top"><button data-nm="home" aria-label="${NM.inApp?'返回':'回到首页'}"><svg><use href="#logo"/></svg>南伴球</button></div><div class="nm-body">${h}</div>${D&&D.own&&D.games.length?'<div class="nm-act"><button class="btn btn-p w100" data-nm="send">发到微信群</button></div>':''}`;
  el.classList.toggle('nm-busy',NM.busy);el.querySelector('.nm-body').scrollTop=y}
function nmLeavePage(){const own=NM.inApp;NM.code=null;NM.data=null;NM.err='';NM.inApp=false;NM.seq++;if(NM.el)NM.el.remove();NM.el=null;
  if(own){render();return}
  try{history.replaceState(null,'','/'+(CITY.slug||'melbourne')+'/')}catch(_){}
  if(typeof go==='function')go('disc');else{UI.landing=null;UI.tab='disc';render()}}
// 所有写入走这里：进行中整页变淡、不重复提交；做完重读名单（人数和座位以服务器为准），登录着的再重读我的球局
async function nmDo(call,away){if(NM.busy||!NM.data&&!away)return{ok:false,code:'busy'};NM.busy=true;if(NM.el)NM.el.classList.add('nm-busy');
  try{let r=await call();if(r.code==='names_cookie'){await nmLoad();r=await call()}   // cookie 被清掉了：重读会再发一个
    if(r.status>0)await nmLoad();if(r.ok&&ME)nbqRefresh().then(()=>{if(typeof render==='function')render()});return r}
  finally{NM.busy=false;if(NM.el)NM.el.classList.remove('nm-busy')}}
const nmGame=id=>NM.data&&NM.data.games.find(g=>g.id===id);
async function nmJoin(id,name){const nm=name||NM.data.name;if(!nm){nmAsk(id,'');return}
  track('board_join_tap',{game_id:id});const code=NM.code,r=await nmDo(()=>NBQ_NET.post('/api/names/join',{code,game_id:id,name:nm},{anon:true}));if(r.code==='busy')return;
  const sheet=NM.ask===id&&nbqLayer.isOpen()&&document.getElementById('nmName');   // 等回应时弹层可能被关掉了：那就用提示条说
  if(r.ok){if(sheet)nbqLayer.close();NM.ask=null;toast('已加入',{ok:true,act:{label:'撤销',run:()=>nmUndo(id)}});return}
  if(NM.el&&['name_taken','nickname_not_allowed','invalid'].includes(r.code)){if(!sheet)nmAsk(id,nm);nmErr(r.code);const n=document.getElementById('nmName');if(n)n.select();return}   // 名字用不了（同场重名等）：改一个
  if(sheet&&!(r.status>0)){nmErr(r.code);return}   // 没网：写好的名字留着
  if(sheet)nbqLayer.close();NM.ask=null;
  toast(apiErrText(r.code),{kind:'err'})}
const nmErr=code=>{const e=document.getElementById('nmErr'),n=document.getElementById('nmName'),b=document.querySelector('[data-nm="ok"]');if(e)e.textContent=apiErrText(code);if(b)b.disabled=!(n&&n.value.trim())};
const nmFace=v=>v?nmAv({name:v},72):'<i>+</i>';
function nmAsk(id,v){nmCss();NM.ask=id;nbqLayer.open(`<div class="nm-ask"><span id="nmAv">${nmFace(v)}</span><input class="inp" id="nmName" maxlength="12" value="${esc(v)}" placeholder="名字" aria-label="名字" autocomplete="nickname" data-enter="[data-nm=ok]"><p class="nm-e" id="nmErr" role="alert"></p><button class="btn btn-p w100" data-nm="ok"${v?'':' disabled'}>加入</button></div>`,{top:true});
  const n=document.getElementById('nmName');if(n)n.focus({preventScroll:true})}
if(NBQ_NAMES_ON)nbqText.onDoc('#nmName',v=>{const a=document.getElementById('nmAv'),b=document.querySelector('[data-nm="ok"]'),e=document.getElementById('nmErr');if(a)a.innerHTML=nmFace(v);if(b)b.disabled=!v;if(e)e.textContent=''},{dedupe:false});
// 自己的座位：写名字的退名字，用账号加入的走账号退出
async function nmQuit(id){const g=nmGame(id),s=g&&g.seats.find(x=>x.mine);if(!s)return;
  const r=await nmDo(()=>s.mine==='account'?NBQ_NET.del('/api/games/'+id+'/requests/me'):NBQ_NET.post('/api/names/leave',{game_id:id},{anon:true}));
  if(r.ok)toast('已取消参加');else if(r.code!=='busy')toast(apiErrText(r.code),{kind:'err'})}
// 提示里的「撤销」：直接按场次退，不看页面上的数据——回了首页、重读没成功时也要退得掉；别的写入还没完就等它完
async function nmUndo(id){while(NM.busy)await new Promise(r=>setTimeout(r,100));
  const r=await nmDo(()=>NBQ_NET.post('/api/names/leave',{game_id:id},{anon:true}),true);
  if(r.ok)toast('已取消参加');else toast(apiErrText(r.code),{kind:'err'})}
async function nmKick(id,k){const g=nmGame(id),s=g&&g.seats[k];if(!s||!(s.uid||s.nid))return;
  if(!await nbqConfirm({title:`把 ${s.name} 移出这一场？`,body:'名额重新开放。',ok:'移出',cancel:'先不移出',danger:true}))return;
  const r=await nmDo(()=>NBQ_NET.post('/api/games/'+id+(s.nid?'/names/'+s.nid:'/players/'+s.uid)+'/remove'));
  if(r.ok)toast('已移出');else if(r.code!=='busy')toast(apiErrText(r.code),{kind:'err'})}
if(NBQ_NAMES_ON&&typeof document!=='undefined'){
  document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-nm]');if(!b)return;e.stopPropagation();const k=b.dataset.nm,id=b.dataset.g;
    if(k==='own')nmOwn();else if(k==='home')nmLeavePage();else if(k==='retry'){NM.err='';nmRender();nmLoad()}
    else if(k==='join'){if(!NM.busy)nmJoin(id)}
    else if(k==='ok'){const n=document.getElementById('nmName'),v=n&&n.value.trim();if(v&&NM.ask&&!NM.busy){n.blur();b.disabled=true;nmJoin(NM.ask,v)}}
    else if(k==='leave'){if(await nbqConfirm({title:'取消参加？',body:'名额会重新开放。',ok:'取消参加',cancel:'再想想',danger:true}))nmQuit(id)}
    else if(k==='kick')nmKick(id,+b.dataset.k);
    else if(k==='send')bdSend('names',true,NM.code,'',nmTitle())},true);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&NM.el&&!NM.busy)nmLoad()})}
