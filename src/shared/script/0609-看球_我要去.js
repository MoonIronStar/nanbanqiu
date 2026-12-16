/* ===== 一月看球：我要去、场次页、票根卡（#1006 §9 #15）=====
 * 我要去 = 对某一场（日期 × 日 / 夜场）写目标状态（PUT /api/watch/attend，在 0608，假接口同关注）；已过去的场次不能点。
 * 场次页 = 弹层 #/ao/s/<场次键>（点场次标题进，和球员弹层同一套地址 / 返回键）；日期条上有「我要去」的日子带绿勾；
 * 票根卡 = 我最近一场还没开始的「我要去」，排在大卡最前（系统卡，不进后台配置）。人数第二批 summary 才有，读不到就不写。 */
const aoPast=k=>aoSessionParts(k).day<aoClock(Date.now()).day;
const aoGoHTML=k=>{const on=AOM.attend.includes(k),past=aoPast(k);return `<button class="ao-go" data-ao="attend" data-s="${esc(k)}" aria-pressed="${on}"${past?' disabled':''}>${past?'已结束':on?'已去 ✓':'我要去'}</button>`};
function aoGoBtn(b,on){b.setAttribute('aria-pressed',on);if(!b.disabled)b.textContent=on?'已去 ✓':'我要去'}
function aoSessHTML(doc,k){const s=(doc.sessions||[]).find(x=>x&&x.key===k);if(!s)return '';const p=aoSessionParts(k);
  return `<div class="ao-ps"><h3>${aoDayText(p.day)} ${p.night?'夜场':'日场'}</h3>${aoSessionBlock(doc,s,true)}</div>`}
aoClicks.sess=b=>{if(aoAt()&&!aoSheetAt()){location.hash='#/ao/s/'+b.dataset.s;AO_SHEET_PUSHED=true}};
/* 票根：最近一场没过去的「我要去」 */
const aoNextGo=()=>AOM.attend.filter(k=>!aoPast(k)&&AO.doc&&(AO.doc.sessions||[]).some(s=>s&&s.key===k)).sort()[0]||null;
const aoTicketKey=()=>aoNextGo();
let AO_TK=null;
function aoTicketCard(doc){AO_TK=aoTicketKey();if(!AO_TK)return[];const p=aoSessionParts(AO_TK),s=doc.sessions.find(x=>x.key===AO_TK),tm=s&&(p.night?s.nightTime:s.dayTime),n=aoDaysTo(p.day,aoClock(Date.now()).day);
  return[{id:'sys-ticket',tone:4,eyebrow:'我的票根',title:aoDayText(p.day)+' '+(p.night?'夜场':'日场'),big:{text:n>0?String(n):'今天',unit:n>0?'天后':''},
    body:{kind:'line',text:tm?tm+' 开始':''},buttons:[{label:'看这一场',to:{kind:'session',value:AO_TK}}]}]}
