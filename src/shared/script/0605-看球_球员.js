/* ===== 一月看球：球员圆圈 + 弹层（#1006 §9 #7，开工卡「卡 #7」）=====
 * 一行横滑圆圈（圆里 short、底色 color、下面 name；不放照片和赛事标识）。点圆圈 → 地址 #/ao/p/<键>（压一层历史），弹层两端各自的 aoSheet。
 * 返回键 = 地址退回 #/ao → 关弹层；弹层自己关（点背景 / ×）也先退这一层地址，免得返回键还要多按一次。
 * 第一批不做：关注、球友圈入口、「直接约」。 */
const AO_WK='日一二三四五六';
const aoDayText=d=>{const x=new Date(d+'T00:00:00Z');return(x.getUTCMonth()+1)+'月'+x.getUTCDate()+'日 周'+AO_WK[x.getUTCDay()]};
const aoPlayer=(doc,k)=>(doc.players||[]).find(p=>p.key===k);
aoParts.push(doc=>{const ps=(doc.players||[]).filter(p=>p&&p.key);if(!ps.length)return '';
  return `<section class="ao-sec" id="aoPlayers"><h2 class="ao-h">球员</h2><div class="ao-stars">${ps.map(p=>`<button data-ao="player" data-k="${esc(p.key)}"><i style="background:${nbqColor(p.color)}">${esc(p.short||p.name)}</i><span>${esc(p.name)}</span></button>`).join('')}</div></section>`});
function aoPlayerHTML(doc,k){const p=aoPlayer(doc,k);if(!p)return '';
  const name=x=>{const q=aoPlayer(doc,x);return q?q.name:x||'待定'};
  const days={};(doc.slots||[]).filter(s=>s.player===k).forEach(s=>(s.dates||[]).forEach(d=>{days[d]=days[d]||s.sure==='confirmed'}));
  const ms=(doc.matches||[]).filter(m=>m.a===k||m.b===k).sort((a,b)=>String(a.session).localeCompare(b.session)||(a.order||0)-(b.order||0));
  const dl=Object.keys(days).sort(),go=AO_TO.day&&[...dl,...ms.map(m=>aoSessionParts(m.session).day)].sort().find(d=>d>=aoClock(Date.now()).day);
  return `<div class="ao-ps"><h3>${esc(p.name)}</h3>${p.latin?`<p class="ao-lat">${esc(p.latin)}</p>`:''}
  <h4>哪几天可能出场</h4>${dl.length?`<ul>${dl.map(d=>`<li>${aoDayText(d)}<span>${days[d]?'确定':'可能'}</span></li>`).join('')}</ul>`:'<p class="ao-none">还没公布</p>'}
  ${ms.length?`<h4>已公布的比赛</h4><ul>${ms.map(m=>{const s=aoSessionParts(m.session);
    return `<li>${aoDayText(s.day)} ${s.night?'夜场':'日场'}${m.court?' · '+esc(m.court):''}${m.order?' 第 '+esc(m.order)+' 场':''}<br>${m.round?esc(m.round)+' · ':''}对 ${esc(name(m.a===k?m.b:m.a))}${m.status==='moved'?`<b class="ao-moved">时间改了${m.was?'（原 '+esc(m.was)+'）':''}</b>`:m.status==='over'?'<span>已结束</span>':''}</li>`}).join('')}</ul>`:''}
  <button class="ao-circle" data-ao="circle" data-k="${esc(k)}" style="--tone:${nbqColor(p.color)}"><b>${esc(p.name)}球友圈</b><i aria-hidden="true">›</i></button>
  ${aoFollowBtn(k)}${go?`<button class="ao-pgo" data-ao="pday" data-d="${go}">看赛程</button>`:''}</div>`}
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
aoClicks.pday=b=>{const d=b.dataset.d;if(AO_SHEET_PUSHED)history.back();else{try{history.replaceState(null,'','#/ao')}catch(_){}aoSheetRoute()}setTimeout(()=>AO_TO.day&&AO_TO.day(d),0)};
