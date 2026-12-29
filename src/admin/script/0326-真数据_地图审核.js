/* =====================================================================
 * 真数据 · 待审核页的「地图新地点」（ADR 0033，网球墙是第一层）。放在「场边照片」上面。
 *   一行 = 用户标的一个待审核点：名字、类型、位置（点开谷歌地图看街景）、附近已有的点、提交人、带的感受和照片（照片可选）。
 *   通过 → 地图上出现，感受放出；合并 → 并到附近已验证的点；驳回 → 选原因，只提交人看得到；规则全在 admin_map_review 里。
 *   图在私有桶里：同场边照片审核，fetch 取回缩略图转 blob 地址。权限 map.review。
 * ===================================================================== */
const MPR={items:null,err:null,loading:false,loadedAt:0,busy:new Set(),blobs:{},open:{}};
const MPR_REASON=[['dup','重复了：附近已有这个点'],['place','位置不对'],['unplayable','没法打球'],['private','私人场地，外人进不去'],['photo','照片不合适'],['other','其他']];
const MPR_KIND={wall:'正式练习墙',spot:'适合对墙打',court:'公共球场'};
// 两层一起审（网球墙、公共网球场）；公共球场多一行提交人填的客观信息（取值表同前台 MP_LAYERS.court.attrs）
const MPR_LAYERS=['wall','court'],MPR_ATTR={fee:{free:'免费',paid:'收费'},book:{walkin:'不用约',book:'要预约'},light:{yes:'有灯',no:'没灯'},surface:{hard:'硬地',syn:'人造草',clay:'红土'}};
// 自动收集导入的点（20270106_map_import）：来源、档、理由，OSM 编号可点开核对；通过前可改费用 / 预约 / 灯光（导入的多半只有片数）
// 12-23 公共球场二期：Vicmap 来源、B 档、交叉验证把握、人工核对日期（方案 handoff/public-courts-collector/方案_二期.md §11）
const MPR_SRC={osm:'OpenStreetMap',vicmap:'Vicmap（州政府）'},MPR_WHY={osm_public:'标了免费 / 公开',in_park:'在公园里',council_free:'区政府官网写明免费',council_public:'区政府写明公共或社区使用（没写免费，费用留空）','check:high':'交叉验证：高（区政府 + OSM + Vicmap）','check:mid':'交叉验证：中（区政府 + 一个位置来源）'};
// 理由里的网址 = 核验来源（区政府页面，只收 *.vic.gov.au），显示成可点的链接
const mprWhy=w=>/^https:\/\/[a-z0-9.-]+\.vic\.gov\.au\//.test(w)?`<a href="${esc(w)}" target="_blank" rel="noopener">区政府页面</a>`:/^manual:\d{4}-\d{2}-\d{2}$/.test(w)?esc('人工逐字核对 '+w.slice(7)):esc(MPR_WHY[w]||w);
const mprSrc=s=>s?`<br><small style="color:var(--mut)">自动收集 · ${esc(MPR_SRC[s.source]||s.source)} · ${esc(s.tier)} 档（${(s.reasons||[]).map(mprWhy).join('、')}）· ${(s.refs||[]).slice(0,4).map(r=>{const m=/^osm:(node|way|relation)\/(\d+)$/.exec(r);return m?`<a href="https://www.openstreetmap.org/${m[1]}/${m[2]}" target="_blank" rel="noopener">${esc(m[1]+' '+m[2])}</a>`:esc(r)}).join(' ')}</small>`:'';
const mprEdit=(x,i,b)=>x.layer!=='court'?'':['fee','book','light'].map(k=>`<select data-mpr-attr="${i}" data-k="${k}"${b} aria-label="${k}"><option value="">${({fee:'费用',book:'预约',light:'灯光'})[k]}？</option>${Object.entries(MPR_ATTR[k]).map(([v,t])=>`<option value="${v}"${(x.attrs||{})[k]===v?' selected':''}>${t}</option>`).join('')}</select>`).join('');
const mprAttrsOut=(x,i)=>{const a=Object.assign({},x.attrs||{});document.querySelectorAll(`[data-mpr-attr="${i}"]`).forEach(s=>{if(s.value)a[s.dataset.k]=s.value;else delete a[s.dataset.k]});return a};
const mprAttrs=a=>Object.entries(a||{}).map(([k,v])=>k==='courts'?(+v)+' 片':(MPR_ATTR[k]&&MPR_ATTR[k][v])||'').filter(Boolean).join(' · ');
async function mprLoad(){if(MPR.loading)return;MPR.loading=true;const rs=await Promise.all(MPR_LAYERS.map(l=>admApi('GET','/map/review?layer='+l+'&status=pending'))),r=rs.find(x=>!x.ok)||{ok:true,body:{items:rs.flatMap(x=>x.body&&x.body.items||[])}};MPR.loading=false;MPR.loadedAt=Date.now();
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.items)){MPR.items=r.body.items;MPR.err=null}else MPR.err=r.status===403?'你的角色不能审核地图':realErr(r);
  if(RL.me&&S.page==='review')render()}
async function mprBlob(u){if(MPR.blobs[u])return MPR.blobs[u];try{const r=await fetch(u,{credentials:'same-origin',headers:{'X-NBQ-Admin':'1'}});if(r.status===401){toLogin('登录已过期，请重新登录');return null}
  if(!r.ok)return null;return MPR.blobs[u]=URL.createObjectURL(await r.blob())}catch(_){return null}}
function mprHydrate(){document.querySelectorAll('#page img[data-mpr-src]').forEach(async im=>{const b=await mprBlob(im.dataset.mprSrc);if(!im.isConnected)return;if(b)im.src=b;else im.alt='图片读取失败'})}
async function mprReview(x,action,extra){if(MPR.busy.has(x.id))return;MPR.busy.add(x.id);render();
  const r=await admApi('POST','/map/review',Object.assign({id:x.id,action},extra||{}));MPR.busy.delete(x.id);if(r.status===401)return toLogin('登录已过期，请重新登录');
  admToast(r.ok?({verify:'已通过，地图上能看到了',merge:'已合并到附近的点',reject:'已驳回，提交人会收到通知',hide:'已下线'})[action]:r.error==='state_changed'?'这个点刚被别人处理过，已刷新':realErr(r));await mprLoad()}
function mprRow(x,i,can){const b=MPR.busy.has(x.id)?' disabled':'',a=`data-i="${i}"${b}${can?'':' disabled title="需要'+esc(admNeed('map.review'))+'"'}`;
  const ph=(x.posts||[]).filter(p=>p.photo_count>0).map(p=>`<img data-mpr-src="/admin/api/map/photo?post=${esc(p.id)}&idx=0" alt="读取中…" style="height:96px;min-width:72px;border-radius:8px;background:#eee">`).join(' ');
  const feel=(x.posts||[]).map(p=>esc(p.body)).join('<br>')||'（没写感受）';
  const near=(x.near||[]).filter(z=>z.status==='verified');
  const by=x.by?`${esc(x.by.nickname||'已注销')} · 标过 ${+x.by.places} 个，被驳回 ${+x.by.rejected} 个`:'提交人已注销';
  const map=`https://www.google.com/maps/search/?api=1&query=${+x.lat},${+x.lng}`,sat=`https://www.google.com/maps/@?api=1&map_action=map&center=${+x.lat},${+x.lng}&zoom=19&basemap=satellite`;   // 卫星图只打开看（交叉验证第 ⑤ 项，审核时人工看球场线），不存数据
  return `<tr><td>${ph||'<small style="color:var(--mut)">没附照片</small>'}</td>
    <td><b>${esc(x.name||'（没起名字）')}</b> · ${esc(MPR_KIND[x.kind]||x.kind)}${mprAttrs(x.attrs)?`<br><small>${esc(mprAttrs(x.attrs))}</small>`:''}<br><small style="color:var(--mut)">${esc(x.suburb||'')} · <a href="${esc(map)}" target="_blank" rel="noopener">在谷歌地图看位置</a> · <a href="${esc(sat)}" target="_blank" rel="noopener">看卫星图</a></small>
      ${mprSrc(x.src)}<br>${feel}<br><small style="color:var(--mut)">${x.src&&!x.by?'系统导入，没有提交人':by}</small>
      ${near.length?`<br><small style="color:var(--warn)">附近已有：${near.map(z=>`${esc(z.name||'#'+z.no)}（${+z.m} 米）`).join('、')}</small>`:''}</td>
    <td><div class="rowacts">${mprEdit(x,i,b)}<button class="btn sm p" data-mpr="verify" ${a}>通过</button>
      ${near.length?`<select data-mpr-into="${i}"${b}>${near.map(z=>`<option value="${esc(z.id)}">${esc(z.name||'#'+z.no)}（${+z.m} 米）</option>`).join('')}</select><button class="btn sm" data-mpr="merge" ${a}>合并到它</button>`:''}
      <select data-mpr-reason="${i}"${b}>${MPR_REASON.map(([k,t])=>`<option value="${k}">${esc(t)}</option>`).join('')}</select><button class="btn sm" data-mpr="reject" ${a}>驳回</button></div></td></tr>`}
function mprCard(){if(MPR.items===null&&!MPR.err&&!MPR.loading)mprLoad();else if(!MPR.loading&&Date.now()-MPR.loadedAt>30000)mprLoad();
  const head=`<div class="ch"><b>地图新地点待审核</b><small>${MPR.items?`待处理 ${MPR.items.length} 个`:''}</small><button class="btn sm" data-mpr="reload" style="margin-left:auto">刷新</button></div>`;
  if(MPR.items===null)return `<div class="card">${head}<p class="cap">${MPR.err?esc(MPR.err)+' <button class="btn sm" data-mpr="reload">重试</button>':'读取中…'}</p></div>`;
  const can=realCan('map.review');setTimeout(mprHydrate,0);
  return `<div class="card">${head}${MPR.err?`<p class="cap" style="color:var(--crit)">${esc(MPR.err)}（下面是上次读到的）</p>`:''}
  ${MPR.items.length?`<table><thead><tr><th>照片</th><th>地点和感受</th><th></th></tr></thead><tbody>${MPR.items.map((x,i)=>mprRow(x,i,can)).join('')}</tbody></table>`:'<div class="empty">没有待审核的地点 ✓</div>'}
  <p class="cap">「通过」后地图上出现，提交人写的感受放出到场边；「合并」把感受搬到附近已有的点；「驳回」只有提交人看得到原因。</p></div>`}
if(NBQ_MODE==='real'){const _rv=REAL_PAGES.review;REAL_PAGES.review=()=>mprCard()+_rv();
  REAL_RESET.push(()=>{Object.assign(MPR,{items:null,err:null,loading:false,loadedAt:0});MPR.busy.clear()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-mpr]');if(!b||b.disabled)return;const k=b.dataset.mpr;
    if(k==='reload'){MPR.items=null;MPR.err=null;render();return mprLoad()}
    const i=+b.dataset.i,x=MPR.items&&MPR.items[i];if(!x)return;
    if(k==='verify')return mprReview(x,'verify',x.layer==='court'?{attrs:mprAttrsOut(x,i)}:undefined);
    if(k==='merge'){const s=document.querySelector(`[data-mpr-into="${i}"]`);if(s&&confirm('把这个点并到选中的已有地点？感受会搬过去。'))mprReview(x,'merge',{into:s.value});return}
    if(k==='reject'){const s=document.querySelector(`[data-mpr-reason="${i}"]`);if(s&&confirm('驳回这个点？提交人会收到通知。'))mprReview(x,'reject',{reason:s.value})}})}
