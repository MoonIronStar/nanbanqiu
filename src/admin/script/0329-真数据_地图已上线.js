/* =====================================================================
 * 真数据 · 待审核页最下面的「地图已上线的地点」（所有者 12-22：删一条数据不该走 PR、迁移、等批准，要后台一点就好）。
 *   已上线的点：「下线」= 地图上不再显示（可再恢复）；「合并到它」= 并进附近已上线的点，感受和封面搬过去、旧链接跳过去，
 *     来源编号留在被合并的点上，收集器重跑不会再导入（20270111_map_admin_merge）。已下线的点：「重新上线」。
 *   12-23（20270130）：「已合并」页签里「撤销合并」= 恢复成独立的已上线点，感受搬回、来源编号不动；已上线 / 已下线的点「改信息」= 改名字、类型、
 *     费用 / 预约 / 灯光 / 片数 / 地面，保存即生效。
 *   规则全在 admin_map_review 里；接口同待审核（/admin/api/map/review），权限 map.review。
 * ===================================================================== */
const MPM={layer:'court',status:'verified',q:'',typed:null,draft:{},items:null,err:null,loading:false,gen:0,busy:new Set(),edit:null};
const MPM_LAYER={court:'公共球场',wall:'网球墙'},MPM_STATUS={verified:'已上线',hidden:'已下线',merged:'已合并'};
const MPM_KINDS={wall:['wall','spot'],court:['court']};   // 同 map_layers.kinds
// 改信息的表单：名字、类型（多于一种才给选）；公共球场多费用 / 预约 / 灯光 / 地面（取值表 MPR_ATTR，同前台）和片数（1–20）
function mpmForm(x,i){const d=MPM.draft,at=Object.assign({},x.attrs||{},d),ks=MPM_KINDS[x.layer]||[x.kind];
  const sel=k=>`<label>${({fee:'费用',book:'预约',light:'灯光',surface:'地面'})[k]} <select data-mpm-f="${k}"><option value="">不知道</option>${Object.entries(MPR_ATTR[k]).map(([v,t])=>`<option value="${v}"${at[k]===v?' selected':''}>${t}</option>`).join('')}</select></label>`;
  return `<tr data-mpm-form="${i}"><td colspan="2"><div class="rowacts" style="flex-wrap:wrap;justify-content:flex-start">
    <label>名字 <input data-mpm-f="name" value="${esc(d.name!=null?d.name:x.name||'')}" maxlength="60" placeholder="空着 = 按区和类型显示" style="width:260px"></label>
    ${ks.length>1?`<label>类型 <select data-mpm-f="kind">${ks.map(k=>`<option value="${k}"${(d.kind||x.kind)===k?' selected':''}>${esc(MPR_KIND[k]||k)}</option>`).join('')}</select></label>`:''}
    ${x.layer==='court'?['fee','book','light','surface'].map(sel).join('')+`<label>几片 <input data-mpm-f="courts" type="number" min="1" max="20" value="${at.courts?esc(at.courts):''}" style="width:60px"></label>`:''}
    <button class="btn sm p" data-mpm="save" data-i="${i}">保存</button><button class="btn sm" data-mpm="cancel">取消</button></div></td></tr>`}
function mpmFormOut(x,i){const f=document.querySelector(`[data-mpm-form="${i}"]`),v=k=>{const e=f&&f.querySelector(`[data-mpm-f="${k}"]`);return e?e.value.trim():null};
  const out={name:v('name')||''};if(v('kind'))out.kind=v('kind');
  if(x.layer==='court'){const a=Object.assign({},x.attrs||{});for(const k of ['fee','book','light','surface','courts']){const y=v(k);if(y)a[k]=y;else delete a[k]}out.attrs=a}
  return out}
async function mpmLoad(){if(MPM.loading)return;MPM.loading=true;const g=++MPM.gen,r=await admApi('GET','/map/review?layer='+MPM.layer+'&status='+MPM.status);if(g!==MPM.gen)return;MPM.loading=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.items)){MPM.items=r.body.items;MPM.err=null}else MPM.err=r.status===403?'你的角色不能管理地图':realErr(r);
  if(RL.me&&S.page==='review')mpmDraw()}
// 整页重画会换掉输入框：打到一半的字记在 MPM.typed / MPM.draft 里（晚到的任何重画都照着写回），列表读回时再把光标放回去
function mpmDraw(){const a=document.activeElement,k=a&&(a.id==='mpmQ'?'#mpmQ':a.dataset&&a.dataset.mpmF?`[data-mpm-f="${a.dataset.mpmF}"]`:''),pos=k?a.selectionStart:null;render();
  const n=k&&document.querySelector(k);if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(_){}}}
const mpmHit=(x,q)=>!q||[x.name,x.suburb,'#'+x.no].some(s=>String(s||'').toLowerCase().includes(q));
async function mpmAct(x,action,extra,ok){if(MPM.busy.has(x.id))return;MPM.busy.add(x.id);render();
  const r=await admApi('POST','/map/review',Object.assign({id:x.id,action},extra||{}));MPM.busy.delete(x.id);if(r.status===401)return toLogin('登录已过期，请重新登录');
  admToast(r.ok?ok:r.error==='state_changed'?'这个点刚被别人处理过，已刷新':realErr(r));MPM.loading=false;MPM.items=null;render();await mpmLoad()}
function mpmRow(x,i,can){const b=MPM.busy.has(x.id)?' disabled':'',a=`data-i="${i}"${b}${can?'':' disabled title="需要'+esc(admNeed('map.review'))+'"'}`;
  const near=(x.near||[]).filter(z=>z.status==='verified'),map=`https://www.google.com/maps/search/?api=1&query=${+x.lat},${+x.lng}`;
  const who=x.by?esc(x.by.nickname||'已注销')+' 提交':x.src?'系统导入':'提交人已注销',feels=(x.posts||[]).length;
  const ed=`<button class="btn sm" data-mpm="edit" ${a}>改信息</button>`;
  if(MPM.status==='merged'){const t=x.into||{};return `<tr><td><b>${esc(x.name||'（没起名字）')}</b> <small style="color:var(--mut)">#${+x.no} · ${esc(MPR_KIND[x.kind]||x.kind)}</small>
    <br><small style="color:var(--mut)">已合并到「${esc(t.name||'#'+(+t.no||''))}」#${+t.no||''} · ${esc(x.suburb||'')} · <a href="${esc(map)}" target="_blank" rel="noopener">在谷歌地图看位置</a> · ${who} · 撤销后搬回感受 ${+x.moved||0} 条</small></td>
    <td><div class="rowacts"><button class="btn sm" data-mpm="unmerge" ${a}>撤销合并</button></div></td></tr>`}
  const acts=MPM.status==='hidden'?`<button class="btn sm p" data-mpm="verify" ${a}>重新上线</button>${ed}`
    :`${ed}<button class="btn sm" data-mpm="hide" ${a}>下线</button>${near.length?`<select data-mpm-into="${i}"${b} aria-label="合并到哪个点">${near.map(z=>`<option value="${esc(z.id)}">${esc(z.name||'#'+z.no)}（${+z.m} 米）</option>`).join('')}</select><button class="btn sm" data-mpm="merge" ${a}>合并到它</button>`:''}`;
  return `<tr><td><b>${esc(x.name||'（没起名字）')}</b> <small style="color:var(--mut)">#${+x.no} · ${esc(MPR_KIND[x.kind]||x.kind)}</small>${mprAttrs(x.attrs)?`<br><small>${esc(mprAttrs(x.attrs))}</small>`:''}
    <br><small style="color:var(--mut)">${esc(x.suburb||'')} · <a href="${esc(map)}" target="_blank" rel="noopener">在谷歌地图看位置</a> · ${who} · 感受 ${feels} 条</small>
    ${near.length?`<br><small style="color:var(--warn)">附近已上线：${near.map(z=>`${esc(z.name||'#'+z.no)}（${+z.m} 米）`).join('、')}</small>`:''}</td>
    <td><div class="rowacts">${acts}</div></td></tr>${MPM.edit===x.id?mpmForm(x,i):''}`}
function mpmCard(){if(MPM.items===null&&!MPM.err&&!MPM.loading)mpmLoad();
  const tab=(k,v,cur,t)=>`<button class="btn sm${cur===v?' p':''}" data-mpm="${k}" data-v="${v}">${t}</button>`;
  const head=`<div class="ch"><b>地图已上线的地点</b><small>重复的直接合并，有问题的下线，不用改数据库</small></div>
    <div class="rowacts">${Object.entries(MPM_LAYER).map(([v,t])=>tab('layer',v,MPM.layer,t)).join('')}<span style="width:12px"></span>${Object.entries(MPM_STATUS).map(([v,t])=>tab('status',v,MPM.status,t)).join('')}
    <input id="mpmQ" class="search" placeholder="名字、区或编号" value="${esc(MPM.typed!=null?MPM.typed:MPM.q)}" maxlength="40"><button class="btn sm" data-mpm="find">筛选</button><button class="btn sm" data-mpm="reload">刷新</button></div>`;
  if(MPM.items===null)return `<div class="card">${head}<p class="cap">${MPM.err?esc(MPM.err)+' <button class="btn sm" data-mpm="reload">重试</button>':'读取中…'}</p></div>`;
  const can=realCan('map.review'),q=MPM.q.toLowerCase(),rows=MPM.items.map((x,i)=>mpmHit(x,q)?mpmRow(x,i,can):'').join('');
  return `<div class="card">${head}${MPM.err?`<p class="cap" style="color:var(--crit)">${esc(MPM.err)}（下面是上次读到的）</p>`:''}
  ${rows?`<table><tbody>${rows}</tbody></table>`:`<div class="empty">${MPM.items.length?'没有符合的地点':'这里还没有地点'}</div>`}
  <p class="cap">「下线」后地图上看不到，在「已下线」里可以重新上线；「合并」把感受搬到选中的点，旧链接自动跳过去，自动收集也不会再把它导入；合错了在「已合并」里撤销。「改信息」保存后地图上马上变。</p></div>`}
if(NBQ_MODE==='real'){const _rv=REAL_PAGES.review;REAL_PAGES.review=()=>_rv()+mpmCard();
  REAL_RESET.push(()=>{Object.assign(MPM,{items:null,err:null,loading:false,q:'',typed:null,draft:{},edit:null});MPM.gen++;MPM.busy.clear()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-mpm]');if(!b||b.disabled)return;const k=b.dataset.mpm;
    if(k==='layer'||k==='status'){if(MPM[k]===b.dataset.v)return;MPM[k]=b.dataset.v;MPM.edit=null;MPM.draft={};MPM.items=null;MPM.err=null;MPM.loading=false;render();return mpmLoad()}
    if(k==='reload'){MPM.items=null;MPM.err=null;MPM.loading=false;render();return mpmLoad()}
    if(k==='cancel'){MPM.edit=null;MPM.draft={};return render()}
    if(k==='find'){const s=document.getElementById('mpmQ');MPM.q=((s&&s.value)||'').trim();MPM.typed=null;return render()}
    const x=MPM.items&&MPM.items[+b.dataset.i];if(!x)return;const nm=x.name||'#'+x.no;
    if(k==='hide'){if(confirm(`把「${nm}」下线？地图上不再显示，以后可以在「已下线」里恢复。`))mpmAct(x,'hide',null,'已下线');return}
    if(k==='verify')return mpmAct(x,'verify',null,'已重新上线');
    if(k==='edit'){MPM.edit=MPM.edit===x.id?null:x.id;MPM.draft={};return render()}
    if(k==='save'){const o=mpmFormOut(x,+b.dataset.i);if(o.name.length>60)return admToast('名字最多 60 个字');MPM.edit=null;MPM.draft={};return mpmAct(x,'edit',o,'已保存，地图上马上变')}
    if(k==='unmerge'){const t=x.into||{};if(confirm(`把「${nm}」从「${t.name||'#'+t.no}」里拆出来，恢复成单独上线的点？${x.moved?`合并时搬走的 ${+x.moved} 条感受会搬回来。`:''}`))mpmAct(x,'unmerge',null,'已撤销合并，它又单独上线了');return}
    if(k==='merge'){const s=document.querySelector(`[data-mpm-into="${+b.dataset.i}"]`),t=s&&s.selectedOptions[0];if(t&&confirm(`把「${nm}」合并到「${t.textContent}」？感受搬过去，旧链接跳过去。`))mpmAct(x,'merge',{into:s.value},'已合并')}});
  document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='mpmQ'){MPM.q=e.target.value.trim();MPM.typed=null;render()}});
  document.addEventListener('input',e=>{const t=e.target;if(!t)return;if(t.id==='mpmQ')MPM.typed=t.value;else if(t.dataset&&t.dataset.mpmF)MPM.draft[t.dataset.mpmF]=t.value})}
