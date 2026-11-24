/* =====================================================================
 * 真数据 · 待审核页的「场边照片」（#393 P6c）。放在「场边举报」上面。
 *   一行 = 一张被打码送审的照片（自动识别可疑 / 有人举报「不当照片」）。保留 → 照常显示；拿掉 → 别人看不到，并立刻删掉这张照片在对象存储里的文件。
 *   图在私有桶里，接口要带 X-NBQ-Admin：不能直接 <img src>，用 fetch 取回缩略图再转成 blob 地址（同每日海报）。权限 report.handle。
 * ===================================================================== */
const SPH={items:null,err:null,loading:false,loadedAt:0,busy:new Set(),blobs:{}};
const sphKey=x=>x.post+':'+x.idx,sphUrl=x=>`/admin/api/sideline/photos/file?post=${encodeURIComponent(x.post)}&idx=${+x.idx}`;
async function sphLoad(){if(SPH.loading)return;SPH.loading=true;const r=await admApi('GET','/sideline/photos');SPH.loading=false;SPH.loadedAt=Date.now();
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.items)){SPH.items=r.body.items;SPH.err=null}else SPH.err=r.status===403?'你的角色不能审核场边照片':realErr(r);
  if(RL.me&&S.page==='review')render()}
async function sphBlob(u){if(SPH.blobs[u])return SPH.blobs[u];try{const r=await fetch(u,{credentials:'same-origin',headers:{'X-NBQ-Admin':'1'}});if(r.status===401){toLogin('登录已过期，请重新登录');return null}
  if(!r.ok)return null;return SPH.blobs[u]=URL.createObjectURL(await r.blob())}catch(_){return null}}
function sphHydrate(){document.querySelectorAll('#page img[data-sph-src]').forEach(async im=>{const b=await sphBlob(im.dataset.sphSrc);if(!im.isConnected)return;if(b)im.src=b;else im.alt='图片读取失败'})}
async function sphReview(x,action){const k=sphKey(x);if(SPH.busy.has(k))return;SPH.busy.add(k);render();
  const r=await admApi('POST','/sideline/photos/review',{post:x.post,idx:+x.idx,action});SPH.busy.delete(k);if(r.status===401)return toLogin('登录已过期，请重新登录');
  admToast(r.ok?(action==='keep'?'已保留':r.body&&r.body.files_deleted===false?'已拿掉，但文件没删成功，请联系开发处理':'已拿掉，文件已删除'):r.error==='state_changed'?'这张刚被别人处理过，已刷新':r.error==='admin_forbidden'?'不能处理：这条不在你负责的城市':realErr(r));await sphLoad()}
function sphCard(){if(SPH.items===null&&!SPH.err&&!SPH.loading)sphLoad();else if(!SPH.loading&&Date.now()-SPH.loadedAt>30000)sphLoad();
  const head=`<div class="ch"><b>场边照片待审核</b><small>${SPH.items?`待处理 ${SPH.items.length} 张`:''}</small><button class="btn sm" data-sph="reload" style="margin-left:auto">刷新</button></div>`;
  if(SPH.items===null)return `<div class="card">${head}<p class="cap">${SPH.err?esc(SPH.err)+' <button class="btn sm" data-sph="reload">重试</button>':'读取中…'}</p></div>`;
  const can=realCan('report.handle'),row=(x,i)=>{const b=SPH.busy.has(sphKey(x))?' disabled':'',a=`data-i="${i}"${b}${can?'':' disabled title="需要'+esc(admNeed('report.handle'))+'"'}`;
    return `<tr><td><img data-sph-src="${esc(sphUrl(x))}" alt="读取中…" style="height:96px;min-width:72px;border-radius:8px;background:#eee"></td>
    <td>${esc(x.body||'（只有照片）')}<br><small style="color:var(--mut)"><button class="lnk" data-rsk="user" data-v="${x.author_no}">${esc(x.author)}</button> 发的 · 第 ${+x.idx+1} 张</small></td>
    <td>${x.why==='report'?'有人举报「不当照片」':x.why==='admin'?'后台送审':'自动识别可疑'}</td>
    <td><div class="rowacts"><button class="btn sm p" data-sph="keep" ${a}>保留</button><button class="btn sm" data-sph="remove" ${a}>拿掉</button></div></td></tr>`};
  setTimeout(sphHydrate,0);
  return `<div class="card">${head}${SPH.err?`<p class="cap" style="color:var(--crit)">${esc(SPH.err)}（下面是上次读到的）</p>`:''}
  ${SPH.items.length?`<table><thead><tr><th>照片</th><th>发布</th><th>为什么送审</th><th></th></tr></thead><tbody>${SPH.items.map(row).join('')}</tbody></table>`:'<div class="empty">没有待审核的照片 ✓</div>'}
  <p class="cap">打码的照片等你看一眼：「保留」恢复正常显示；「拿掉」别人看不到，并立刻删掉这张照片的文件（作者自己也看不到了，不可恢复）。</p></div>`}
if(NBQ_MODE==='real'){const _rv=REAL_PAGES.review;REAL_PAGES.review=()=>sphCard()+_rv();
  REAL_RESET.push(()=>{Object.assign(SPH,{items:null,err:null,loading:false,loadedAt:0});SPH.busy.clear()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-sph]');if(!b||b.disabled)return;const k=b.dataset.sph;
    if(k==='reload'){SPH.items=null;SPH.err=null;render();return sphLoad()}
    const x=SPH.items&&SPH.items[+b.dataset.i];if(!x)return;
    if(k==='keep')return sphReview(x,'keep');
    if(k==='remove'&&confirm('拿掉后别人看不到，并立刻删除这张照片的文件，不可恢复。确定拿掉？'))sphReview(x,'remove')})}
