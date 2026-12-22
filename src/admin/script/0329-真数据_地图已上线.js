/* =====================================================================
 * 真数据 · 待审核页最下面的「地图已上线的地点」（所有者 12-22：删一条数据不该走 PR、迁移、等批准，要后台一点就好）。
 *   已上线的点：「下线」= 地图上不再显示（可再恢复）；「合并到它」= 并进附近已上线的点，感受和封面搬过去、旧链接跳过去，
 *     来源编号留在被合并的点上，收集器重跑不会再导入（20270111_map_admin_merge）。已下线的点：「重新上线」。
 *   规则全在 admin_map_review 里；接口同待审核（/admin/api/map/review），权限 map.review。
 * ===================================================================== */
const MPM={layer:'court',status:'verified',q:'',items:null,err:null,loading:false,gen:0,busy:new Set()};
const MPM_LAYER={court:'公共球场',wall:'网球墙'},MPM_STATUS={verified:'已上线',hidden:'已下线'};
async function mpmLoad(){if(MPM.loading)return;MPM.loading=true;const g=++MPM.gen,r=await admApi('GET','/map/review?layer='+MPM.layer+'&status='+MPM.status);if(g!==MPM.gen)return;MPM.loading=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.items)){MPM.items=r.body.items;MPM.err=null}else MPM.err=r.status===403?'你的角色不能管理地图':realErr(r);
  if(RL.me&&S.page==='review')render()}
const mpmHit=(x,q)=>!q||[x.name,x.suburb,'#'+x.no].some(s=>String(s||'').toLowerCase().includes(q));
async function mpmAct(x,action,extra,ok){if(MPM.busy.has(x.id))return;MPM.busy.add(x.id);render();
  const r=await admApi('POST','/map/review',Object.assign({id:x.id,action},extra||{}));MPM.busy.delete(x.id);if(r.status===401)return toLogin('登录已过期，请重新登录');
  admToast(r.ok?ok:r.error==='state_changed'?'这个点刚被别人处理过，已刷新':realErr(r));MPM.loading=false;MPM.items=null;render();await mpmLoad()}
function mpmRow(x,i,can){const b=MPM.busy.has(x.id)?' disabled':'',a=`data-i="${i}"${b}${can?'':' disabled title="需要'+esc(admNeed('map.review'))+'"'}`;
  const near=(x.near||[]).filter(z=>z.status==='verified'),map=`https://www.google.com/maps/search/?api=1&query=${+x.lat},${+x.lng}`;
  const who=x.by?esc(x.by.nickname||'已注销')+' 提交':x.src?'系统导入':'提交人已注销',feels=(x.posts||[]).length;
  const acts=MPM.status==='hidden'?`<button class="btn sm p" data-mpm="verify" ${a}>重新上线</button>`
    :`<button class="btn sm" data-mpm="hide" ${a}>下线</button>${near.length?`<select data-mpm-into="${i}"${b} aria-label="合并到哪个点">${near.map(z=>`<option value="${esc(z.id)}">${esc(z.name||'#'+z.no)}（${+z.m} 米）</option>`).join('')}</select><button class="btn sm" data-mpm="merge" ${a}>合并到它</button>`:''}`;
  return `<tr><td><b>${esc(x.name||'（没起名字）')}</b> <small style="color:var(--mut)">#${+x.no} · ${esc(MPR_KIND[x.kind]||x.kind)}</small>${mprAttrs(x.attrs)?`<br><small>${esc(mprAttrs(x.attrs))}</small>`:''}
    <br><small style="color:var(--mut)">${esc(x.suburb||'')} · <a href="${esc(map)}" target="_blank" rel="noopener">在谷歌地图看位置</a> · ${who} · 感受 ${feels} 条</small>
    ${near.length?`<br><small style="color:var(--warn)">附近已上线：${near.map(z=>`${esc(z.name||'#'+z.no)}（${+z.m} 米）`).join('、')}</small>`:''}</td>
    <td><div class="rowacts">${acts}</div></td></tr>`}
function mpmCard(){if(MPM.items===null&&!MPM.err&&!MPM.loading)mpmLoad();
  const tab=(k,v,cur,t)=>`<button class="btn sm${cur===v?' p':''}" data-mpm="${k}" data-v="${v}">${t}</button>`;
  const head=`<div class="ch"><b>地图已上线的地点</b><small>重复的直接合并，有问题的下线，不用改数据库</small></div>
    <div class="rowacts">${Object.entries(MPM_LAYER).map(([v,t])=>tab('layer',v,MPM.layer,t)).join('')}<span style="width:12px"></span>${Object.entries(MPM_STATUS).map(([v,t])=>tab('status',v,MPM.status,t)).join('')}
    <input id="mpmQ" class="search" placeholder="名字、区或编号" value="${esc(MPM.q)}" maxlength="40"><button class="btn sm" data-mpm="find">筛选</button><button class="btn sm" data-mpm="reload">刷新</button></div>`;
  if(MPM.items===null)return `<div class="card">${head}<p class="cap">${MPM.err?esc(MPM.err)+' <button class="btn sm" data-mpm="reload">重试</button>':'读取中…'}</p></div>`;
  const can=realCan('map.review'),q=MPM.q.toLowerCase(),rows=MPM.items.map((x,i)=>mpmHit(x,q)?mpmRow(x,i,can):'').join('');
  return `<div class="card">${head}${MPM.err?`<p class="cap" style="color:var(--crit)">${esc(MPM.err)}（下面是上次读到的）</p>`:''}
  ${rows?`<table><tbody>${rows}</tbody></table>`:`<div class="empty">${MPM.items.length?'没有符合的地点':'这里还没有地点'}</div>`}
  <p class="cap">「下线」后地图上看不到，在「已下线」里可以重新上线；「合并」把感受搬到选中的点，旧链接自动跳过去，自动收集也不会再把它导入。</p></div>`}
if(NBQ_MODE==='real'){const _rv=REAL_PAGES.review;REAL_PAGES.review=()=>_rv()+mpmCard();
  REAL_RESET.push(()=>{Object.assign(MPM,{items:null,err:null,loading:false,q:''});MPM.gen++;MPM.busy.clear()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-mpm]');if(!b||b.disabled)return;const k=b.dataset.mpm;
    if(k==='layer'||k==='status'){if(MPM[k]===b.dataset.v)return;MPM[k]=b.dataset.v;MPM.items=null;MPM.err=null;MPM.loading=false;render();return mpmLoad()}
    if(k==='reload'){MPM.items=null;MPM.err=null;MPM.loading=false;render();return mpmLoad()}
    if(k==='find'){const s=document.getElementById('mpmQ');MPM.q=((s&&s.value)||'').trim();return render()}
    const x=MPM.items&&MPM.items[+b.dataset.i];if(!x)return;const nm=x.name||'#'+x.no;
    if(k==='hide'){if(confirm(`把「${nm}」下线？地图上不再显示，以后可以在「已下线」里恢复。`))mpmAct(x,'hide',null,'已下线');return}
    if(k==='verify')return mpmAct(x,'verify',null,'已重新上线');
    if(k==='merge'){const s=document.querySelector(`[data-mpm-into="${+b.dataset.i}"]`),t=s&&s.selectedOptions[0];if(t&&confirm(`把「${nm}」合并到「${t.textContent}」？感受搬过去，旧链接跳过去。`))mpmAct(x,'merge',{into:s.value},'已合并')}});
  document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='mpmQ'){MPM.q=e.target.value.trim();render()}})}
