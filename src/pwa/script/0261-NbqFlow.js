/* ===================== NbqFlow：分步全屏流程（#689 第 1 个 PR，开关 NBQ_FLOW_LOGIN_ON，默认关） =====================
 * 为什么：登录 / 资料各写各的浮层，键盘位置连改三轮（#682 #688）。全屏页 + 从上往下流式排版：输入框和主按钮紧跟标题，
 *   不用 vh / 固定高度，不靠 visualViewport 算位置，主按钮不做固定浮层（弹层键盘 §九 第 1、8、10 条）。需真机。
 * 用法：NbqFlow.open({steps:[{id,title,sub,render(),cta,validate(),submit(done),show()}],onDone}) ；go(id) 换步（横滑，减少动效时无动画）；
 *   busy(on) 处理中（锁输入 + 防重复）；err(msg) 页内红字 + 清空重输；close() 收键盘并关闭。
 * 版面契约（ADR 0021）：bar / head（品牌点或上下文）/ body（标题、副标题、字段、错误、主按钮、note）/ foot（页脚辅助说明，贴页面底部，键盘会盖住）。
 *   note = 紧跟主按钮的说明（同意 / 法律类必须放这里）；foot 只放「被盖住也无妨」的话。事件：document 上的 'nbqflow'（detail:{flow,kind:open|step|close,step}）。
 * 登录接线：沿用原来的 id / data-a（#cc #ph #otp #otpSt #resend sendCode），原有的发码 / 验证 / 登录后逻辑一行不改；关开关 = 旧弹层。 */
const NBQ_FLOW_LOGIN_ON=nbqFF('NBQ_FLOW_LOGIN_ON',(()=>{if(typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging')return true;try{return localStorage.getItem('nbq_ff_flow')==='1'}catch(_){return false}})());
const NbqFlow=(()=>{let el=null,F=null,cur=-1,lock=false;const FOCUS_MS={first:60,step:80},   // 换步后 80ms 就聚焦（键盘和横滑一起上来；原来等 260ms，键盘慢于页面，露出一大片空白）。只在真机验过的范围内调，聚焦始终 preventScroll
    emit=(kind,step)=>{try{document.dispatchEvent(new CustomEvent('nbqflow',{detail:{flow:F&&F.name||'',kind:kind,step:step||''}}))}catch(_){}};   // 埋点 / 漏斗只听事件，不包业务函数（共享组件契约 §1）
  const idx=id=>F.steps.findIndex(s=>s.id===id),body=()=>el&&el.querySelector('.nf-body');
  function draw(i,dir){const s=F.steps[i],first=cur<0;cur=i;
    el.innerHTML=`<div class="nf-bar">${i>0?'<button class="nf-b" data-nf="back" aria-label="返回">‹</button>':'<span></span>'}<span class="nf-dots">${F.steps.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</span><button class="nf-b" data-nf="close" aria-label="关闭">✕</button></div>
      <div class="nf-page${first||!dir?'':' nf-in'+dir}"><div class="nf-body">${s.head?`<div class="nf-head">${s.head()}</div>`:''}<h1 class="nf-t">${s.title}</h1>${s.sub?`<p class="nf-s">${s.sub}</p>`:''}<div class="nf-f">${s.render()}</div><div class="nf-e" id="nfErr" role="status" aria-live="polite"></div>${s.cta?`<button class="btn btn-p nf-cta" data-nf="cta">${s.cta}</button>`:''}${s.note?`<div class="fine">${s.note}</div>`:''}</div>${s.foot?`<div class="nf-foot">${s.foot}</div>`:''}</div>`;
    if(s.show)s.show();setTimeout(()=>{const x=el&&el.querySelector('input[data-nf-focus],input');if(x)x.focus({preventScroll:true})},first?FOCUS_MS.first:FOCUS_MS.step)}   // 聚焦不滚动（§九 第 8 条）
  function click(e){const b=e.target.closest('[data-nf]');if(!b)return;const a=b.dataset.nf;if(a==='close')NbqFlow.close();else if(a==='back'&&!lock)NbqFlow.go(F.steps[cur-1].id,'b');else if(a==='cta'&&!lock){const s=F.steps[cur],m=s.validate&&s.validate();if(m){NbqFlow.err(m,1);return}if(s.submit)s.submit(()=>{})}}
  return{
    isOpen:()=>!!el,
    open(o){if(el)NbqFlow.close(true);F=o;cur=-1;lock=false;el=document.createElement('div');el.id='nbqflow';el.className='nbqflow';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.addEventListener('click',click);document.body.appendChild(el);document.documentElement.classList.add('nf-on');draw(0,'');emit('open',F.steps[0].id)},
    go(id,dir){if(!el)return;const i=idx(id);if(i<0)return;lock=false;draw(i,dir||(i>=cur?'f':'b'));emit('step',id)},
    step:()=>F&&cur>=0?F.steps[cur].id:null,
    busy(on,txt){lock=!!on;if(!el)return;const c=el.querySelector('.nf-cta'),b=body();if(c)c.disabled=!!on;el.querySelectorAll('input').forEach(i=>{i.readOnly=!!on});if(b)b.classList.toggle('busy',!!on);if(on){sbaBlur();NbqFlow.err('')}if(c){if(on){c.dataset.t=c.innerHTML;c.innerHTML=txt||'处理中…'}else if(c.dataset.t!=null){c.innerHTML=c.dataset.t;delete c.dataset.t}}},
    err(m,keep){const e=el&&el.querySelector('#nfErr');if(!e)return;e.textContent=m||'';if(m){const x=el.querySelector('input');if(x){if(!keep)x.value='';x.classList.remove('shake');void x.offsetWidth;x.classList.add('shake');if(!keep)x.focus({preventScroll:true})}}},
    close(silent){if(!el)return;sbaBlur();const o=F&&F.onDone;emit('close',cur>=0?F.steps[cur].id:'');el.remove();el=null;F=null;cur=-1;lock=false;document.documentElement.classList.remove('nf-on');if(!silent&&o)o()}}})();

/* 品牌点：通用网球图标（线稿，颜色走变量），各步 head 槽位共用，让页面开头有分量、重心不贴顶 */
function nfBall(){return '<span class="nf-ball" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M4.2 5.6c4.4 3.2 4.4 9.6 0 12.8M19.8 5.6c-4.4 3.2-4.4 9.6 0 12.8"/></svg></span>'}
/* 手机号边输边分组 0412 345 678：只在光标在末尾、且不是 +61 / 61 开头的国际写法时改写（中间改字 / 粘贴国际号不动，iOS 光标不跳） */
function nfPhoneFmt(p){const v=p.value,d=v.replace(/\D/g,'');if(/^\s*\+/.test(v)||/^61/.test(d)||p.selectionStart!==v.length)return;
  const f=d.slice(0,10).replace(/^(\d{4})(\d{1,3})?(\d{1,3})?.*$/,(_,x,y,z)=>[x,y,z].filter(Boolean).join(' '));if(f!==v)p.value=f}
/* 验证码 6 格：格子只负责显示，真实输入框（#otp）透明叠在上面，所以自动填充 / 粘贴 / 键盘行为和原来完全一样；
 * 其他代码把 o.value 清空（验错重输）时也要同步，所以给这个输入框的 value 加一层「写入后重画」 */
function nfOtpCells(o){const cs=o.parentNode.querySelectorAll('.nf-cells i');if(!cs.length)return;
  const paint=()=>{const v=o.value;cs.forEach((c,i)=>{c.textContent=v[i]||'';c.className=i===Math.min(v.length,5)?'cur':''})},d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
  Object.defineProperty(o,'value',{get(){return d.get.call(o)},set(x){d.set.call(o,x);paint()},configurable:true});o.addEventListener('input',paint);paint()}

/* 登录两步（开关开时 openAuth / openOtp 走这里）：手机号 → 验证码 */
function nbqFlowLogin(why){
  NbqFlow.open({name:'login',onDone:()=>{clearInterval(AUTH.t)},steps:[
    {id:'phone',title:'用手机号继续',sub:why||'',cta:'获取验证码',head:nfBall,
      render:()=>`<div class="phone"><select class="inp" id="cc" aria-label="区号">${COUNTRIES.map(k=>`<option${k.dial===AUTH.cc?' selected':''}>${k.dial}</option>`).join('')}</select><input class="inp" id="ph" inputmode="tel" autocomplete="tel" placeholder="0412 345 678" value="${esc(AUTH.phone||'')}"></div>`,
      note:(typeof SBA!=='undefined'&&SBA.on()?'目前仅支持澳洲手机号（04 开头）<br>':'演示：任意手机号和 6 位验证码<br>')+'继续即表示同意'+legalLinks(),   // 同意文字必须紧跟主按钮（note），不放 foot：页脚会被键盘盖住（ADR 0021）
      foot:'手机号只用于登录和球局通知，不会公开。',
      show:()=>{const p=$('#ph');if(p)p.addEventListener('input',()=>nfPhoneFmt(p))},
      validate:()=>{const e=phoneE164($('#cc').value,$('#ph').value);if(!e){const k=phoneCountry($('#cc').value);return '请输入'+k.zh+'手机号，如 '+k.hint}return ''},
      submit:()=>{AUTH.phone=$('#ph').value;AUTH.cc=$('#cc').value;AUTH.e164=phoneE164(AUTH.cc,AUTH.phone);sbaSendThen(()=>NbqFlow.go('otp','f'))}},
    {id:'otp',title:'输入验证码',head:nfBall,foot:'没收到？确认号码没错，或等倒计时结束后重发。',
      render:()=>`<p class="nf-s" style="margin:0 0 12px">已发送至 ${esc(AUTH.cc)} ${esc(AUTH.phone)}</p><div class="nf-otp"><input class="inp otp num" id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6 位验证码"><div class="nf-cells" aria-hidden="true">${'<i></i>'.repeat(6)}</div></div><div class="otp-st" id="otpSt" role="status" aria-live="polite"></div><div class="fine" id="resend">60 秒后可重新发送</div>`,
      show:()=>{let n=60;clearInterval(AUTH.t);AUTH.t=setInterval(()=>{n--;const r=$('#resend');if(!r){clearInterval(AUTH.t);return}r.innerHTML=n>0?n+' 秒后可重新发送':'<b style="color:var(--g)" data-a="sendCode">重新发送</b>';if(n<=0)clearInterval(AUTH.t)},1000);
        setTimeout(()=>{const o=$('#otp');if(!o)return;nfOtpCells(o);o.oninput=()=>{o.value=o.value.replace(/\D/g,'');const st=$('#otpSt');if(st&&st.className==='otp-st err'){st.className='otp-st';st.textContent=''}if(o.value.length===6)sbaOtpDone(o.value)}},0)}}]})}
