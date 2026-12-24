/* ===== 一月看球：场次页、球员圈（#1006 §9 #16）=====
 * 整页下层：#/ao/s/<场次键>、#/ao/c/<球员键>（压一层历史，返回键 / 左上角退回）。画在 #aoView 里，打开时把首页内容藏起来，关上回到原来的滚动位置。
 * 底部「发帖」在 0613，「约一起看」在 #26。要去 / 关注人数读 GET /api/watch/summary（不用登录）。 */
/* E2（梳理 v2 §4.2，开关 NBQ_AO_PLAY_ON：正式站默认关、测试库默认开）：场次页、搭子组页「看完约一场」→ 关掉看球页、打开发起球局（没登录先登录，openCreate 自己管） */
const NBQ_AO_PLAY_ON=nbqFF('NBQ_AO_PLAY_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_ao_play');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const aoPlayRow=()=>NBQ_AO_PLAY_ON&&typeof openCreate==='function'?'<button class="ao-next" data-ao="play"><b>看完约一场</b><span>发起球局，约球友打一场</span><i aria-hidden="true">›</i></button>':'';
const AOV={key:null,state:'loading',posts:[],going:{},fans:{},y:0,depth:0,seq:0,post:null,to:null,draft:'',sending:false};
const aoViewAt=()=>{const m=/^#\/ao\/([sct])\/([0-9a-z:_-]+)$/.exec(location.hash||'');return m?{t:m[1],k:m[2]}:null};
const aoBar=(title,sub,right)=>`<div class="ao-gh"><button class="ao-back" data-ao="vback" aria-label="返回">‹</button><div><b>${esc(title)}</b>${sub?`<span>${esc(sub)}</span>`:''}</div>${right||''}</div>`;
function aoFeedBody(){
  if(AOV.state==='loading')return '<div class="ao-vfeed"><div class="ao-skel ao-fskel" aria-busy="true"><i></i><i></i><i></i></div></div>';
  if(AOV.state==='fail')return '<div class="ao-vfeed">'+aoFailBar('帖子没加载出来').replace('data-ao="retry"','data-ao="vreload"')+'</div>';
  const where=aoViewAt().t==='s'?'session':'player',part=(t,l)=>l.length?`<h5 class="ao-vh">${t}</h5>${aoPostList(l,where)}`:'';
  return `<div class="ao-vfeed">${AOV.posts.length?part('约一起看',AOV.posts.filter(p=>p.meet))+part('大家在聊',AOV.posts.filter(p=>!p.meet)):'<p class="ao-nopost">还没有帖子</p>'}</div>`}
/* 没有名单接口：只认得出发过帖的 */
function aoGoers(k){const me=AOM.attend.includes(k)?aoUid():null,n=Math.max(+AOV.going[k]||0,me?1:0);
  const ids=[...new Set([me,...AOV.posts.filter(p=>p.session_key===k).flatMap(p=>[p.user_id,...((p.meet&&p.meet.people)||[]).map(x=>x.id)])].filter(Boolean))].slice(0,n);
  return{n,ids,me}}
const aoFace=(id,me)=>av(id===me?ME:aoUserOf(AOF.profiles,id));
function aoSessPage(doc,k){const s=(doc.sessions||[]).find(x=>x&&x.key===k);if(!s)return '';const p=aoSessionParts(k),tm=p.night?s.nightTime:s.dayTime,on=AOM.attend.includes(k),past=aoPast(k);
  return aoBar(aoSesShort(k),aoDayText(p.day)+(tm?' · '+tm+' 开场':past?'':' · 开场时间待官方公布'),on&&!past?`<button class="ao-inv" data-ao="invite" data-s="${esc(k)}">邀朋友</button>`:'')
    +aoWhoRow(k)+(typeof aoCalRow==='function'?aoCalRow(k,null,tm?tm+' 开场，提前 2 小时提醒':'开场时间还没公布，先记下这天'):'')+aoPlayRow()+`${aoFeedBody()}
  ${on&&!past?aoComposeDock({session:k}):`<div class="ao-dock"><button class="ao-cta" data-ao="attend" data-s="${esc(k)}" aria-pressed="false"${past?' disabled':''}>${past?'已结束':'我要去这场'}</button></div>`}`}
function aoWhoRow(k){const g=aoGoers(k);
  return `<button class="ao-who" data-ao="going" data-s="${esc(k)}"${g.n?'':' disabled'}>${g.ids.length?`<span class="ao-faces">${g.ids.slice(0,3).map(id=>aoFace(id,g.me)).join('')}</span>`:''}<span>${g.n?g.n+' 位球友要去':'还没有人'}</span>${g.n?'<i aria-hidden="true">›</i>':''}</button>`}
/* 下一场：他最近一个还没过去的出场日（签表前是「可能」） */
function aoNextDay(doc,k){const today=aoClock(Date.now()).day,sure={};
  (doc.slots||[]).filter(s=>s.player===k).forEach(s=>(s.dates||[]).forEach(d=>{sure[d]=sure[d]||s.sure==='confirmed'}));
  (doc.matches||[]).filter(m=>m.a===k||m.b===k).forEach(m=>{sure[aoSessionParts(m.session).day]=true});
  const d=Object.keys(sure).sort().find(x=>x>=today);return d?{d,sure:sure[d]}:null}
/* 那天这位球员在哪一场：有对阵看对阵，没有按日场；内容里没有这一场就不给加日历 */
function aoNextSes(doc,k,d){const m=(doc.matches||[]).find(x=>x&&(x.a===k||x.b===k)&&aoSessionParts(x.session).day===d),key=m?m.session:aoSessionKey(d,false);
  return (doc.sessions||[]).some(s=>s&&s.key===key)?key:null}
function aoNextText(doc,k,d){const r=aoRanges(doc,k).find(x=>x.from<=d&&d<=x.to);return r&&r.from!==r.to?+d.slice(8)+'–'+ +r.to.slice(8)+' 日':aoDayText(d)}
function aoCirclePage(doc,k){const c=aoPlayer(doc,k);if(!c)return '';const n=AOV.fans[k],nx=aoNextDay(doc,k);
  return aoBar(c.name,n?n+' 位球友关注':'',aoFollowBtn(k))
    +`<div class="ao-stars ao-vstars">${(doc.players||[]).filter(x=>x&&x.key).map(x=>`<button data-ao="swap" data-k="${esc(x.key)}" class="${x.key===k?'on':''}"><i style="--tone:${nbqColor(x.color)}">${aoInit(x)}</i><span>${esc(x.name)}</span></button>`).join('')}</div>`
    +(nx?`<button class="ao-next" data-ao="vday" data-d="${nx.d}"><b>下一场</b><span>${aoNextText(doc,k,nx.d)} · ${nx.sure?'确定出场':'可能出场'}</span><i aria-hidden="true">›</i></button>`:'')+(nx&&typeof aoCalRow==='function'?aoCalRow(aoNextSes(doc,k,nx.d),k,'记下这一场'):'')+aoFeedBody()+aoComposeDock({player:k})}
function aoViewDraw(){const v=document.getElementById('aoView'),at=aoViewAt();if(!v||!at||!AO.doc)return;
  const x=v.querySelector('.ao-vstars'),left=x?x.scrollLeft:0;v.innerHTML=at.t==='s'?aoSessPage(AO.doc,at.k):at.t==='c'?aoCirclePage(AO.doc,at.k):aoPostPage(AO.doc);
  const y=v.querySelector('.ao-vstars');if(y)y.scrollLeft=left}
async function aoViewLoad(){const at=aoViewAt();if(!at)return;const seq=++AOV.seq;
  if(at.t==='t')return aoPostLoad(at.k,seq);
  const [r,s]=await Promise.all([aoRead('/api/watch/posts',at.t==='s'?{session:at.k,limit:50}:{player:at.k,limit:50}),aoRead('/api/watch/summary',{})]);
  if(seq!==AOV.seq)return;   // 期间换了页：丢掉
  if(s.ok&&s.data){AOV.going=s.data.going||{};AOV.fans=s.data.fans||{}}
  if(r.ok&&r.data&&Array.isArray(r.data.posts)){AOV.state='ok';AOV.posts=r.data.posts;Object.assign(AOF.profiles,r.data.profiles||{})}else AOV.state='fail';
  aoViewDraw()}
function aoViewRoute(){const page=document.getElementById('aoPage');if(!page||!AO.doc)return;let v=document.getElementById('aoView');const at=aoViewAt(),key=at?at.t+at.k:null;
  if(key&&at.t!=='t'&&!(at.t==='s'?(AO.doc.sessions||[]).some(s=>s&&s.key===at.k):aoPlayer(AO.doc,at.k)))return;
  if(!v){v=document.createElement('div');v.id='aoView';v.className='ao-view';v.hidden=true;page.appendChild(v)}
  if(!key){if(AOV.key){AOV.key=null;AOV.seq++;AOV.depth=0;v.hidden=true;page.classList.remove('ao-viewing');page.scrollTop=AOV.y}return}
  if(key===AOV.key)return;
  if(!AOV.key)AOV.y=page.scrollTop;AOV.key=key;AOV.state='loading';AOV.posts=[];AOV.post=null;AOV.to=null;AOV.draft='';v.hidden=false;page.classList.add('ao-viewing');aoViewDraw();page.scrollTop=0;
  aoViewLoad().catch(e=>console.error(e))}
function aoViewOpen(t,k){if(!aoAt()||location.hash==='#/ao/'+t+'/'+k)return;location.hash='#/ao/'+t+'/'+k;AOV.depth++}
function aoViewClose(){if(AOV.depth>0){AOV.depth--;history.back()}else{try{history.replaceState(null,'','#/ao')}catch(_){}aoViewRoute()}}
addEventListener('hashchange',()=>{if(typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON)aoViewRoute()});
aoAfter.push(aoViewRoute);
aoClicks.sess=b=>aoViewOpen('s',b.dataset.s);
aoClicks.circle=b=>{const k=b.dataset.k;if(AO_SHEET_PUSHED)history.back();else{try{history.replaceState(null,'','#/ao')}catch(_){}aoSheetRoute()}setTimeout(()=>aoViewOpen('c',k),50)};
aoClicks.swap=b=>{try{history.replaceState(null,'','#/ao/c/'+b.dataset.k)}catch(_){}aoViewRoute()};   // 换球员不多压一层历史
aoClicks.vback=()=>aoViewClose();
aoClicks.play=()=>{aoDrop();aoViewRoute();setTimeout(openCreate,80)};
aoClicks.vreload=()=>{AOV.state='loading';aoViewDraw();aoViewLoad()};
aoClicks.vday=b=>{const d=b.dataset.d;try{history.replaceState(null,'','#/ao')}catch(_){}aoViewRoute();setTimeout(()=>AO_TO.day(d),50)};
/* 登录 / 退出 / 换号之后：看球页开着就按新身份重读（#1854）。看球页比登录先画好（刷新、点链接进来），原来读的是未登录的样子就一直停着：
 * 组页刷新后又显示「加入」、没有聊天，关注 / 我要去也不标。登录读入走 nbqApply，退出走 nbqClear，两处之后都核对一次身份。 */
let AO_WHO=aoUid();
function aoReWho(){const u=aoUid();if(u===AO_WHO)return;AO_WHO=u;if(!aoAt()||!AO.doc)return;   // 看球页没开：下次打开时 aoDraw 会按当时身份读
  aoMine().catch(e=>console.error(e));aoFeedLoad().catch(e=>console.error(e));if(aoViewAt())aoViewLoad().catch(e=>console.error(e))}
if(typeof nbqApply==='function'){const _aoAp=nbqApply;nbqApply=function(){const r=_aoAp.apply(this,arguments);setTimeout(aoReWho,0);return r}}
if(typeof nbqClear==='function'){const _aoCl=nbqClear;nbqClear=function(){const r=_aoCl.apply(this,arguments);setTimeout(aoReWho,0);return r}}
