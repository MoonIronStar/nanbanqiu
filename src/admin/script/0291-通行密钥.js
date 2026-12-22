/* 通行密钥（#46）：Touch ID / Face ID 作第二步验证，验证码 / 恢复码照旧可用。服务端规则见 server/admin/passkey.mjs；这里只把浏览器给的东西原样交上去。 */
const PK={list:null,err:null,loading:false,busy:false};
const pkOn=()=>!!(window.PublicKeyCredential&&navigator.credentials);
const pkB64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const pkBuf=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const pkWhy=e=>e&&e.name==='NotAllowedError'?'已取消，或超时了':e&&e.name==='InvalidStateError'?'这台设备已经注册过了':'这个浏览器没能完成验证';
async function pkLogin(){
  if(RL.busy)return;const email=$('#lgEmail').value.trim(),password=$('#lgPw').value;
  if(!email||!password)return lgErr('先填邮箱和密码');
  lgErr('');lgBusy(true);const fail=m=>{lgBusy(false);lgErr(m)};
  const s=await admApi('POST','/login/passkey',{email,password});
  if(!s.ok){$('#lgPw').value='';return fail(realErr(s))}
  if(!s.body.ids.length)return fail('这个账号还没注册通行密钥：先用验证码或恢复码登录，再到「我的账号」注册');
  let c;try{c=await navigator.credentials.get({publicKey:{challenge:pkBuf(s.body.challenge),rpId:s.body.rpId,allowCredentials:s.body.ids.map(id=>({type:'public-key',id:pkBuf(id)})),userVerification:'required',timeout:60000}})}catch(e){return fail(pkWhy(e))}
  const r=await admApi('POST','/login',{email,password,passkey:{id:c.id,clientData:pkB64(c.response.clientDataJSON),authData:pkB64(c.response.authenticatorData),signature:pkB64(c.response.signature)}});
  $('#lgPw').value='';if(!r.ok)return fail(realErr(r));
  const m=await admApi('GET','/me');lgBusy(false);
  if(!meOk(m))return lgErr(m.ok?'服务返回的内容不对，请稍后再试':realErr(m));
  $('#lgEmail').value='';enterApp(m.body)}
async function pkLoad(){if(PK.loading)return;PK.loading=true;const r=await admApi('GET','/passkeys');PK.loading=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.passkeys)){PK.list=r.body.passkeys;PK.err=null}else PK.err=realErr(r);
  if(RL.me&&S.page==='account')render()}
async function pkAdd(){if(PK.busy)return;PK.busy=true;render();const done=m=>{PK.busy=false;if(m)admToast(m);render()};
  const h=await admApi('POST','/passkeys/challenge',{});if(!h.ok)return done(realErr(h));
  const o=h.body;let c;try{c=await navigator.credentials.create({publicKey:{challenge:pkBuf(o.challenge),rp:{id:o.rpId,name:'南伴球后台'},user:{id:pkBuf(o.userId),name:o.name,displayName:o.name},pubKeyCredParams:[{type:'public-key',alg:-7}],
    excludeCredentials:(PK.list||[]).map(k=>({type:'public-key',id:pkBuf(k.cred_id)})),authenticatorSelection:{userVerification:'required'},attestation:'none',timeout:60000}})}catch(e){return done(pkWhy(e))}
  const ua=navigator.userAgent,name=/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Mac/.test(ua)?'Mac':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows 电脑':'这台设备';
  const r=await admApi('POST','/passkeys/add',{name,passkey:{id:c.id,clientData:pkB64(c.response.clientDataJSON),authData:pkB64(c.response.getAuthenticatorData()),publicKey:pkB64(c.response.getPublicKey())}});
  PK.list=null;done(r.ok?'已注册：下次登录可以直接用它':realErr(r));pkLoad()}
async function pkDelete(id){if(PK.busy||!confirm('删掉这个通行密钥？之后不能再用它登录。'))return;PK.busy=true;render();
  const r=await admApi('POST','/passkeys/delete',{id});PK.busy=false;PK.list=null;admToast(r.ok?'已删除':realErr(r));render();pkLoad()}
function pkCard(){if(!pkOn())return '';if(!PK.list&&!PK.err&&!PK.loading)pkLoad();const b=PK.busy?' disabled':'';
  return `<div class="card"><div class="ch"><b>通行密钥</b><small>Touch ID / Face ID 登录</small></div>
  ${PK.err?`<p class="cap" style="color:var(--crit)">${esc(PK.err)} <button class="btn sm" data-pk="reload">重试</button></p>`:!PK.list?'<p class="cap">读取中…</p>':PK.list.length?`<table><tbody>${PK.list.map(k=>`<tr><td><b>${esc(k.name)}</b><br><small style="color:var(--mut)">添加于 ${esc(admStamp(k.created_at))}${k.last_used_at?' · 上次用 '+esc(admStamp(k.last_used_at)):' · 还没用过'}</small></td><td class="r"><button class="btn sm" data-pk="del" data-id="${esc(k.id)}"${b}>删除</button></td></tr>`).join('')}</tbody></table>`:'<p class="cap">还没有。注册后登录不用再输验证码。</p>'}
  <div class="rowacts" style="margin-top:8px"><button class="btn sm p" data-pk="add"${b}>给这台设备注册</button></div></div>`}
if(NBQ_MODE==='real'){
  REAL_PAGES.account=()=>realAccountPage()+`<div class="grid g12">${pkCard()}</div>`;
  REAL_RESET.push(()=>Object.assign(PK,{list:null,err:null,loading:false,busy:false}));
  if(!pkOn())$('#lgKey').hidden=true;
  $('#lgKey').addEventListener('click',pkLogin);
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-pk]');if(!b||b.disabled)return;const k=b.dataset.pk;
    if(k==='add')pkAdd();else if(k==='del')pkDelete(b.dataset.id);else{PK.err=null;pkLoad()}})}
