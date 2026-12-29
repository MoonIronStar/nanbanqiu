/* ===================== Supabase 登录（5g）=====================
 * 只管手机号验证码登录；球局等业务数据仍走演示 api（接真后端时再换）。
 * SB_CFG.url 和 key 都填了才启用；留空 = 演示登录（任意号码、任意 6 位验证码），测试和预览站照旧。
 * 只用 Supabase Auth 的 REST 接口，不装 SDK：/auth/v1/otp · /verify · /token?grant_type=refresh_token · /logout。
 * key 只能填公开的 publishable / anon key（可以放前端）；service_role 绝不能出现在这里。
 * 登录态存在本机 localStorage（nbq_sb）；后端上线后改成 httpOnly Cookie（api_spec §0.1）。
 * 纯逻辑部分 sbAuthMake 不碰页面变量（unit/sb_auth 在空沙盒里载入测试）。 */
// 三套环境按域名选（11-03）：正式 nanbanqiu.app → 正式库；分支预览 <分支>.nanbanqiu-preview.pages.dev → 测试库（nanbanqiu-staging，Sydney）；
//   预览站根 nanbanqiu-preview.pages.dev → 正式库的登录 + 演示数据（旧行为不变）；本地文件、localhost、测试域名 → 演示登录
const SB_REAL={url:'https://xosrdkrkfxkdrwldfhac.supabase.co',key:'sb_publishable_zb-7Wwh8tc1Sd-JPSDvQiQ_ZQ9me97W'};
const SB_STAGING={url:'https://nqgyhjtwbvuxmyxvegkf.supabase.co',key:'sb_publishable_rSXyr_Faz1VjOUYJXwYgHg_s4KeKkUz'};   // 公开 key，可以放前端
function nbqEnvOf(h){h=String(h||'');
  if(/^(www\.)?nanbanqiu\.app$/.test(h))return 'prod';
  if(/^[a-z0-9-]+\.nanbanqiu-preview\.pages\.dev$/.test(h))return 'staging';
  if(/(^|\.)pages\.dev$/.test(h))return 'preview';
  return 'none'}
const NBQ_ENV=nbqEnvOf(typeof location!=='undefined'?location.hostname:'');
const SB_CFG=NBQ_ENV==='staging'?SB_STAGING:NBQ_ENV==='none'?{url:'',key:''}:SB_REAL;
const SB_ERR_MAP={over_sms_send_rate_limit:'otp_too_fast',over_request_rate_limit:'rate_limited',otp_expired:'otp_wrong',otp_disabled:'sms_failed',sms_send_failed:'sms_failed',phone_provider_disabled:'sms_failed',validation_failed:'otp_wrong',invalid_credentials:'otp_wrong',user_banned:'account_banned'};
// 只有登录这一步用得到的提示（不在后端接口的错误码表里）；其余沿用 apiErrText
const SB_TXT={sms_paused:'短信验证码暂时停发，请稍后再试',otp_wrong:'验证码不对或已过期，请重新输入',sms_failed:'短信发送失败，请稍后再试',sms_quota:'短信发送失败，请稍后再试',network:'无网络连接，请检查后重试'};
const SB_PROF_KEYS=['name','last','ntrp','home_club_ids','gender','adult_confirmed_at','terms_version','privacy_version'];
function sbAuthMake(cfg,io){
  const K='nbq_sb',base=()=>String(cfg.url||'').replace(/\/+$/,'');
  const on=()=>!!(cfg.url&&cfg.key);
  const rd=k=>{try{return JSON.parse(io.store.get(k)||'null')}catch(_){return null}};
  const wr=(k,v)=>{try{io.store.set(k,JSON.stringify(v))}catch(_){}};
  const del=k=>{try{io.store.del(k)}catch(_){}};
  const codeOf=(st,d)=>{const c=d&&(d.error_code||d.code);
    // 同一个 error_code（over_sms_send_rate_limit）有两种意思：同号 60 秒冷却（原文 For security purposes…after N seconds）和整个项目每小时短信额度用完（原文 SMS rate limit exceeded，等 60 秒没用）。按原文分开（11-30 测试库实测）
    if(c==='over_sms_send_rate_limit'&&/sms rate limit exceeded/i.test(String((d&&(d.msg||d.message))||'')))return 'sms_quota';if(typeof c==='string'&&SB_ERR_MAP[c])return SB_ERR_MAP[c];
    if(st===429)return 'rate_limited';if(st===400||st===401||st===403||st===422)return 'otp_wrong';return 'unknown'};
  async function call(path,body,token){
    let r;try{r=await io.fetch(base()+path,{method:'POST',headers:{'Content-Type':'application/json',apikey:cfg.key,Authorization:'Bearer '+(token||cfg.key)},body:JSON.stringify(body||{})})}catch(_){return{ok:false,status:0,code:'network'}}
    let d=null;try{d=await r.json()}catch(_){}
    return r.ok?{ok:true,status:r.status,data:d}:{ok:false,status:r.status,code:codeOf(r.status,d)}}
  // 登录交接（11-14）：自家接口签发的登录（s.own）。同域相对路径，不带 Supabase 的 key
  async function own(path,body){let r;try{r=await io.fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})})}catch(_){return{ok:false,status:0,code:'network'}}
    let d=null;try{d=await r.json()}catch(_){}return r.ok?{ok:true,status:r.status,data:d}:{ok:false,status:r.status,code:(d&&d.error)||'unknown'}}
  let inflight=null;   // 同一时刻只发一次刷新：并发刷新会让服务端以为令牌被盗用而撤销整个登录
  const keep=(d,old)=>{const s={access_token:d.access_token,refresh_token:d.refresh_token||(old&&old.refresh_token),
      expires_at:d.expires_at||Math.floor(io.now()/1000)+(d.expires_in||3600),uid:(d.user&&d.user.id)||(old&&old.uid),phone:(d.user&&d.user.phone)||(old&&old.phone)||''};if(d.own||(old&&old.own))s.own=true;wr(K,s);return s};
  return {
    on,
    // 发验证码；格式已由页面检查过，这里只管发
    async send(e164){const r=await call('/auth/v1/otp',{phone:e164,create_user:true});return r.ok?{ok:true}:{ok:false,code:r.code==='otp_wrong'?'sms_failed':r.code}},
    // 验证码登录：成功返回 {ok,uid}
    async verify(e164,token){const r=await call('/auth/v1/verify',{type:'sms',phone:e164,token:String(token)});
      if(!r.ok)return{ok:false,code:r.code};const d=r.data||{};if(!d.access_token||!d.user)return{ok:false,code:'unknown'};
      const s=keep(d,null);return{ok:true,uid:s.uid}},
    session(){return rd(K)},
    // 取有效登录态：快过期（60 秒内）就用 refresh token 换新；换不了（被撤销）清掉；断网保留，下次再试
    //   多标签刷新锁（#732 2-6）：io.lock（页面接线在 NBQ_LOGINSAFE_ON 开着且有 Web Locks 时才传）让同一时刻只有一个标签去刷新；进锁后先重读存储——别的标签已换好就直接用，不再拿旧令牌去换（轮换开着、重用宽限只有 10 秒，晚到的旧令牌会被判重放、整条会话撤销）。
    //   锁超时 / 抛错 = io.lock 返回 undefined：不清登录、不刷新，只要还没真过期就继续用；own 会话刷新令牌不轮换，不进锁
    fresh(){const s=rd(K);if(!s||!on())return Promise.resolve(null);if(s.expires_at-io.now()/1000>60)return Promise.resolve(s);
      if(inflight)return inflight;
      const refresh=async cur=>{
        const r=cur.own?await own('/api/session/refresh',{refresh_token:cur.refresh_token}):await call('/auth/v1/token?grant_type=refresh_token',{refresh_token:cur.refresh_token});
        if(r.ok&&r.data&&r.data.access_token)return keep(r.data,cur);
        // 只有服务端明确说令牌无效（400 / 401 / 403）才清掉登录；断网、限流（429）、服务端临时出错（5xx）都保留，下次再试
        if(r.status===400||r.status===401||r.status===403){del(K);try{io.onLost&&io.onLost('revoked')}catch(_){}return null}   // onLost：登录被服务端撤销（#732 2-5 login_lost），只通知、不影响结果
        return cur.expires_at>io.now()/1000?cur:null};
      const alive=()=>{const c=rd(K);return c&&c.expires_at>io.now()/1000?c:null};
      inflight=(async()=>{
        if(!io.lock||s.own)return refresh(s);
        let got;try{got=await io.lock(async()=>{const c=rd(K);if(!c)return null;if(c.expires_at-io.now()/1000>60)return c;return refresh(c)})}catch(_){got=undefined}
        return got===undefined?alive():got})().finally(()=>{inflight=null});
      return inflight},
    async logout(){const s=rd(K);del(K);if(s&&on()){try{s.own?await own('/api/session/logout',{refresh_token:s.refresh_token}):await call('/auth/v1/logout',{},s.access_token)}catch(_){}}},
    // 用交接码换登录（桌面图标第一次打开）。已经有登录就不换；返回 {ok} 或 {ok:false,code}（network = 没连上，码还没用掉，可以再试）
    async redeem(code){if(!on())return{ok:false,code:'off'};if(rd(K))return{ok:false,code:'has_session'};
      const r=await own('/api/session/redeem',{code});if(!r.ok)return{ok:false,code:r.code};
      const d=r.data||{};if(!d.access_token||!d.refresh_token||!d.user)return{ok:false,code:'unknown'};
      if(rd(K))return{ok:false,code:'has_session'};keep(Object.assign({},d,{own:true}),null);return{ok:true,uid:d.user.id}},
    prof(uid){return uid?rd('nbq_prof_'+uid):null},
    setProf(uid,me){if(!uid||!me)return;const p={};SB_PROF_KEYS.forEach(k=>{if(me[k]!==undefined)p[k]=me[k]});wr('nbq_prof_'+uid,p)}
  }}

// 运行时开关（#49）：读 /api/switches，sms_paused 开 = 不向 Supabase 发码。读不到（断网、接口挂了、返回异常）一律当没暂停，不挡正常登录
async function sbSmsPaused(io){try{const r=await io.fetch('/api/switches',{method:'GET',cache:'no-store'});if(!r||!r.ok)return false;const d=await r.json();return !!(d&&d.switches&&d.switches.sms_paused===true)}catch(_){return false}}

/* ---- 页面接线（用到页面变量：toast、apiErrText、openOtp、openNewProfile、api、ME、render……）---- */
// 多标签刷新锁（#732 2-6）：只在 NBQ_LOGINSAFE_ON 开着（正式站 11-29 起默认开）且浏览器有 Web Locks 时才有 lock；否则 io.lock 是 undefined = 与原来完全一样。
//   进锁最多等 10 秒、锁内最多占 20 秒；等不到 / 超时 / 出错都返回 undefined，由 sbAuthMake 保住登录（不清、不刷新）
function nbqLoginSafe(){try{return typeof NBQ_LOGINSAFE_ON!=='undefined'&&NBQ_LOGINSAFE_ON===true&&!!(navigator.locks&&navigator.locks.request)}catch(_){return false}}
function nbqLoginLock(fn){
  const ac=typeof AbortController==='function'?new AbortController():null,w=ac?setTimeout(()=>ac.abort(),10000):0;let held=0;
  return navigator.locks.request('nbq_sb_refresh',ac?{mode:'exclusive',signal:ac.signal}:{mode:'exclusive'},async()=>{
    clearTimeout(w);let t;try{const v=await Promise.race([fn(),new Promise(r=>{t=setTimeout(()=>r(undefined),20000)})]);
      await new Promise(r=>setTimeout(r,150));return v}   // 写完后再多持锁 150ms：不同标签（不同进程）的 localStorage 同步有延迟，立刻放锁的话，下一个标签进锁重读可能还读到旧令牌（11-27 真浏览器两标签实测出现过）
    finally{clearTimeout(t)}}).catch(()=>{clearTimeout(w);return undefined})}
// 登录丢失事件 login_lost（#732 2-5）：只在 NBQ_LOGINSAFE_ON 开着的设备上采，**只记原因码，不带账号标识**；不改任何登录行为。
//   标记键 nbq_had_session（「这台设备曾有过会话」）：看到有效登录就写；主动退出（sbaLogout）清掉；丢失被记过一次也清掉，不重复记。
//   原因码：revoked（刷新被服务端拒，含多标签重放撤销）· parse（nbq_sb 在但读不了）· partial_clear（标记在、nbq_sb 没了、别的 nbq_ 键还在）。
//   测不到：整库 localStorage 被清（标记同时没了）——只能靠 2-9 探针与主屏安装率间接看
const NBQ_HAD='nbq_had_session';
function nbqLossOn(){try{return typeof NBQ_LOGINSAFE_ON!=='undefined'&&NBQ_LOGINSAFE_ON===true}catch(_){return false}}
function nbqLossTrack(reason){if(!nbqLossOn())return;try{localStorage.removeItem(NBQ_HAD)}catch(_){}try{if(typeof track==='function')track('login_lost',{reason})}catch(_){}}
function nbqLossCheck(){if(!nbqLossOn())return;try{
  const raw=localStorage.getItem('nbq_sb');let ok=false;
  if(raw!=null){try{const s=JSON.parse(raw);ok=!!(s&&s.refresh_token)}catch(_){ok=false}}
  if(ok){localStorage.setItem(NBQ_HAD,'1');return}
  if(localStorage.getItem(NBQ_HAD)!=='1')return;
  if(raw!=null)nbqLossTrack('parse');
  else if(Object.keys(localStorage).some(k=>/^nbq_/.test(k)&&k!==NBQ_HAD&&!/^nbq_ff_/.test(k)))nbqLossTrack('partial_clear')}catch(_){}}
const SBA=sbAuthMake(SB_CFG,{fetch:(u,o)=>fetch(u,o),now:()=>Date.now(),get lock(){return nbqLoginSafe()?nbqLoginLock:undefined},onLost:r=>{nbqLossTrack(r);if(!ME&&typeof nbqLocClear==='function')nbqLocClear();sbaLost()},
  store:{get:k=>localStorage.getItem(k),set:(k,v)=>localStorage.setItem(k,v),del:k=>localStorage.removeItem(k)}});
let SBA_BUSY=false;
const sbaMsg=c=>SB_TXT[c]||apiErrText(c);
// 点「获取验证码 / 重新发送」：启用时先真发，成功才进验证码页；演示模式直接进
function sbaSendBusy(on){document.querySelectorAll('[data-a="sendCode"]').forEach(b=>{if(on){b.dataset.t=b.innerHTML;b.innerHTML='正在发送…';b.style.pointerEvents='none';b.style.opacity='.7'}else if(b.dataset.t!=null){b.innerHTML=b.dataset.t;delete b.dataset.t;b.style.pointerEvents='';b.style.opacity=''}})}   // 点了「获取验证码 / 重新发送」到发出去之间：按钮变「正在发送…」，别让人以为没点上
function sbaBlur(){const a=document.activeElement;if(a&&a!==document.body&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.blur)a.blur()}   // 收起键盘：输入框被换掉 / 弹层关掉时 iOS 键盘会留着，要主动 blur
// 验证码页状态行（#otpSt）：busy = 正在登录（输入框锁住、键盘收起、显示转圈）；err = 失败原因（红字，输入框清空抖一下，重新聚焦）
function sbaOtpState(k,msg){const s=$('#otpSt'),r=$('#resend'),o=$('#otp');if(!s){if(k==='err')toast(msg);return}
  if(k==='busy'){s.className='otp-st busy';s.innerHTML='<i class="otp-spin"></i>正在登录…';if(r)r.hidden=true;if(o){o.readOnly=true;o.classList.add('busy');o.blur()}return}
  s.className='otp-st err';s.textContent=msg;if(r)r.hidden=false;if(o){o.readOnly=false;o.classList.remove('busy','shake');o.value='';void o.offsetWidth;o.classList.add('shake');o.focus()}}
function sbaSendThen(next,fail){if(!SBA.on()){next();return}   // fail(msg)：调用方自己在页内显示错误（整页登录流程）；不传 = 弹提示，并先收键盘（手机键盘会盖住底部提示，11-30 预览站真机只看到「按钮动一下」）
  if(SBA_BUSY)return;SBA_BUSY=true;sbaSendBusy(true);
  sbSmsPaused({fetch:(u,o)=>fetch(u,o)}).then(p=>p?{ok:false,code:'sms_paused'}:SBA.send(AUTH.e164)).then(r=>{SBA_BUSY=false;sbaSendBusy(false);if(typeof anLoginSend==='function')anLoginSend(r.ok,r.code);if(r.ok)next();else{const m=sbaMsg(r.code);if(fail)fail(m);else{sbaBlur();toast(m)}}})}
// 验证码输满 6 位
function sbaOtpDone(code){
  if(!SBA.on()){clearInterval(AUTH.t);sbaBlur();openNewProfile();return}
  if(SBA_BUSY)return;SBA_BUSY=true;sbaOtpState('busy');
  SBA.verify(AUTH.e164,code).then(r=>{SBA_BUSY=false;if(typeof anLoginVerify==='function')anLoginVerify(r.ok,r.code);
    if(!r.ok){sbaOtpState('err',sbaMsg(r.code));return}
    clearInterval(AUTH.t);
    if(typeof NBQ_NET!=='undefined'&&NBQ_NET){nbqAfterLogin();return}   // 真实数据：资料在数据库里
    const p=SBA.prof(r.uid);
    if(!p){openNewProfile();return}   // 新号码：照旧填资料
    api.login(Object.assign({sb_uid:r.uid},p));toast('欢迎回来');   // 老用户：直接进
    const nx=AUTH.next;AUTH.next=null;typeof closeSheet==='function'?closeSheet():closeModal();render();if(nx)setTimeout(nx,380)})}
// 资料填完后记下，下次直接进（接真后端后这份资料由数据库给）
function sbaSaveProf(){const s=SBA.on()&&SBA.session();if(s&&ME)SBA.setProf(s.uid,ME)}
function sbaLogout(){try{localStorage.removeItem(NBQ_HAD)}catch(_){}if(typeof hoClear==='function')hoClear();if(typeof nbqSnapClear==='function')nbqSnapClear();NBQ_STALE=false;if(typeof NBQ_NET!=='undefined'&&NBQ_NET)nbqPushOff();if(SBA.on())SBA.logout();if(typeof nbqLocClear==='function')nbqLocClear();if(typeof NBQ_NET!=='undefined'&&NBQ_NET)nbqBoot()}   // 真实模式：清掉我的数据，重新读公开球局
// 登录在使用途中失效（续期被服务端撤销、接口回 401、别的标签清掉了登录）：和主动退出走同一条路回到未登录，开着的详情 / 弹层一起收起。
//   断网 / 429 / 5xx 时 nbq_sb 还在，不走这里。提示晚一拍弹：同时失败的请求各自会弹错误提示，这一句要留在最后
function sbaDropLayers(){UI.sheetBack=UI.modalBack=null;UI.detail=UI.sel=null;UI.landing=false;
  typeof closeSheet==='function'?closeSheet():closeModal();document.querySelectorAll('#detail,#pop,#umenu').forEach(e=>e.classList.remove('show'));
  if(typeof bdgClose==='function')bdgClose(true);if(typeof szYvX==='function')szYvX();if(typeof lateChipOff==='function')lateChipOff();const im=document.querySelector('#imgSaveBox button');if(im)im.click()}   // 挂在 body 上的浮层也收起：徽章 / 等级动画、年度回顾、晚到的浮动入口、保存图片的大图
function sbaLost(){if(!ME)return;nbqLossCheck();sbaDropLayers();   // 先记丢失原因：下一步退出会清掉标记。别的标签主动退出 / 已记过撤销时标记已清，不会重复记
  sbaLogout();ME=null;setTimeout(()=>toast('登录已失效，请重新登录'),0);render()}
let SBA_TRY=0,SBA_LATE=null;   // SBA_LATE：从启动起盯着用户去了哪（恢复弹层不盖住别的画面，0494）
// 打开页面：有登录态又有资料 → 自动登录；碰上网络没准备好（手机从后台冷启动常见）会重试，页面重新可见 / 网络恢复时也再试
// 本机有登录记录、正在把「我」读回来：页面右上角先画占位，不要闪一下「登录」（11-03）。读完、没有登录记录、或重试用完就不再等
let SBA_WAIT=true;
let SBA_HO=typeof window!=='undefined'&&window.NBQ_HO_CODE||null,SBA_HO_BUSY=false,SBA_HO_OK=false;   // 还没换掉的交接码 / 正在换
function sbaWaiting(){return SBA_WAIT&&!ME&&typeof NBQ_NET!=='undefined'&&!!NBQ_NET&&SBA.on()&&(!!SBA.session()||SBA_HO_BUSY)}
// 桌面图标第一次打开：拿码换登录，成功后接着走 sbaRestore（读入我的数据）。没连上 → 码留着，回到前台 / 网络恢复时再试；码不对 / 用过 / 过期 → 丢掉，照常显示未登录
function sbaHandoff(){if(!SBA_HO||SBA_HO_BUSY||!SBA.on())return false;if(SBA.session()){SBA_HO=null;return false}
  SBA_HO_BUSY=true;const code=SBA_HO;
  SBA.redeem(code).then(r=>{SBA_HO_BUSY=false;if(r.ok||r.code==='handoff_invalid'||r.code==='has_session'){SBA_HO=null;try{localStorage.setItem('nbq_ho_done',code)}catch(_){}}   // 有了确定的结果（成功 / 码不对 / 用过 / 过期）才记下这个码、以后不再试；没连上、限次、服务器忙、版本太旧（426）这些不算——码还没用掉，留着回到前台时再试，不能白白烧掉（11-14 独立复核）
    if(!r.ok&&r.code==='handoff_invalid'&&typeof toast==='function')toast('自动登录失败，请重新登录');
    if(r.ok){SBA_TRY=0;SBA_HO_OK=true;sbaRestore()}else if(typeof render==='function')render()});
  return true}
function sbaWaitHTML(){return '<div class="empty"><b>正在恢复登录…</b></div>'}   // 恢复中各处「需要登录」的区域画这个，不要画登录按钮
// 「需要登录」的区域一律走这个：已登录 → in()；恢复登录中 → wait（默认「正在恢复登录…」）；确定没登录 → out()。
// 新页面不要自己判断 !ME 去画登录按钮 / 「登录后…」——tests/static 会拦（11-03）
function authView(o){if(ME)return o.in?o.in():'';if(sbaWaiting())return o.wait!==undefined?o.wait:sbaWaitHTML();return o.out?o.out():''}
function sbaRetry(){if(SBA_TRY++<5)setTimeout(sbaRestore,1500*SBA_TRY);else{SBA_WAIT=false;render()}}
function sbaClosePrompt(){if(typeof $==='function'&&($('#ph')||$('#otp'))){typeof closeSheet==='function'?closeSheet():typeof closeModal==='function'&&closeModal()}}
function sbaRestore(){if(!SBA.on()||(ME&&!NBQ_STALE))return;if(!SBA_LATE)SBA_LATE=lateWatch();if(sbaHandoff()||SBA_HO_BUSY){if(typeof render==='function')render();return}
  if(typeof NBQ_NET!=='undefined'&&NBQ_NET){SBA.fresh().then(s=>{if(ME&&!NBQ_STALE)return;if(!s){if(SBA.session())sbaRetry();else{SBA_WAIT=false;nbqSnapDrop();if(typeof hoClear==='function')hoClear();render()}return}   // 登录已失效：页面头部同步写进安装配置的交接码也撤掉（#299）
    return nbqEnter().then(e=>{if(e.st==='ok'){SBA_TRY=0;SBA_WAIT=false;sbaClosePrompt();render();if(acctSt(ME)==='deleted'){SBA_HO_OK=false;if(lateBusy(SBA_LATE))lateChip('账号已注销，可以恢复',()=>{sbaDropLayers();acctRestoreAsk()});else acctRestoreAsk()}else if(SBA_HO_OK){SBA_HO_OK=false;toast('已自动登录');if(typeof pnAfterLogin==='function')setTimeout(pnAfterLogin,600)}}   // 交接登录成功：说一声，接着一步开通知   // 读入成功一定要重画：此时「我」已经被读进来，不能再用 if(ME)return 跳过（11-03：刷新后内存里是登录的、页面却还画着「登录」按钮）
      else if((!ME||NBQ_STALE)&&e.st==='error')sbaRetry();else{SBA_WAIT=false;if(e.st==='new')nbqSnapDrop();render()}})});return}
  SBA.fresh().then(s=>{if(!s||ME)return;const p=SBA.prof(s.uid);if(!p)return;api.login(Object.assign({sb_uid:s.uid},p));render()})}
function sbaWake(){if(!ME&&SBA.on()&&(SBA.session()||SBA_HO)){SBA_TRY=0;sbaRestore()}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sbaWake()});
window.addEventListener('online',sbaWake);window.addEventListener('pageshow',sbaWake);
setTimeout(nbqLossCheck,0);setTimeout(sbaRestore,0);
