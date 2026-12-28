/* 真数据 · 系统状态（#2043）：接 GET /admin/api/monitor（只读），接在「账号与权限」页（0330：管理员名单、操作日志）后面。 */
const RMON={d:null,err:null,loading:false};
async function rmonLoad(){if(RMON.loading)return;RMON.loading=true;const r=await admApi('GET','/monitor');RMON.loading=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.checks)){RMON.d=r.body;RMON.err=null}else RMON.err=realErr(r);if(RL.me&&S.page==='admin')render()}
function rmonCards(){if(!realCan('audit.view'))return '';
  if(!RMON.d&&!RMON.err&&!RMON.loading)rmonLoad();
  if(!RMON.d)return `<div class="card nodata rmon"><h2>系统状态</h2><p>${RMON.err?esc(RMON.err)+' <button class="btn sm" data-rmon="reload">重试</button>':'读取中…'}</p></div>`;
  const C=RMON.d.checks,bad=C.filter(r=>r.level!=='ok').length,pill=l=>`<span class="pill ${l==='ok'?'g':l==='warn'?'w':'c'}">${l==='ok'?'正常':l==='warn'?'警告':'严重'}</span>`;
  const name=r=>esc(r.label+(r.city_name?' · '+r.city_name:'')),val=r=>monFmt(r.code,r.value==null?null:Math.round(r.value*1000)/1000);
  return `<div class="card rmon" style="margin-top:14px"><div class="ch"><b>系统状态</b><small>打开页面时现查 · 处理办法见《出事处理手册》</small><div class="r"><button class="btn sm" data-rmon="reload">刷新</button></div></div>
    <p class="cap">${RMON.err?esc(RMON.err)+' · 下面是上次读到的':bad?`<b style="color:var(--crit)">${bad} 项需要处理</b>`:'全部正常'}</p>
    <table class="tbl"><tr><th>状态</th><th>项目</th><th class="r">现在</th><th class="r">警告 / 严重</th></tr>${C.map(r=>`<tr><td>${pill(r.level)}</td><td>${name(r)}</td><td class="r">${esc(val(r))}</td><td class="r">${esc(monFmt(r.code,r.warn)+' / '+monFmt(r.code,r.crit))}</td></tr>`).join('')}</table></div>
    <div class="card rmon"><div class="ch"><b>最近的报警</b><small>最多 20 条</small></div>${RMON.d.alerts.length?`<table class="tbl"><tr><th>状态</th><th>项目</th><th>开始</th><th>恢复</th></tr>${RMON.d.alerts.map(a=>`<tr><td>${pill(a.resolved_at?'ok':a.level)}</td><td>${name(a)}</td><td>${esc(upDate(a.opened_at))}</td><td>${a.resolved_at?esc(upDate(a.resolved_at)):'—'}</td></tr>`).join('')}</table>`:'<p class="cap">还没有报警记录。</p>'}</div>`}
if(NBQ_MODE==='real'){const _ra=REAL_PAGES.admin;REAL_PAGES.admin=()=>_ra()+rmonCards();REAL_RESET.push(()=>Object.assign(RMON,{d:null,err:null,loading:false}));
  document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-rmon="reload"]')){RMON.err=null;rmonLoad();render()}})}
