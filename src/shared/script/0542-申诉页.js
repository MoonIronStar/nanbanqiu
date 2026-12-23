/* 打完之后 P1-5 / 已定 7：第一步只问「你到了吗」，后果点开才看；选原因、写一句说明、确认后提交；提交过的按状态显示结果。说明框放在第二步靠上（原因按钮下面的话键盘会挡住它）。
 * 后果按代码里实际执行的写（场次不计、赴约率、近 90 天次数对等级的上限）；暂停账号要后台人工处理，不在这里写。
 * 结果通知另做（#1712），这里不说「会通知你」。开关：默认开（本机 nbq_ff_appeal2=1 / 0；远程 off_appeal2）。 */
const NBQ_APPEAL2_ON=nbqFF('NBQ_APPEAL2_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_appeal2');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());
const APL={gid:null,why:null,note:'',busy:false};
const APL_WHY=[['came','我到了'],['told','我提前说过来不了'],['other','其他情况']];
const APL_COST='这场不计入你的场次，球员卡上的赴约率会下降；近 90 天满 2 次，球友等级最高到 Lv3，满 4 次最高到 Lv2。';
/* 球局卡片：单打点名对方，双打只写人数（不点名是谁反馈的）。举报面板（0541）也用它。 */
function aplCard(g,withId){const c=V(g),o=U(withId),who=g.game_type==='doubles'?`${g.capacity} 人`:o?`和 ${esc(o.name.split(' ')[0])}`:'';
  return `<div class="uf-g"><b>${hm(c.start)}</b><div><strong>${esc(c.v.short)}</strong><small>${[relDay(c.start),TYPE[g.game_type],who].filter(Boolean).join(' · ')}</small></div></div>`}
function aplHTML(step){const g=GAMES.find(x=>x.id===APL.gid),a=NS_APPEAL[nsKey(g.id,ME.id)],card=aplCard(g,rcOthers(g,ME.id)[0]);
  const page=(title,body)=>`<div class="uf apl"><div class="uf-h">${title}</div>${card}${body}</div>`,ok=t=>`<button class="btn btn-p w100" data-apl="close">${t}</button>`;
  if(a)return a.status==='upheld'?page('申诉成立',`<p class="uf-n">这次不计爽约</p>${ok('好的')}`)
    :a.status==='rejected'?page('这次记为爽约',`<p class="uf-t">核实后没能改判。赴约率会受影响；球友等级只看近 90 天。</p>${ok('知道了')}<a class="uf-q" href="mailto:safety@nanbanqiu.app">还有疑问，写信给我们</a>`)
    :page('收到了，正在核实',`<div class="uf-st"><span class="on">已提交</span><span class="on">核实中</span><span>结果</span></div><p class="uf-n">核实期间不算爽约</p>${ok('好的')}`);
  if(step===2)return page('当时是什么情况？',`<input class="sn-note" id="aplNote" maxlength="200" placeholder="比如：我在 3 号场等到 1 点" value="${esc(APL.note)}">
    <button class="btn btn-p w100" data-apl="send">提交申诉</button><p class="uf-n">提交后不能修改</p><button class="uf-q" data-apl="back">返回</button>`);
  return page('这场球，你到了吗？',`<div class="uf-nav">${APL_WHY.map(([v,t])=>`<button data-apl="why" data-v="${v}">${t}</button>`).join('')}</div>
    <p class="uf-n">申诉期间不算爽约 · <button data-apl="cost" aria-expanded="false">记爽约会怎样</button></p><p class="uf-t" id="aplCost" hidden>${APL_COST}</p><button class="uf-q" data-apl="close">我确实没去</button>`)}
function aplOpen(gid){if(!ME||!GAMES.some(x=>x.id===gid))return;if(APL.gid!==gid){APL.why=null;APL.note=''}APL.gid=gid;UF_OPEN(aplHTML(1))}
function aplDraw(step){const el=document.querySelector('.uf.apl');if(el)el.outerHTML=aplHTML(step)}
const _aplOld=nsAppeal;nsAppeal=function(gid){return NBQ_APPEAL2_ON?aplOpen(gid):_aplOld(gid)};
async function aplSend(){const gid=APL.gid,reason=APL.why,note=APL.note;
  if(nbqOn())return nbqNoshowAppeal(gid,reason,note);
  NS_APPEAL[nsKey(gid,ME.id)]={reason,note,at:Date.now(),status:'pending'};
  track('noshow_appeal',{game_id:gid,reason});   // 演示模式和旧申诉页一样记埋点（真实模式在 nbqNoshowAppeal 里记）
  return true}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-apl]');if(!b||!ME)return;e.stopPropagation();e.preventDefault();
  const k=b.dataset.apl,el=document.getElementById('aplNote');if(el)APL.note=el.value.trim().slice(0,200);
  if(k==='why'){APL.why=b.dataset.v;aplDraw(2);return}
  if(k==='close'){UF_CLOSE();return}
  if(k==='cost'){const c=document.getElementById('aplCost');if(c){c.hidden=!c.hidden;b.setAttribute('aria-expanded',String(!c.hidden))}return}
  if(k==='back'){aplDraw(1);return}
  if(k==='send'&&!APL.busy){if(APL.why==='other'&&!APL.note){toast('请简单说一下发生了什么');if(el)el.focus({preventScroll:true});return}APL.busy=true;try{if(await aplSend()){APL.gid=null;UF_CLOSE();UF_RENDER();toast('已提交，核实期间不计入爽约')}}finally{APL.busy=false}}},true);
