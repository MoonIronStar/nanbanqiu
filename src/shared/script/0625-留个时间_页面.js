/* ===== 「留个时间」的画面：弹层（选时间 / 正好有一场 / 引荐）与首页卡片（原型 v12）=====
 * 状态在 0624；接进现有页面（首页、我的、详情、发局、聊天、通知）在 0626。所有点击走 data-av，不和全站的 data-a 撞。 */
const AV_HOL={'12-25':'圣诞','12-26':'节礼日','01-01':'元旦','01-26':'国庆'};
const avIc=p=>`<svg class="av-ic" viewBox="0 0 24 24">${p}</svg>`;
const AV_ICONS={check:'<path d="M5 13l4 4L19 7"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',clock:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  pin:'<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',ball:'<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5c3 3 3 8 0 11M17.5 6.5c-3 3-3 8 0 11"/>'};
// 入口图标：上下两行是两个人，中列上下两格同一段时间一起亮灯；所有入口同一个（样式在 0398）
{const cell=(i,c)=>`<rect class="${c}" x="${(2+i%3*7.2).toFixed(1)}" y="${(5.4+(i/3|0)*7.2).toFixed(1)}" width="5.8" height="5.8" rx="1.9"/>`,
  at=(c,cy,r)=>[cy,cy+7.2].map(y=>`<circle class="${c}" cx="12.1" cy="${y.toFixed(1)}" r="${r}"/>`).join('');
AV_ICONS.grid=[0,1,2,3,4,5].map(i=>cell(i,'av-off')).join('')+'<ellipse class="av-amb" cx="12.1" cy="11.9" rx="11.5" ry="13.5"/>'+at('av-near',8.3,5.6)+cell(1,'av-lamp')+cell(4,'av-lamp')+at('av-heart',8,2.7)}
// 渐变全页只放一份：图标会被重画多次，也可能在隐藏的页面里
{const stops=l=>l.map(([o,c,a])=>`<stop offset="${o}" class="${c}" stop-opacity="${a}"/>`).join('');
document.body.insertAdjacentHTML('beforeend',`<svg class="av-defs" aria-hidden="true" width="0" height="0"><defs><radialGradient id="av-core" cx=".5" cy=".4" r=".75">${stops([[0,'av-s-core',1],[1,'av-s-edge',1]])}</radialGradient><radialGradient id="av-warm">${stops([[0,'av-s-white',.4],[.55,'av-s-white',.13],[1,'av-s-white',0]])}</radialGradient><radialGradient id="av-halo">${stops([[0,'av-s-halo',.7],[.25,'av-s-halo',.45],[.5,'av-s-halo',.18],[.75,'av-s-halo',.05],[1,'av-s-halo',0]])}</radialGradient></defs></svg>`)}
const avGlyph=()=>`<span class="av-glyph" aria-hidden="true">${avIc(AV_ICONS.grid)}</span>`;
const avPeerOf=day=>[...AV.peers].map(nbqAvailUnkey).filter(s=>s.day===day&&!AV.sel.has(nbqAvailKey(s.day,s.part))).sort((a,b)=>a.part-b.part)[0]||null;
const avWhen=i=>{const d=new Date(i.starts_at);return `${avDayName(i.day)}${NBQ_AVAIL_PARTS[i.part][0]}`};
const avDate=d=>`${WD[cwOf(d).getDay()]} ${cwOf(d).getMonth()+1}月${cwOf(d).getDate()}日`;

/* ---------- 弹层 ---------- */
// 上一次留过的时间挪到下一个同一天同一段（只取还能选、没被球局占着的）
const avNextWeek=()=>(AV.st&&AV.st.last||[]).map(s=>{const[y,m,d]=s.day.split('-').map(Number),day=new Date(Date.UTC(y,m-1,d+7)).toISOString().slice(0,10),o=avOff(day),k=nbqAvailKey(day,s.part);
  return o>=0&&avSlotOpen(o,s.part)&&!avBusyAt(k)?k:null}).filter(Boolean);
// 只填进格子，不自动保存；已经有留着的时间就不出
function avAgainHTML(){const k=AV.sel.size?[]:avNextWeek();if(!k.length)return'';
  return `<button type="button" class="av-again" data-av="same">沿用上次 · ${k.map(avSlotName).join('、')}</button>`}
function avGrid(){
  const days=Array.from({length:7},(_,o)=>avDay(o)),busy=new Set();
  if(ME)GAMES.map(V).filter(c=>(c.isHost||c.mine==='approved')&&c.status!=='cancelled'&&!c.past).forEach(c=>{const p=nbqAvailPartOf(avHour(c.start));if(p!==null)busy.add(nbqAvailKey(avIso(c.start),p))});
  let h=`<div class="av-grid" role="group" aria-label="有空的时间"><span></span>${days.map((d,o)=>`<div class="av-dh">${o===0?'今天':avDayName(d)}<b>${+d.slice(8)}</b><s>${AV_HOL[d.slice(5)]||''}</s></div>`).join('')}`;
  NBQ_AVAIL_PARTS.forEach(([name,range],r)=>{h+=`<div class="av-th">${name}<small>${range}</small></div>`;
    days.forEach((d,o)=>{const k=nbqAvailKey(d,r),open=avSlotOpen(o,r),b=busy.has(k),on=AV.draft.has(k),cls=!open?'off':b?'busy':on?'on':AV.hl.has(k)?'hl':'';
      h+=`<button type="button" class="av-cell ${cls}" data-k="${k}"${!open||b?' disabled':''} aria-pressed="${on}" aria-label="${avDayName(d)}${name}${b?'，你有球局':''}">${!open?'–':b?'你有<br>球局':''}</button>`})});
  return h+'</div>';
}
// 从空日卡片进来只问这一天（5 段一排）；要选别的日子再展开整张格子，已选的带过去
const avDayWord=o=>o===0?'今天':o===1?'明天':avDayName(avDay(o));
const avQuickPicked=()=>[...AV.draft].map(nbqAvailUnkey).filter(s=>s.day===avDay(AV.quickDay)).sort((a,b)=>a.part-b.part).map(s=>NBQ_AVAIL_PARTS[s.part][0]);
function avQuickHTML(){const o=AV.quickDay,d=avDay(o);
  const parts=NBQ_AVAIL_PARTS.map(([name,range],r)=>{const k=nbqAvailKey(d,r),busy=avBusyAt(k),open=avSlotOpen(o,r)&&!busy,on=open&&AV.draft.has(k);
    return `<button type="button" class="av-part${on?' on':''}" data-av="part" data-k="${k}" aria-pressed="${on}" aria-label="${avDayWord(o)}${name}${busy?'，你有球局':''}"${open?'':' disabled'}>${name}<small>${busy?'有球局':range}</small></button>`}).join('');
  return `<div class="sh-t">${avDayWord(o)}什么时间有空？</div><div class="av-parts" role="group" aria-label="${avDayWord(o)}有空的时间">${parts}</div><button type="button" class="av-go av-more" data-av="more">选择其他日期 ›</button><p class="av-lock">${AV_FOOT}</p>${AV.fail?'<p class="av-err">保存失败，所选时间已保留</p>':''}<button type="button" class="btn btn-p w100" data-av="save"${avCanSave()?'':' disabled'}>${AV.fail?'重试':avSaveLabel()}</button>`}
const avSaveLabel=()=>AV.sheet==='quick'?avQuickPicked().length?`保存 · ${avDayWord(AV.quickDay)}${avQuickPicked().join('、')}`:AV.sel.size?'保存修改':'请选择时间':AV.sel.size?AV.draft.size?'保存修改':'清空并停止匹配':AV.draft.size?`保存 · ${AV.draft.size} 个时间`:'请选择时间';
const avCanSave=()=>!AV.saving&&!!(AV.draft.size||AV.sel.size);
// 回复最晚到几点（开打前 2 小时，和库里 nbq_avail_open 一致）；清早档算出来是夜里，改写成相对说法
const avDue=i=>{const d=new Date(+new Date(i.starts_at)-72e5);return avHour(d)<6?'':`${avDayName(avIso(d))} ${hm(d)}`};
const AV_FOOT='时间仅自己可见。';
const avFacts=i=>`<div class="av-facts"><div>${avIc(AV_ICONS.clock)}<span>${avDate(new Date(i.starts_at))} ${hm(new Date(i.starts_at))}–${hm(new Date(+new Date(i.starts_at)+36e5))}<small>开始时间可另行商定</small></span></div><div>${avIc(AV_ICONS.ball)}单打</div><div>${avIc(AV_ICONS.pin)}${i.area?esc(i.area)+' 附近 · 场地待定':'场地待定'}</div></div>`;
const avName=o=>esc(o.nickname||'球友');
const avLv=o=>o.utr!=null?'UTR '+f1(+o.utr):'';
// 见面理由最多一行，取第一条成立的；只用手上现有的数据，不说场数（前台拿到的历史不一定全）
const avWhy=o=>typeof playedCount==='function'&&ME&&playedCount(ME.id,o.id)>0?'曾一起打球':o.utr!=null&&ME&&ME.ntrp!=null&&Math.abs(o.utr-ME.ntrp)<=0.5?'水平相近':'';
// 手机端弹层右上角的 ×（电脑端的弹窗自带）
const avX=()=>avWebShell()?'':'<button type="button" class="av-x av-close" data-av="close" aria-label="关闭">×</button>';
function avSheetHTML(){
  const n=AV.sheet,i=avIntro();
  if(n==='quick')return avQuickHTML();
  if(n==='pick')return `<div class="sh-t">哪些时间有空？</div>${avAgainHTML()}${avGrid()}<p class="av-lock">${AV_FOOT}</p>${ME&&AV.st&&AV.st.notify!==undefined?`<button type="button" class="em-t av-switch${AV.st.notify?' on':''}" data-av="notify" role="switch" aria-checked="${!!AV.st.notify}"><span>有合适的球友或球局时提醒我</span><i></i></button>`:''}${AV.fail?'<p class="av-err">保存失败，所选时间已保留</p>':''}<button type="button" class="btn btn-p w100" data-av="save"${avCanSave()?'':' disabled'}>${AV.fail?'重试':avSaveLabel()}</button>${AV.sel.size?'<button type="button" class="btn btn-link w100" data-av="clear">停止匹配</button>':''}`;
  if(n==='found'){const g=GAMES.find(x=>x.id===AV.found);if(!g)return'';const c=V(g);
    return `<div class="sh-t">${avDayName(avIso(c.start))}${NBQ_AVAIL_PARTS[nbqAvailPartOf(avHour(c.start))||0][0]}有可加入的球局</div><div class="av-game"><b class="num">${hm(c.start)}</b><div><b>${esc(c.v.short)}</b><span>${TYPE[c.game_type]} · UTR ${lvl(c)}</span></div><em>缺${c.spots}</em></div><button type="button" class="btn btn-p w100" data-av="view" data-g="${esc(c.id)}">查看球局</button><button type="button" class="btn btn-link w100" data-av="close">暂不加入</button>`}
  if(n==='intro'&&i){const o=i.other,u=U(o.id);
    return `${avX()}<div class="sh-t">匹配到一位球友</div><div class="av-who">${u?av(u):''}<div><b>${avName(o)}</b><small>${avLv(o)}</small>${avWhy(o)?`<small class="av-why">${avWhy(o)}</small>`:''}</div><button type="button" class="av-go" data-av="card" data-u="${esc(o.id)}">查看资料</button></div>${avFacts(i)}
      <p class="av-lock">略过不会通知对方 · ${avDue(i)?avDue(i)+' 前有效':'开打前 2 小时失效'}</p><button type="button" class="btn btn-p w100" data-av="yes">约这场</button><button type="button" class="btn btn-link w100" data-av="no">略过</button>`}
  if(n==='wait'&&i)return `${avX()}<div class="sh-t">已回复想打</div><p class="sh-s">双方确认即约好；${avDue(i)?avDue(i):'开打前 2 小时'}仍未确认则继续匹配</p>${avFacts(i)}<button type="button" class="btn btn-s w100" data-av="withdraw">撤回回复</button>`;
  return'';
}
function avShowing(){return document.querySelector('#sheet.show .av-sheet,#mbg.show .av-sheet')}
function avOpenSheet(name){const prev=AV.sheet;AV.sheet=name;const h=avSheetHTML();if(!h){AV.sheet=prev;return}
  INV_OPEN(`<div class="av-sheet" data-sheet="${name}">${h}</div>`);avGridWire()}
// 只重画开着的那一张（选格子不走这里：格子原地改，免得丢滚动位置）
function avRedraw(){const box=avShowing();if(!box||box.dataset.sheet!==AV.sheet)return;const h=avSheetHTML();if(h){box.innerHTML=h;avGridWire()}}
function avClose(){const box=avShowing();AV.sheet=null;if(box)INV_CLOSE()}
function avPick(from,keys,pre,day){if(AV.st&&AV.st.off){toast('该功能暂停使用');return}
  AV.hl=new Set(keys||[]);AV.draft=new Set(AV.sel);if(pre)AV.draft.add(pre);AV.fail=false;AV.from=from;AV.quickDay=day;avEv('avail_open',{from});avOpenSheet(day===undefined?'pick':'quick')}
function avToggle(el,on){const k=el.dataset.k;on?AV.draft.add(k):AV.draft.delete(k);el.classList.toggle('on',on);el.classList.toggle('hl',!on&&AV.hl.has(k));el.setAttribute('aria-pressed',on);
  const ok=document.querySelector('[data-av="save"]');if(ok){ok.textContent=avSaveLabel();ok.disabled=!avCanSave()}}
// 点和划都能选。划的时候不能带动弹层下滑关闭和页面滚动：格子区 touch-action:none，并拦住触摸事件往外传
function avGridWire(){const g=document.querySelector('.av-sheet .av-grid');if(!g||g._wired)return;g._wired=1;let paint=null,dragged=false;
  const put=el=>{if(el&&el.classList.contains('av-cell')&&!el.disabled&&paint!==null&&el.classList.contains('on')!==paint)avToggle(el,paint)};
  ['touchstart','touchmove','touchend'].forEach(n=>g.addEventListener(n,e=>e.stopPropagation(),{passive:true}));
  g.addEventListener('pointerdown',e=>{const el=e.target.closest('.av-cell');if(!el||el.disabled)return;paint=!el.classList.contains('on');dragged=true;put(el);try{el.releasePointerCapture(e.pointerId)}catch(_){}});
  g.addEventListener('pointermove',e=>{if(paint===null)return;e.preventDefault();put(document.elementFromPoint(e.clientX,e.clientY))});
  ['pointerup','pointercancel','pointerleave'].forEach(n=>g.addEventListener(n,()=>{paint=null}));
  // 键盘 / 读屏触发的点击没有 pointerdown，单独处理
  g.addEventListener('click',e=>{const el=e.target.closest('.av-cell');e.stopPropagation();if(dragged){dragged=false;return}if(el&&!el.disabled)avToggle(el,!el.classList.contains('on'))})}

/* ---------- 首页卡片 ---------- */
const avRow=(act,title,sub,right,extra='')=>`<button type="button" class="av-card av-row" data-av="${act}"${extra}><div><b>${title}</b><small>${sub}</small></div><span class="av-go">${right}</span></button>`;
const AV_MOMENT={declined:k=>[`${avDayName(nbqAvailUnkey(k).day)}未能加入球局`,`${avSlotName(k)}仍有空？为你匹配球友`,'我有空'],
  cancelled:k=>[`${avDayName(nbqAvailUnkey(k).day)}的球局已取消`,`${avSlotName(k)}仍有空？为你匹配球友`,'我有空'],
  played:k=>{const s=nbqAvailUnkey(k);return[`下${avDayName(s.day)}${NBQ_AVAIL_PARTS[s.part][0]}，继续打吗？`,'为你匹配这个时间的球友','我有空']}};
const avTalked=gid=>{if(avMem().done.includes('chat:'+gid))return true;const t=THREADS.find(x=>x.game_id===gid);return !!(t&&ME&&tMsgs(t).some(m=>m.from===ME.id))};
// 临近还没碰上：最近一段在今天或明天、离开打超过 3 小时（再近也开不出局了）
const avNear=()=>{const k=[...AV.sel].sort()[0];if(!k)return false;const s=nbqAvailUnkey(k),o=avOff(s.day);return o>=0&&o<2&&+dayAt(o,NBQ_AVAIL_PARTS[s.part][2])-NOW>3*36e5};
// 等待中只占一行（没约上不另说：引荐结束后就是回到这一行）。临近还没配上时多一个「发起球局」
const avSummary=sep=>nbqAvailSummary([...AV.sel],avDayName,sep);
function avLiveHTML(){const near=avNear();
  return `<div class="av-status"><button type="button" class="av-hit" data-av="edit">${avGlyph()}<span><b>${avSummary()}</b>，替你留意着</span>${near?'':'<i aria-hidden="true">›</i>'}</button>${near?'<button type="button" class="av-go" data-a="create">发起球局</button>':''}</div>`}
// 同一时刻只放一张：引荐 > 事后卡片 > 在找 > 这周没碰上
function avStatusHTML(){
  const s=AV.st;if(!s||s.off)return'';const i=s.intro;
  if(i&&i.game_id){const d=new Date(i.starts_at),g=GAMES.find(x=>x.id===i.game_id),tbd=!g||g.note===GAME_TBD,seen=avTalked(i.game_id);   // 进过聊天就不再催
    return avRow('chat',`已约好 · ${avDayName(i.day)} ${hm(d)} · ${avName(i.other)}`,!tbd?`单打 · ${esc(V(g).v.short)}`:seen?'单打 · 场地待定':'场地未订，聊天确认',tbd&&!seen?'去确认':'进聊天',` data-g="${esc(i.game_id)}"`)}
  if(i&&i.mine==='yes')return avRow('wait',`${avWhen(i)} · 已回复想打`,'双方都愿意就约上','详情');
  if(i)return avRow('intro',`匹配到一位球友 · ${avWhen(i)}`,`单打 · ${avLv(i.other)}`,'查看');
  const m=AV.moment;
  if(m){const[t,sub,go]=AV_MOMENT[m.ev](m.key);return `<div class="av-card av-moment"><div><b>${t}</b><small>${sub}</small></div><button type="button" class="av-pill" data-av="take" data-k="${m.key}" data-from="moment">${go}</button><button type="button" class="av-x" data-av="notNow" aria-label="不用">×</button></div>`}
  if(AV.sel.size)return avLiveHTML();
  if(s.last&&s.last.length&&!avMem().done.includes('lapse:'+s.last[s.last.length-1].day))
    return `<div class="av-card av-lapse"><b>下周继续匹配？</b><div><button type="button" class="av-go" data-av="again">沿用到下周</button><button type="button" class="av-go" data-a="create">发起球局</button><button type="button" data-av="notNext">暂不</button></div></div>`;
  return'';
}
function avNudgeHTML(){const d=avDay(AV.nudgeDay),p=avPeerOf(d),k=p?nbqAvailKey(p.day,p.part):'';
  return `<div class="av-card av-nudge"><button type="button" class="av-hit" data-av="pick" data-from="nudge"${k?` data-pre="${k}"`:''}>${avGlyph()}<span><b>${p?avSlotName(k)+'有球友有空':'没有合适的球局？'}</b><small>${p?'水平相近':'选择有空时间，为你匹配球友'}</small></span></button><button type="button" class="av-x" data-av="dismiss" aria-label="不再提示">×</button></div>`}
// 这天一局都没有：人自己点来的，直接给办法
function avEmptyHTML(o,keep){const d=avDay(o),mine=[...AV.sel].map(nbqAvailUnkey).filter(s=>s.day===d).map(s=>NBQ_AVAIL_PARTS[s.part][0]),p=mine.length?null:avPeerOf(d),
    title=p?avSlotName(nbqAvailKey(p.day,p.part))+'有球友有空':`${o===0?'今天':o===1?'明天':avDayName(d)}暂无球局`,
    sub=mine.length?`已保存${mine.join('、')}，匹配中`:p?'水平相近':'选择有空时间，为你匹配球友',
    go=mine.length?'改时间':p?'我也有空':AV.sel.size?'添加这天':'选择有空时间';
  return `<div class="av-card av-empty">${avGlyph()}<b>${title}</b><p>${sub}</p><button type="button" class="btn ${mine.length?'btn-s':'btn-p'}" data-av="pickDay" data-day="${o}"${p?` data-pre="${nbqAvailKey(p.day,p.part)}"`:''}>${go}</button><button type="button" class="btn btn-link av-alt" data-a="create">发起球局</button>${keep||''}</div>`}
// 点开满员的局：这个时间我有空（页面上主按钮是「看看附近其他球局」，这里只用次要样式）
// 局取消了 / 没排上：人正停在这一页，当场记一下这个时间。已经留过、那段有局、时段过了都不出
function avMissedHTML(c){const o=avOff(avIso(c.start)),p=nbqAvailPartOf(avHour(c.start));if(o<0||p===null||!avSlotOpen(o,p))return'';
  const k=nbqAvailKey(avIso(c.start),p);if(AV.sel.has(k)||avBusyAt(k))return'';
  return `<div class="av-card av-full"><b>${c.status==='cancelled'?'球局已取消':'未能加入球局'}</b><small>这个时间有空？为你匹配球友</small>${avTakeRow(k,'missed')}</div>`}
const avTakeRow=(k,from)=>`<div><button type="button" class="av-pill soft" data-av="take" data-k="${k}" data-from="${from}">${avSlotName(k)}我有空</button><button type="button" class="av-go" data-av="pick" data-from="${from}" data-pre="${k}">选择其他时间</button></div>`;
function avFullHTML(c){const o=avOff(avIso(c.start)),p=nbqAvailPartOf(avHour(c.start));if(o<0||p===null||!avSlotOpen(o,p))return'';
  const k=nbqAvailKey(avIso(c.start),p),has=AV.sel.has(k);
  return `<div class="av-card av-full"><b>本场已满</b><small>${has?'有空位或匹配到球友时提醒你':'这个时间有空？为你匹配球友'}</small>${has?'':avTakeRow(k,'full')}</div>`}
