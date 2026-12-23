/* 盘查 P1-3：举报原因里的「爽约」只进举报队列、不记爽约，和「TA 没来？」两条路分不清。
 * 和这个人有一场结束不到 48 小时、还没反馈过的球 → 改走没来反馈（仍可「照常举报」）；过了 48 小时照旧走举报。
 * 开关：预览站开、正式站关（本机 nbq_ff_nsreport=1 / 0 强制开关；远程 off_nsreport）。 */
const NBQ_NSREPORT_ON=nbqFF('NBQ_NSREPORT_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_nsreport');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
let NSR=null;
function nsrHit(c){if(!c||c.type!=='user'||!ME)return null;const now=Date.now();
  const g=GAMES.filter(g=>g.status!=='cancelled'&&rcEnd(g)<=now&&now-rcEnd(g)<GR.NS_WIN&&!(NS[nsKey(g.id,c.id)]||new Set()).has(ME.id)
    &&[ME.id,c.id].every(u=>PARTS.some(p=>p.game_id===g.id&&p.user_id===u&&p.status==='approved'))).sort((a,b)=>rcEnd(b)-rcEnd(a))[0];
  return g?{gid:g.id,uid:c.id}:null}
function nsrAsk(hit,note){const g=GAMES.find(x=>x.id===hit.gid),c=V(g),u=U(hit.uid),who=esc(u.name.split(' ')[0]);NSR=hit;
  const counts=g.host_id===ME.id||g.capacity===2;
  UF_OPEN(`<div class="uf nsr"><div class="uf-h">${who} 没到场？</div><p class="uf-s">${relDay(c.start)} ${hm(c.start)} · ${esc(c.v.short)}。结束 48 小时内可以直接记「没来」：${counts?'TA 会收到通知，可以申诉。':'还需要发起人或另一位球友确认才算数。'}48 小时内能在这场的赛后卡里撤回。${note?'你写的补充说明不会随这条发出。':''}</p>
    <button class="btn btn-p w100" data-nsr="yes">确认没来</button><button class="btn w100" data-nsr="report">不是这场，照常举报</button></div>`)}
function nsrMark(gid,uid){if(nbqOn())return nbqNoshow(gid,uid,true);
  const k=nsKey(gid,uid),was=nsConfirmed(gid,uid);(NS[k]=NS[k]||new Set()).add(ME.id);
  if(!was&&nsConfirmed(gid,uid)&&!NS_TOLD.has(k)){NS_TOLD.add(k);notify(uid,'noshow',gid,null)}
  return Promise.resolve(true)}
const _nsrSubmit=repSubmit;repSubmit=async function(reason){const c=REPCUR,hit=NBQ_NSREPORT_ON&&reason==='no_show'?nsrHit(c):null;
  if(!hit)return _nsrSubmit(reason);
  const el=document.getElementById('repNote');hit.rep=c;hit.note=(el&&el.value||'').trim();nsrAsk(hit,hit.note)};
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-nsr]');if(!b||!ME||!NSR)return;e.stopPropagation();e.preventDefault();const h=NSR;
  if(b.dataset.nsr==='yes'){NSR=null;if(await nsrMark(h.gid,h.uid)){REPCUR=null;UF_CLOSE();toast('已记录，谢谢反馈')}else NSR=h;return}
  NSR=null;repPanel(h.rep.type,h.rep.id,h.rep.via,h.rep.ctx);const el=document.getElementById('repNote');if(el)el.value=h.note;await _nsrSubmit('no_show')},true);
