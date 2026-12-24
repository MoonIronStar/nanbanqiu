/* ===================== 这场没打成 / 我没去（打完球之后盘查 P0-4、P1-4）· 开关后 =====================
 * 开打后到结束 48 小时内。rain = 我这场没打成（只撤我自己的场次）；me = 我没去（按临时退出记，不算爽约）；
 * off = 发起人说全场没打成（都不记场次、不记爽约，同局的人收到通知）。回执里可撤销。 */
const NBQ_CALLOFF_ON=nbqFF('NBQ_CALLOFF_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_calloff');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
var OPTOUT={},NBQ_CALLOFF;   // OPTOUT[uid+'|'+gid]='rain'|'me'|'off'
const coOf=(gid,uid)=>OPTOUT[uid+'|'+gid]||null;
const coOpen=g=>!!g&&g.status!=='cancelled'&&+new Date(g.starts_at)<=Date.now()&&Date.now()-rcEnd(g)<=GR.NS_WIN;
const coMine=g=>!!ME&&PARTS.some(p=>p.game_id===g.id&&p.user_id===ME.id&&p.status==='approved');

async function coSave(gid,kind){
  if(nbqOn()){const d=await nbqWrite('co'+gid,n=>kind?n.post('/api/games/'+gid+'/optout',{kind}):n.del('/api/games/'+gid+'/optout'));return !!d}
  const ids=PARTS.filter(p=>p.game_id===gid&&p.status==='approved').map(p=>p.user_id),g=GAMES.find(x=>x.id===gid);
  if(kind==='off')ids.forEach(u=>{OPTOUT[u+'|'+gid]='off';if(u!==ME.id)notify(u,'game_cancelled',gid,ME.id)});
  else if(kind)OPTOUT[ME.id+'|'+gid]=kind;
  else if(coOf(gid,ME.id)==='off'&&g.host_id===ME.id)ids.forEach(u=>delete OPTOUT[u+'|'+gid]);
  else delete OPTOUT[ME.id+'|'+gid];
  return true}
const coBtn=(k,label,gid,cls,v='')=>`<button class="${cls}" data-co="${k}" data-g="${gid}"${v?` data-v="${v}"`:''}>${label}</button>`;
const coTicket=g=>aplCard(g,rcOthers(g,ME.id)[0]);
const coUntil=g=>{const d=new Date(rcEnd(g)+GR.NS_WIN);return `${relDay(d)} ${hm(d)} 前能撤销`};
const coSheet=h=>UF_OPEN(`<div class="softno pv-sheet">${h}</div>`);
function coAsk(gid,kind){const g=GAMES.find(x=>x.id===gid);if(!coOpen(g)||!coMine(g)){toast('只能在开打后到结束 48 小时内说');return}
  const host=g.host_id===ME.id;
  if(kind==='rain')return coSheet(`<div class="sn-h">这场没打成</div>${coTicket(g)}<p class="sn-p">下雨、场地问题、临时作罢。不记任何人爽约。</p>
    <div class="pv-btns">${coBtn('do','我这场没打成（只从我的记录里拿掉）',gid,'btn btn-p w100','rain')}${host?coBtn('do','全场没打成（告诉同局的人）',gid,'btn btn-s w100','off'):''}${coBtn('close','算了',gid,'btn btn-s w100')}</div>`);
  coSheet(`<div class="sn-h">我没去</div>${coTicket(g)}<p class="sn-p">这场不记进你的场次，按临时退出算，不算爽约。</p>
    <div class="pv-btns">${coBtn('do','确定',gid,'btn btn-p w100','me')}${coBtn('close','算了',gid,'btn btn-s w100')}</div>`)}
async function coDo(gid,kind){if(!await coSave(gid,kind)||!ME)return;
  const t={rain:['这场从你的记录里拿掉了','不影响任何人，也没有人记爽约。'],off:['这场记为没打成','同局的人会收到通知，没有人记爽约。'],me:['好的，这场不记进你的场次','按临时退出算，不算爽约。跟球友说一声吧。']}[kind],g=GAMES.find(x=>x.id===gid);
  coSheet(`<div class="sn-h">${t[0]}</div>${coTicket(g)}<p class="sn-p">${t[1]}${coUntil(g)}。</p><div class="pv-btns">${coBtn('close','好的',gid,'btn btn-p w100')}${coBtn('undo','撤销',gid,'btn btn-s w100')}</div>`);render()}

NBQ_CALLOFF=NBQ_CALLOFF_ON?{open:coAsk,state:gid=>ME?coOf(gid,ME.id):null}:NBQ_CALLOFF;

// ---------- 说过没打成 / 没去：不算场次，不再请你评 ----------
const _coElig=rcEligible;rcEligible=function(g,uid,now){return !(g&&coOf(g.id,uid))&&_coElig(g,uid,now)};
const _coPlayed=grPlayed;grPlayed=function(uid,now){return _coPlayed(uid,now).filter(g=>!coOf(g.id,uid))};
// ---------- 球局详情里的入口（开打后～结束 48 小时） ----------
const _coPass=passHTML;passHTML=function(c){const h=_coPass(c);if(!NBQ_CALLOFF_ON||!ME)return h;
  const g=GAMES.find(x=>x.id===c.id);if(!coOpen(g)||!coMine(g))return h;const v=coOf(g.id,ME.id);
  return h+(v?`<p class="sn-p">${v==='me'?'你说过这场没去':'这场记为没打成'} ${coBtn('undo','撤销',g.id,'pv-link')}</p>`
    :`<p class="sn-p">${coBtn('rain','这场没打成',g.id,'pv-link')} · ${coBtn('me','我没去',g.id,'pv-link')}</p>`)};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-co]');if(!b||!ME||!NBQ_CALLOFF_ON)return;e.stopPropagation();e.preventDefault();
  const k=b.dataset.co,gid=b.dataset.g;
  if(k==='rain'||k==='me'){coAsk(gid,k);return}
  if(k==='do'){coDo(gid,b.dataset.v);return}
  if(k==='close'){UF_CLOSE();UF_RENDER();return}
  if(k==='undo'){coSave(gid,null).then(ok=>{if(ok&&ME){UF_CLOSE();UF_RENDER();toast('已撤销')}})}},true);
/* 全场没打成发的也是 game_cancelled：通知列表里按「我这场是 off」改口，不说「取消了球局」（推送和邮件在 server/notify/rules.mjs） */
if(typeof ntfText==='function'){const _coNtf=ntfText;ntfText=function(n){const r=_coNtf.apply(this,arguments);
  if(NBQ_CALLOFF_ON&&n&&n.kind==='game_cancelled'&&ME&&coOf(n.game_id,ME.id)==='off')return[`${(U(n.from)||{name:'发起人'}).name} 说这场没打成`,r[1]];return r}}
