/* ===== 一月看球：球员圆圈 + 弹层（#1006 §9 #7，开工卡「卡 #7」）=====
 * 一行横滑圆圈（圆里一个字、底色 color、下面 name；不放照片和赛事标识）。点圆圈 → 地址 #/ao/p/<键>（压一层历史），弹层两端各自的 aoSheet。
 * 返回键 = 地址退回 #/ao → 关弹层；弹层自己关（点背景 / ×）也先退这一层地址，免得返回键还要多按一次。
 * 「直接约」不做。 */
const AO_WK='日一二三四五六';
const aoDayText=d=>{const x=new Date(d+'T00:00:00Z');return(x.getUTCMonth()+1)+' 月 '+x.getUTCDate()+' 日 周'+AO_WK[x.getUTCDay()]};
const aoPlayer=(doc,k)=>(doc.players||[]).find(p=>p.key===k);
/* 圆圈里只写一个字（原型 v36）；关注了的排最前、实色描边、名字加粗，标题变「我关注的」 */
const aoInit=p=>esc([...String(p.short||p.name||'')][0]||'');
const aoFav=k=>typeof AOM!=='undefined'&&AOM.follows.includes(k);
function aoStarsHTML(doc){const ps=(doc.players||[]).filter(p=>p&&p.key);if(!ps.length)return '';
  const list=[...ps].sort((a,b)=>aoFav(b.key)-aoFav(a.key));
  return `<h2 class="ao-h">${ps.some(p=>aoFav(p.key))?'我关注的':'关注球员'}</h2><div class="ao-stars">${list.map(p=>`<button data-ao="player" data-k="${esc(p.key)}"${aoFav(p.key)?' class="fav"':''}><i style="--tone:${nbqColor(p.color)}">${aoInit(p)}</i><span>${esc(p.name)}</span></button>`).join('')}</div>`}
function aoStarsDraw(){const e=document.getElementById('aoPlayers');if(!e||!AO.doc)return;const h=aoStarsHTML(AO.doc);if(e.dataset.h===h)return;
  const x=e.querySelector('.ao-stars'),left=x?x.scrollLeft:0;e.innerHTML=h;e.dataset.h=h;const y=e.querySelector('.ao-stars');if(y)y.scrollLeft=left}
aoParts.push(doc=>{const h=aoStarsHTML(doc);return h?`<section class="ao-sec" id="aoPlayers">${h}</section>`:''});
/* 出场日连成段（相邻、同样确定程度的并一行） */
function aoRanges(doc,k){const days={};(doc.slots||[]).filter(s=>s.player===k).forEach(s=>(s.dates||[]).forEach(d=>{days[d]=days[d]||s.sure==='confirmed'}));
  return Object.keys(days).sort().reduce((a,d)=>{const r=a[a.length-1];if(r&&r.sure===days[d]&&aoAddDay(r.to,1)===d)r.to=d;else a.push({from:d,to:d,sure:days[d]});return a},[])}
/* 「哪天能看到他」列表：球员弹层和日历下的「他的比赛」框共用；btn(day, session) 给每行右侧的按钮 */
function aoWhenList(doc,k,btn){const ev=doc.event||{},name=x=>{const q=aoPlayer(doc,x);return q?q.name:x||'待定'};
  const row=(day,time,small,title,sub,ses)=>[day,`<li><time><b>${time}</b><small>${small}</small></time><div><b>${title}</b><span>${sub}</span></div>${btn?btn(day,ses):''}</li>`];
  const slots=aoRanges(doc,k).map(r=>{const st=((doc.sessions||[]).find(s=>s&&aoSessionParts(s.key).day===r.from&&s.stage)||{}).stage||'单打比赛',many=r.from!==r.to;
    return row(r.from,+r.from.slice(8)+(many?'–'+ +r.to.slice(8):''),r.from<ev.mainStart?'资格赛':'正赛',esc(st)+(many?'，其中一天':''),`${many?aoDayText(r.from).split(' 周')[0]+'起':aoDayText(r.from)} · ${r.sure?'确定':'可能'}出场`,aoSessionKey(r.from,false))});
  const ms=(doc.matches||[]).filter(m=>m.a===k||m.b===k).sort((a,b)=>String(a.session).localeCompare(b.session)||(a.order||0)-(b.order||0)).map(m=>{const s=aoSessionParts(m.session);
    return row(s.day,+s.day.slice(8),s.night?'夜场':'日场','对 '+esc(name(m.a===k?m.b:m.a)),`${aoDayText(s.day)} ${s.night?'夜场':'日场'}${m.court?' · '+esc(m.court):''}${m.order?' 第 '+esc(m.order)+' 场':''}${m.round?' · '+esc(m.round):''}${m.status==='moved'?`<em class="ao-moved">时间有变${m.was?'（原 '+esc(m.was)+'）':''}</em>`:m.status==='over'?'<em>已结束</em>':''}`,m.session)});
  const all=[...ms,...slots].sort((a,b)=>a[0].localeCompare(b[0]));return all.length?`<ul class="ao-when">${all.map(x=>x[1]).join('')}</ul>`:''}
/* 球友圈入口做成卡片（v36 意见 4）：人数、帖子数、最新一条；帖子没读回来时只有名字 */
function aoCircleCard(p){const ps=typeof AOF!=='undefined'?AOF.posts.filter(x=>x.player_key===p.key):[],n=typeof AOF!=='undefined'?+AOF.fans[p.key]||0:0,ids=[...new Set(ps.map(x=>x.user_id))],top=ps[0];
  const sub=[n>=AO_FEW?n+' 位球友':'',ps.length?ps.length+' 条帖子':''].filter(Boolean).join(' · ');
  return `<button class="ao-circle" data-ao="circle" data-k="${esc(p.key)}" style="--tone:${nbqColor(p.color)}"><span class="ao-cct"><span class="ao-faces">${ids.slice(0,3).map(id=>av(aoUserOf(AOF.profiles,id))).join('')}</span><span><b>${esc(p.name)}球友圈</b>${sub?`<small>${sub}</small>`:''}</span><i aria-hidden="true">›</i></span>${top?`<span class="ao-ccq"><em>${esc(aoUserOf(AOF.profiles,top.user_id).name)}</em>${esc(top.body)}</span>`:''}</button>`}
/* 球场线（大卡、弹层头共用一套路径） */
const AO_LINES='<path d="M62 10H138L196 124H4ZM72 10L33 124M128 10L167 124M55 58H145M100 30V92M63 30H137M42 92H158M100 124V116M28 58H172"/>';
function aoPlayerHTML(doc,k){const p=aoPlayer(doc,k);if(!p)return '';
  const n=typeof AOF!=='undefined'?+AOF.fans[k]||0:0,meta=[p.cn?'中国':'',n>=AO_FEW?n+' 位球友关注':n?'有人关注':''].filter(Boolean).join(' · ');
  const today=aoClock(Date.now()).day,go=AO_TO.day?(day=>day>=today?`<button class="ao-mini" data-ao="pday" data-d="${day}" data-k="${esc(k)}">看赛程</button>`:''):null,list=aoWhenList(doc,k,go);
  return `<div class="ao-ps"><header class="ao-pf" style="--tone:${nbqColor(p.color)}"><svg viewBox="0 0 200 130" fill="none" aria-hidden="true">${AO_LINES}</svg>
  <div>${p.latin?`<small>${esc(p.latin)}</small>`:''}<h3>${esc(p.name)}</h3>${meta?`<p>${esc(meta)}</p>`:''}</div><button data-ao="pclose" aria-label="关闭">×</button></header>
  <h4>哪天能在现场看到${esc(p.name)}</h4>${list||'<p class="ao-none">还没公布</p>'}
  ${aoCircleCard(p)}${aoFollowBtn(k,p.name)}</div>`}
/* 地址 ↔ 弹层：#/ao/p/<球员键>（场次页、球员圈是整页，见 0611） */
let AO_SHEET=null,AO_SHEET_PUSHED=false;
const aoSheetAt=()=>{const m=/^#\/ao\/p\/([0-9a-z_-]+)$/.exec(location.hash||'');return m?m[1]:null};
const aoSheetHTML=(doc,k)=>aoPlayer(doc,k)?aoPlayerHTML(doc,k):'';
function aoSheetRoute(){const k=aoSheetAt();
  if(k&&k!==AO_SHEET&&AO.doc&&aoSheetHTML(AO.doc,k)){AO_SHEET=k;aoSheet(aoSheetHTML(AO.doc,k),()=>{if(AO_SHEET_PUSHED)history.back();else{try{history.replaceState(null,'','#/ao')}catch(_){}aoSheetRoute()}})}
  else if(!k&&AO_SHEET){AO_SHEET=null;AO_SHEET_PUSHED=false;aoSheetClose()}}
addEventListener('hashchange',()=>{if(typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON)aoSheetRoute()});
aoAfter.push(()=>aoSheetRoute());   // 直接打开链接：内容到了再开
AO_TO.player=k=>{if(aoAt()&&!aoSheetAt()){location.hash='#/ao/p/'+k;AO_SHEET_PUSHED=true}};
aoClicks.player=b=>AO_TO.player(b.dataset.k);
aoClicks.pclose=()=>{const f=UI.sheetBack||UI.modalBack;if(f)f()};
aoClicks.pday=b=>{const d=b.dataset.d;if(typeof AO_FOCUS!=='undefined')AO_FOCUS=b.dataset.k;if(AO_SHEET_PUSHED)history.back();else{try{history.replaceState(null,'','#/ao')}catch(_){}aoSheetRoute()}setTimeout(()=>AO_TO.day&&AO_TO.day(d),0)};
