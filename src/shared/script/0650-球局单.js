/* ===================== 本周球局单（#2125，开关 NBQ_BOARD_ON）=====================
 * /b/<码>：发起人今天起 7 天的公开球局。不登录也能看；点一场进现有球局详情，「加入」即确认（走 /api/board/<码>/join）。
 * 清单里的场次并进 GAMES（整页重读后由 nbqLinkKeep 调 bdKeep 补回）；离开清单页就撤掉「直接加入」，发现页按原规则。发起人入口在 0651。 */
const NBQ_BOARD_ON=nbqFF('NBQ_BOARD_ON',(()=>{if(typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging')return true;try{return localStorage.getItem('nbq_ff_board')==='1'}catch(_){return false}})());
const BD={code:NBQ_BOARD_ON&&typeof location!=='undefined'&&(location.pathname.match(/\/b\/([a-z0-9]{12})\/?$/)||[])[1]||null,data:null,err:'',el:null,t:0,seq:0,seen:false};
const bdGame=id=>BD.code&&BD.data&&BD.data.games.find(g=>g.id===id)||null;
const nbqBoardOf=id=>{const g=bdGame(id);return g&&g.direct?BD.code:null};
function bdMerge(){if(!BD.code||!BD.data)return;
  BD.data.games.forEach(x=>{if(!VEN[x.venue_id])return;   /* 球场读不到（停用）的场次不画，免得 V() 整页出错 */let g=GAMES.find(y=>y.id===x.id);if(!g){g={...x};GAMES.push(g);nbqCompose([g],PARTS,USERS)}if(x.direct)g.join_mode='instant'})}
// 整页重读之后（登录进来、加入成功、回到前台）：先把场次补回去，再重读清单（人数和名单是服务器的）
function bdKeep(){if(!BD.code)return;bdMerge();clearTimeout(BD.t);BD.t=setTimeout(bdLoad,60)}
async function bdLoad(){if(!BD.code||!NBQ_NET)return;const seq=++BD.seq,anon=typeof ME==='undefined'||!ME;
  const r=await NBQ_NET.get('/api/board',{code:BD.code},anon?{noauth:true}:undefined);if(seq!==BD.seq||!BD.code)return;
  if(!r.ok){BD.err=r.status===404?'gone':'net';bdRender();return}
  BD.err='';BD.data={...r.data,games:(r.data.games||[]).map(nbqFromGame)};bdMerge();bdRender();
  if(!BD.seen){BD.seen=true;track('board_open',{games:BD.data.games.length,own:BD.data.own?1:0})}}
// 启动和登录读入后都会经过 nbqLinkOpen → 这里：第一次建页面
function bdBoot(){if(!BD.code||BD.el)return;
  const st=document.createElement('style');st.textContent='.gb-page{display:flex;flex-direction:column}.gb-top,.gb-body{width:100%;max-width:640px;margin:0 auto;box-sizing:border-box}.gb-top{display:flex;justify-content:space-between;align-items:center;padding:calc(10px + env(safe-area-inset-top)) 16px 6px}.gb-top button{display:flex;align-items:center;gap:8px;border:0;background:none;padding:6px 0;font:inherit;font-weight:700;color:inherit;cursor:pointer}.gb-top svg{width:24px;height:24px;flex:none}.gb-body{flex:1;overflow-y:auto;padding:4px 16px calc(24px + env(safe-area-inset-bottom))}.gb-h{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:8px 2px 4px}.gb-h b{font-size:20px}.gb-h span,.gb-note{color:var(--mut,#8a938e);font-size:13px}.gb-note{text-align:center;margin:18px 0}.gb-body .tsec{margin-left:0;margin-right:0;padding-left:2px}.gb-row{display:flex;width:100%;align-items:center;gap:14px;box-sizing:border-box;background:#fff;border:1px solid var(--line,#E5E9E6);border-radius:16px;padding:12px 14px;margin:5px 0 7px;font:inherit;color:inherit;cursor:pointer}.gb-row .gb-t,.gb-row .gb-s{display:flex;flex-direction:column;align-items:center;gap:2px;flex:none}.gb-row .gb-b{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0;text-align:left}.gb-row .gb-b b,.gb-row .gb-b span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gb-row small,.gb-row .gb-b span{font-size:12.5px;color:var(--mut,#5c6660)}.gb-dots{display:flex;gap:3px}.gb-dots i{width:7px;height:7px;border-radius:50%;background:var(--g,#176B4D)}.gb-dots i.o{background:transparent;box-shadow:inset 0 0 0 1px var(--g,#176B4D)}';document.head.appendChild(st);
  const d=document.getElementById('detail'),el=BD.el=document.createElement('section');el.id='board';
  if(d){el.className='push show gb-page';d.parentNode.insertBefore(el,d)}   // 手机端：和详情同一层，排在它下面
  else{el.className='gb-page';el.style.cssText='position:fixed;inset:0;z-index:50;background:var(--bg,#F2F4F2)';document.body.appendChild(el)}
  bdRender();bdLoad()}
const bdName=()=>esc(BD.data.host.nickname.split(' ')[0]);
const bdMD=t=>`${cwOf(t).getMonth()+1}/${cwOf(t).getDate()}`;
// 分享卡片标题：和服务端 card.mjs 的 boardTitle 同一套（tests/unit/board_card 核对）
function bdTitle(joinedId,D=BD.data){const gs=D.games,n=D.host.nickname.split(' ')[0],base=`${n} 约球接龙`,g=joinedId&&gs.find(x=>x.id===joinedId);
  if(g&&ME)return `${ME.name.split(' ')[0]} 加入了 ${WD[cwOf(g.starts_at).getDay()]} ${hm(new Date(g.starts_at))}｜${base}`;
  if(!gs.length)return base;const a=bdMD(gs[0].starts_at),b=bdMD(gs[gs.length-1].starts_at);return `${base}｜${a===b?a:a+'–'+b}`}
function bdRow(x){const g=GAMES.find(y=>y.id===x.id);if(!g)return'';const c=V(g),cap=g.capacity,full=c.spots<=0;
  return `<button class="gb-row" data-bd="open" data-g="${c.id}"><span class="gb-t"><b class="num">${hm(c.start)}</b><small>${durLbl(g.duration_min)}</small></span>
    <span class="gb-b"><b>${esc(c.v.short)}</b><span>${TYPE[c.game_type]} · UTR ${lvl(c)}</span><span>${[BD.data.host.nickname,...x.players].map(n=>esc(n.split(' ')[0])).join('、')}</span></span>
    <span class="gb-s"><span class="gb-dots">${Array.from({length:cap},(_,i)=>`<i${i<cap-c.spots?'':' class="o"'}></i>`).join('')}</span><small>${full?'已满':'缺'+c.spots}</small></span></button>`}
function bdRender(){const el=BD.el;if(!el)return;const D=BD.data;let h='',day='';
  if(BD.err==='gone')h='<div class="empty" style="padding-top:80px"><b>这张球局单打不开了</b></div>';
  else if(!D)h=BD.err?'<div class="empty" style="padding-top:80px"><b>没读到，检查一下网络</b><br><button class="btn btn-s" data-bd="retry">重试</button></div>':'<p class="gb-note">正在读取</p>';
  else{h=`<div class="gb-h"><b>${bdName()} 的本周球局</b><span>${D.games.length} 场</span></div>`;
    D.games.forEach(x=>{const k=dateLine(new Date(x.starts_at));if(k!==day){day=k;h+=`<div class="tsec">${k}</div>`}h+=bdRow(x)});
    if(!D.games.length)h+='<div class="empty" style="padding-top:60px"><b>这周还没有公开球局</b></div>';
    h+='<p class="gb-note">拿到链接的人都能看到本页</p>'}
  el.innerHTML=`<div class="gb-top"><button data-bd="home" aria-label="回到首页"><svg><use href="#logo"/></svg>南伴球</button>${D&&D.games.length?'<button data-bd="share" aria-label="分享"><svg><use href="#i-share"/></svg></button>':''}</div><div class="gb-body">${h}</div>`}
function bdLeave(){if(!BD.code)return;(BD.data?BD.data.games:[]).forEach(x=>{const g=GAMES.find(y=>y.id===x.id);if(g)g.join_mode=x.join_mode});
  BD.code=null;BD.data=null;if(BD.el)BD.el.remove();BD.el=null;
  try{history.replaceState(null,'','/'+(CITY.slug||'melbourne')+'/')}catch(_){}
  if(typeof go==='function')go('disc');else{UI.landing=null;UI.tab='disc';render()}}
function bdOpenGame(id){const g=GAMES.find(x=>x.id===id);if(!g)return;
  if(typeof openDetail==='function'){openDetail(id);return}
  BD.el.hidden=true;BD.el.style.display='none';history.pushState(null,'',location.pathname+'#/g/'+g.share_code);UI.landing=g.share_code;render();scrollTo(0,0)}   // 网页端：用分享落地页，浏览器「后退」回清单
if(typeof window!=='undefined')window.addEventListener('popstate',()=>{if(BD.code&&BD.el&&BD.el.style.display==='none'&&!/#\/g\//.test(location.hash)){BD.el.hidden=false;BD.el.style.display='';bdLoad()}});
/* 发到群里：微信里没有系统分享面板，先把地址换成清单链接（右上角 ··· 转发的就是它），再提示；别处走系统分享，没有就复制链接 */
function bdSend(from,useWx,code,query,title){const path='/b/'+code+query,url=shareURL('https://nanbanqiu.app'+path,'wx'),wx=useWx&&/MicroMessenger/i.test(navigator.userAgent);
  track('board_share',{from,ch:wx?'wx':navigator.share?'system':'copy'});
  const t0=document.title,u0=location.pathname+location.search+location.hash,back=()=>{document.title=t0;try{history.replaceState(history.state,'',u0)}catch(_){}};
  document.title=title;try{history.replaceState(history.state,'',path)}catch(_){}
  if(wx&&typeof openWxShareGuide==='function'){if(typeof CX_CLOSE==='function')CX_CLOSE();openWxShareGuide();return}
  if(navigator.share){setTimeout(()=>navigator.share({title,url}).catch(e=>{if(!e||e.name!=='AbortError')copy(url,'链接已复制，去微信群粘贴')}).finally(back),350);return}
  back();copy(url,'链接已复制，去微信群粘贴')}
const bdTellHTML=id=>bdGame(id)?`<button class="btn btn-s" data-bd="tell" data-g="${id}">告诉群里</button>`:'';
if(typeof document!=='undefined')document.addEventListener('click',e=>{if(!BD.code)return;
  const j=e.target.closest('[data-a="apply"]');if(j){const id=j.dataset.g||UI.detail||UI.sel||((GAMES.find(x=>x.share_code===UI.landing)||{}).id);if(bdGame(id))track('board_join_tap',{game_id:id});return}
  const b=e.target.closest('[data-bd]');if(!b)return;e.stopPropagation();const k=b.dataset.bd;
  if(k==='home')bdLeave();else if(k==='retry'){BD.err='';bdRender();bdLoad()}else if(k==='open')bdOpenGame(b.dataset.g);
  else if(k==='share')bdSend('list',true,BD.code,'',bdTitle());
  else if(k==='tell'&&ME){const g=bdGame(b.dataset.g);if(typeof UF_CLOSE==='function')UF_CLOSE();if(g)bdSend('joined',true,BD.code,`?j=${g.share_code}.${ME.no}`,bdTitle(g.id))}},true);
