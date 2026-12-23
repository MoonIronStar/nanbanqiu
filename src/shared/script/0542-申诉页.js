/* 打完之后 P1-5 / 已定 7：申诉页先说后果和现状，再选原因、写一句说明、确认后提交；提交过的按状态显示结果。说明框放在第二步顶部（原因按钮下面的话键盘会挡住它）。
 * 后果按代码里实际执行的写（场次不计、赴约率、近 90 天次数对等级的上限）；暂停账号要后台人工处理，不在这里写。
 * 结果通知另做（#1712），这里不说「会通知你」。开关：预览站开、正式站关（本机 nbq_ff_appeal2=1 / 0；远程 off_appeal2）。 */
const NBQ_APPEAL2_ON=nbqFF('NBQ_APPEAL2_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_appeal2');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
const APL={gid:null,why:null,note:'',busy:false};
const APL_WHY=[['came','我到了','可能没碰上，或者对方记错了'],['told','我提前说过来不了','在聊天里或私下说过'],['other','其他原因','我们会看你写的说明']];
const APL_COST='这场不计入你的场次，球员卡上的赴约率会下降；近 90 天满 2 次，球友等级最高到 Lv3，满 4 次最高到 Lv2。';
function aplHTML(step){const g=GAMES.find(x=>x.id===APL.gid),c=V(g),a=NS_APPEAL[nsKey(g.id,ME.id)];
  const head=`<div class="uf apl"><div class="uf-h">有球友反馈你没到场</div><p class="uf-s">${relDay(c.start)} ${hm(c.start)} · ${esc(c.v.short)}</p>`,ok='<button class="btn w100" data-apl="close">知道了</button></div>';
  if(a)return head+`<p class="uf-s">${a.status==='upheld'?'申诉成立，这次不计爽约。':a.status==='rejected'?`申诉没有通过，这次按爽约记：${APL_COST}有疑问可以写信到 safety@nanbanqiu.app。`:'申诉已提交，正在核实。核实期间这次不计爽约。'}</p>`+ok;
  if(step===2)return head+`<p class="uf-s">${APL_WHY.find(x=>x[0]===APL.why)[1]}</p>
    <input class="sn-note" id="aplNote" maxlength="200" placeholder="一句话说说发生了什么${APL.why==='other'?'':'（选填）'}" value="${esc(APL.note)}">
    <p class="uf-s">提交后不能修改或撤回；核实期间这次不计爽约。</p>
    <button class="btn btn-p w100" data-apl="send">确认提交</button><button class="btn w100" data-apl="back">返回</button></div>`;
  return head+`<p class="uf-s">按爽约记的话：${APL_COST}如果有误会，选一项申诉，核实期间不计入。</p>
    <div class="uf-l">${APL_WHY.map(([v,t,d])=>`<button class="uf-r" data-apl="why" data-v="${v}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>`+ok}
function aplOpen(gid){if(!ME||!GAMES.some(x=>x.id===gid))return;if(APL.gid!==gid){APL.why=null;APL.note=''}APL.gid=gid;UF_OPEN(aplHTML(1))}
function aplDraw(step){const el=document.querySelector('.uf.apl');if(el)el.outerHTML=aplHTML(step)}
const _aplOld=nsAppeal;nsAppeal=function(gid){return NBQ_APPEAL2_ON?aplOpen(gid):_aplOld(gid)};
async function aplSend(){const gid=APL.gid,reason=APL.why,note=APL.note;
  if(nbqOn())return nbqNoshowAppeal(gid,reason,note);
  NS_APPEAL[nsKey(gid,ME.id)]={reason,note,at:Date.now(),status:'pending'};
  return true}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-apl]');if(!b||!ME)return;e.stopPropagation();e.preventDefault();
  const k=b.dataset.apl,el=document.getElementById('aplNote');if(el)APL.note=el.value.trim().slice(0,200);
  if(k==='why'){APL.why=b.dataset.v;aplDraw(2);return}
  if(k==='close'){UF_CLOSE();return}
  if(k==='back'){aplDraw(1);return}
  if(k==='send'&&!APL.busy){if(APL.why==='other'&&!APL.note){toast('请简单说一下发生了什么');if(el)el.focus({preventScroll:true});return}APL.busy=true;try{if(await aplSend()){APL.gid=null;UF_CLOSE();UF_RENDER();toast('已提交，核实期间不计入爽约')}}finally{APL.busy=false}}},true);
