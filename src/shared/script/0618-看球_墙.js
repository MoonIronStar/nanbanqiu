/* ===== 现场墙：墙面（ADR 0035，版面见 docs/design/原型_现场墙_v3.html）=====
 * 只有开关开着才出现。看球页顶上分段「现场｜赛程」，赛期默认现场。主角只有最新一张大图；网格等大；工具条一层。
 * 新照片只出胶囊，点了才插进来（正在看的东西不被推走）；被删 / 举报的下一次轮询就撤下。 */
const AOW={tab:null,filter:'',posts:[],next:null,state:'loading',pend:[],v:null,today:0,seq:0,timer:0,errs:0,imgAt:0,uid:undefined};
/* 换账号 / 退出：墙上有按本人算的内容（自己待审的照片、不再碰面过滤），整份丢掉重拉；seq 加一让在路上的旧响应作废 */
function aowOwner(){const u=aoUid()||null;if(AOW.uid===u)return;if(AOW.uid!==undefined)Object.assign(AOW,{state:'loading',posts:[],next:null,pend:[],v:null,today:0,seq:AOW.seq+1,errs:0,imgAt:0});AOW.uid=u}
const aoWallTab=()=>AOW.tab||(/^#\/ao\/(i\/|play|screen)/.test(location.hash)||aoEventDay(aoClock(Date.now()).day)?'live':'sched');
const aoWallLive=()=>NBQ_AO_WALL_ON&&aoAt()&&aoWallTab()==='live';
const aoWallSeg=()=>`<div class="aow-seg" role="tablist">${[['live','现场'],['sched','赛程']].map(([k,t])=>`<button role="tab" data-ao="aowtab" data-k="${k}" aria-selected="${aoWallTab()===k}" class="${aoWallTab()===k?'on':''}">${t}</button>`).join('')}</div>`;
aoParts.unshift(()=>NBQ_AO_WALL_ON?aoWallSeg():'');   // 赛程页顶上的分段
/* aoDraw 里调：现场页签由这里画，返回 true；否则走赛程 */
function aoWallDraw(m){const page=document.getElementById('aoPage');if(!page)return false;
  if(!aoWallLive()){delete page.dataset.sky;document.getElementById('aowPill')?.remove();return false}
  aowOwner();m.innerHTML='<div id="aoWall" class="aow"></div>';aowPaint();if(AOW.state==='loading')aowLoad();aowTick(0);aoViewRoute();return true}
const aowUrl=(p,full)=>{const f=(p.photos||[])[0]||{};return{src:full?f.url||f.t||f.b||'':f.t||f.b||'',low:f.b||'',w:f.w,h:f.h,held:f.state==='blurred'}};
const aowName=p=>aoUserOf(AOF.profiles,p.user_id).name;
const aowMeta=(p,now)=>`${esc(aowName(p))} · ${aoAgo(Date.parse(p.publish_at),now)}${+p.balls?` · <i class="aow-b" aria-hidden="true"></i> ${+p.balls}`:''}`;
const aowImg=(p,eager)=>{const u=aowUrl(p);return `<img src="${esc(u.src)}" alt="${esc(p.body||aowName(p)+' 的照片')}" ${eager?'':'loading="lazy"'} decoding="async"${u.low?` style="background-image:url('${esc(u.low)}')"`:''}>`};
const aowTile=(p,now)=>`<button class="aow-t" data-ao="aowopen" data-id="${esc(p.id)}">${aowImg(p)}${aowUrl(p).held?'<em class="aow-held">审核中</em>':''}<span class="aow-sh">${aowMeta(p,now)}</span></button>`;
function aowHero(p,now,sky){
  if(!p)return `<div class="aow-empty"><b>${AOW.filter?'这一类还没有照片':{day:'日场',dusk:'黄昏',night:'夜场'}[sky]+'的第一张，等你'}</b><span>看台的灯、排队的伞、家里切好的西瓜，都算现场。</span></div>`;
  const where=[{stand:'看台',grounds:'园区',tv:'电视前',other:'别处'}[p.spot],p.onsite?'在现场':p.taken_early?'早些时候拍的':''].filter(Boolean).join(' · ');
  return `<button class="aow-hero" data-ao="aowopen" data-id="${esc(p.id)}">${aowImg(p,true)}<span class="aow-new">${aowUrl(p).held?'审核中 · 通过后大家能看到':'最新 · '+aoAgo(Date.parse(p.publish_at),now)}</span><span class="aow-sh">${p.body?`<b>${esc(p.body)}</b>`:''}<span>${esc(aowName(p))}${where?' · '+where:''}${+p.balls?` · <i class="aow-b" aria-hidden="true"></i> ${+p.balls}`:''}</span></span></button>`}
function aowPaint(){const w=document.getElementById('aoWall'),page=document.getElementById('aoPage');if(!w||!page)return;
  const now=Date.now(),c=aoClock(now),sky=aoSky(c.hm),txt=aoSkyText(c.day,c.hm);page.dataset.sky=sky;
  const head=`<div class="aow-now"><time>${c.hm}</time><span>${CITIES[0].zh}${txt?' · '+txt:''}${AOW.today>=AO_FEW?' · 今天 '+AOW.today+' 张':''}</span>${aoWallSeg()}</div>`;
  if(AOW.state==='loading'&&!AOW.posts.length){w.innerHTML=head+'<div class="ao-skel" aria-busy="true"><i></i><i></i><i></i></div>';return}
  if(AOW.state==='off'){w.innerHTML=head+'<p class="ao-empty">现场墙暂时关闭了，赛程照常</p>';return}
  if(AOW.state==='fail'&&!AOW.posts.length){w.innerHTML=head+aoFailBar('照片没加载出来').replace('data-ao="retry"','data-ao="aowreload"');return}
  const [first,...rest]=AOW.posts,groups=aoWallGroups(rest,now);
  w.innerHTML=head+`<div class="aow-side">${aowHero(first,now,sky)}
    <button class="aow-ask" data-ao="aowcam" data-ask="1"><span><small>今日一拍</small><b>${esc(aoWallPrompt(AO.doc,sky))}</b></span><i>拍一张 ›</i></button>
    <div class="aow-desk"><button class="main" data-ao="aowcam">发照片</button>${AOW.posts.length?'<button data-ao="aowplay" data-screen="1">大屏放映</button>':''}</div></div>
    <div class="aow-main">${AOW.posts.length||AOW.filter?`<div class="aow-bar">${[['','全部'],['on','现场'],['off','场外']].map(([k,t])=>`<button data-ao="aowfilter" data-k="${k}" aria-pressed="${AOW.filter===k}" class="${AOW.filter===k?'on':''}">${t}</button>`).join('')}${AOW.posts.length>1?'<button class="play" data-ao="aowplay">▶ 放映</button>':''}</div>`:''}
    ${groups.map(([t,l])=>`<h2 class="aow-h">${t}</h2><div class="aow-grid${l.length<3?' few':''}">${l.map(p=>aowTile(p,now)).join('')}</div>`).join('')}
    ${AOW.next?'<button class="aow-more" data-ao="aowmore">更早的照片</button>':''}
    <p class="aow-note">非赛事官方 · 只收照片，仅供个人分享</p></div>
    <button class="aow-cam" data-ao="aowcam" aria-label="拍一张"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button>`;
  aowPill()}
function aowPill(){let e=document.getElementById('aowPill');const n=AOW.pend.length,page=document.getElementById('aoPage');
  if(!n||!aoWallLive()||!page){e&&e.remove();return}
  if(!e){e=document.createElement('button');e.id='aowPill';e.className='aow-pill';e.dataset.ao='aowpill';e.setAttribute('role','status');page.appendChild(e)}e.textContent='↑ '+n+' 张新的'}
const aowQuery=more=>({limit:12,...(AOW.filter?{filter:AOW.filter}:{}),...(more?{cursor:AOW.next}:{})});
function aowTake(r){Object.assign(AOF.profiles,r.data.profiles||{})}
async function aowLoad(){const seq=++AOW.seq,r=await aoRead('/api/watch/wall',aowQuery());if(seq!==AOW.seq)return;
  if(r.ok&&r.data&&Array.isArray(r.data.posts)){aowTake(r);AOW.state='ok';AOW.posts=r.data.posts;AOW.next=r.data.next||null;AOW.pend=[];AOW.errs=0}
  else AOW.state=r.status===403?'off':'fail';
  aowPaint();if(aowRouteOf()&&!AOV2.mode)aowRoute()}
async function aowMore(){if(!AOW.next||AOW.busy)return;AOW.busy=true;const seq=AOW.seq,r=await aoRead('/api/watch/wall',aowQuery(true));AOW.busy=false;
  if(seq!==AOW.seq)return;if(!r.ok){toast('没连上，再试一次',{kind:'err'});return}
  aowTake(r);const have=new Set(AOW.posts.map(p=>p.id));AOW.posts.push(...r.data.posts.filter(p=>!have.has(p.id)));AOW.next=r.data.next||null;aowPaint()}
/* 轮询：只问很小的 head，变了才拉列表；页面看不见时不发请求 */
function aowTick(ms){clearTimeout(AOW.timer);AOW.timer=setTimeout(async()=>{
  if(!aoWallLive())return;
  if(AOW.uid!==(aoUid()||null)){aowOwner();aowPaint();aowLoad()}   // 停在墙页时登录 / 会话失效不会走 aoDraw
  if(!document.hidden&&AOW.state!=='loading'){try{await aowPoll()}catch(e){console.error(e);AOW.errs++}}
  const c=aoClock(Date.now());aowTick(aoPollMs(!!aoSkyText(c.day,c.hm),AOW.errs,Math.random()))},ms||(AOW.v===null?1e3:2e4))}
async function aowPoll(){const r=await aoRead('/api/watch/wall/head',{});
  if(!r.ok||!r.data){if(r.status===403){AOW.state='off';AOW.posts=[];AOW.pend=[];aowPaint();aowShut()}else AOW.errs++;return}
  AOW.errs=0;const n=+r.data.today||0,fresh=n!==AOW.today;AOW.today=n;const changed=AOW.v!==null&&r.data.v!==AOW.v;AOW.v=r.data.v;
  if(!changed&&AOW.state==='ok'){if(fresh)aowPaint();return}   // 状态行的「今天 N 张」
  const seq=AOW.seq,l=await aoRead('/api/watch/wall',aowQuery());if(seq!==AOW.seq||!l.ok||!l.data)return;aowTake(l);
  if(!AOW.posts.length){AOW.posts=l.data.posts;AOW.next=l.data.next||null;AOW.state='ok';aowPaint();return}
  const m=aoWallMerge(AOW.posts,l.data.posts,!!l.data.next);AOW.posts=m.keep;AOW.pend=m.added;aowPaint();aowGone()}
aoClicks.aowtab=b=>{AOW.tab=b.dataset.k;aoDraw()};
aoClicks.aowfilter=b=>{if(AOW.filter===b.dataset.k)return;AOW.filter=b.dataset.k;AOW.state='loading';AOW.posts=[];AOW.next=null;aowPaint();aowLoad()};
aoClicks.aowreload=()=>{AOW.state='loading';aowPaint();aowLoad()};
aoClicks.aowmore=()=>aowMore();
aoClicks.aowpill=()=>{AOW.posts.unshift(...AOW.pend);AOW.posts.sort((a,b)=>Date.parse(b.publish_at)-Date.parse(a.publish_at));AOW.pend=[];aowPaint();const p=document.getElementById('aoPage');p&&p.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
/* 图片地址有时效（15–30 分钟）：加载失败就重拉一次列表，一分钟最多一次 */
addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'&&t.closest&&t.closest('#aoWall')&&Date.now()-AOW.imgAt>6e4){AOW.imgAt=Date.now();aowLoad()}},true);
