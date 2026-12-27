/* ===== 现场墙：大图、放映、大屏（ADR 0035）=====
 * 地址 #/ao/i/<帖子>｜#/ao/play｜#/ao/screen（返回键 / Esc 关）。左右滑 / 方向键切换，双击送球，放映 5 秒一张、点一下暂停、按住看清。
 * 减少动态效果时不自动翻。高光只有一处：送球时球落下弹两下。 */
const AOV2={mode:null,id:null,i:0,paused:false,timer:0,pushed:false,x:null,last:0,hold:0};
const aowRouteOf=()=>{const m=/^#\/ao\/(?:i\/([0-9a-f-]+)|(play|screen))$/.exec(location.hash||'');return m?{mode:m[1]?'one':m[2],id:m[1]||null}:null};
const aowStill=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const aowCur=()=>AOW.posts.find(p=>p.id===AOV2.id)||AOW.posts[Math.min(AOV2.i,AOW.posts.length-1)];
function aowOpen(h){location.hash=h;AOV2.pushed=true}
function aowShut(){if(!aowRouteOf())return;if(AOV2.pushed)history.back();else{try{history.replaceState(null,'','#/ao')}catch(_){}aowRoute()}}
function aowRoute(){const at=aowRouteOf(),page=document.getElementById('aoPage');let o=document.getElementById('aowOv');
  if(!at||!NBQ_AO_WALL_ON||!page){if(o){o.remove();clearInterval(AOV2.timer);AOV2.mode=null;AOV2.pushed=false;if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});aowPaint()}return}
  if(!AOW.posts.length){if(AOW.state!=='loading')aowShut();return}
  AOV2.mode=at.mode;AOV2.id=at.id||AOW.posts[0].id;AOV2.i=Math.max(0,AOW.posts.findIndex(p=>p.id===AOV2.id));AOV2.paused=false;
  if(at.id&&!AOW.posts.some(p=>p.id===at.id)){aowShut();return}
  if(!o){o=document.createElement('div');o.id='aowOv';o.className='aow-ov';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label','照片');o.tabIndex=-1;page.parentNode.appendChild(o)}
  aowShow();aowAuto();o.focus({preventScroll:true})}
/* 大屏在公开场合播：审核中（打码）的照片跳过，哪怕是自己的（方案 §10）；全是审核中就关掉 */
function aowPick(d=1){const p=aowCur();if(!p||AOV2.mode!=='screen'||!aowUrl(p).held)return p;const n=AOW.posts.length,i=AOW.posts.indexOf(p);
  for(let k=1;k<n;k++){const q=AOW.posts[(i+d*k+n)%n];if(!aowUrl(q).held)return q}return null}
function aowShow(d){const o=document.getElementById('aowOv'),p=aowPick(d);if(!o||!p){aowShut();return}
  AOV2.id=p.id;AOV2.i=AOW.posts.indexOf(p);const u=aowUrl(p,true),auto=AOV2.mode!=='one',big=AOV2.mode==='screen',now=Date.now(),move=auto&&!aowStill()&&!AOV2.paused;
  const where=[{stand:'看台',grounds:'园区',tv:'电视前',other:'别处'}[p.spot],p.onsite?'在现场':p.taken_early?'早些时候拍的':''].filter(Boolean);
  o.dataset.mode=AOV2.mode;
  o.innerHTML=`${auto?`<div class="aow-prog" aria-hidden="true"><b class="${move?'go':''}"></b></div>`:''}
    <div class="aow-top"><button data-aow="x" aria-label="关闭">✕</button><span>${CITIES[0].zh} ${aoClock(now).hm}</span>${big?'<i></i>':'<button data-aow="more" aria-label="更多">⋯</button>'}</div>
    <div class="aow-stage"><div class="aow-bg" style="background-image:url('${esc(u.low||u.src)}')"></div><img class="${move?'ken':''}" src="${esc(u.src)}" alt="${esc(p.body||aowName(p)+' 的照片')}" draggable="false">${big&&typeof qrSVG==='function'?`<div class="aow-qr">${qrSVG(location.origin+location.pathname+'#/ao')}<span>扫码发一张</span></div>`:''}</div>
    <div class="aow-cap">${p.body?`<p>${esc(p.body)}</p>`:''}<small>${[esc(aowName(p)),...where,aoAgo(Date.parse(p.publish_at),now)].join(' · ')}</small>${u.held?'<small>审核中：通过后大家能看到</small>':''}
      ${big||u.held?'':`<div class="aow-act"><button data-aow="ball" class="${p.my_ball?'on':''}" aria-pressed="${!!p.my_ball}"><i class="aow-b" aria-hidden="true"></i> ${+p.balls||'送个球'}</button>${auto?`<button data-aow="pause">${AOV2.paused?'继续':'暂停'}</button>`:`<button data-aow="reply">回复${+p.replies?' '+ +p.replies:''}</button>${p.onsite?'<button class="go" data-aow="yue">我也想去 · 约一起看</button>':''}`}</div>`}</div>`}
/* 放映定时：暂停、减少动态、只看一张时都不自动翻 */
function aowAuto(){clearInterval(AOV2.timer);if(AOV2.mode==='one'||aowStill())return;AOV2.timer=setInterval(()=>{if(!AOV2.paused&&!document.hidden&&AOW.posts.length>1)aowStep(1)},5000)}
function aowStep(d){const n=AOW.posts.length;if(!n)return;AOV2.i=(AOV2.i+d+n)%n;AOV2.id=AOW.posts[AOV2.i].id;aowShow(d);if(AOV2.mode==='one'){try{history.replaceState(null,'','#/ao/i/'+AOV2.id)}catch(_){}}}
/* 轮询后：正在看的那张没了（删 / 举报下墙）→ 换下一张；新照片在放映时直接接上 */
function aowGone(){if(!AOV2.mode)return;if(AOV2.mode!=='one'&&AOW.pend.length){AOW.posts.unshift(...AOW.pend);AOW.pend=[];AOV2.i=AOW.posts.findIndex(p=>p.id===AOV2.id)}
  if(!AOW.posts.length){aowShut();return}if(!AOW.posts.some(p=>p.id===AOV2.id)){AOV2.i=Math.min(Math.max(AOV2.i,0),AOW.posts.length-1);AOV2.id=AOW.posts[AOV2.i].id;aowShow()}}
function aowDrop(x,y){if(aowStill())return;const e=document.createElement('i');e.className='aow-drop';e.style.left=x-20+'px';e.style.top=y-20+'px';document.body.appendChild(e);
  if(!e.animate){e.remove();return}
  e.animate([{transform:'translateY(-90px) scale(1.2)',opacity:0},{transform:'none',opacity:1,offset:.4},{transform:'translateY(-22px)',offset:.65},{transform:'none',offset:.85},{opacity:0}],{duration:900,easing:'ease-out'}).onfinish=()=>e.remove()}
/* 网球：先变、失败撤回。only = 双击（只送不撤） */
async function aowBall(p,x,y,only){if(!p)return;if(!aoUid()){openAuth(()=>{},'登录后可以送球');return}
  if(p.my_ball&&only){aowDrop(x,y);return}if(p.balling)return;p.balling=true;
  const was={my:!!p.my_ball,n:+p.balls||0};p.my_ball=!was.my;p.balls=Math.max(0,was.n+(was.my?-1:1));if(!was.my)aowDrop(x,y);aowShow();
  const r=await aoApi(was.my?'DELETE':'PUT','/api/sideline/posts/'+p.id+'/ball');p.balling=false;
  if(!r.ok){p.my_ball=was.my;p.balls=was.n;toast(apiErrText(r.code),{kind:'err'})}else if(r.data&&r.data.balls!=null)p.balls=+r.data.balls;
  if(AOV2.mode&&AOV2.id===p.id)aowShow()}
/* ⋯：自己的可删；别人的：举报照片 / 不看这条 / 不看这个人 */
function aowMenu(p){const q='data-ao="aowdo" data-id="'+esc(p.id)+'" data-do=';
  AOV2.paused=true;aoSheet(`<div class="ao-ps">${p.mine?`<button class="ao-quiet" ${q}"del">删除这张</button>`:`<button class="ao-quiet" ${q}"report">举报照片</button><button class="ao-quiet" ${q}"hide">不看这条</button><button class="ao-quiet" ${q}"block">不看这个人</button>`}<button class="ao-quiet" data-ao="aowdo" data-do="x">取消</button></div>`,()=>aoSheetClose())}
async function aowDo(b){const k=b.dataset.do,p=AOW.posts.find(x=>x.id===b.dataset.id);aoSheetClose();if(k==='x'||!p)return;
  if(!aoUid()){openAuth(()=>{},'登录后可以操作');return}
  const r=k==='del'?await aoApi('DELETE','/api/sideline/posts/'+p.id):k==='report'?await aoApi('POST','/api/reports',{target_type:'sb_post',target_id:p.id,reason:'photo',via:'sideline'})
    :k==='hide'?await aoApi('POST','/api/sideline/posts/'+p.id+'/hide',{reason:'none'}):await aoApi('POST','/api/blocks',{user_id:p.user_id});
  if(!r.ok&&r.code!=='report_duplicate'){toast(apiErrText(r.code),{kind:'err'});return}
  toast(k==='del'?'已删除':k==='report'?'已收到，照片已隐藏':'已隐藏');
  AOW.posts=AOW.posts.filter(x=>k==='block'?x.user_id!==p.user_id:x.id!==p.id);AOW.pend=AOW.pend.filter(x=>k==='block'?x.user_id!==p.user_id:x.id!==p.id);AOW.v=null;aowShut();aowPaint();aowTick(500)}
function aowAct(k,el){const p=aowCur();
  if(k==='x')aowShut();else if(k==='more')aowMenu(p);else if(k==='pause'){AOV2.paused=!AOV2.paused;aowShow()}
  else if(k==='ball'){const r=el.getBoundingClientRect();aowBall(p,r.left+24,r.top-24)}
  else if(k==='reply'){try{history.replaceState(null,'','#/ao')}catch(_){}aowRoute();aoViewOpen('t',p.id)}
  else if(k==='yue'){const c=aoClock(Date.now()),key=aoSessionKey(c.day,c.hm>='17:00'),has=(AO.doc&&AO.doc.sessions||[]).some(s=>s&&s.key===key);
    try{history.replaceState(null,'','#/ao')}catch(_){}aowRoute();AOW.tab='sched';aoDraw();if(has&&!aoPast(key))aoCompose({session:key},true);else toast('挑一个场次，约一起看')}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#aowOv [data-aow]');if(b)aowAct(b.dataset.aow,b)});
document.addEventListener('pointerdown',e=>{const s=e.target.closest&&e.target.closest('#aowOv .aow-stage');if(!s)return;AOV2.x=e.clientX;clearTimeout(AOV2.hold);AOV2.hold=setTimeout(()=>{AOV2.held=true;AOV2.paused=true;document.getElementById('aowOv')?.classList.add('clean')},450)});
document.addEventListener('pointercancel',()=>{clearTimeout(AOV2.hold);AOV2.x=null});
document.addEventListener('pointerup',e=>{if(AOV2.x===null)return;const d=e.clientX-AOV2.x;AOV2.x=null;clearTimeout(AOV2.hold);
  if(AOV2.held){AOV2.held=false;AOV2.paused=false;document.getElementById('aowOv')?.classList.remove('clean');return}
  if(Math.abs(d)>40){aowStep(d<0?1:-1);return}
  const n=Date.now();if(n-AOV2.last<300){AOV2.last=0;const p=aowCur();if(p&&!aowUrl(p).held&&AOV2.mode!=='screen')aowBall(p,e.clientX,e.clientY,true);return}
  AOV2.last=n;if(AOV2.mode==='play')setTimeout(()=>{if(AOV2.last===n&&AOV2.mode==='play'){AOV2.paused=!AOV2.paused;aowShow()}},310)});
document.addEventListener('keydown',e=>{if(!AOV2.mode||document.querySelector('#sheet.show,#mbg.show'))return;
  if(e.key==='Escape'){e.preventDefault();aowShut()}else if(e.key==='ArrowRight')aowStep(1);else if(e.key==='ArrowLeft')aowStep(-1)});
addEventListener('hashchange',aowRoute);
aoClicks.aowopen=b=>aowOpen('#/ao/i/'+b.dataset.id);
aoClicks.aowplay=b=>{const screen=b.dataset.screen==='1';aowOpen('#/ao/'+(screen?'screen':'play'));if(screen)document.documentElement.requestFullscreen?.().catch(()=>{})};
aoClicks.aowdo=b=>aowDo(b);
