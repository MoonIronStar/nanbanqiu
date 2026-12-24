/* ===================== 我的时刻：回看 + 收下的好意（游戏化 P4，方案 §10；跟 NBQ_MOMENTS_ON 一起开）=====================
 * 入口在自己的徽章墙上方。清单就是服务器给的时刻（含看过的）；「收下的好意」只有人数和印象计数，不署名、不带日期和场次。 */
function momHistClose(){const e=document.getElementById('momHist');e&&e.remove()}
function momHistRows(){return MOM.list.filter(m=>MOM_REG[m.kind]).sort((a,b)=>String(b.happened_at).localeCompare(String(a.happened_at))).map(m=>({m,v:MOM_REG[m.kind](m)}))}
function momKindHTML(k){const n=k&&+k.people;if(!n)return'';
  return `<div class="momh-k"><b>收下的好意</b><p>${n} 位球友给你留过好印象</p><div>${(k.kinds||[]).filter(x=>IMPK[x.k]).map(x=>`<span>${IMPK[x.k][1]} ${IMPK[x.k][2]} ${+x.n}</span>`).join('')}</div></div>`}
function momHistOpen(){momHistClose();const rows=momHistRows();
  document.body.insertAdjacentHTML('beforeend',`<div id="momHist" class="bfx momh on" data-momh="bg" role="dialog" aria-label="我的时刻"><div class="bfx-c">
    <div class="bfx-n">我的时刻</div><div class="momh-s"><div class="momh-kw"></div>
    ${rows.length?rows.map(x=>`<div class="momh-r"><i>${String(x.m.happened_at).slice(0,10)}</i><b>${esc(x.v.t)}</b><span>${esc(x.v.s)}</span></div>`).join(''):'<p class="momh-e">还没有时刻。打一场球，就有第一条。</p>'}</div>
    <div class="bfx-b"><button class="bfx-p" data-momh="close">关闭</button></div></div></div>`);
  const net=momNet();if(!net||!net.get)return;
  Promise.resolve(net.get('/api/me/kindness')).then(r=>{const w=document.querySelector('#momHist .momh-kw');if(w&&r&&r.ok&&r.data)w.innerHTML=momKindHTML(r.data.kindness)}).catch(()=>{})}
const _momHistWall=bdgWall;bdgWall=function(s,uid,title){const h=_momHistWall(s,uid,title);return NBQ_MOMENTS_ON&&ME&&uid===ME.id?`<button class="momh-open" data-momh="open">我的时刻 ›</button>${h}`:h};
const _momHistClear=momClear;momClear=function(){momHistClose();return _momHistClear()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-momh]');if(!b)return;const k=b.dataset.momh;if(k==='bg'&&e.target!==b)return;e.stopPropagation();
  if(k==='open')momHistOpen();else momHistClose()},true);
