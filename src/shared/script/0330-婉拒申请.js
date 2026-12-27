/* ===================== 婉拒申请：和婉拒邀约同一套做法 =====================
 * 三句真实、不评价人的理由（说的是这一局，不是对方）+ 可选一句自己的话；对方只看到这句话。
 * 系统自动结束的申请用中性的说法：满员 →「这局已经满员了」；超时 →「发起人没来得及确认」；屏蔽 → 不通知。 */
SOFTNO.splice(0,SOFTNO.length,
  ['known','这局想和熟悉的球友打','这局想和熟悉的球友一起打，下次一起 🎾'],
  ['level','想找水平更接近的','这局想找水平更接近一些的，下次合适的局再一起'],
  ['pass','这次先不了','谢谢你的申请，这次先不了']);
const SOFTNO_OLD={full:'known',friends:'known',next:'pass'};
/* 12-24（用户真机反馈）：原来顶上一个输入框 + 三张「点了就发」的卡片——自己写的话没有发送入口；点卡片要等服务器回话加整页重读约 1 秒，期间没有任何反应，也没有确认。
 * 现在分两步：先选（四张单选卡，第四张「自己写一句」），下面一直有「发给 TA」按钮；没选、或选了自己写却没写，点按钮就在按钮上方说明，不再没反应。
 * 发送中：整张弹层变灰锁住、收键盘，250ms 后浮「发送中…」胶囊（ADR 0024，按钮上不写字）；成功才关弹层；失败留着，已写的话不丢，可以再点。
 * 后端只有 known | level | pass：「自己写一句」按 pass 发，写的话放 note（≤30）；写了话时按钮上方预览 TA 实际会看到的整句（和 rejText 同一个拼法）。 */
const SN_OWN='own';
const snOpt=(k,a,s)=>`<button role="radio" aria-checked="false" data-sx="softNoPick" data-v="${k}"><b>${a}</b><small>${s}</small></button>`;
softNoHTML=function(g,uid){const u=U(uid),n=esc(u.name.split(' ')[0]);
  return `<div class="softno"><div class="sn-h">婉拒 ${n} 的申请</div>
    <p class="sn-p">选一句话告诉 ${n}，TA 只会看到这句话</p>
    <div class="sn-list" role="radiogroup" aria-label="婉拒的理由">${SOFTNO.map(([k,a,b])=>snOpt(k,a,`TA 会看到：「${b}」`)).join('')}${snOpt(SN_OWN,'自己写一句','用你自己的话告诉 TA')}</div>
    <label class="sn-lb" for="snNote">再说一句（可选）</label>
    <div class="sn-f"><input class="sn-note" id="snNote" maxlength="30" enterkeyhint="done" autocomplete="off" placeholder="比如：下周六还有一局"><span class="sn-n num">0/30</span></div>
    <p class="sn-pv" aria-live="polite"></p>
    <button class="iv-go sn-go" data-sx="softNoGo" data-g="${g}" data-u="${uid}" aria-disabled="true">发给 ${n}</button></div>`};
const snFirst=u=>u?u.name.split(' ')[0]:'发起人';
// 当前状态：k = 选中的理由（没选但写了话 = 自己写），nt = 写的话
function snState(box){const f=box.querySelector('#snNote'),nt=(f&&f.value||'').trim().slice(0,30),k=box.dataset.k||(nt?SN_OWN:'');return{f,nt,k}}
function snSync(box,hint){const {f,nt,k}=snState(box),own=k===SN_OWN,ok=!!k&&(!own||!!nt),pv=box.querySelector('.sn-pv'),b=box.querySelector('.sn-go'),lb=box.querySelector('.sn-lb'),c=box.querySelector('.sn-n');
  if(lb)lb.textContent=own?'写给 TA 的话':'再说一句（可选）';if(f)f.placeholder=own?'比如：这局人齐了，下周六还有一局一起来':'比如：下周六还有一局';
  if(c)c.textContent=`${f?f.value.length:0}/30`;if(b)b.setAttribute('aria-disabled',String(!ok));
  if(!pv)return;pv.classList.toggle('bad',!!hint);
  if(hint){pv.textContent=hint;return}
  if(!ok||!nt){pv.textContent='';return}   // 只选了预设：卡片上已经写着 TA 会看到的话，不重复
  const x=SOFTNO.find(x=>x[0]===(own?'pass':k))||SOFTNO[SOFTNO.length-1];
  pv.textContent=`TA 会看到：「${x[2]}」${nt?` · ${snFirst(ME&&U(ME.id))}：「${nt}」`:''}`}
function snPick(el){const box=el.closest('.softno');if(!box||box.classList.contains('busy'))return;box.dataset.k=el.dataset.v;
  box.querySelectorAll('[data-sx="softNoPick"]').forEach(b=>b.setAttribute('aria-checked',String(b===el)));snSync(box);
  if(el.dataset.v===SN_OWN){const f=box.querySelector('#snNote');if(f)f.focus({preventScroll:true});return}   // 手势内同步聚焦，iOS 才弹键盘；露出由下面的 NbqKb 规则管
  const b=box.querySelector('.sn-go');if(b&&typeof NbqKb!=='undefined'){b.dataset.reveal=Date.now();NbqKb.fresh(b)}}   // 矮屏：选完把「发给 TA」挪进可见区
function snBusy(box,on){box.classList.toggle('busy',on);box.setAttribute('aria-busy',String(on));box.querySelectorAll('button,input').forEach(x=>{if(x.tagName==='INPUT')x.readOnly=on;else x.disabled=on})}
async function snSend(el,d){const box=el.closest('.softno');if(!box||box.classList.contains('busy'))return;
  const {f,nt,k}=snState(box);
  if(!k){snSync(box,'先选一个理由，或者自己写一句');return}
  if(k===SN_OWN&&!nt){snSync(box,'写一句给 TA 的话再发');if(f)f.focus({preventScroll:true});return}
  const v=k===SN_OWN?'pass':k,who=snFirst(U(d.u)),done=`已婉拒，${who} 会收到你的话`,pend=()=>PARTS.find(p=>p.game_id===d.g&&p.user_id===d.u&&p.status==='pending');
  if(NBQ_NET){snBusy(box,true);const r=await nbqDecline(d.g,d.u,v,nt);
    if(r){toast(done);SOFT_CLOSE();INV_RENDER();return}
    if(!pend()){SOFT_CLOSE();INV_RENDER();return}   // 已经不用处理了（对方撤回 / 已满员 / 已处理）：原因 nbqWrite 已提示
    if(box.isConnected){snBusy(box,false);snSync(box)}return}   // 失败：弹层留着，写的话不丢，可以再点
  const p=pend();ugExpire();if(p){p.reason=v;p.note=nt;api.decide(d.g,d.u,false);toast(done)}else api.decide(d.g,d.u,false);SOFT_CLOSE();INV_RENDER()}
document.addEventListener('input',e=>{const t=e.target;if(t&&t.id==='snNote'){const box=t.closest('.softno');if(box)snSync(box)}});
if(typeof NbqKb!=='undefined')NbqKb.reveal({match:'#snNote',group:'.softno',tail:'.sn-go'});   // 打字时输入框和「发给 TA」一起留在键盘上方
rejText=function(n){const p=PARTS.find(p=>p.game_id===n.game_id&&p.user_id===n.user_id),k=p&&(SOFTNO_OLD[p.reason]||p.reason),x=SOFTNO.find(x=>x[0]===k);
  const g=GAMES.find(g=>g.id===n.game_id),host=g?U(g.host_id):null;
  return (x?x[2]:'这次没排上，下次一起打 🎾')+(p&&p.note?` · ${host?host.name.split(' ')[0]:'发起人'}：「${p.note}」`:'')};
// 申请人在球局详情里看到的：发起人选的那句话
const _rqPass=passHTML0;passHTML0=function(c){let h=_rqPass(c);const p=c.mineP;
  if(p&&!c.isHost&&p.status==='rejected'&&p.reason==='full_auto')h=h.replace('这局没排上 · 看看附近其他球局吧','这局已经满员了 · 看看附近其他球局');
  if(p&&!c.isHost&&p.status==='rejected'&&SOFTNO.some(x=>x[0]===(SOFTNO_OLD[p.reason]||p.reason)))h=h.replace('这局没排上 · 看看附近其他球局吧',esc(rejText({game_id:c.id,user_id:ME.id})));
  return h};

