/* ===== 一月看球：我要去、场次页、票根卡（#1006 §9 #15）=====
 * 我要去 = 对某一场（日期 × 日 / 夜场）写目标状态（PUT /api/watch/attend，在 0608，假接口同关注）；已过去的场次不能点。
 * 点场次标题进场次页（0611）；日期条上有「我要去」的日子带绿勾；
 * 票根卡 = 我最近一场还没开始的「我要去」，排在大卡最前（系统卡，不进后台配置）。人数第二批 summary 才有，读不到就不写。 */
const aoPast=k=>aoSessionParts(k).day<aoClock(Date.now()).day;
const aoGoHTML=k=>{const on=AOM.attend.includes(k),past=aoPast(k);return `<button class="ao-go" data-ao="attend" data-s="${esc(k)}" aria-pressed="${on}"${past?' disabled':''}>${past?'已结束':on?'已加入 ›':'一起去看'}</button>`};
function aoGoBtn(b,on){b.setAttribute('aria-pressed',on);if(!b.disabled)b.textContent=on?'已加入 ›':'一起去看'}
/* 票根：最近一场没过去的「我要去」 */
const aoNextGo=()=>AOM.attend.filter(k=>!aoPast(k)&&AO.doc&&(AO.doc.sessions||[]).some(s=>s&&s.key===k)).sort()[0]||null;
const aoTicketKey=()=>aoNextGo();
let AO_TK=null;
function aoTicketCard(doc){AO_TK=aoTicketKey();if(!AO_TK)return[];const p=aoSessionParts(AO_TK),s=doc.sessions.find(x=>x.key===AO_TK)||{},tm=p.night?s.nightTime:s.dayTime,n=aoDaysTo(p.day,aoClock(Date.now()).day);
  return[{id:'sys-ticket',tone:4,eyebrow:'我的票根',title:(p.night?'夜场':'日场')+(s.stage?' · '+s.stage:''),big:{text:String(+p.day.slice(8)),unit:+p.day.slice(5,7)+' 月 · 周'+AO_WK[new Date(p.day+'T00:00:00Z').getUTCDay()]},
    body:{kind:'line',text:(n>0?n+' 天后':'今天')+(tm?' · '+tm+' 开场':'')},buttons:[{label:'邀朋友同去',to:{kind:'invite',value:AO_TK}},{label:'看这场',to:{kind:'session',value:AO_TK}}]}]}
