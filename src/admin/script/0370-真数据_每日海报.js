/* =====================================================================
 * 真数据 · 每日海报（ADR 0018 PR 6）：最近 30 天的每日快照、海报缩略图 / 下载、每局「当时 → 现在」的空位。
 *   权限 digest.view（owner / operator）；接口 GET /admin/api/digests、/digests/file（图在私有桶，登录后才给）。
 *   还没做（后续小 PR）：复制小红书文案、一键重出图、管理收件人。
 * ===================================================================== */
const RDG={d:null,err:null,loading:false,blobs:{}};   // blobs：url → 已取回的图（blob 地址），重画页面不重复取
const RDG_ST={snapshot:['待出图','g'],rendered:['已出图','w'],mailed:['已发邮件','w'],failed:['出图失败','r']};
async function rdgLoad(){if(RDG.loading)return;RDG.loading=true;const r=await admApi('GET','/digests');RDG.loading=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.digests)){RDG.d=r.body.digests;RDG.err=null}else RDG.err=realErr(r);if(RL.me&&S.page==='digests')render()}
const rdgUrl=(x,n)=>`/admin/api/digests/file?city=${encodeURIComponent(x.city)}&date=${x.for_date}&kind=${x.kind==='week'?'week':'day'}&name=${encodeURIComponent(n)}`;
// 图在私有桶里，接口要带 X-NBQ-Admin：不能直接 <img src>，用 fetch 取回再转成 blob 地址
async function rdgBlob(u){if(RDG.blobs[u])return RDG.blobs[u];try{const r=await fetch(u,{credentials:'same-origin',headers:{'X-NBQ-Admin':'1'}});if(r.status===401){toLogin('登录已过期，请重新登录');return null}
  if(!r.ok)return null;return RDG.blobs[u]=URL.createObjectURL(await r.blob())}catch(_){return null}}
function rdgHydrate(){document.querySelectorAll('#page img[data-rdg-src]').forEach(async im=>{const b=await rdgBlob(im.dataset.rdgSrc);if(b&&im.isConnected)im.src=b;else if(!b&&im.isConnected)im.alt='图片读取失败'})}
const rdgTitle=x=>{if(x.kind!=='week')return esc(x.for_date);const e=new Date(Date.parse(x.for_date)+6*864e5).toISOString().slice(0,10);return `每周 ${esc(x.for_date)} ~ ${esc(e.slice(5))}`};   // 周版：周一～周日
function rdgCard(x){const st=RDG_ST[x.status]||[x.status,'g'],gs=x.games||[],gone=gs.filter(g=>g.spots_now<=0).length;
  return `<div class="card"><div class="ch"><b>${rdgTitle(x)}（${esc(x.city)}）</b><span class="pill ${st[1]}">${esc(st[0])}</span><small>${x.status==='snapshot'?'快照已冻结':`${gs.length} 局 · 当时共 ${+x.spots_total||0} 个空位`}</small></div>
  ${x.error?`<p class="cap">失败原因：${esc(x.error)}</p>`:''}
  ${x.files.length?`<div class="rowacts">${x.files.map(n=>`<a href="#" data-rdg="dl" data-u="${esc(rdgUrl(x,n))}" data-n="${esc(n)}"><img data-rdg-src="${esc(rdgUrl(x,n))}" alt="${esc(n)}" style="height:160px;min-width:120px;border-radius:8px;margin-right:8px"><br><small>下载 ${esc(n)}</small></a>`).join('')}</div>`:(x.status==='mailed'||x.status==='rendered'?'<p class="cap">这一天（周）没有缺人的球局，没有出图。</p>':'')}
  ${gone?`<p class="cap">⚠️ 发帖前核对：${gone} 局现在已满 / 已取消，海报是拍快照时的样子，可能需要重出图。</p>`:''}
  ${gs.length?`<table class="tbl"><tr><th>时间</th><th>球场</th><th>当时空位</th><th>现在空位</th></tr>${gs.map(g=>`<tr${g.spots_now<=0?' style="opacity:.5"':''}><td>${esc(g.time)}</td><td>${esc(g.venue)}</td><td>${+g.spots_then}</td><td>${+g.spots_now}${g.spots_now<=0?'（已满 / 取消）':''}</td></tr>`).join('')}</table>`:''}</div>`}
function realDigestsPage(){if(!realCan('digest.view'))return `<div class="card nodata"><h2>每日海报</h2><p>你的角色不能看每日海报（超级管理员和运营可以）。</p></div>`;
  if(!RDG.d&&!RDG.err&&!RDG.loading)rdgLoad();
  if(!RDG.d)return `<div class="card nodata"><h2>每日海报</h2><p>${RDG.err?esc(RDG.err)+' <button class="btn sm" data-rdg="reload">重试</button>':'读取中…'}</p></div>`;
  setTimeout(rdgHydrate,0);
  return `<p class="cap">每晚冻结「明天还缺人的公开球局」，另有每周一份「本周（周一到周日）还没开打的球局」，自动出图并发到邮箱；这里留最近 30 天，可以下载原图。图是拍快照时的样子，右边「现在空位」帮你发帖前核对。</p>`
    +(RDG.d.length?RDG.d.map(rdgCard).join(''):'<div class="card nodata"><p>最近 30 天还没有快照（开关 DIGEST_ENABLED 打开后，每天 9:00 会有）。</p></div>')}
if(NBQ_MODE==='real'){REAL_PAGES.digests=()=>realDigestsPage();REAL_RESET.push(()=>Object.assign(RDG,{d:null,err:null,loading:false}));
  document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-rdg]');if(!t)return;if(t.dataset.rdg==='reload'){RDG.err=null;render();rdgLoad()}
    if(t.dataset.rdg==='dl'){e.preventDefault();rdgBlob(t.dataset.u).then(b=>{if(!b)return admToast('图片读取失败，请重试');const a=document.createElement('a');a.href=b;a.download=t.dataset.n;document.body.appendChild(a);a.click();a.remove()})}})}
