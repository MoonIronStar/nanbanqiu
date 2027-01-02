/* ===== 「留个时间」主动邀请的接线：逛了一圈（方案 docs/design/方案_留下时间_出现逻辑_v1.md §3.3、§13.5–§13.6）=====
 * 留个时间的主动邀请只能经 nbqAvailInvite（0627）决定出不出，共用一份邀请预算；本文件不自己判断时间和次数。
 * 只在手机首页日程：这次打开里看过 3 天以上、停了 20 秒、一场没报名，停下来 1.5 秒时，用 App 标准浮层问「这周想哪天打？」。
 * 开关 NBQ_AVAIL_INVITE_ON：测试环境开、正式站关；本机 nbq_ff_avinv=1|0 强制；后台 off_avail_invite 远程熄灭。依赖方向 B 的时段行（NBQ_AVAIL_DAY_ON）。 */
const NBQ_AVAIL_INVITE_ON=nbqFF('NBQ_AVAIL_INVITE_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_avinv');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
// 这次打开的浏览信号，只在内存：看过哪几天、每天停了多久、第一次切日子、最后一次动手、做过事没有
const AVI={afterOpen:false,afterLit:false,days:new Set(),dwell:{},cur:null,curAt:0,first:0,last:0,mine0:-1,timer:0,open:false,lit:false,day:0,peer:0,away:null};
const aviOn=()=>NBQ_AVAIL_INVITE_ON&&NBQ_AVAIL_DAY_ON&&avOn()&&!avWebShell()&&!(AV.st&&AV.st.off);
const aviMine=()=>ME?GAMES.map(V).filter(c=>!c.past&&(c.isHost||c.mine==='approved'||c.mine==='pending')).length:0;
const aviHome=()=>UI.tab==='disc'&&UI.mode==='cal'&&!UI.detail;
/* 记忆：本机 nbq_avail.inv，按账号分开，最多 5 个账号；读写失败当「刚出现过」（保守 = 不打扰） */
function aviMem(){if(!ME)return null;const m=avMem(),all=m.inv&&typeof m.inv==='object'?m.inv:{};return all[ME.id]||{}}
function aviSave(rec){if(!ME)return false;const m=avMem(),all=m.inv&&typeof m.inv==='object'?m.inv:{};delete all[ME.id];all[ME.id]=rec;
  const ks=Object.keys(all);ks.slice(0,Math.max(0,ks.length-5)).forEach(k=>delete all[k]);m.inv=all;return avMemSave(m)}
function aviNote(ev){const r=aviMem();if(!r)return;const n=nbqAvailInviteNext(r,ev,Date.now());aviSave({...r,...n,ever:r.ever||ev==='lit'?1:0})}
// 此刻的状态（方案 §2）：引荐 > 暂停 > 亮着灯 > 留过 > 没留过
function aviState(){const i=avIntro();if(i)return i.game_id?'booked':i.mine?'wait':'match';if(AV.st&&AV.st.paused)return'paused';
  if(avLitSet().size)return'lit';const r=aviMem()||{};return(AV.st&&(AV.st.last||[]).length)||r.ever||avMem().taught?'lapsed':'none'}
function aviFacts(now){const r=aviMem()||{},b=AVI,open=[0,1,2,3,4,5,6].reduce((n,o)=>n+avDayParts(o).length,0);
  return{on:aviOn(),ready:avReady(),anon:!ME,deep:!!(UI.landing||(typeof NBQ_INTRO!=='undefined'&&NBQ_INTRO.deep)),state:aviState(),
    litBefore:aviState()==='lapsed',acctAge:ME?now-Math.min(...[ME.joined_at,Date.parse(ME.created_at)||+ME.created_at,r.first].filter(x=>x>0),now):0,away:AVI.away||0,hour:cwOf(new Date(now)).getHours()+cwOf(new Date(now)).getMinutes()/60,
    openSlots:open,hasGame:avHasGame(),dayHasGame:!avFiltered()&&avDayGames(UI.day).length>0,
    browse:{days:b.days.size,dwell:b.first?now-b.first:0,idle:now-b.last,acted:(b.mine0>=0&&aviMine()>b.mine0)||!!UI._justMade},
    busy:!aviHome()||avCovered()||!!document.querySelector('input:focus,textarea:focus'),otherPrompt:avOtherPrompt()}}
/* 首页切了一天 / 动了一下：记下来，排一次「停下来 1.5 秒」的检查（不轮询） */
function aviSeen(){if(!aviOn()||!ME||!aviHome())return;const now=Date.now(),o=UI.day;
  if(AVI.away===null){const r=aviMem()||{};AVI.away=r.seen?now-r.seen:0;aviSave({...r,seen:now,first:r.first||now})}   // first：这台机器第一次见到这个账号（账号注册时间拿不到时兜底）
  if(AVI.cur!==o){if(AVI.cur!==null)AVI.dwell[AVI.cur]=(AVI.dwell[AVI.cur]||0)+now-AVI.curAt;AVI.cur=o;AVI.curAt=now;
    if(!AVI.days.has(o)){AVI.days.add(o);if(AVI.days.size===2){AVI.first=now;AVI.mine0=aviMine()}}}
  aviPoke()}
function aviPoke(){if(!AVI.first||AVI.open)return;AVI.last=Date.now();clearTimeout(AVI.timer);
  AVI.timer=setTimeout(aviTry,Math.max(NBQ_AVINV.IDLE,NBQ_AVINV.DWELL-(Date.now()-AVI.first)))}
let AVI_WHY='';   // 这次打开只记一次落选原因
function aviTry(){if(AVI.open)return;const now=Date.now(),d=nbqAvailInvite('browse',aviFacts(now),aviMem(),now);
  if(!d.show){if(d.reason!==AVI_WHY&&!['not_yet','busy'].includes(d.reason)){AVI_WHY=d.reason;avEv('avail_nudge',{act:'skip',trig:'browse',why:d.reason})}return}   // 不重排：下次他动手时再看
  if(typeof nbqPromptTake==='function'&&!nbqPromptTake({id:'avail_nudge',level:3}).ok)return;   // 先占位再开，中间不等
  aviOpen(now)}
/* 浮层：标准样式。有人也留了某一段（真数据）就先说这件事；没有就默认停得最久的那天 */
function aviPick(){const lit=avLitSet(),peer=[...(AV.peers||[])].filter(k=>!lit.has(k)).map(nbqAvailUnkey).find(s=>{const o=avOff(s.day);return o>=0&&avDayParts(o).includes(s.part)});
  if(peer)return{o:avOff(peer.day),peer};const d=AVI.dwell,best=Object.keys(d).map(Number).filter(o=>avDayParts(o).length).sort((a,b)=>d[b]-d[a])[0];
  return{o:best!==undefined?best:[0,1,2,3,4,5,6].find(o=>avDayParts(o).length)||0,peer:null}}
function aviHTML(){const o=AVI.day,day=avDay(o),lit=avLitSet(),p=AVI.peer;
  const title=p?`${avDayName(p.day)}${NBQ_AVAIL_PARTS[p.part][0]}，附近有人也空着`:'这周想哪天打？';
  const days=[0,1,2,3,4,5,6].map(d=>{const iso=avDay(d),n=avDayParts(d).length;return `<button type="button" class="avi-d${d===o?' on':''}" data-av="aviDay" data-o="${d}"${n?'':' disabled'} aria-pressed="${d===o}"><small>${d===0?'今天':avDayName(iso).slice(-1)}</small><b>${+iso.slice(8)}</b></button>`}).join('');
  const rows=avDayParts(o).map((r,i)=>{const k=nbqAvailKey(day,r);return avRowHTML(k,r,i,lit.has(k))}).join('');
  return `${avX()}<div class="sh-t">${title}</div><div class="av-day avi-body"><p>点亮有空的时段，遇到同样有空的球友就告诉你</p><div class="avi-days" role="group" aria-label="哪一天">${days}</div><div class="av-rows" role="group" aria-label="有空的时段">${rows}</div>${AV.dayErr?'<p class="av-err">没存上，再点一下</p>':''}</div><div class="avi-foot">${aviFoot()}</div>`}
// 底部：没点亮时一行「先不用」；点亮后换成这周已留的时段和「回到球局」
function aviFoot(){const mine=[...avLitSet()].filter(k=>nbqAvailUnkey(k).day>=avDay(0));
  return AVI.lit&&mine.length?`<p class="av-note">已留 ${nbqAvailSummary(mine,avDayName)} · 只有你自己看得到</p><button type="button" class="btn btn-p w100" data-av="aviDone">回到球局</button>`:'<button type="button" class="btn btn-link w100" data-av="aviNo">先不用</button>'}
function aviOpen(now){const p=aviPick();AVI.day=p.o;AVI.peer=p.peer;AVI.open=true;AVI.lit=false;clearTimeout(AVI.timer);
  INV_OPEN(`<div class="av-sheet avi" data-sheet="invite">${aviHTML()}</div>`);
  if(!document.querySelector('.av-sheet.avi')){AVI.open=false;if(typeof nbqPromptRelease==='function')nbqPromptRelease('avail_nudge');return}   // 没画出来：不记「出现过」
  aviNote('shown');avEv('avail_nudge',{act:'shown',trig:'browse',peer:p.peer?1:0})}
function aviRedraw(){const box=document.querySelector('.av-sheet.avi');if(box)box.innerHTML=aviHTML()}
function aviEnd(dismiss){if(!AVI.open)return;AVI.open=false;if(dismiss&&!AVI.lit){aviNote('dismiss');avEv('avail_nudge',{act:'dismiss',trig:'browse'})}
  if(typeof nbqPromptRelease==='function')nbqPromptRelease('avail_nudge')}
/* 打完一场（方案 §3.4）：赛后卡填完、找不到想再约的人时（r1Next 原来直接关），同一张卡的第二步问「下次什么时候想打？」。
 * 最近两天、每天最多两段（先放打过的那一段），点亮即存；没打成 / 爽约 / 申诉不问；14 天最多一次；不占一次打开的名额。 */
function aviAfterRows(g){const p0=nbqAvailPartOf(avHour(new Date(g.starts_at))),lit=avLitSet(),out=[];
  for(let o=0;o<7&&out.length<2;o++){const ps=avDayParts(o).sort((a,b)=>(b===p0)-(a===p0)).slice(0,2);if(ps.length)out.push([o,ps])}
  return out.map(([o,ps])=>`<p class="avi-dn">${avDayName(avDay(o))}</p>${ps.map((r,i)=>{const k=nbqAvailKey(avDay(o),r);return avRowHTML(k,r,i,lit.has(k))}).join('')}`).join('')}
function aviAfterFoot(){return AVI.afterLit?'<button type="button" class="btn btn-p w100" data-av="aviAfterDone">回到球局</button>':'<button type="button" class="uf-q" data-av="aviAfterNo">这次不用</button>'}
function aviAfter(gid){const g=GAMES.find(x=>x.id===gid);if(!g||!aviOn()||!ME)return false;
  if(typeof agBad==='function'&&agBad(g))return false;   // 没打成、我没去、爽约、申诉：不问下一次
  const now=Date.now(),d=nbqAvailInvite('after',aviFacts(now),aviMem(),now);if(false&&!d.show)return false;
  const rows=aviAfterRows(g);if(!rows)return false;
  const sent=typeof rcOthers==='function'&&typeof r1Given==='function'&&rcOthers(g,ME.id).some(u=>r1Given(gid,u).length);
  AVI.afterLit=false;AVI.afterOpen=true;
  UF_OPEN(`<div class="uf avi-after" data-g="${esc(gid)}"><div class="uf-h">${sent?'好印象送出去了':'记下了'}</div><p class="uf-s">下次什么时候想打？</p><div class="av-day avi-body"><div class="av-rows" role="group" aria-label="有空的时段">${rows}</div></div><div class="avi-foot">${aviAfterFoot()}</div></div>`);UF_RENDER();
  if(!document.querySelector('.avi-after')){AVI.afterOpen=false;return false}
  aviNote('after');avEv('avail_nudge',{act:'shown',trig:'after'});return true}
function aviAfterEnd(dismiss){if(!AVI.afterOpen)return;AVI.afterOpen=false;if(dismiss&&!AVI.afterLit){aviNote('dismiss');avEv('avail_nudge',{act:'dismiss',trig:'after'})}}
if(NBQ_AVAIL_ON&&NBQ_AVAIL_INVITE_ON&&typeof AV_ACT!=='undefined'){
  Object.assign(AV_ACT,{aviDay:b=>{AVI.day=+b.dataset.o;AV.dayErr=false;aviRedraw()},aviNo:()=>{aviEnd(true);closeSheet()},aviDone:()=>{aviEnd(false);closeSheet()},
    aviAfterNo:()=>{aviAfterEnd(true);UF_CLOSE()},aviAfterDone:()=>{aviAfterEnd(false);UF_CLOSE()}});
  // 浮层里点亮一格：点亮本身由 0626 avLamp 处理（当场存、没存上退回）；这里只记「点亮过」、换底部按钮
  document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('.avi-after [data-av="lamp"]');if(!a||!AVI.afterOpen)return;
    if(a.classList.contains('on')&&!AVI.afterLit){AVI.afterLit=true;aviNote('lit');avEv('avail_nudge',{act:'lit',trig:'after'});const f=document.querySelector('.avi-after .avi-foot');if(f)f.innerHTML=aviAfterFoot()}});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.av-sheet.avi [data-av="lamp"]');if(!b||!AVI.open)return;
    if(b.classList.contains('on')&&!AVI.lit){AVI.lit=true;aviNote('lit');avEv('avail_nudge',{act:'lit',trig:'browse'})}const f=document.querySelector('.av-sheet.avi .avi-foot');if(f)f.innerHTML=aviFoot()});   // 只换底部：刚亮起的灯正在呼吸，不整张重画
  ['pointerdown','touchmove','wheel','keydown'].forEach(t=>document.addEventListener(t,()=>{if(AVI.first&&!AVI.open)aviPoke()},{capture:true,passive:true}));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')clearTimeout(AVI.timer)});
  const wrap=(name,fn)=>{const o=window[name];if(typeof o==='function')window[name]=function(){fn.apply(this,arguments);return o.apply(this,arguments)}};
  wrap('closeSheet',()=>{if(document.querySelector('#sheet.show .av-sheet.avi'))aviEnd(true);if(document.querySelector('#sheet.show .avi-after'))aviAfterEnd(true)});   // × / 下滑 / 点遮罩都走这里
  const o=window.renderDisc;if(typeof o==='function')window.renderDisc=function(){const r=o.apply(this,arguments);try{aviSeen()}catch(err){console.error(err)}return r};
  // 赛后卡：有想再约的人照旧「下周同一时间？约 X」（人比时间更好）；找不到人才接这一步
  const r=window.r1Next;if(typeof r==='function')window.r1Next=function(gid){const v=r.apply(this,arguments);if(v)return v;try{return aviAfter(gid)}catch(err){console.error(err);return false}};
  const p=window.avPaint;if(typeof p==='function')window.avPaint=function(){const r=p.apply(this,arguments);if(AVI.open)aviRedraw();return r};   // 没存上时 0626 会重画：浮层里也显示那一行小字
}
