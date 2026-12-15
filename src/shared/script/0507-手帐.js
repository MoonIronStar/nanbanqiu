/* ===== 我的网球手帐：页面（#992 P1b-2，ADR 0025 D2 / D5 / D7）=====
 * 开关 NBQ_GROWTH_ON：默认开（12-11 开放，#1288）；单机可用 localStorage nbq_ff_growth=0 关掉；后台可远程熄灭 off_growth。
 *   关着：不显示入口、不读接口。
 * 数据 GROWTH 只认服务器：读 nbqLoadAll → nbqApply → nbqGrowthIn（读不到保留之前的同一个人的；ok=false 期间不许写）；
 *   写 nbqWrite(POST /api/growth、DELETE /api/growth/:id) 成功后整体重读（nbqRefresh），页面以读回为准。演示模式（NBQ_NET 空）只改内存。
 * 入口：PWA「我的」页一行 → 页面画在 #meBody（「‹ 我的」返回）；网页 = 顶栏「手帐」标签，画在 #szScr。
 * 本批：封面（问候 + 年份 + 大数字）、记录列表（按月，默认 3 个月 + 更早的 N 场）、写一条（打球 / 教练课 + 书写区）、记录详情（改 / 删）。
 *   P1b-2b：顶部卡（打完没写 / 还没记过，一次一张，点完卡里回一句再收起）。P1c：页签「记录 / 成长」，成长 = 蛛网图 + 自评、六项笔记、单项页；回访卡。P1d：足迹页签与年度回顾（0508）。 */
const NBQ_GROWTH_ON=nbqFF('NBQ_GROWTH_ON',(()=>{try{return localStorage.getItem('nbq_ff_growth')!=='0'}catch(_){return true}})());
let GROWTH={ok:false,logs:[],assess:[],skips:[]};
const GR_FMTN={single:'单打',double:'双打',solo:'自己练'},GR_LKN={private:'私教',group:'小组'};
const grStr=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const grDay=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d/.test(v)?v.slice(0,10):null;
const grNum=v=>v==null||v===''||!isFinite(+v)?null:+v;
const grNames=a=>Array.isArray(a)?a.filter(x=>typeof x==='string'&&x):[];
// 接口 → 前台（转换口）：坏行丢掉，枚举走 nbqEnum（认不出的上报 + 兜底）；不是对象 / 没有 logs 数组 → null（= 没读到）
function nbqFromGrowth(d){if(!d||!Array.isArray(d.logs))return null;
  const note=n=>({id:n.id,kind:nbqEnum('growth.note_kind',n.kind,GR_NK,'idea'),skill:nbqEnum('growth.skill',n.skill,GR_SK,null),body:n.body,asked_on:grDay(n.asked_on),
    insights:(Array.isArray(n.insights)?n.insights:[]).filter(i=>i&&typeof i.body==='string').map(i=>({id:i.id,said_on:grDay(i.said_on),body:i.body}))});
  const logs=d.logs.filter(l=>l&&typeof l.id==='string'&&grDay(l.played_on)).map(l=>({id:l.id,game_id:typeof l.game_id==='string'?l.game_id:null,auto:l.auto===true,played_on:grDay(l.played_on),
    kind:nbqEnum('growth.kind',l.kind,['play','lesson'],'play'),fmt:nbqEnum('growth.fmt',l.fmt,['single','double','solo'],null),place:grStr(l.place,30),partners:grNames(l.partners),opponents:grNames(l.opponents),
    score:grStr(l.score,30),dur_h:grNum(l.dur_h),coach:grStr(l.coach,20),lesson_kind:nbqEnum('growth.lesson_kind',l.lesson_kind,['private','group'],null),fee:grNum(l.fee),
    notes:(Array.isArray(l.notes)?l.notes:[]).filter(n=>n&&typeof n.id==='string'&&typeof n.body==='string').sort((a,b)=>(+a.pos||0)-(+b.pos||0)).map(note)}));
  const as=(Array.isArray(d.assess)?d.assess:[]).filter(a=>a&&grDay(a.assessed_on)).map(a=>({assessed_on:grDay(a.assessed_on),...Object.fromEntries(GR_SK.map(k=>[k,Number.isInteger(a[k])&&a[k]>=1&&a[k]<=5?a[k]:null]))}));
  return{logs,opened:d.opened!==false,assess:as,skips:Array.isArray(d.skips)?d.skips.filter(x=>typeof x==='string'):[]}}
// 读入（nbqApply 调用）：读到了 → 以服务器为准；没读到 → 同一个人保留之前的，换了人清空
function nbqGrowthIn(g,same){if(!same){SZ.open=false;SZ.yr=null;SZ.months=3;SZ.hl=null;SZ.S=null;SZ.nb={};SZ.bye=null;SZ.pg=null;SZ.tab='log';SZ.skv=null;SZ.rv=null;SZ.rvOff=0;SZ.mn=6;SZ.qk=null;SZ.imp=null;SZ.nd={};szYvX()}   // 退出 / 换人：页面状态也清（#992 复核 a）
  if(g){GROWTH={ok:true,...g};return}if(!same)GROWTH={ok:false,logs:[],assess:[],skips:[]}}
const szReady=()=>GROWTH.ok||!nbqOn();
const szToday=()=>new Date(+cwDayStart(new Date())+12*36e5).toISOString().slice(0,10);   // 当地今天（城市日 0 点 + 12 小时取 UTC 日期，不读手机时区）
const grMd=s=>`${+s.slice(5,7)}月${+s.slice(8,10)}日`;
const grWd=s=>'周'+'日一二三四五六'[new Date(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))).getUTCDay()];
const grTitle=l=>grIsLesson(l)?`教练课 · ${l.coach||'教练'}`:l.place||(l.fmt==='solo'?'自己练':'没写地点');
const szRes=s=>({win:'赢',lose:'输'})[grScoreRes(s)]||'';
function grMeta(l){const a=[];
  if(!grIsLesson(l)){a.push(GR_FMTN[l.fmt]||'打球');if(l.score)a.push((l.score+' '+szRes(l.score)).trim());
    if(l.fmt==='double'&&l.partners.length)a.push('和 '+l.partners.join('、')+' 搭档');else if(l.opponents.length)a.push('和 '+l.opponents.join('、'))}
  else{if(l.place)a.push(l.place);a.push(GR_LKN[l.lesson_kind]||'私教')}
  if(l.dur_h)a.push(l.dur_h+' 小时');return a.join(' · ')}

/* ---- 页面（第一屏对齐定稿原型 V68，P2a；样式在 0371）---- */
const SZ_CVK='nbq_sz_cover',szCvMin=()=>{try{return localStorage.getItem(SZ_CVK)==='min'}catch(_){return false}};   // 封面收起：只记本机
const SZ_RT='<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',SZ_CHEV='<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',SZ_PEN='<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>';
// 每月一列圆点，一点一场；当前月荧光黄（全部 = 从最早一场到现在，最多 36 个月）
function szDots(ls){const t=szToday(),Y=+t.slice(0,4),al=SZ.yr==='all',p2=n=>String(n).padStart(2,'0');let ms=[];
  if(!al)for(let m=1;m<=12;m++)ms.push(`${SZ.yr}-${p2(m)}`);
  else{if(!ls.length)return'';let[y]=ls[ls.length-1].played_on.split('-').map(Number),m=1;while(y<Y||(y===Y&&m<=+t.slice(5,7))){ms.push(`${y}-${p2(m)}`);m++;if(m>12){m=1;y++}}ms=ms.slice(-36)}
  const cnt=ms.map(k=>ls.filter(l=>l.played_on.startsWith(k)).length),mx=Math.max(1,...cnt),W=326,cw=W/ms.length,rad=Math.min(4.6,cw*.3,58/mx/2.5),cur=t.slice(0,7);
  const dots=ms.map((k,i)=>{const x=(cw*(i+.5)).toFixed(1),mo=+k.slice(5);let r='',lab='';for(let j=0;j<cnt[i];j++)r+=`<circle cx="${x}" cy="${(72-j*rad*2.5-rad).toFixed(1)}" r="${rad.toFixed(1)}" fill="${k===cur?'var(--lime)':'rgba(242,248,240,.8)'}"/>`;
    if(al){if(mo===1)lab=`<text class="y" x="${(cw*i).toFixed(1)}" y="92">${k.slice(0,4)}</text>`;else if(mo%3===1&&ms.length<=24)lab=`<text x="${x}" y="92" text-anchor="middle">${mo}月</text>`;else if(mo===7)lab=`<text x="${x}" y="92" text-anchor="middle">7月</text>`}
    else if(mo%3===1)lab=`<text x="${x}" y="92" text-anchor="middle">${mo}月</text>`;
    if(al&&mo===1&&i)r+=`<line x1="${(cw*i).toFixed(1)}" x2="${(cw*i).toFixed(1)}" y1="4" y2="80" stroke="rgba(242,248,240,.16)"/>`;return r+lab}).join('');
  return `<div class="sz-dots"><svg viewBox="0 0 ${W} 98" role="img" aria-label="每月场次">${dots}</svg></div>`}
// 收起后的一行：N 场 · N 小时 + 近 12 个月小柱
function szMini(ls,all){const t=szToday(),ks=[];for(let i=11;i>=0;i--)ks.push(new Date(Date.UTC(+t.slice(0,4),+t.slice(5,7)-1-i,1)).toISOString().slice(0,7));
  const c=ks.map(k=>all.filter(l=>l.played_on.startsWith(k)).length),mx=Math.max(1,...c);
  return `<div class="sz-mini"><b>${ls.length}</b>场 · ${Math.round(grHours(ls))} 小时<span class="sz-sp" aria-hidden="true">${c.map((v,i)=>`<i class="${i===11?'c':''}" style="height:${Math.round(v/mx*20)}px"></i>`).join('')}</span></div>`}
function szCover(ls,all,back){const t=szToday(),y=+t.slice(0,4),n=ls.length,ps=new Set(ls.flatMap(grWho)).size,cs=new Set(ls.filter(l=>l.place).map(l=>l.place)).size,st=grCurStreak(all,t);
  const last=all.length?all.slice().sort(grByDate)[0].played_on:null,g=grGreetLine(all,t),f=(v,u,s)=>`<div><b>${v}<i>${u}</i></b><span>${s}</span></div>`;
  const yrs=[y,...(all.some(l=>l.played_on.startsWith(String(y-1)))?[y-1]:[]),'all'],nm=typeof ME!=='undefined'&&ME&&ME.name?'，'+esc(ME.name):'';
  return `<section class="sz-hero">${back}<div class="sz-bar"><span class="sz-nm">我的网球手帐</span><div class="sz-yr">${yrs.map(k=>`<button data-a="szYr" data-y="${k}" class="${String(SZ.yr)===String(k)?'on':''}">${k==='all'?'全部':k}</button>`).join('')}</div></div>
    <div class="sz-hi">${grGreetHour(cwOf(new Date()).getHours())}${nm}<small>${esc(szImpNote()||g.t)}</small></div>
    <div class="sz-cvb"><div>${n?`<div class="sz-big"><b>${n}</b><span>场球</span></div><div class="sz-facts">${f(Math.round(grHours(ls)),'小时','在球场上')}${f(ps,'位','球友')}${f(cs,'处','球场')}${st?f(st,'周','连续在打'):last?f(grDaysAgo(last,t),'天','距上次'):''}</div>`:''}${szDots(ls)}</div></div>${all.length?`<div class="sz-cvm"><div>${szMini(ls,all)}</div></div><button class="sz-cvt" data-a="szCv" aria-label="收起或展开封面" aria-expanded="${!szCvMin()}">${SZ_CHEV}</button>`:''}</section>`}
function szList(ls){if(!ls.length)return `<div class="sz-emp"><b>${SZ.yr==='all'?'':SZ.yr+' 年'}还没有记录</b><p>打过的球、上过的课，写下的都在这里。</p></div>`;
  const fm=grFirstMeet(GROWTH.logs),ms=[...new Set(ls.map(l=>l.played_on.slice(0,7)))],sh=ms.slice(0,SZ.months),rest=ls.filter(l=>!sh.includes(l.played_on.slice(0,7))).length,y=szToday().slice(0,4);
  const ent=l=>{const n0=l.notes.find(x=>x.kind!=='fix'),fx=l.notes.find(x=>x.kind==='fix'),more=l.notes.length-(n0?1:0)-(fx?1:0),meet=Object.entries(fm).filter(([,o])=>o.i>0&&o.log.id===l.id).map(([w])=>w);
    return `<button class="sz-ent${l.id===SZ.hl?' new':''}" data-a="szOpen" data-id="${esc(l.id)}"><div class="sz-d">${+l.played_on.slice(8,10)}<span>${grWd(l.played_on)}</span></div><div class="sz-eb"><div class="sz-el">`
      +`<strong class="${grIsLesson(l)||l.place?'':'no'}">${esc(grTitle(l))}</strong><div class="sz-m">${esc(grMeta(l))}${meet.length?`<i class="sz-src sz-meet">第一次和 ${esc(meet.join('、'))} 打</i>`:''}</div></div>`
      +`<div class="sz-er">${n0?`<div class="sz-nq"><i class="sz-kd ${n0.kind}"></i><span>${esc(n0.body)}</span></div>`:''}${fx?`<q class="sz-ex">想改进：${esc(fx.body)}</q>`:''}${more>0?`<div class="sz-nm">还有 ${more} 条</div>`:''}</div></div></button>`};
  return `<section class="sz-sec">`+sh.map(m=>{const g=ls.filter(l=>l.played_on.startsWith(m));return `<div class="sz-mo"><b>${m.slice(0,4)!==y?m.slice(0,4)+' 年 ':''}${+m.slice(5)} 月</b><span>${g.length} 场</span></div>`+g.map(ent).join('')}).join('')
    +(rest?`<button class="sz-older" data-a="szMore">更早的 ${rest} 场</button>`:'')+'</section>'}
function szPageHTML(){const back=typeof renderMe==='function'?'<button class="sz-back" data-a="szBack" aria-label="返回我的"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>':'';
  if(!szReady())return `<div class="sz">${back}<div class="sz-empty"><b>手帐还没读到</b><p>网络好了会自动出来。</p></div></div>`;
  szImport();if(SZ.imp==='run')return `<div class="sz">${back}<div class="sz-empty"><b>正在整理你打过的球…</b></div></div>`;
  if(SZ.yr==null)SZ.yr=grDefYear(GROWTH.logs,szToday());const all=GROWTH.logs,nw=!all.length,tabs=!nw||GROWTH.assess.length>0;if(!tabs)SZ.tab='log';const ls=grInRange(all,SZ.yr).sort(grByDate),T3=['log','grow','foot'];
  const tb=[['log','记录'],['grow','成长'],['foot','足迹']].map(([k,n])=>`<button data-a="szTab" data-t="${k}" class="${SZ.tab===k?'on':''}">${n}</button>`).join('');
  return `<div class="sz${nw?' sz-start':szCvMin()?' sz-min':''}"><h1 class="sz-ttl">我的网球手帐</h1>${nw?szStartCover(back):szCover(ls,all,back)}${szCardHTML()}${nw?szStartCard():''}${tabs?`<nav class="sz-tabs" aria-label="三个栏目"><div class="sz-tr"><div class="sz-sg" style="--i:${Math.max(0,T3.indexOf(SZ.tab))}"><i class="sz-ind"></i>${tb}</div></div>${nw?'':`<button class="sz-fab" data-a="szNew">${SZ_PEN}写一条</button>`}</nav>`:''}${SZ.tab==='grow'?szGrow():SZ.tab==='foot'?szFoot(ls):nw?szStart():szList(ls)}</div>`}
// 顶部卡书写区正在输入时，后台重读引起的重画先不动页面（组字中改 DOM 会丢字，ADR 0023 G3）；自己的动作用 szPaint(1) 强制重画
const szTyping=()=>{const a=typeof document!=='undefined'&&document.activeElement;return!SZ.force&&!!(a&&a.matches&&a.matches('.sz-cd .sz-ci,.sz-cd .sz-rvt,.sz-cd .sz-qkin input'))};
const szPaint=f=>{SZ.force=!!f;try{if(typeof renderMe==='function'){if(SZ.open)renderMe()}else{const h=document.getElementById('szScr');if(h&&!h.hidden&&!szTyping())h.innerHTML=szPageHTML()}}finally{SZ.force=false}};

/* ---- 顶部卡（ADR 0025 D7）：打完没写 → 回访 → 还没记过。规则层 grPickCard 挑一张 ---- */
const SZ_FMT={singles:'single',doubles:'double',rally:'single'};
const szDayOf=d=>new Date(+cwDayStart(d)+12*36e5).toISOString().slice(0,10);
// 昵称带进名字框前，分隔符换成空格（不然保存时 szNames 把一个人拆成两个），换完再截 12 字；口径同服务器 api_growth_open（#1271）
const szOneName=w=>szNames(w).join(' ').replace(/\s+/g,' ').slice(0,12).trim();
// 内存里我（发起 / 已通过）的球局 → 规则层的形状
// 记进手帐的场地最多 30 字（服务器上限）：全名放不下用简称，简称也放不下就截（#1260）。只管写入和表单预填（rec），页面显示仍用全名
const szPlaceName=v=>[v.name,v.short].find(x=>x&&[...x].length<=30)||[...(v.name||'')].slice(0,30).join('').trim();
function szMyGames(){if(!ME||typeof GAMES==='undefined')return[];return GAMES.map(V).filter(c=>c.isHost||c.mine==='approved').map(c=>({id:c.id,on:szDayOf(c.start),start:c.start,ended:c.past||c.status==='completed',cancelled:c.status==='cancelled',
  fmt:SZ_FMT[c.game_type]||'single',place:c.v?c.v.name:'',rec:c.v?szPlaceName(c.v):'',dur:c.duration_min>0?Math.round(c.duration_min/6)/10:null,who:c.appr.filter(p=>p.user_id!==ME.id).map(p=>szOneName((U(p.user_id)||{}).name||'')).filter(Boolean).slice(0,6)}))}
const szFirstK=()=>'nbq_sz_first_'+(ME?ME.id:'');
const szFirstSeen=()=>{try{return!!localStorage.getItem(szFirstK())}catch(_){return false}};
const szDw=(s,t)=>{const d=-grDaysAgo(s,t);return d===0?'今天':d===1?'明天':d===2?'后天':grMd(s)+' '+grWd(s)};
const szIdle=k=>{const n=szNbOf(k);return n.L.length||n.t.trim()?'':' idle'};
function szCardHTML(){if(SZ.bye)return `<section class="sz-cd${SZ.bye.out?' gone':''}"><div class="sz-rp"><b>${esc(SZ.bye.h)}</b>${SZ.bye.m?`<p>${esc(SZ.bye.m)}</p>`:''}</div></section>`;
  if(SZ.rv){const n=szRvNote();if(n)return szRvHTML(n)}
  const t=szToday(),gs=szMyGames(),c=grPickCard({logs:GROWTH.logs,today:t,pending:grPending(gs,GROWTH.logs,GROWTH.skips,t),firstSeen:szFirstSeen()});SZ.pg=c&&c.n==='pending'?szAsLog(c.game):null;
  if(c&&c.notes&&!SZ.rvOff){SZ.rv={L:c.notes.map(n=>n.id),i:0};return szRvHTML(szRvNote())}
  if(SZ.pg){const g=SZ.pg,meta=`${grMd(g.on)} ${grWd(g.on)} · ${GR_FMTN[g.fmt]}${g.place?' · '+g.place:''}${g.who.length?' · '+g.who.join('、'):''}`;
    return `<section class="sz-cd" data-card="pending"><button class="sz-pm" data-a="szPenMeta" aria-label="补日期、地点、球友"><span>${esc(meta)}</span>${SZ_RT}</button><div class="sz-cmp">${szNbox('card')}</div><div class="sz-ca"><button class="btn btn-p${szIdle('card')}" data-a="szPenSave">记下</button><button class="sz-cl" data-a="szPenSkip">先不写</button></div></section>`}
  return''}
// 回访（一件 / 几件，最多 3 条）：这一轮按开始时的名单轮着问（读回后名单不变）；问完这一轮，本次打开不再起新一轮
const GR_APH={serve:'先停一下再抛，稳多了',forehand:'引拍早一点，就不赶了',backhand:'先转肩，手臂跟着走',volley:'迎上去推，别挥',footwork:'小碎步调整，比大步稳',mental:'丢了分，先回站位'};
const szRvNote=()=>{const R=SZ.rv;while(R&&R.i<R.L.length){const n=grAllNotes(GROWTH.logs).find(x=>x.id===R.L[R.i]);if(n)return n;R.i++}return null};
const szRvHTML=n=>{const N=SZ.rv.L.length;return `<section class="sz-cd" data-card="${N>1?'checkN':'check1'}"><p class="sz-ck sz-ckn"><span>${grMd(n.log.played_on)} 写下的想改进</span> ${N>1?`<span>${SZ.rv.i+1} / ${N}</span>`:''}</p><b class="sz-ch">${esc(n.body)}</b>
  <p class="sz-cm">这阵子有什么新体会？</p><textarea data-zrv class="sz-rvt" rows="3" maxlength="300" placeholder="比如：${GR_APH[n.skill]||'打的时候有什么不一样'}">${esc(szNbOf('rv:'+n.id).t)}</textarea><div class="sz-ca"><button class="btn btn-p" data-a="szRvSave">记下</button><button class="sz-cl" data-a="szRvLater">${N>1?'跳过':'下次再说'}</button></div></section>`};
// 记下 = POST /api/growth/insight（挂体会、同时写 asked_on）；跳过 / 下次再说 = POST /api/growth/ask-later（只写 asked_on）
async function szRv(save){const n=szRvNote(),ta=document.querySelector('.sz-cd .sz-rvt'),t=ta?ta.value.trim():'';if(!n)return;if(save&&!t){if(ta)ta.focus({preventScroll:true});return}
  const bad=save?szBadText([['体会',t]]):'';if(bad){toast(bad);return}
  if(!nbqOn()){const m=GROWTH.logs.flatMap(l=>l.notes).find(x=>x.id===n.id);m.asked_on=szToday();if(save)m.insights=m.insights.concat([{id:'i'+Date.now(),said_on:szToday(),body:t}])}
  else{const b=save?{note_id:n.id,body:t}:{note_id:n.id},k=save&&NBQ_IDEM.key('growthIns',b);
    if(!await nbqWrite('growthRv',async x=>{if(!save)return szGone(await x.post('/api/growth/ask-later',b));const r=await x.post('/api/growth/insight',b,{idem:k});NBQ_IDEM.done('growthIns',r);return szGone(r)},{verb:NBQ_PEND_V.save,done:null}))return}
  delete SZ.nb['rv:'+n.id];SZ.rv.i++;if(szRvNote()){szPaint(1);return}SZ.rv=null;SZ.rvOff=1;save?szBye('记下了。','挂在这条想改进下面，「成长」里能看到。'):szBye('好，下次再问。','',1100)}
// 点完：卡里先回一句，过一会儿淡出、收起（不弹「好」）
function szBye(h,m,ms){SZ.bye={h,m};szPaint(1);clearTimeout(szBye.t);szBye.t=setTimeout(()=>{if(!SZ.bye)return;SZ.bye.out=1;const e=document.querySelector('.sz-cd');if(e)e.classList.add('gone');szBye.t=setTimeout(()=>{SZ.bye=null;szPaint(1)},400)},ms||1800)}
// 卡里记下：先把输入框里那句并进草稿（失败了也不丢），再写一条带 game_id 的记录
async function szPenSave(){const g=SZ.pg,box=document.querySelector('.sz-cd .sz-nb');if(!g||!box)return;const n=szNbOf('card');n.L=szNbAll(box);n.e=-1;n.t='';box.querySelector('.sz-ci').value='';szNbDraw(box);
  if(!n.L.length){box.querySelector('.sz-ci').focus({preventScroll:true});return}
  const o=szOver('笔记',n.L);if(o){toast(o);return}
  const l=await szPost(szGBody(g,n.L),null);
  if(!l)return;SZ.nb.card=szNbNew();SZ.hl=l.id;if(SZ.yr!=='all'&&!String(l.played_on).startsWith(String(SZ.yr)))SZ.yr='all';szBye('✓ 已记入网球手帐','',1200)}
// 球局 → 一条带 game_id 的记录（顶部卡与赛后卡片第二步同一写法：日期、形式、球场、球友、时长自动带入）
const szGBody=(g,L)=>({...(g.logId?{id:g.logId}:{}),game_id:g.id,played_on:g.on,kind:'play',fmt:g.fmt,place:g.rec||null,partners:g.partners||[],opponents:g.who,score:g.score||null,dur_h:g.dur,notes:L.map(x=>({kind:x.kind,skill:x.skill||null,body:x.body}))});
async function szPenSkip(){const g=SZ.pg;if(!g)return;
  if(nbqOn()&&!await nbqWrite('growthSkip',n=>n.post('/api/growth/skip',{game_id:g.id}),{verb:NBQ_PEND_V.save,done:null}))return;
  if(!GROWTH.skips.includes(g.id))GROWTH.skips=GROWTH.skips.concat([g.id]);SZ.nb.card=szNbNew();szBye('好，这场先放着。','',1100)}

/* ---- P1e 赛后卡片第二步 + 详情行三态（ADR 0025 D10）：开关关 / 手帐没读到 = 一切照旧 ----
 * 「这场记没记」只认 GROWTH（有带 game_id 的记录 'log' / 已先不写 'skip' / 都没有 ''），顶部卡、第二步、详情行共用，不另存状态。 */
const rcGr=gid=>!NBQ_GROWTH_ON||!ME||!szReady()?null:GROWTH.logs.some(l=>l.game_id===gid&&!l.auto)?'log':GROWTH.skips.includes(gid)?'skip':'';
const rcGame=gid=>szAsLog(szMyGames().find(g=>g.id===gid));
// 第二步极简：不重复时间和人物（上一步刚看过；记下时照样自动带入），一处一句；输入框不自动聚焦
function rc2HTML(gid,from){if(SZ.rcg!==gid){SZ.rcg=gid;SZ.nb.rc=szNbNew()}
  return `<div class="uf rc2" data-g="${gid}"><p class="rc2-k">${from==='row'?'反馈已保存 · <button data-z2="back">修改</button>':'<span class="ok">✓</span>反馈已保存'}</p><b class="rc2-h">趁热复盘一下？</b><p class="rc2-y">今天悟到的，下次上场就用得上。</p>${szNbox('rc')}<div class="sz-ca"><button class="btn btn-p${szIdle('rc')}" data-z2="save">记下</button><button class="sz-cl" data-z2="later">以后再说</button></div></div>`}
// 0290「好了」保存成功后调：能出第二步就同卡翻过去并返回 true
function rcStep2(gid){const el=document.querySelector('.rc');if(rcGr(gid)!==''||!rcGame(gid)||!el)return false;el.outerHTML=rc2HTML(gid,'push');UF_RENDER();return true}
// 复盘卡开着时徽章庆祝被挡着（bdgBusy）；关卡后没有别的重画，要补一次，否则庆祝要等到下一次 render 才出
function rcAfterClose(){if(typeof bdgAuto==='function')bdgAuto()}
async function rc2Save(){const el=document.querySelector('.rc2'),box=el&&el.querySelector('.sz-nb'),g=el&&rcGame(el.dataset.g);if(!box||!g)return;
  const n=szNbOf('rc');n.L=szNbAll(box);n.e=-1;n.t='';box.querySelector('.sz-ci').value='';szNbDraw(box);
  if(!n.L.length){box.querySelector('.sz-ci').focus({preventScroll:true});return}
  const o=szOver('笔记',n.L);if(o){toast(o);return}
  const l=await szPost(szGBody(g,n.L),null);if(!l)return;SZ.nb.rc=szNbNew();SZ.hl=l.id;
  const e=document.querySelector('.rc2');if(e)e.innerHTML='<div class="sz-rp"><b><span class="ok">✓</span>已记入网球手帐</b></div>';UF_RENDER();szPaint();
  setTimeout(()=>{const e=document.querySelector('.rc2');if(!e)return;e.classList.add('gone');setTimeout(()=>{if(document.querySelector('.rc2.gone')){UF_CLOSE();rcAfterClose()}},400)},1200)}
// 详情行：反馈没填 → 照旧；填了、没记 → 直接开第二步；已记 → 打开这条记录（不再开第一步）；先不写 / 开关关 → 照旧
if(typeof rcEntryHTML==='function'){const _re=rcEntryHTML;rcEntryHTML=function(c){const s=rcGr(c.id),g=typeof GAMES!=='undefined'&&GAMES.find(x=>x.id===c.id);
  if(s===null||s==='skip'||!rcEligible(g,ME.id))return _re(c);const a=AFTER[c.id+'|'+ME.id]||{};if(s===''&&!a.closed)return _re(c);
  const[t,m,k]=s==='log'?['已记入网球手帐','查看','log']:['趁热复盘一下','今天悟到的，下次上场就用得上','go'];
  return `<button class="rc-entry" data-z2="${k}" data-g="${c.id}"><span><b>${t}</b><small>${m}</small></span><svg><use href="#i-r"/></svg></button>`}}
if(typeof document!=='undefined')document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-z2]');if(!b||!ME)return;const k=b.dataset.z2,el=b.closest('.rc2'),gid=b.dataset.g||(el&&el.dataset.g);
  if(k==='go'){if(rcGr(gid)==='')UF_OPEN(rc2HTML(gid,'row'));return}
  if(k==='log'){const l=GROWTH.logs.find(x=>x.game_id===gid);if(l)szOpenSheet(l);return}
  if(k==='back'){if(el)el.outerHTML=rcHTML(gid);return}
  if(k==='save'){rc2Save();return}
  if(k==='later'){UF_CLOSE();rcAfterClose()}});
if(typeof document!=='undefined'){
  if(typeof renderMe==='function'){const _m=renderMe;renderMe=function(){if(SZ.open&&NBQ_GROWTH_ON&&ME){if(!szTyping())$('#meBody').innerHTML=szPageHTML();return}return _m.apply(this,arguments)}}
  else if(typeof render==='function'){const _r=render;render=function(){const h=$('#szScr'),nv=$('#tabs'),sh=NBQ_GROWTH_ON&&!!ME;let tb=$('#tabs [data-tab="growth"]');   // 顶栏「手帐」只在开关开 + 登录时才放进去（关着时顶栏和原来一模一样）
    if(sh&&!tb&&nv){tb=document.createElement('button');tb.dataset.tab='growth';tb.textContent='手帐';nv.appendChild(tb)}else if(!sh&&tb)tb.remove();
    if(UI.tab!=='growth'||UI.landing||!NBQ_GROWTH_ON||!ME||!h){if(h)h.hidden=true;if(UI.tab!=='growth'&&SZ.imp!=='run')SZ.imp=null;if(UI.tab==='growth')UI.tab='disc';return _r.apply(this,arguments)}
    $('#appRoot').hidden=false;$('#landRoot').hidden=true;nbqIntroSync($('#introHost'),false);['is-mine','is-disc','is-me','is-side'].forEach(c=>document.body.classList.remove(c));
    $('#layout').hidden=true;$('#sbScr').hidden=true;h.hidden=false;if(!szTyping())h.innerHTML=szPageHTML();renderNav();renderComm()}}}

/* ---- 成长（P1c，ADR 0025 D7）：技能蛛网图（现在 vs 约半年前那次）+ 自评；六项笔记；单项页（三类筛选，想改进下列体会） ---- */
const GR_LV=['','刚上手','能打回去','比较稳','有把握','拿手'];
const szLv=v=>v?`<span class="sz-lv">${[1,2,3,4,5].map(i=>`<i class="${i<=v?'on':''}"></i>`).join('')}</span><span class="sz-lw">${GR_LV[v]}</span>`:'';
function szRadar(p){const cx=130,cy=120,R=82,pt=(i,v,k=1)=>{const t=-Math.PI/2+i*2*Math.PI/GR_SK.length;return[cx+Math.cos(t)*R*k*v/5,cy+Math.sin(t)*R*k*v/5].map(x=>x.toFixed(1))},
  pg=(c,f)=>`<polygon class="${c}" points="${GR_SK.map((k,i)=>pt(i,f(k)).join(',')).join(' ')}"/>`;
  return `<div class="sz-rd"><svg viewBox="0 0 260 240" role="img" aria-label="六项自评">${[2,4,5].map(l=>pg(l===5?'rg o':'rg',()=>l)).join('')}${GR_SK.map((_,i)=>`<line x1="${cx}" y1="${cy}" x2="${pt(i,5)[0]}" y2="${pt(i,5)[1]}"/>`).join('')}
    ${p.old?pg('old',k=>p.old[k]||0):''}${pg('cur',k=>p.cur[k]||0)}${GR_SK.map((k,i)=>{const[x,y]=pt(i,p.cur[k]||0);return `<circle class="dot" cx="${x}" cy="${y}" r="2.8"/>`}).join('')}${GR_SK.map((k,i)=>{const[x,y]=pt(i,5,1.2);return `<text x="${x}" y="${y}">${GR_SKN[k]}</text>`}).join('')}</svg>
    <div class="sz-lg"><span><i></i>现在</span>${p.old?`<span><i class="o"></i>${p.months} 个月前</span>`:''}</div></div>`}
function szGrow(){if(SZ.skv)return szSkill(SZ.skv);const p=grAssessPair(GROWTH.assess,szToday()),N=grAllNotes(GROWTH.logs);
  const row=k=>{const my=N.filter(x=>x.skill===k),l=my[0];return `<button class="sz-skr" data-a="szSkv" data-k="${k}"><span class="sz-skt"><b>${GR_SKN[k]}</b>${szLv(p&&p.cur[k])}<span class="sz-skc">${my.length||''}</span></span>${l?`<p><i class="sz-kd ${l.kind}"></i>${esc(l.body)}</p>`:''}</button>`};
  if(!N.length&&!p)return '<div class="sz-emp"><b>还没有笔记</b><p>小进步、想改进、小领悟，按技能放在这里。</p><button class="sz-wr" data-a="szAssess">自评</button></div>';
  return `<div class="sz-gw"><div class="sz-lab first"><b>技能</b><button class="sz-ln" data-a="szAssess">自评</button></div>${p?szRadar(p):'<p class="sz-hint">还没自评过。按现在的感觉点一点，过段时间再回来看变化。</p>'}
    <div class="sz-lab"><b>笔记</b></div>${N.length?GR_SK.map(row).join(''):'<p class="sz-hint">小进步、想改进、小领悟，按技能放在这里。</p>'}</div>`}
function szSkill(k){const p=grAssessPair(GROWTH.assess,szToday()),R=grSkillNotes(GROWTH.logs,k),F=[['all','全部',R],...GR_NK.map(x=>[x,GR_KD[x][0],R.filter(n=>n.kind===x)])].filter(x=>x[0]==='all'||x[2].length),cur=F.find(x=>x[0]===SZ.skf)||F[0];
  const it=n=>`<div class="sz-it"><i class="sz-kd ${n.kind}"></i><div><p>${esc(n.body)}</p><small>${GR_KD[n.kind][0]} · ${grMd(n.log.played_on)}${n.log.place?' · '+esc(n.log.place):''}</small>`
    +`${n.kind==='fix'&&n.insights&&n.insights.length?`<ol class="sz-ins">${n.insights.map(i=>`<li><time>${i.said_on?grMd(i.said_on):''}</time><span>${esc(i.body)}</span></li>`).join('')}</ol>`:''}</div></div>`;
  return `<div class="sz-gw"><button class="sz-sb" data-a="szSkv" data-k="">‹ 成长</button><div class="sz-svh"><b>${GR_SKN[k]}</b>${szLv(p&&p.cur[k])}</div>
    ${R.length?`<div class="sz-flt">${F.map(([f,t,a])=>`<button data-a="szSkf" data-f="${f}" class="${f===cur[0]?'on':''}">${t}<em>${a.length}</em></button>`).join('')}</div>${cur[2].map(it).join('')}`:`<p class="sz-emn">还没有关于${GR_SKN[k]}的笔记。</p>`}
    <button class="sz-wr" data-a="szNewFor" data-k="${k}">写一条笔记</button></div>`}
// 自评弹层：带上次的档位；记下 = POST /api/growth/assess（当天再交 = 覆盖当天那行）
function szAssessSheet(){const p=grAssessPair(GROWTH.assess,szToday());SZ.av=Object.fromEntries(GR_SK.map(k=>[k,p&&p.cur[k]||null]));
  szShow(`<h3 class="sz-st">自评</h3><p class="sz-cm">按现在的感觉点，不用和谁比。</p>${GR_SK.map(k=>`<div class="sz-as"><b>${GR_SKN[k]}</b><div data-zak="${k}">${[1,2,3,4,5].map(i=>`<button type="button" data-zl="${i}" class="${SZ.av[k]===i?'on':''}">${i}</button>`).join('')}</div></div>`).join('')}
    <p class="sz-asl">1 刚上手 · 3 比较稳 · 5 拿手</p><div class="sz-act"><button class="btn btn-p" data-a="szAsSave">记下</button></div>`)}
async function szAsSave(){const v=SZ.av;if(!v)return;if(!GR_SK.some(k=>v[k])){toast('点一项再记下');return}
  if(!nbqOn()){const t=szToday();GROWTH.assess=GROWTH.assess.filter(a=>a.assessed_on!==t).concat([{assessed_on:t,...v}])}
  else if(!await nbqWrite('growthAssess',n=>n.post('/api/growth/assess',v),{verb:NBQ_PEND_V.save,done:'记下了'}))return;
  szHide();szPaint()}

/* ---- 写一条 / 记录详情（同一张表）：PWA 底部弹层，网页弹窗 ---- */
const szShow=h=>{h=`<div class="sz-sh">${h}</div>`;if(typeof openSheet==='function')openSheet(h,true);else openModal(`<div class="m-b">${h}</div>`,'md')};
const szHide=()=>typeof openSheet==='function'?closeSheet():closeModal();
const szIn=(id,lab,v,o,u)=>`<label class="sz-f"><span>${lab}</span><input id="${id}" value="${esc(v==null?'':v)}" ${o}>${u?`<em>${u}</em>`:''}</label>`;
const szChips=(g,opts,cur)=>`<div class="sz-f"><span>形式</span><div class="sz-ch" data-zg="${g}">${Object.entries(opts).map(([k,n])=>`<button type="button" data-zc="${k}" class="${cur===k?'on':''}">${n}</button>`).join('')}</div></div>`;
// 名字分隔（12-10 所有者定）：用「/」。空格是名字的一部分；全角／、顿号（中文键盘按 / 常出它）、逗号也认
const szNames=x=>String(x).split(/[\/／、,，]+/).map(w=>w.trim()).filter(Boolean),szNamesIn=a=>a.join(' / ');
// 每种场景带上次同类的值；改记录时用它自己的
function szVals(t,log){if(log&&log.kind===t)return{fmt:log.fmt,place:log.place,partner:szNamesIn(log.partners),opp:szNamesIn(log.opponents),score:log.score,dur:log.dur_h,coach:log.coach,lk:log.lesson_kind||'private',fee:log.fee,pts:''};
  const l=GROWTH.logs.slice().sort(grByDate).find(x=>x.kind===t)||{partners:[]};return{fmt:l.fmt||'single',place:l.place||'',partner:szNamesIn(l.partners),opp:'',score:'',dur:l.dur_h,coach:l.coach||'',lk:l.lesson_kind||'private',fee:l.fee,pts:''}}
const szMetaRows=(t,v)=>{const d=szIn('szDate','日期',SZ.S.date,`type="date" max="${szToday()}"`),pl=szIn('szPlace','场地',v.place,'maxlength="30" placeholder="在哪儿打的"'),du=szIn('szDur','时长',v.dur,'inputmode="decimal" maxlength="4"','小时');
  if(t==='play'){const so=v.fmt==='solo';return `${szChips('fmt',GR_FMTN,v.fmt)}${d}${pl}<div class="sz-pt"${v.fmt==='double'?'':' hidden'}>${szIn('szPartner','搭档',v.partner,'maxlength="42" placeholder="多人用 / 隔开"')}</div>
    <div class="sz-vs"${so?' hidden':''}>${szIn('szOpp','对手',v.opp,'maxlength="90" placeholder="多人用 / 隔开"')}<div class="sz-sug">${grTopFriends(GROWTH.logs).map(n=>`<button type="button" data-zf="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    ${szIn('szScore','比分',v.score,'maxlength="30" placeholder="6:4 3:6 10:8"')}<em class="sz-res" id="szRes">${szRes(v.score)}</em></div>${du}`}
  return `${szIn('szCoach','教练',v.coach,'maxlength="20" placeholder="怎么称呼"')}${szChips('lk',GR_LKN,v.lk)}${szIn('szFee','费用',v.fee,'inputmode="decimal" maxlength="8" placeholder="澳元，选填"')}${d}${pl}${du}`};
// 教练课已写的要点：一条一行（彩点 + 文字 + 灰字「类 · 分项」），右边 × 删
const szKeepLine=(x,i)=>`<div class="sz-nt"><i class="sz-kd ${x.kind}"></i><div>${esc(x.body)}<small>${GR_KD[x.kind][0]}${x.skill?' · '+GR_SKN[x.skill]:''}</small></div><button type="button" data-zdn="${i}" aria-label="删除">×</button></div>`;
const szKeepHtml=()=>(SZ.S.keep||[]).map(szKeepLine).join('');
const szNotesRows=(t,v)=>t==='play'?`<div class="sz-f sz-w"><span>笔记</span>${szNbox('sheet')}</div>`
  :`${SZ.S.keep&&SZ.S.keep.length?`<div class="sz-dnl" id="szKeep">${szKeepHtml()}</div>`:''}<label class="sz-f sz-w"><span>要点</span><textarea id="szPts" rows="4" maxlength="6000" placeholder="${SZ.S.keep&&SZ.S.keep.length?'再加一条':'今天收获了哪些知识点？一行一条'}">${esc(v.pts||'')}</textarea></label>`;
// 新记 / 补记：整张表（场次信息在前）；改已有一条：笔记在前，场次信息折进「改场次信息」（字段仍在 DOM，保存照旧读）
function szForm(t,v,edit){return edit?`${szNotesRows(t,v)}<details class="sz-dt"><summary>改场次信息</summary>${szMetaRows(t,v)}</details>`:`${szMetaRows(t,v)}${szNotesRows(t,v)}`}
const szLead=t=>t==='play'?'记下这一场。':'记下这节课。';
// 新记弹层没记下就关了（点遮罩 / 下滑）：改过的表单整块留着（只在内存），再开原样放回；记下成功、换账号时清掉。
// 球局补全的那张另认一下顶部卡：卡里后来又写了字，就按卡重新带入，不拿旧草稿盖掉
const szCardNow=g=>g?JSON.stringify(szNbAll(document.querySelector('.sz-cd .sz-nb'))):'';
function szKeepDraft(){const S=SZ.S,el=document.getElementById('szF');if(S&&(!S.id||S.card)&&el)SZ.nd[S.dk]={S,el,nb:SZ.nb.sheet}}
function szOpenSheet(log,g){const dk=g?g.id:'',card=szCardNow(g),d=!log&&SZ.nd[dk]&&SZ.nd[dk].S.card===card?SZ.nd[dk]:null;
  const t=log?log.kind:d?d.S.type:g?'play':SZ.last;SZ.S=d?d.S:{id:log?log.id:g&&g.logId||null,game_id:log?log.game_id:g?g.id:null,type:t,date:log?log.played_on:g?g.on:szToday(),old:log?log.notes:[],keep:log&&t==='lesson'?log.notes.map(n=>({id:n.id,kind:n.kind,skill:n.skill,body:n.body})):[],dr:{},dk,card};
  SZ.nb.sheet=d?d.nb:g?szNbNew(szNbAll(document.querySelector('.sz-cd .sz-nb')),szNbOf('card').k):szNbNew(log&&t==='play'?log.notes.map(n=>({id:n.id,kind:n.kind,skill:n.skill,body:n.body})):[]);
  const v=g?{...szVals('play',null),fmt:g.fmt,place:g.rec,partner:szNamesIn(g.partners||[]),opp:szNamesIn(g.who),score:g.score||'',dur:g.dur}:szVals(t,log);
  szShow(`<h3 class="sz-st">${esc(grMd(SZ.S.date)+' '+grWd(SZ.S.date))}</h3>${log?`<p class="sz-sub">${esc(grTitle(log))}${grMeta(log)?' · '+esc(grMeta(log)):''}</p>`:`<p class="sz-sub sz-lead" id="szLead">${szLead(t)}</p>`}${log||g?'':`<div class="sz-sc">${[['play','打球'],['lesson','教练课']].map(([k,n])=>`<button type="button" data-zt="${k}" class="${k===t?'on':''}">${n}</button>`).join('')}</div>`}
    <div id="szF" class="sz-info sz-lite">${szForm(t,v,!!log)}</div><div class="sz-act"><button class="btn btn-p" data-a="szSave">记下</button>${log?'<button class="sz-del" data-a="szDel">删除这条</button>':''}</div>`);
  if(d){const el=document.querySelector('.sz-sh #szF');if(el)el.replaceWith(d.el)}}
// 上限与服务器一致（20261208_growth_logs）。超了或认不出：说是哪一项，不截断、不丢、不发请求
const SZ_MAXN=20,szLong=(s,n)=>[...s].length>n,szOver=(what,L)=>L.length>SZ_MAXN?`${what}最多 ${SZ_MAXN} 条，现在 ${L.length} 条`:'';
const szNum=s=>{s=s.normalize('NFKC');return /^(\d+(\.\d*)?|\.\d+)$/.test(s)?+s:NaN};
// 表单 → 接口参数（ADR 0025 D1 的字段；空串一律 null，skill 空是 null）。有问题时返回 {err:提示}
function szBody(){const S=SZ.S,q=id=>{const e=document.getElementById(id);return e?e.value.trim():''},cv=g=>{const b=document.querySelector(`.sz-sh [data-zg="${g}"] .on`);return b?b.dataset.zc:null};
  let err='';const bad=m=>{err=err||m},done=b=>err?{err}:b,
    sp=(id,n,who)=>{const a=szNames(q(id)),w=a.find(x=>szLong(x,12));if(a.length>n)bad(`${who}最多 ${n} 位`);else if(w)bad(`名字「${w}」超过 12 个字`);return a},
    dur=q('szDur')?Math.round(szNum(q('szDur'))*10)/10:null;
  if(dur!==null&&!(dur>0&&dur<12))bad('时长填小时数，比如 1.5（要小于 12）');
  const b={...(S.id?{id:S.id}:{}),...(S.game_id?{game_id:S.game_id}:{}),played_on:q('szDate')||S.date,kind:S.type,place:q('szPlace')||null,dur_h:dur};
  if(S.type==='play'){const f=cv('fmt'),L=szNbAll(document.querySelector('.sz-sh .sz-nb'));const partners=f==='double'?sp('szPartner',3,'搭档'):[],opponents=f==='solo'?[]:sp('szOpp',6,'对手');bad(szOver('笔记',L));
    return done({...b,fmt:f,partners,opponents,score:f==='solo'?null:q('szScore')||null,notes:L.map(x=>({...(x.id?{id:x.id}:{}),kind:x.kind,skill:x.skill||null,body:x.body}))})}
  const fee=q('szFee')?szNum(q('szFee')):null,keep=S.keep||[],pts=q('szPts').split('\n').map(x=>x.trim()).filter(Boolean);
  if(fee!==null&&!(fee>=0&&fee<1e5))bad('费用只填数字，比如 80');
  if(pts.some(x=>szLong(x,300)))bad('要点每条最多 300 字');bad(szOver('要点',keep.concat(pts)));
  return done({...b,coach:q('szCoach')||null,lesson_kind:cv('lk')||'private',fee,partners:[],opponents:[],
    notes:keep.map(n=>({...(n.id?{id:n.id}:{}),kind:n.kind,skill:n.skill||null,body:n.body})).concat(pts.map(x=>({kind:'idea',skill:null,body:x})))})}
// 服务器（nbq_racket_bad）会拒的文字：网址、@、连续 6 位以上数字。发请求前拦下，说是哪一项（#992 PR-4）
const SZ_BADRE=/http|www|[@＠]|[0-9０-９]{6,}/i,szBadText=P=>{const w=P.find(([,v])=>SZ_BADRE.test([].concat(v||[]).join(' ')));return w?w[0]+'里不能写网址、@ 或 6 位以上的连续数字':''};
const szBadLog=b=>szBadText([['场地',b.place],['搭档',b.partners],['对手',b.opponents],['比分',b.score],['教练',b.coach],['笔记',(b.notes||[]).map(n=>n.body)]]);
// 手帐里的 not_found 指记录 / 笔记没了，不是全站那句「这场球局已不存在」（排在 nbqWrite 的提示之后盖掉它）
const szGone=r=>{if(r&&!r.ok&&r.code==='not_found')setTimeout(()=>toast('这条记录已经不在了'));return r};
// 写一条记录：成功返回读回的那条，失败 null（已提示）。演示模式只改内存
async function szPost(b,done){const bad=szBadLog(b);if(bad){toast(bad);return null}
  if(!nbqOn()){const l={id:b.id||'d'+Date.now(),game_id:null,fmt:null,coach:'',lesson_kind:null,fee:null,score:'',...b,place:b.place||'',notes:b.notes.map((n,i)=>({id:n.id||'n'+Date.now()+i,asked_on:null,insights:[],...n}))};
    GROWTH.logs=GROWTH.logs.filter(x=>x.id!==l.id).concat([l]);return l}
  const k=NBQ_IDEM.key('growth',b),d=await nbqWrite('growth',async n=>{const r=await n.post('/api/growth',b,{idem:k});NBQ_IDEM.done('growth',r);return szGone(r)},{verb:NBQ_PEND_V.save,done});return d&&d.log||null}
async function szSave(){const S=SZ.S,b=szBody();if(b.err){toast(b.err);return}if(b.played_on>szToday()){toast('日期不能晚于今天');return}
  const l=await szPost(b,'记下了');if(!l)return;if(!b.id||S.card)delete SZ.nd[S.dk];if(S.card)SZ.nb.card=szNbNew();szDone(l)}
function szDone(l){SZ.last=l.kind||SZ.last;SZ.hl=l.id;if(SZ.yr!=='all'&&!String(l.played_on).startsWith(String(SZ.yr)))SZ.yr='all';szHide();szPaint()}
async function szDelete(id){if(!nbqOn()){GROWTH.logs=GROWTH.logs.filter(x=>x.id!==id);szHide();szPaint();return}
  const d=await nbqWrite('growthDel'+id,async n=>szGone(await n.del('/api/growth/'+encodeURIComponent(id))),{verb:NBQ_PEND_V.del,done:'已删除'});if(d){szHide();szPaint()}}
// 事件（两端 0270 的 switch 转过来）
function szAct(a){const d=a.dataset;
  switch(d.a){
    case'szGo':if(SZ.imp==='fail')SZ.imp=null;SZ.open=true;SZ.yr=null;SZ.months=3;renderMe();{const s=$('#meBody');if(s&&s.parentElement)s.parentElement.scrollTop=0}return;
    case'szBack':if(SZ.imp!=='run')SZ.imp=null;SZ.open=false;renderMe();return;
    case'szYr':SZ.yr=d.y==='all'?'all':+d.y;SZ.months=3;SZ.mn=6;szPaint();return;
    case'szMore':SZ.months+=3;szPaint();return;
    case'szNew':case'szOpen':{if(!szReady()){toast('手帐还没读到，稍等一下再试');return}const l=d.id&&GROWTH.logs.find(x=>x.id===d.id);if(d.id&&!l)return;szOpenSheet(l||null);return}
    case'szSave':szSave();return;
    case'szDel':a.dataset.a='szDelOk';a.textContent='删了就找不回来，再点一次';return;
    case'szDelOk':if(SZ.S&&SZ.S.id)szDelete(SZ.S.id);return
    case'szPenSave':szPenSave();return;
    case'szPenSkip':szPenSkip();return;
    case'szPenMeta':if(!SZ.pg)return;if(!szReady()){toast('手帐还没读到，稍等一下再试');return}szOpenSheet(null,SZ.pg);return;
    case'szCv':{const m=!szCvMin();try{localStorage.setItem(SZ_CVK,m?'min':'')}catch(_){}const r=a.closest('.sz');if(r)r.classList.toggle('sz-min',m);a.setAttribute('aria-expanded',String(!m));return}
    case'szTab':SZ.tab=['grow','foot'].includes(d.t)?d.t:'log';SZ.skv=null;szPaint();return;
    case'szSkv':SZ.skv=d.k||null;SZ.skf='all';szPaint();return;
    case'szSkf':SZ.skf=d.f;szPaint();return;
    case'szAssess':if(!szReady()){toast('手帐还没读到，稍等一下再试');return}szAssessSheet();return;
    case'szAsSave':szAsSave();return;
    case'szNewFor':{if(!szReady()){toast('手帐还没读到，稍等一下再试');return}SZ.last='play';szOpenSheet(null);if(SZ.S.type!=='play'){const p=document.querySelector('.sz-sh [data-zt="play"]');if(p)p.click()}const n=szNbOf('sheet'),b=document.querySelector('.sz-sh .sz-nb');n.s=d.k;n.man=1;if(b)szNbDraw(b);return}   // 预选该项 = 算手点过，不再自动改
    case'szRvSave':szRv(true);return;
    case'szRvLater':szRv(false);return;
    case'szMm':SZ.mn=(SZ.mn||6)+6;szPaint();return;
    case'szYv':szYvOpen(+d.y);return;
    case'szYvX':szYvX();return;
    case'szQkDay':case'szQkVen':case'szQkSave':case'szQkMore':szQkAct(a);return}}
// 表单里的小按钮：形式 / 场景切换 / 常一起的球友一点带入；比分当场显示输赢
if(typeof document!=='undefined'){
  document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('button');if(!t||!t.closest('.sz-sh'))return;const d=t.dataset;if(!d.a)szKeepDraft();
    if(d.zc!=null){const g=t.parentNode;g.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===t));
      if(g.dataset.zg==='fmt'){const p=$('.sz-sh .sz-pt'),v=$('.sz-sh .sz-vs');if(p)p.hidden=d.zc!=='double';if(v)v.hidden=d.zc==='solo'}return}
    if(d.zt&&SZ.S&&d.zt!==SZ.S.type){const f=$('#szF'),S=SZ.S,dt=document.getElementById('szDate');if(dt&&dt.value)S.date=dt.value;S.dr[S.type]=[...f.childNodes];S.type=d.zt;   // 切场景：已填的整块留着（节点连同输入的值），切回来原样放回
      t.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===t));if(S.dr[d.zt]){f.replaceChildren(...S.dr[d.zt]);const n=document.getElementById('szDate');if(n)n.value=S.date}else f.innerHTML=szForm(d.zt,szVals(d.zt,null));const ld=document.getElementById('szLead');if(ld)ld.textContent=szLead(d.zt);return}
    if(d.zdn!=null&&SZ.S&&SZ.S.keep){SZ.S.keep.splice(+d.zdn,1);const k=document.getElementById('szKeep');if(k)k.innerHTML=szKeepHtml();const ta=document.getElementById('szPts');if(ta&&!SZ.S.keep.length)ta.placeholder='今天收获了哪些知识点？一行一条';return}
    if(d.zl){SZ.av[t.parentNode.dataset.zak]=+d.zl;t.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===t));return}
    if(d.zf){const i=document.getElementById('szOpp');if(!i)return;const w=szNames(i.value);if(!w.includes(d.zf))w.push(d.zf);i.value=szNamesIn(w)}});
  document.addEventListener('input',e=>{if(e.target.closest&&e.target.closest('.sz-sh'))szKeepDraft();const rv=e.target.matches&&e.target.matches('.sz-rvt')&&szRvNote();if(rv)szNbOf('rv:'+rv.id).t=e.target.value;
    if(e.target.id==='szScore'){const r=document.getElementById('szRes');if(r)r.textContent=szRes(e.target.value)}})}
/* #1223：键盘开着时把正在填的框露出来。只在手帐弹层里：聚焦时盯着弹层的高度（键盘弹出 / 换高都会改它）和笔记区的高度（回车成条、输入框长高只改它），变一次挪一次弹层自己的滚动，不滚页面。
   用 ResizeObserver，不另读可视视口（视口只归 0285）。笔记框尽量连下面的标签一起露出，放不下就只保输入框。 */
if(typeof document!=='undefined'&&typeof ResizeObserver!=='undefined'){
  let ro=null;const stop=()=>{if(ro)ro.disconnect();ro=null};
  const show=el=>{const sh=el.closest('.sheet');if(!sh||document.activeElement!==el||!el.closest('.device.kb'))return;
    const v=sh.getBoundingClientRect(),h=v.height-16,nb=el.closest('.sz-nb'),a=el.getBoundingClientRect();let top=a.top,bot=a.bottom;
    if(nb){const b=nb.querySelector('.sz-nbt').getBoundingClientRect().bottom;if(b-top<=h)bot=b}
    if(top<v.top+8)sh.scrollTop+=top-v.top-8;else if(bot>v.bottom-8)sh.scrollTop+=Math.min(bot-v.bottom+8,top-v.top-8)};
  document.addEventListener('focusin',e=>{const el=e.target;stop();if(!el.matches||!el.matches('.sz-sh input,.sz-sh textarea'))return;ro=new ResizeObserver(()=>show(el));ro.observe(el.closest('.sheet')||el);const nb=el.closest('.sz-nb');if(nb)ro.observe(nb)});
  document.addEventListener('focusout',stop)}
