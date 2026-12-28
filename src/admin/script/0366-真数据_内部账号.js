/* =====================================================================
 * 真数据 · 内部账号（#717 P2 步 2-2，方案 #732）：标记哪些账号是所有者 / 共同所有者 / 测试号，后续统计、推送、球局可见性会排除它们。
 *   只有 owner（internal.mark）能看、能改；列表只有昵称 / 编号 / 标记时间，不显示手机号；标记 / 取消要写理由，记进操作日志。接口见 /admin/api/internal*。
 * ===================================================================== */
const RIN={d:null,err:null,loading:false,busy:false,q:'',found:null,finding:false};
async function rinLoad(){if(RIN.loading)return;RIN.loading=true;const r=await admApi('GET','/internal');RIN.loading=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.internal)){RIN.d=r.body.internal;RIN.err=null}else RIN.err=realErr(r);if(RL.me&&S.page==='internal')render()}
function realInternalPage(){if(!realCan('internal.mark'))return `<div class="card nodata"><h2>内部账号</h2><p>内部账号只有超级管理员能看和改。</p></div>`;
  if(!RIN.d&&!RIN.err&&!RIN.loading)rinLoad();
  if(!RIN.d)return `<div class="card nodata"><h2>内部账号</h2><p>${RIN.err?esc(RIN.err)+' <button class="btn sm" data-rin="reload">重试</button>':'读取中…'}</p></div>`;
  const b=RIN.busy?' disabled':'',row=(u,mark)=>`<tr><td>#${u.member_no}</td><td>${esc(u.nickname||'')}</td><td>${mark}</td><td><button class="btn sm ${u.on?'':'p'}" data-rin="set" data-no="${u.member_no}" data-nick="${esc(u.nickname||'')}" data-v="${u.on?0:1}"${b}>${u.on?'取消标记':'标记为内部'}</button></td></tr>`;
  return `<div class="card"><div class="ch"><b>已标记的内部账号</b><span class="pill g">${RIN.d.length} 个</span></div>
    <p class="cap">统计里排除这些账号（登录后的数据，以及它们登录前用过的设备）；站内记录原样保留，对普通用户没有任何变化。清单只在库里，不要抄进仓库或 Issue。</p>
    ${RIN.d.length?`<table class="tbl"><tr><th>编号</th><th>昵称</th><th>标记时间</th><th></th></tr>${RIN.d.map(x=>row({member_no:x.member_no,nickname:x.nickname,on:true},esc(upDate(x.marked_at)))).join('')}</table>`:'<p class="cap">还没有标记任何账号。</p>'}</div>
    <div class="card"><div class="ch"><b>找人并标记</b></div><div class="rowacts"><input id="rinQ" class="search" placeholder="昵称、编号（#12）或手机号后 4 位" value="${esc(RIN.q)}" maxlength="40"><button class="btn sm p" data-rin="find"${RIN.finding?' disabled':''}>找人</button></div>
    ${RIN.found?(RIN.found.length?`<table class="tbl"><tr><th>编号</th><th>昵称</th><th>城市</th><th></th></tr>${RIN.found.map(u=>row({member_no:u.member_no,nickname:u.nickname,on:u.internal},esc(u.city||''))).join('')}</table>`:'<p class="cap">没找到。</p>'):''}</div>`}
async function rinFind(){const i=document.getElementById('rinQ'),q=((i&&i.value)||'').trim();RIN.q=q;if(!q)return;RIN.finding=true;render();
  const r=await admApi('GET','/internal/find?q='+encodeURIComponent(q));RIN.finding=false;
  if(r.status===401){toLogin('登录已过期，请重新登录');return}
  if(!r.ok){admToast(realErr(r));render();return}
  RIN.found=r.body.users||[];render()}
if(NBQ_MODE==='real'){REAL_REREAD.internal=()=>rinLoad();REAL_PAGES.internal=()=>realInternalPage();REAL_RESET.push(()=>Object.assign(RIN,{d:null,err:null,loading:false,busy:false,q:'',found:null,finding:false}));
  document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='rinQ')rinFind()});
  document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-rin]');if(!t||t.disabled)return;const k=t.dataset.rin;
    if(k==='reload'){RIN.err=null;render();return rinLoad()}
    if(k==='find')return rinFind();
    if(k==='set'){const on=t.dataset.v==='1',no=t.dataset.no,nick=t.dataset.nick;
      return admAskReason(`${on?'把':'取消'}「${nick} #${no}」${on?'标记为内部账号':'的内部标记'}`,async reason=>{if(RIN.busy)return;RIN.busy=true;render();
        const r=await admApi('POST','/internal/set',{no:+no,on,reason});RIN.busy=false;
        if(r.status===401){toLogin('登录已过期，请重新登录');return}
        if(!r.ok){admToast(realErr(r));render();return}
        admToast(on?'已标记为内部账号':'已取消内部标记');RIN.d=null;RIN.found=null;rinLoad()})}})}
