/* ===================== NbqFlow：分步全屏流程（#689 第 1 个 PR，开关 NBQ_FLOW_LOGIN_ON，默认关） =====================
 * 为什么：登录 / 资料各写各的浮层，键盘位置连改三轮（#682 #688）。全屏页 + 从上往下流式排版：输入框和主按钮紧跟标题，
 *   不用 vh / 固定高度，不靠 visualViewport 算位置，主按钮不做固定浮层（弹层键盘 §九 第 1、8、10 条）。需真机。
 * 用法：NbqFlow.open({steps:[{id,title,sub,render(),cta,validate(),submit(done),show()}],onDone}) ；go(id) 换步（横滑，减少动效时无动画）；
 *   busy(on) 处理中（锁输入 + 防重复）；err(msg) 页内红字 + 清空重输；close() 收键盘并关闭。
 * 版面契约（ADR 0021）：bar / head（可选：上下文卡等；没有 head 时 body 自带顶部留白）/ body（标题、副标题、字段、错误、主按钮、note）/ foot（页脚辅助说明，贴页面底部，键盘会盖住）。
 *   note = 紧跟主按钮的说明（同意 / 法律类必须放这里）；foot 只放「被盖住也无妨」的话。事件：document 上的 'nbqflow'（detail:{flow,kind:open|step|close,step}）。
 * 登录接线：沿用原来的 id / data-a（#cc #ph #otp #otpSt #resend sendCode），原有的发码 / 验证 / 登录后逻辑一行不改；关开关 = 旧弹层。 */
const NBQ_FLOW_LOGIN_ON=nbqFF('NBQ_FLOW_LOGIN_ON',(()=>{if(typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging')return true;try{return localStorage.getItem('nbq_ff_flow')==='1'}catch(_){return false}})());
/* #778 步骤 3：新用户资料页 v3 整页（与登录整页是两个独立开关；关 = 旧弹层；本地试用 localStorage nbq_ff_profile=1；开关定义必须单行以分号结尾，release_safety 按行抽取） */
const NBQ_FLOW_PROFILE_ON=nbqFF('NBQ_FLOW_PROFILE_ON',(()=>{if(typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging')return true;try{return localStorage.getItem('nbq_ff_profile')==='1'}catch(_){return false}})());
/* 头部图标方块（ADR 0021 修订 11-27：head 允许放「说明这一步做什么」的功能性图标，不放品牌 logo / 装饰）：内联 SVG，不引图标库；只在 .nf-head 里用 */
const NF_IC={phone:'<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 6.5h2"/><path d="M12 17.5h.01"/>',
  msg:'<path d="M11 3h10v8h-3l-4 2v-2h-3z"/><path d="M15 16v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h2"/><path d="M10 18h.01"/>'},
  nfIc=k=>`<div class="nf-ic" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false">${NF_IC[k]||''}</svg></div>`;
const NbqFlow=(()=>{let el=null,F=null,cur=-1,lock=false;const FOCUS_MS={first:60,step:80},   // 换步后 80ms 就聚焦（键盘和横滑一起上来；原来等 260ms，键盘慢于页面，露出一大片空白）。只在真机验过的范围内调，聚焦始终 preventScroll
    emit=(kind,step)=>{try{document.dispatchEvent(new CustomEvent('nbqflow',{detail:{flow:F&&F.name||'',kind:kind,step:step||''}}))}catch(_){}};   // 埋点 / 漏斗只听事件，不包业务函数（共享组件契约 §1）
  const idx=id=>F.steps.findIndex(s=>s.id===id),body=()=>el&&el.querySelector('.nf-body');
  function draw(i,dir){const s=F.steps[i],first=cur<0;cur=i;
    el.innerHTML=`<div class="nf-bar">${i>0?'<button class="nf-b" data-nf="back" aria-label="返回">‹</button>':'<span></span>'}${F.steps.length>2?`<span class="nf-dots">${F.steps.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</span>`:''}<button class="nf-b" data-nf="close" aria-label="关闭">✕</button></div>
      <div class="nf-page${first||!dir?'':' nf-in'+dir}"><div class="nf-body${s.head?' nf-c':' nf-top'}">${s.head?`<div class="nf-head">${s.head()}</div>`:''}<h1 class="nf-t">${s.title}</h1>${s.sub?`<p class="nf-s">${s.sub}</p>`:''}<div class="nf-f">${s.render()}</div><div class="nf-e" id="nfErr" role="status" aria-live="polite"></div>${s.cta?`<button class="btn btn-p nf-cta" data-nf="cta">${s.cta}</button>`:''}${s.note?`<div class="fine">${s.note}</div>`:''}</div>${s.foot?`<div class="nf-foot">${s.foot}</div>`:''}</div>`;
    if(s.show)s.show();setTimeout(()=>{const x=el&&el.querySelector('input[data-nf-focus],input');if(x)x.focus({preventScroll:true})},first?FOCUS_MS.first:FOCUS_MS.step)}   // 聚焦不滚动（§九 第 8 条）
  function click(e){const b=e.target.closest('[data-nf]');if(!b)return;const a=b.dataset.nf;if(a==='close')closeSheet();else if(a==='back'&&!lock)NbqFlow.go(F.steps[cur-1].id,'b');else if(a==='cta'&&!lock){const s=F.steps[cur],m=s.validate&&s.validate();if(m){NbqFlow.err(m,1);return}if(s.submit)s.submit(()=>{})}}
  return{
    isOpen:()=>!!el,
    open(o){if(el)NbqFlow.close(true);F=o;cur=-1;lock=false;el=document.createElement('div');el.id='nbqflow';el.className='nbqflow';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.addEventListener('click',click);document.body.appendChild(el);document.documentElement.classList.add('nf-on');draw(0,'');emit('open',F.steps[0].id)},
    go(id,dir){if(!el)return;const i=idx(id);if(i<0)return;lock=false;draw(i,dir||(i>=cur?'f':'b'));emit('step',id)},
    step:()=>F&&cur>=0?F.steps[cur].id:null,
    busy(on,txt){lock=!!on;if(!el)return;const c=el.querySelector('.nf-cta'),b=body();if(c)c.disabled=!!on;el.querySelectorAll('input').forEach(i=>{i.readOnly=!!on});if(b)b.classList.toggle('busy',!!on);if(on){sbaBlur();NbqFlow.err('')}if(c){if(on){c.dataset.t=c.innerHTML;c.innerHTML=txt||'处理中…'}else if(c.dataset.t!=null){c.innerHTML=c.dataset.t;delete c.dataset.t}}},
    err(m,keep){const e=el&&el.querySelector('#nfErr');if(!e)return;e.textContent=m||'';if(m){const x=el.querySelector('input');if(x){if(!keep)x.value='';x.classList.remove('shake');void x.offsetWidth;x.classList.add('shake');if(!keep)x.focus({preventScroll:true})}}},
    close(silent){if(!el)return;sbaBlur();const o=F&&F.onDone;emit('close',cur>=0?F.steps[cur].id:'');el.remove();el=null;F=null;cur=-1;lock=false;document.documentElement.classList.remove('nf-on');if(!silent&&o)o()}}})();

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
    {id:'phone',head:()=>nfIc('phone'),title:'用手机号继续',sub:why||'',cta:'获取验证码',
      render:()=>`<div class="phone"><select class="inp" id="cc" aria-label="区号">${COUNTRIES.map(k=>`<option${k.dial===AUTH.cc?' selected':''}>${k.dial}</option>`).join('')}</select><input class="inp" id="ph" inputmode="tel" autocomplete="tel" placeholder="0412 345 678" value="${esc(AUTH.phone||'')}"></div>`,
      note:(typeof SBA!=='undefined'&&SBA.on()?'目前仅支持澳洲手机号（04 开头）<br>':'演示：任意手机号和 6 位验证码<br>')+'继续即表示同意'+legalLinks(),   // 同意文字必须紧跟主按钮（note），不放 foot：页脚会被键盘盖住（ADR 0021）
      foot:'手机号只用于登录和球局通知，不会公开。',
      show:()=>{const p=$('#ph');if(p)p.addEventListener('input',()=>nfPhoneFmt(p))},
      validate:()=>{const e=phoneE164($('#cc').value,$('#ph').value);if(!e){const k=phoneCountry($('#cc').value);return '请输入'+k.zh+'手机号，如 '+k.hint}return ''},
      submit:()=>{AUTH.phone=$('#ph').value;AUTH.cc=$('#cc').value;AUTH.e164=phoneE164(AUTH.cc,AUTH.phone);sbaSendThen(()=>NbqFlow.go('otp','f'))}},
    {id:'otp',head:()=>nfIc('msg'),title:'输入验证码',foot:'没收到？确认号码没错，或等倒计时结束后重发。',
      render:()=>`<p class="nf-s" style="margin:0 0 12px">已发送至 ${esc(AUTH.cc)} ${esc(AUTH.phone)}</p><div class="nf-otp"><input class="inp otp num" id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6 位验证码"><div class="nf-cells" aria-hidden="true">${'<i></i>'.repeat(6)}</div></div><div class="otp-st" id="otpSt" role="status" aria-live="polite"></div><div class="fine" id="resend">60 秒后可重新发送</div>`,
      show:()=>{let n=60;clearInterval(AUTH.t);AUTH.t=setInterval(()=>{n--;const r=$('#resend');if(!r){clearInterval(AUTH.t);return}r.innerHTML=n>0?n+' 秒后可重新发送':'<b style="color:var(--g)" data-a="sendCode">重新发送</b>';if(n<=0)clearInterval(AUTH.t)},1000);
        setTimeout(()=>{const o=$('#otp');if(!o)return;nfOtpCells(o);o.oninput=()=>{o.value=o.value.replace(/\D/g,'');const st=$('#otpSt');if(st&&st.className==='otp-st err'){st.className='otp-st';st.textContent=''}if(o.value.length===6)sbaOtpDone(o.value)}},0)}}]})}

/* 新用户资料页 v3（#778 步骤 3，开关 NBQ_FLOW_PROFILE_ON）：一步整页 = 昵称 + 姓（只存首字母）+ 三档水平 + 「开始约球」。
 * 三档数值暂定 1.5 / 3 / 5（沿用旧注册页 UTR_EST 里同样的三个值，不引入新数值；#103 统一自评档位后只改 NP_LV 一处）；一律按「自评」提交。
 * 性别 / Home Club 不在这里问。18 岁 + 条款 + 《球友约定》改成按钮下的小字（note，紧跟主按钮，ADR 0021），点按钮 = 同意，提交 adult:true + pact:true（#711）。
 * 点档位只改选中态、不重画整页（昵称输入框节点不变：中文输入法组合期、焦点、已输入的都不丢）；球友约定就地展开（closeSheet 会关掉整页，不能再叠弹层）。
 * 提交 / 失败 / 成功全部复用原来的 npFinish → nbqNpDone，只是忙与错误走 NbqFlow 的 busy / err（keep：出错不清空输入）。 */
const NP_LV=[['刚入门',1.5],['能对拉',3],['能打比赛',5]];
function nbqFlowProfile(){
  NP.ntrp=NP_LV.some(x=>x[1]===NP.ntrp)?NP.ntrp:3;   // 默认「能对拉」；从旧弹层带过来的别的数值落回默认
  const sh=$('#sheet');if(sh&&sh.classList.contains('show')){UI.sheetBack=null;sbaBlur();sh.classList.remove('show');$('#sbg').classList.remove('show')}   // 底下还留着旧的验证码弹层（登录整页没开时）：直接收起，不走 closeSheet（它会记「放弃登录」）
  clearInterval(AUTH.t);
  NbqFlow.open({name:'profile',steps:[
    {id:'profile',title:'欢迎来到南伴球 👋',cta:'开始约球',
      render:()=>`<div class="lab">昵称</div><input class="inp" id="npName" maxlength="20" autocomplete="nickname" enterkeyhint="next" placeholder="球友怎么称呼你" value="${esc(NP.name||'')}"><div class="lab">姓 <span>选填</span></div><input class="inp" id="npLast" maxlength="20" autocapitalize="words" enterkeyhint="go" placeholder="英文，如 Zhang" value="${esc(NP.last||'')}"><div class="lab">水平</div><div class="opt eq" role="radiogroup" aria-label="水平">${NP_LV.map(([l,v])=>`<button type="button" role="radio" aria-checked="${NP.ntrp===v}" data-nplv="${v}" class="${NP.ntrp===v?'on':''}">${l}</button>`).join('')}</div>`,
      note:`点「开始约球」，即表示你已年满 18 岁，并同意${legalLinks()}，以及<a href="#" role="button" data-nfpact>《球友约定》</a><div id="nfPact" hidden>${pactHTML(true)}</div>`,   // 同意文字紧跟主按钮（note），不放 foot
      show:()=>{const g=$('#nbqflow .opt.eq'),a=$('#nbqflow [data-nfpact]'),pc=$('#nfPact');
        if(g)g.addEventListener('click',e=>{const b=e.target.closest('[data-nplv]');if(!b)return;NP.ntrp=+b.dataset.nplv;g.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on))})});
        if(a&&pc)a.addEventListener('click',e=>{e.preventDefault();pc.hidden=!pc.hidden});
        $('#nbqflow .nf-f').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.isComposing||e.keyCode===229||e.target.tagName!=='INPUT')return;e.preventDefault();if(e.target.id==='npName')$('#npLast').focus({preventScroll:true});else $('#nbqflow .nf-cta').click()})},   // 回车：昵称 → 姓 → 提交（矮屏键盘盖住按钮时也能提交）；输入法拼写中的回车（isComposing / 229）是确认候选字，不当提交
      validate:()=>{const n=$('#npName').value.trim();return n?(NICK_BAD(n)||''):'请填写昵称'},
      submit:()=>npFinish($('#npName').value.trim(),{pact:true})}]})}
