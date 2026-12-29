/* ===== 一月看球：关注球员 + 日历橙点（#1006 §9 #14）=====
 * 我的关注 / 我要去来自 GET /api/watch/summary 的 me.follows / me.attends；写 PUT /api/watch/follow {player,on}（写目标状态，重试安全，方案 §4.1）。
 * 关注是乐观更新：先改画面、失败回滚并提示；取消关注给 5 秒「撤销」条。橙点只在关注的球员那天有：实心 = 确定，空心 = 可能（规则 aoDots）。 */
const AOM={uid:null,follows:[],attend:[],votes:{},tally:{},busy:new Set()},AO_PUT={follow:['follows','player'],attend:['attend','session']};   // 写接口 → [我的列表, 请求里的键名]
const aoUid=()=>typeof ME!=='undefined'&&ME&&ME.id||null;
async function aoApi(m,path,b,idem){if(!aoUid())return{ok:false,code:'login_required'};
  return typeof nbqOn==='function'&&nbqOn()?NBQ_NET.call(m,path,{body:b,idem}):{ok:false,code:'offline'}}   // 演示模式没有服务器
/* 画：日期条橙点 + 当天面板的「关注的球员出场」 + 球员弹层里的按钮，都按 AOM.follows 就地改，不重画整页 */
function aoMarks(){const doc=AO.doc;if(!doc)return;
  if(aoTicketKey()!==AO_TK)aoDraw();   // 票根卡出现 / 消失 / 换了一场：整页重画，再往下按最新状态标
  const dots=aoDots(doc,AOM.follows);
  document.querySelectorAll('#aoDay .ao-strip [data-d]').forEach(b=>{b.querySelector('.ao-dot')?.remove();const t=dots[b.dataset.d];if(t)b.querySelector('u').insertAdjacentHTML('afterbegin',`<i class="ao-dot${t.sure?' sure':''}" aria-label="${esc(aoDotText(doc,t))}"></i>`)});
  const p=document.getElementById('aoDayP');if(p&&AO_DAY)p.innerHTML=aoDayHTML(doc,AO_DAY);
  document.querySelectorAll('#aoDay .ao-strip [data-d]').forEach(b=>{b.querySelector('.ao-ck')?.remove();if(AOM.attend.some(k=>aoSessionParts(k).day===b.dataset.d))b.querySelector('u').insertAdjacentHTML('beforeend','<i class="ao-ck" aria-label="我要去">✓</i>')});
  document.querySelectorAll('[data-ao="attend"]').forEach(b=>aoGoBtn(b,AOM.attend.includes(b.dataset.s)));
  if(typeof aoViewDraw==='function')aoViewDraw();
  if(typeof aoPollMarks==='function')aoPollMarks();
  document.querySelectorAll('.ao-follow[data-k]').forEach(b=>{const on=AOM.follows.includes(b.dataset.k);b.setAttribute('aria-pressed',on);b.textContent=(on?'已关注':'关注')+(b.dataset.n||'')});
  aoStarsDraw();aoKeyDraw()}
const aoFollowBtn=(k,n='')=>`<button class="ao-follow${n?' ao-cta':''}" data-ao="follow" data-k="${esc(k)}" data-n="${esc(n)}" aria-pressed="${AOM.follows.includes(k)}">${AOM.follows.includes(k)?'已关注':'关注'}${esc(n)}</button>`;
let AO_MP=null;   // 这个账号的「我的」正在读：写之前先等它读完，免得读回的旧数据盖掉刚改的
function aoMine(){const u=aoUid();if(u===AOM.uid)return AO_MP||Promise.resolve();AOM.uid=u;AOM.follows=[];AOM.attend=[];AOM.votes={};AOM.tally={};AO_MP=null;aoMarks();if(!u)return Promise.resolve();
  return AO_MP=(async()=>{const r=await aoApi('GET','/api/watch/summary');if(AOM.uid!==u)return;   // 期间换了账号：丢掉
    const mi=r.ok&&r.data&&r.data.me||{};AOM.follows=Array.isArray(mi.follows)?mi.follows:[];AOM.attend=Array.isArray(mi.attends)?mi.attends:[];AOM.votes=Object.assign({},mi.votes);AOM.tally=Object.assign({},r.ok&&r.data&&r.data.votes);aoMarks()})()}
/* 关注 / 我要去共用：乐观改 AOM[列表]，写目标状态，失败回滚。返回是否成功（没登录 = 去登录，返回 null） */
async function aoPut(kind,k,on){const[ls,fld]=AO_PUT[kind];if(!aoUid()){openAuth(()=>aoPut(kind,k,on).then(r=>r&&aoAfterPut(kind,k,on)),'登录后可以'+(kind==='follow'?'关注球员':'标记要去的场次'));return null}
  await aoMine();if(AOM.busy.has(kind+k))return null;AOM.busy.add(kind+k);const was=AOM[ls].includes(k),u=aoUid();
  AOM[ls]=AOM[ls].filter(x=>x!==k);if(on)AOM[ls].push(k);aoMarks();
  const r=await aoApi('PUT','/api/watch/'+kind,{[fld]:k,on});AOM.busy.delete(kind+k);if(aoUid()!==u)return null;
  if(!r.ok){AOM[ls]=AOM[ls].filter(x=>x!==k);if(was)AOM[ls].push(k);aoMarks();toast(r.code==='watch_session_past'?'这一场已经过去了':r.code==='login_required'?'登录已失效，请重新登录':'没成功，请再试一次',{kind:'err'});return false}
  return true}
const aoName=k=>{const p=AO.doc&&aoPlayer(AO.doc,k);return p?p.name:''};
function aoAfterPut(kind,k,on){if(kind==='follow'){if(on)toast('已关注 '+aoName(k)+'，有比赛的日子会标橙点');else aoUndo('已取消关注 '+aoName(k),'follow',k)}
  else if(on)toast('已加入，可以看看还有谁去');else aoUndo('已取消「我要去」','attend',k)}
const aoFollow=async(k,on,quiet)=>{const r=await aoPut('follow',k,on);if(r&&!quiet)aoAfterPut('follow',k,on)};
const aoAttend=async(k,on,quiet)=>{const r=await aoPut('attend',k,on);if(r&&!quiet)aoAfterPut('attend',k,on)};
function aoUndo(t,kind,k){const pg=document.getElementById('aoPage');if(!pg)return;let e=document.getElementById('aoUndo');if(!e){e=document.createElement('div');e.id='aoUndo';e.className='ao-undo';e.setAttribute('role','status');pg.appendChild(e)}
  e.innerHTML=`<span>${esc(t)}</span><button data-ao="unundo" data-kind="${kind}" data-k="${esc(k)}">撤销</button>`;e.hidden=false;clearTimeout(e._t);e._t=setTimeout(()=>{e.hidden=true},5000)}
aoClicks.attend=b=>AOM.attend.includes(b.dataset.s)?aoViewOpen('s',b.dataset.s):aoAttend(b.dataset.s,true);   // 已加入：进场次页（那里可以退）
aoClicks.follow=b=>aoFollow(b.dataset.k,!AOM.follows.includes(b.dataset.k));
aoClicks.unundo=b=>{const e=document.getElementById('aoUndo');if(e)e.hidden=true;(b.dataset.kind==='attend'?aoAttend:aoFollow)(b.dataset.k,true,true)};
aoAfter.push(()=>{aoMine().catch(e=>console.error(e))});
/* 关注球员有比赛（E4）：消息列表的字、点开去场次页 */
if(typeof ntfText==='function'){const _t=ntfText;ntfText=function(n){if(!n||n.kind!=='watch_player')return _t.apply(this,arguments);const a=n.aop||[],s=(a[0]||{}).s||'';
  return[a.slice(0,2).map(x=>x.n).join('、')+(a.length>2?' 等 '+a.length+' 位 ':' ')+(s?+s.slice(5,7)+'月'+ +s.slice(8,10)+'日':'')+'有比赛','看这一场 ›']}}
if(typeof nrOpen==='function'){const _o=nrOpen;nrOpen=function(n){if(!n||n.kind!=='watch_player')return _o.apply(this,arguments);n.read=true;nrBadge();const s=((n.aop||[])[0]||{}).s;
  if(NBQ_AO_ON&&s){nbqPushShut();try{closeModal()}catch(_){}document.getElementById('pop')?.classList.remove('show');if(location.hash!=='#/ao/s/'+s){location.hash='#/ao/s/'+s;AOV.depth++}}};if(NR_PLAT==='mobile')ntfOpen=nrOpen}
