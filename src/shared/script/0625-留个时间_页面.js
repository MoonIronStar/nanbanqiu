/* ===== 「留个时间」的画面：弹层（选时间 / 记下了 / 正好有一场 / 引荐）与首页卡片（原型 v12）=====
 * 状态在 0624；接进现有页面（首页、我的、详情、发局、聊天、通知）在 0626。所有点击走 data-av，不和全站的 data-a 撞。 */
const AV_HOL={'12-25':'圣诞','12-26':'节礼日','01-01':'元旦','01-26':'国庆'};
const avIc=p=>`<svg class="av-ic" viewBox="0 0 24 24">${p}</svg>`;
const AV_ICONS={check:'<path d="M5 13l4 4L19 7"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',clock:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  pin:'<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',ball:'<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5c3 3 3 8 0 11M17.5 6.5c-3 3-3 8 0 11"/>'};
const avGlyph=on=>`<span class="av-glyph" aria-hidden="true">${Array.from({length:21},(_,i)=>`<i${on.includes(i)?' class="a"':''}></i>`).join('')}</span>`;
const avChips=(set=AV.sel)=>{const m={};[...set].map(nbqAvailUnkey).sort((a,b)=>a.day.localeCompare(b.day)||a.part-b.part).forEach(s=>(m[s.day]=m[s.day]||[]).push(NBQ_AVAIL_PARTS[s.part][0]));
  return `<span class="av-chips">${Object.entries(m).map(([d,a])=>`<i>${avDayName(d)} ${a.join(' ')}</i>`).join('')}</span>`};
const avPeerOf=day=>[...AV.peers].map(nbqAvailUnkey).filter(s=>s.day===day&&!AV.sel.has(nbqAvailKey(s.day,s.part))).sort((a,b)=>a.part-b.part)[0]||null;
const avWhen=i=>{const d=new Date(i.starts_at);return `${avDayName(i.day)}${NBQ_AVAIL_PARTS[i.part][0]}`};
const avDate=d=>`${WD[cwOf(d).getDay()]} ${cwOf(d).getMonth()+1}月${cwOf(d).getDate()}日`;

/* ---------- 弹层 ---------- */
function avGrid(){
  const days=Array.from({length:7},(_,o)=>avDay(o)),busy=new Set();
  if(ME)GAMES.map(V).filter(c=>(c.isHost||c.mine==='approved')&&c.status!=='cancelled'&&!c.past).forEach(c=>{const p=nbqAvailPartOf(avHour(c.start));if(p!==null)busy.add(nbqAvailKey(avIso(c.start),p))});
  let h=`<div class="av-grid" role="group" aria-label="有空的时间"><span></span>${days.map((d,o)=>`<div class="av-dh">${o===0?'今天':avDayName(d)}<b>${+d.slice(8)}</b><s>${AV_HOL[d.slice(5)]||''}</s></div>`).join('')}`;
  NBQ_AVAIL_PARTS.forEach(([name,range],r)=>{h+=`<div class="av-th">${name}<small>${range}</small></div>`;
    days.forEach((d,o)=>{const k=nbqAvailKey(d,r),open=avSlotOpen(o,r),b=busy.has(k),on=AV.draft.has(k),cls=!open?'off':b?'busy':on?'on':AV.hl.has(k)?'hl':'';
      h+=`<button type="button" class="av-cell ${cls}" data-k="${k}"${!open||b?' disabled':''} aria-pressed="${on}" aria-label="${avDayName(d)}${name}${b?'，你有球局':''}">${!open?'–':b?'你有<br>球局':''}</button>`})});
  return h+'</div>';
}
const avSaveLabel=()=>AV.draft.size?`保存 · ${AV.draft.size} 个时间`:AV.sel.size?'保存（不再匹配）':'先选时间';
const avCanSave=()=>!AV.saving&&!!(AV.draft.size||AV.sel.size);
const avFacts=i=>`<div class="av-facts"><div>${avIc(AV_ICONS.clock)}${avDate(new Date(i.starts_at))} ${hm(new Date(i.starts_at))}–${hm(new Date(+new Date(i.starts_at)+36e5))}</div><div>${avIc(AV_ICONS.ball)}单打</div><div>${avIc(AV_ICONS.pin)}${i.area?esc(i.area)+' 一带，场地两人定':'场地两人定'}</div></div>`;
const avName=o=>esc(o.nickname||'球友');
const avLv=o=>o.utr!=null?'UTR '+f1(+o.utr):'';
// 收不到推送时的下一步：null = 不用（已经开着）或没法开（电脑端）
const avPush=()=>typeof pushState==='function'&&typeof AN_BUILD!=='undefined'&&AN_BUILD==='pwa'?pushState():'unsupported';
function avAsk(){const st=avPush(),go={ask:'打开通知',need_install:'放到桌面',wechat:'换到浏览器',denied:'怎么打开'}[st];
  return go?{go,sub:{ask:'打开通知，马上知道回音',need_install:'放到桌面，才收得到消息',wechat:'微信里收不到提醒，换到浏览器',denied:'通知是关着的，打开才收得到'}[st]}:null}
function avSheetHTML(){
  const n=AV.sheet,i=avIntro();
  if(n==='pick')return `<div class="sh-t">哪些时间有空？</div>${avGrid()}<p class="av-lock">${avIc(AV_ICONS.lock)}时间表仅自己可见，配对时对方看到昵称和水平</p>${ME&&AV.st&&AV.st.notify!==undefined?`<button type="button" class="em-t av-switch${AV.st.notify?' on':''}" data-av="notify" role="switch" aria-checked="${!!AV.st.notify}"><span>有合适的，提醒我</span><i></i></button>`:''}${AV.fail?'<p class="av-err">没保存上，选的时间还在</p>':''}<button type="button" class="btn btn-p w100" data-av="save"${avCanSave()?'':' disabled'}>${AV.fail?'重试':avSaveLabel()}</button>${AV.sel.size?'<button type="button" class="btn btn-link w100" data-av="clear">全部清除</button>':''}`;
  if(n==='saved'){const ask=avAsk(),sub=ask?(avPush()==='ask'?'有合适的球友，马上告诉你':ask.sub):'下次打开时，在首页告诉你';
    return `<div class="av-ok">${avIc(AV_ICONS.check)}</div><div class="sh-t">好的，记下了</div>${avChips()}<p class="sh-s">${sub}</p>${ask?`<button type="button" class="btn btn-p w100" data-av="allow">${ask.go}</button><button type="button" class="btn btn-link w100" data-av="close">暂时不用</button>`:'<button type="button" class="btn btn-p w100" data-av="close">好</button>'}`}
  if(n==='found'){const g=GAMES.find(x=>x.id===AV.found);if(!g)return'';const c=V(g);
    return `<div class="sh-t">${avDayName(avIso(c.start))}${NBQ_AVAIL_PARTS[nbqAvailPartOf(avHour(c.start))||0][0]}正好有一场</div><div class="av-game"><b class="num">${hm(c.start)}</b><div><b>${esc(c.v.short)}</b><span>${TYPE[c.game_type]} · UTR ${lvl(c)}</span></div><em>缺${c.spots}</em></div><button type="button" class="btn btn-p w100" data-av="view" data-g="${esc(c.id)}">看看</button><button type="button" class="btn btn-link w100" data-av="close">不合适</button>`}
  if(n==='intro'&&i){const o=i.other,u=U(o.id);
    return `<div class="sh-t">${avName(o)}${avWhen(i)}也能打</div><div class="av-who">${u?av(u):''}<div><b>${avName(o)}</b><small>${avLv(o)}</small></div><button type="button" class="av-go" data-av="card" data-u="${esc(o.id)}">资料</button></div>${avFacts(i)}
      <button type="button" class="btn btn-p w100" data-av="yes">想打</button><button type="button" class="btn btn-link w100" data-av="no">这次算了</button><p class="av-lock">${avIc(AV_ICONS.lock)}两个人都想打，才算约上</p>`}
  if(n==='wait'&&i){const ask=avAsk(),sub=ask?ask.sub:avPush()==='subscribed'&&!(AV.st&&AV.st.notify===false)?'对方也想打的话，会告诉你':'对方也想打的话，首页会显示';
    return `<div class="sh-t">记下了</div><p class="sh-s">${sub}</p>${avFacts(i)}${ask?`<button type="button" class="btn btn-p w100" data-av="allow">${ask.go}</button>`:''}<button type="button" class="btn btn-s w100" data-av="close">好</button><button type="button" class="btn btn-link w100" data-av="withdraw">撤回</button>`}
  if(n==='gone')return `<div class="sh-t">这次没约上</div><p class="sh-s">${AV.sel.size?'时间还留着，接着帮你留意':'再选个时间，接着帮你留意'}</p><button type="button" class="btn btn-s w100" data-av="close">好</button>`;
  return'';
}
function avShowing(){return document.querySelector('#sheet.show .av-sheet,#mbg.show .av-sheet')}
function avOpenSheet(name){const prev=AV.sheet;AV.sheet=name;const h=avSheetHTML();if(!h){AV.sheet=prev;return}
  INV_OPEN(`<div class="av-sheet" data-sheet="${name}">${h}</div>`);avGridWire()}
// 只重画开着的那一张（选格子不走这里：格子原地改，免得丢滚动位置）
function avRedraw(){const box=avShowing();if(!box||box.dataset.sheet!==AV.sheet)return;const h=avSheetHTML();if(h){box.innerHTML=h;avGridWire()}}
function avClose(){const box=avShowing();AV.sheet=null;if(box)INV_CLOSE()}
function avPick(from,keys,pre){if(AV.st&&AV.st.off){toast('这个功能暂时关闭了');return}
  AV.hl=new Set(keys||[]);AV.draft=new Set(AV.sel);if(pre)AV.draft.add(pre);AV.fail=false;avEv('avail_open',{from});avOpenSheet('pick')}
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
const AV_MOMENT={declined:k=>[`${avDayName(nbqAvailUnkey(k).day)}这局没排上`,`${avSlotName(k)}还有空？帮你留意`,'我有空'],
  cancelled:k=>[`${avDayName(nbqAvailUnkey(k).day)}的局取消了`,`${avSlotName(k)}还有空？帮你留意`,'我有空'],
  played:k=>{const s=nbqAvailUnkey(k);return[`下${avDayName(s.day)}${NBQ_AVAIL_PARTS[s.part][0]}，还打吗？`,'有合适的球友会告诉你','我有空']}};
const avTalked=gid=>{if(avMem().done.includes('chat:'+gid))return true;const t=THREADS.find(x=>x.game_id===gid);return !!(t&&ME&&tMsgs(t).some(m=>m.from===ME.id))};
// 同一时刻只放一张：引荐 > 事后卡片 > 在找 > 这周没配上
function avStatusHTML(){
  const s=AV.st;if(!s||s.off)return'';const i=s.intro;
  if(i&&i.game_id){const d=new Date(i.starts_at),seen=avTalked(i.game_id);   // 进过聊天就不再催「定场地」
    return avRow('chat',`${avDayName(i.day)} ${hm(d)} · ${avName(i.other)}`,seen?'单打':'差一个球场',seen?'进聊天':'定场地',` data-g="${esc(i.game_id)}"`)}
  if(i&&i.mine==='yes')return avRow('wait',`${avWhen(i)} · 记下了`,'对方也想打的话，会告诉你','›');
  if(i)return avRow('intro',`${avName(i.other)}${avWhen(i)}也能打`,`单打 · ${avLv(i.other)}`,'看看');
  if(s.gone&&!avMem().done.includes('gone:'+s.gone.id))return `<div class="av-card av-moment"><div><b>这次没约上</b><small>${AV.sel.size?'时间还留着，接着帮你留意':'再选个时间，接着帮你留意'}</small></div><button type="button" class="av-x" data-av="goneOk" data-id="${esc(s.gone.id)}" aria-label="知道了">×</button></div>`;
  const m=AV.moment;
  if(m){const[t,sub,go]=AV_MOMENT[m.ev](m.key);return `<div class="av-card av-moment"><div><b>${t}</b><small>${sub}</small></div><button type="button" class="av-pill" data-av="take" data-k="${m.key}" data-from="moment">${go}</button><button type="button" class="av-x" data-av="notNow" aria-label="不用">×</button></div>`}
  if(AV.sel.size){const last=[...AV.sel].sort().pop().split('|')[0];
    return `<button type="button" class="av-card av-row" data-av="edit"><div><span class="av-live">帮你留意着 · 到${avDayName(last)}</span>${avChips()}</div><span class="av-go">改</span></button>`}
  if(s.last&&s.last.length&&!avMem().done.includes('lapse:'+s.last[s.last.length-1].day))
    return `<div class="av-card av-lapse"><b>这周还没找到合适的</b><small>时间、水平、距离还没对上</small><div><button type="button" class="av-go" data-av="again">下周照旧</button><button type="button" class="av-go" data-a="create">自己开一局</button><button type="button" data-av="notNext">先不用</button></div></div>`;
  return'';
}
function avNudgeHTML(){const d=avDay(AV.nudgeDay),p=avPeerOf(d),k=p?nbqAvailKey(p.day,p.part):'';
  return `<div class="av-card av-nudge"><button type="button" class="av-hit" data-av="pick" data-from="nudge"${k?` data-pre="${k}"`:''}>${avGlyph(p?[p.part*7+AV.nudgeDay%7]:[3,11,12])}<span><b>${p?avSlotName(k)+'，有人也想打':'没找到合适的局？'}</b><small>${p?'水平跟你差不多':'选个有空时间，有合适的告诉你'}</small></span></button><button type="button" class="av-x" data-av="dismiss" aria-label="不再提示">×</button></div>`}
// 这天一局都没有：人自己点来的，直接给办法
function avEmptyHTML(o,keep){const d=avDay(o),mine=[...AV.sel].map(nbqAvailUnkey).filter(s=>s.day===d).map(s=>NBQ_AVAIL_PARTS[s.part][0]),p=mine.length?null:avPeerOf(d),
    title=p?avSlotName(nbqAvailKey(p.day,p.part))+'，有人也想打':`${o===0?'今天':o===1?'明天':avDayName(d)}还没有局`,
    sub=mine.length?`你${mine.join('、')}有空，有合适的会告诉你`:p?'水平跟你差不多':'选好有空时间，有合适的球友就告诉你',
    go=mine.length?'改时间':p?'我也有空':AV.sel.size?'加上这天':'选我有空的时间';
  return `<div class="av-card av-empty">${avGlyph([o%7,o%7+14])}<b>${title}</b><p>${sub}</p><button type="button" class="btn ${mine.length?'btn-s':'btn-p'}" data-av="pickDay" data-day="${o}"${p?` data-pre="${nbqAvailKey(p.day,p.part)}"`:''}>${go}</button><button type="button" class="btn btn-link av-alt" data-a="create">发起球局</button>${keep||''}</div>`}
// 点开满员的局：这个时间我有空（页面上主按钮是「看看附近其他球局」，这里只用次要样式）
function avFullHTML(c){const o=avOff(avIso(c.start)),p=nbqAvailPartOf(avHour(c.start));if(o<0||p===null||!avSlotOpen(o,p))return'';
  const k=nbqAvailKey(avIso(c.start),p),has=AV.sel.has(k);
  return `<div class="av-card av-full"><b>这场满了</b><small>${has?'有空位或合适的球友，会告诉你':'同一时间打得了的话，有合适的会告诉你'}</small>${has?'':`<div><button type="button" class="av-pill soft" data-av="take" data-k="${k}" data-from="full">${avSlotName(k)}我有空</button><button type="button" class="av-go" data-av="pick" data-from="full" data-pre="${k}">选其他时间</button></div>`}</div>`}
