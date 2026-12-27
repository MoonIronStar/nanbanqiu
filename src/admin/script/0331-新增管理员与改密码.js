/* 网页新增管理员 + 改密码（#195）。临时密码和恢复码只在新增那一次显示，离开页面 / 退出就清掉，不存任何地方。 */
const AD={made:null,busy:false};
function raAddBox(){const m=AD.made,b=AD.busy?' disabled':'';
  if(m)return `<div class="cap" style="border-top:1px solid var(--line);padding-top:10px"><b>已新增 ${esc(m.email)}</b>。下面这些只显示这一次，请当面或用安全的方式交给本人：
    <p>临时密码：<span class="mono">${esc(m.password)}</span></p><p>恢复码（首次登录用一个代替验证码）：<span class="mono">${m.recovery_codes.map(esc).join('　')}</span></p>
    <p>验证器链接（可选）：<span class="mono" style="word-break:break-all">${esc(m.totp_uri)}</span></p>
    <button class="btn sm p" data-ad="done">已转交，收起</button></div>`;
  return `<div style="border-top:1px solid var(--line);padding-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center"><b style="width:100%">新增管理员</b>
    <input class="search" id="adEmail" type="email" maxlength="254" placeholder="邮箱" autocapitalize="off" spellcheck="false" autocomplete="off">
    <input class="search" id="adName" maxlength="40" placeholder="名字" autocomplete="off">
    <select id="adRole"><option value="operator">${ROLE_NAME.operator}</option><option value="viewer">${ROLE_NAME.viewer}</option><option value="owner">${ROLE_NAME.owner}</option></select>
    <input class="search" id="adWhy" maxlength="200" placeholder="理由（必填）" autocomplete="off">
    <button class="btn sm p" data-ad="add"${b}>新增</button></div>`}
async function adAdd(){if(AD.busy)return;const email=$('#adEmail').value.trim(),name=$('#adName').value.trim(),role=$('#adRole').value,reason=$('#adWhy').value.trim();
  if(!email||!name||reason.length<4)return admToast('邮箱、名字和理由（至少 4 个字）都要填');
  AD.busy=true;const r=await admApi('POST','/admins/add',{email,name,role,reason});AD.busy=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(!r.ok)return admToast(r.error==='invalid'?'邮箱格式不对，或这个邮箱已经是管理员':realErr(r));
  AD.made=r.body;RA.d=null;RA.log=null;raLoad();raLog(false);render()}
function pwCard(){return `<div class="card"><div class="ch"><b>改密码</b><small>至少 12 位；改完其它设备会退出登录</small></div>
  ${RL.me.must_change?'<p class="cap" style="color:var(--crit)">你在用临时密码登录，改掉之后才能做别的。</p>':''}
  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><input class="search" id="pwOld" type="password" maxlength="256" placeholder="现在的密码" autocomplete="current-password">
  <input class="search" id="pwNew" type="password" maxlength="256" placeholder="新密码" autocomplete="new-password"><input class="search" id="pwNew2" type="password" maxlength="256" placeholder="再输一次新密码" autocomplete="new-password">
  <button class="btn sm p" data-ad="pw"${AD.busy?' disabled':''}>保存</button></div></div>`}
async function adPw(){if(AD.busy)return;const old=$('#pwOld').value,nw=$('#pwNew').value;
  if(nw.length<12)return admToast('新密码至少 12 位');if(nw!==$('#pwNew2').value)return admToast('两次输的新密码不一样');if(nw===old)return admToast('新密码不能和现在的一样');
  AD.busy=true;const r=await admApi('POST','/password',{old,new:nw});AD.busy=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(!r.ok)return admToast(r.error==='invalid'?'现在的密码不对':realErr(r));
  const m=await admApi('GET','/me');if(meOk(m))RL.me=m.body;admToast('密码已改');render()}
if(NBQ_MODE==='real'){
  const acct=REAL_PAGES.account;
  REAL_PAGES.account=()=>RL.me.must_change?`<div class="grid g12">${pwCard()}</div>`:acct()+`<div class="grid g12">${pwCard()}</div>`;
  REAL_RESET.push(()=>Object.assign(AD,{made:null,busy:false}));
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-ad]');if(!b||b.disabled)return;const k=b.dataset.ad;
    if(k==='add')adAdd();else if(k==='pw')adPw();else{AD.made=null;render()}})}
