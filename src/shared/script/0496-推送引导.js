/* ===================== 推送引导与状态（11-04） =====================
 * 目标不是「让人装 App、开权限」，而是「有人回复时不错过」。所以：
 *  ① 引导只出现在用户刚做完一件「要等对方回复」的事之后：发出申请（原有，见 openApplied）· 发出邀约 · 发布球局；
 *  ② 状态：on / ask / need_install / denied / wechat / unsupported。权限（Notification.permission）和订阅（pushManager）是两件事，分开看；
 *  ③ 被系统拒绝（denied）后不再弹窗，给「去系统设置打开」的指引；
 *  ④ 已授权但订阅丢了 / 被推送服务判定失效（服务器收到 404 / 410 会清掉这台设备）：启动时静默补订阅，不弹窗（nbqPushHeal）；
 *  ⑤ 初始化只检测，不主动请求权限；请求权限只发生在用户点「开启提醒」之后。 */
// 判断本身在 0494 的 nbqNotifState（纯函数、有环境矩阵测试）；这里只取快照。added 只在浏览器标签、没订阅时才读（和原来一样不多调 a2hsAdded）
function nbqNotifSnap(){const env=typeof ENV!=='undefined'?ENV:'',push=!!(PUSH&&PUSH.enabled),api='Notification'in window&&'PushManager'in window;
  return{env,push,added:env==='safari'&&!push&&typeof a2hsAdded==='function'&&!!a2hsAdded(),api,perm:'Notification'in window?Notification.permission:'none'}}
function pushState(){return nbqNotifState(nbqNotifSnap())}
// 开关 NBQ_ENVDIAG_ON（提示方案 §13 T3b，#1359 第 4 条）：设置页最底下一行环境诊断，用户报问题时截这一行就知道在哪种环境。
//   只显示枚举：环境 · 显示模式 · 通知权限 · 通知状态 · 系统 / Safari 版本 · 构建号前 7 位；不含账号、设备标识、UA 原文。预览站默认开、正式站关；本机 nbq_ff_envdiag=1 / 0 强制开 / 关
const NBQ_ENVDIAG_ON=nbqFF('NBQ_ENVDIAG_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_envdiag');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
function nbqEnvDiag(){const s=nbqNotifSnap();let sa=0,os='',ver='';
  try{sa=(matchMedia('(display-mode: standalone)').matches||navigator.standalone)?1:0;const ua=navigator.userAgent||'',m=/OS (\d+)[_.](\d+)/.exec(ua),v=/Version\/(\d+)/.exec(ua);os=m?m[1]+'.'+m[2]:'';ver=v?v[1]:''}catch(_){}
  const b=typeof NBQ_BUILD!=='undefined'&&NBQ_BUILD?String(NBQ_BUILD).replace(/[^\w.-]/g,'').slice(0,7):'';
  return[s.env||'-',sa?'standalone':'browser','perm '+s.perm,nbqNotifState(s),os&&'os '+os,ver&&'ver '+ver,b&&'b '+b].filter(Boolean).join(' · ')}
function nbqEnvDiagHTML(){if(!NBQ_ENVDIAG_ON)return'';const t=nbqEnvDiag().replace(/[&<>"']/g,'');return`<p class="fine" data-envdiag style="margin:0 0 6px;user-select:all;-webkit-user-select:all">${t}</p>`}
// 开关 NBQ_NR_ENV_ON（12-12 真机反馈：Safari 标签里「我的」页顶部写「打开通知」、提醒方式写「开启」，点了却是「放到桌面」）：
//   开 = 手机端 PWA 包里各通知入口（「我的」细条 / 旧版底部行、设置「提醒方式」、提醒方式浮层手机行、通知页卡片、申请后浮层）只照 0494 的表画；
//   关 = 各入口原来的写法一字不差。测试库预览站默认开、正式站默认关（改正式站默认要所有者定）；本机 nbq_ff_nr_env=1 / 0 强制开 / 关
const NBQ_NR_ENV_ON=nbqFF('NBQ_NR_ENV_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_nr_env');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
// 开关 NBQ_PUSH_HELP_ON（12-30 iPhone SE 真机：桌面 App 点「打开通知」只闪一句「可以在系统设置里打开」，设置里却没有南伴球）：
//   开 = 桌面 App 里开不了通知时（没有推送接口 / 系统窗口没点允许）弹分步说明（0494 nbqPushHelp + openPushHelp），「我的」页细条在收不到推送的手机上改说原因；
//   关 = 原来的一闪提示一字不差。测试库预览站默认开、正式站默认关；本机 nbq_ff_push_help=1 / 0 强制开 / 关
const NBQ_PUSH_HELP_ON=nbqFF('NBQ_PUSH_HELP_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_push_help');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
// 入口查表：开关关或不是手机端 → undefined（入口走原来的写法）；否则 null（不显示）或格子（0494 nbqNotifCell）
function nrView(entry){if(!NBQ_NR_ENV_ON||typeof AN_BUILD==='undefined'||AN_BUILD!=='pwa')return undefined;return nbqNotifCell(pushState(),entry,{oldIos:!iosPushOk(),ios26:typeof a2vIos26==='function'&&a2vIos26(),help:NBQ_PUSH_HELP_ON})}   // ios26：iOS 26 Safari 给书签图标的引导（a2vIos26 在 pwa/0265，用到时才取）
// 新引导（开关 NBQ_A2HS2_ON）的统一说法：按钮和标题用「放到桌面」，只有引用 iOS 菜单原文时才写「添加到主屏幕」；开关关时一个字都不变
const a2n=(o,n)=>(typeof NBQ_A2HS2_ON!=='undefined'&&NBQ_A2HS2_ON)?n:o;
// iOS 16.4 以下的 iPhone 收不到网页推送：新引导（开关 NBQ_A2HS2_ON）的入口不承诺「马上提醒」。版本从 UA 读，读不到按支持处理
function iosPushOk(ua){ua=ua===undefined?(navigator.userAgent||''):ua;const m=/(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(ua);return!m||+m[1]>16||(+m[1]===16&&+m[2]>=4)}
const PN_TXT={game:['有人申请，第一时间知道','未打开南伴球时也会提醒'],invite:['对方回复，不错过','接受、回复或换时间，都会提醒你'],avail:['开启匹配提醒'],applied:['发起人回复时提醒你']};
const PN_V2_T={game:'有人申请，马上知道',invite:'对方回复，马上知道',applied:'发起人回复，马上知道'};
const PN_BTN={ask:['开启通知','enablePush','i-bell'],need_install:['放到主屏幕','a2hs','i-plus'],denied:['开启通知','pushDenied','i-bell'],wechat:['在浏览器打开','wxguide','i-share']};
// 一处决定「要不要出、出哪种」：返回 null 或 {st, t, sub, b}。场景只报 why，画成卡片（pushNudgeHTML）还是底部条（pnBar）由这里的调用方定
function pnNudge(why){
  if(typeof AN_BUILD==='undefined'||AN_BUILD!=='pwa'||!ME)return null;   // 电脑端不推送（11-03 你定的），只有手机端引导
  const st=pushState();if(st==='on'||st==='subscribed'||st==='unsupported'||st==='installed'||(st==='need_install'&&typeof a2hsRecent==='function'&&a2hsRecent()))return null;
  if(!PN_BTN[st])return null;
  if(!nbqPromptCtx('push_nudge',()=>!((st==='need_install'||st==='wechat')&&typeof a2pGate==='function'&&!a2pGate(why==='invite'||why==='applied'?why:st==='wechat'?'wx':'card'))))return null;   // 开关 NBQ_A2HS_POLICY_ON：被动入口只问 0262 的决策；T6 情境片：协调器开时先问它（一次打开最多 1 个情境提示），关时只看这个 gate
  const t=(PN_TXT[why]||PN_TXT.game).slice(),b=PN_BTN[st].slice();if(st==='need_install')b[0]=a2n(b[0],'放到桌面');   // 文案开关在用到时才取：NBQ_A2HS2_ON 在后面的 pwa/0265 才定义，加载时取会撞上还没初始化的 const
  if(pnV2()&&PN_V2_T[why||'game'])t[0]=PN_V2_T[why||'game'];   // 全站同一句：有人回复 / 申请，「马上知道」（旧：第一时间知道 / 不错过 混着用）
  const oldIos=st==='need_install'&&pnV2()&&!iosPushOk();if(oldIos)t[0]='所有球局，一眼看到';
  const sub=st==='need_install'?a2n('放到主屏幕后，才能像 App 一样收提醒',oldIos?'放到桌面，附近的球局一眼看到':'放到桌面，球友回复马上知道'):st==='denied'?'':st==='wechat'?'微信里收不到提醒，换到浏览器':'';
  return{st,t:t[0],sub:why==='avail'?'':sub,b}}
// 开关 NBQ_PN_BAR_ON：申请 / 邀约 / 分享这些业务浮层里不放引导按钮，只留一个记号；浮层关掉时出底部条。默认开（所有者 12-27 决定）；后台 off_pn_bar 远程熄灭；本机 nbq_ff_pn_bar=1 / 0
const NBQ_PN_BAR_ON=nbqFF('NBQ_PN_BAR_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_pn_bar');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());
const pnLaterHTML=why=>`<span data-pnlater="${why}" hidden></span>`;
if(NBQ_PN_BAR_ON){const _o=window.closeSheet;if(typeof _o==='function')window.closeSheet=function(){const m=document.querySelector('#sheet [data-pnlater]'),open=m&&document.getElementById('sheet').classList.contains('show'),r=_o.apply(this,arguments);if(open)pnBar(m.dataset.pnlater);return r}}
function pushNudgeHTML(why){if(NBQ_PN_BAR_ON)return pnLaterHTML(why);const n=pnNudge(why);if(!n)return'';const{t,sub,b}=n;
  return `<div class="pushcard pnudge" data-pn="${why}"><span class="pc-ic"><svg viewBox="0 0 100 100"><use href="#logo"/></svg><i>1</i></span><div><b>${t}</b>${sub?`<p>${sub}</p>`:''}</div><button class="pc-go" data-a="${b[1]}" data-pf="${why}"><svg><use href="#${b[2]}"/></svg>${b[0]}</button></div>`}
// 底部可关的提示条（业务浮层关掉以后出，不嵌进业务浮层）。只有一行标题 + 动作按钮，不带副标题（12-28 共同所有者定）；按钮直接说动作，不写问句。一次打开最多一次；点 × 静默 30 天
const PN_BAR_KEY='nbq_pnbar';
let PN_BAR_SHOWN=false;
function pnBarClose(){const e=document.getElementById('pnbar');if(e)e.remove()}
function pnBar(why){
  if(PN_BAR_SHOWN||document.getElementById('pnbar'))return false;
  try{if(Date.now()<+(localStorage.getItem(PN_BAR_KEY)||0))return false}catch(_){return false}
  const n=pnNudge(why),host=document.getElementById('sheet');if(!n||!host)return false;PN_BAR_SHOWN=true;
  host.parentNode.insertAdjacentHTML('beforeend',`<div class="pnbar" id="pnbar" role="status"><div><b>${n.t}</b></div><button class="pc-go" data-a="${n.b[1]}" data-pf="${why}">${n.b[0]}</button><button class="pnbar-x" type="button" aria-label="关闭">×</button></div>`);
  document.getElementById('pnbar').addEventListener('click',e=>{if(e.target.closest('.pnbar-x')){try{localStorage.setItem(PN_BAR_KEY,String(Date.now()+30*864e5))}catch(_){}if(typeof a2pLater==='function')a2pLater();pnBarClose()}else if(e.target.closest('.pc-go'))setTimeout(pnBarClose,0)});
  return true}
// 记下是从哪个引导点进来的（push_enable 埋点带 from）
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-pf]');if(b)window.PUSH_FROM=b.dataset.pf},true);
// 被拒绝后：不再弹系统窗口，指引去系统设置
function openPushDenied(){const ua=navigator.userAgent||'',ios=/iPhone|iPad|iPod/.test(ua)||(/Mac/.test(ua)&&navigator.maxTouchPoints>1);
  const steps=ios?['打开 iPhone 的「设置」','点「通知」，找到「南伴球」','打开「允许通知」']:['长按桌面上的南伴球图标，点「应用信息」','点「通知」','打开「允许通知」'];
  if(pnV2()){   // 新版：三步各配一个图标，最后一步画出「开关打开」的样子；用户从设置回来时自动检测（见下面的 visibilitychange），不用再点按钮
    const ic=[ios?'<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>':'<rect x="6" y="3" width="12" height="18" rx="3"/><path d="M11 18h2"/>','<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>','<rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="16" cy="12" r="2.4"/>'];
    openSheet(`<div class="a2v"><h2 class="a2v-t sm">开启通知</h2><p class="a2v-s">通知已关闭。在手机设置中开启后，完全关闭并重新打开南伴球</p></div>
    <ol class="pdsteps pd2">${steps.map((t,k)=>`<li><span class="g"><svg viewBox="0 0 24 24">${ic[k]}</svg></span><b>${t}</b>${k===2?'<span class="pd-tg" aria-hidden="true"><i></i></span>':''}</li>`).join('')}</ol>
    <button class="btn btn-p" data-a="pushRecheck">我已打开</button><div style="height:8px"></div><button class="btn btn-s" data-a="close">稍后</button>`);return}
  openSheet(`<div class="center"><div class="sh-t">通知现在是关闭的</div><p class="sh-s">需要通知才能第一时间告诉你。请在手机「设置」里打开：</p></div>
  <ol class="pdsteps">${steps.map(s=>`<li>${s}</li>`).join('')}</ol>
  <button class="btn btn-p" data-a="pushRecheck">我已打开</button><div style="height:8px"></div><button class="btn btn-s" data-a="close">稍后</button>`)}
// 开不了通知的说明弹层（开关 NBQ_PUSH_HELP_ON）：标题 + 为什么 + 分步，最底下一行环境诊断（只有枚举，用户截图发来就知道是哪种手机、哪个系统）
function openPushHelp(why){const h=nbqPushHelp(why,navigator.userAgent||'',location.host),d=nbqEnvDiag().replace(/[&<>"']/g,'');
  nbqLayer.open(`<div class="a2v" data-pushhelp="${h.k}"><h2 class="a2v-t sm">${h.t}</h2><p class="a2v-s">${h.s}</p></div>${h.steps.length?`<ol class="pdsteps">${h.steps.map(t=>`<li>${t}</li>`).join('')}</ol>`:''}
  ${h.b?`<button class="btn btn-p" data-a="${h.b[1]}">${h.b[0]}</button><div style="height:8px"></div>`:''}<button class="btn ${h.b?'btn-s':'btn-p'}" data-a="close">知道了</button>
  <p class="fine" data-envdiag style="margin:12px 0 0;text-align:center;user-select:all;-webkit-user-select:all">${d}</p>`)}
// 用户从系统设置回到页面：权限已经是「允许」就直接接着开（订阅 + 提示），不用他再找按钮。只在「被拒指引」弹层开着时检查
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible'||!pnV2())return;
  const e=document.getElementById('sheet');if(!e||!e.classList.contains('show')||!e.querySelector('[data-a="pushRecheck"]'))return;
  pnPermNow().then(p=>{if(p==='granted')pushRecheck()})});
// 开通知没成功时给用户看的话：不把内部原因（sw / subscribe / api:500）直接念给用户
// unsupported 只在桌面 App 里出现（浏览器标签走放到桌面、微信走换浏览器，不会开订阅）：和 0494 表里浮层手机行同一句，不另写（#1369 第 3 条、§13 T2）
function pnWhyText(why){return why==='unsupported'?((typeof NBQ_NOTIF_UI!=='undefined'&&NBQ_NOTIF_UI.unsupported&&NBQ_NOTIF_UI.unsupported.nrmob&&NBQ_NOTIF_UI.unsupported.nrmob.t)||'这台手机系统太旧，收不到通知'):'通知暂未开启成功，请稍后重试'}
// 通知权限多路核对（11-30 真机：系统设置里「允许通知」是开的，页面里 Notification.permission 却读到 denied）：
// 三路读数（Notification.permission、permissions.query、pushManager.permissionState）任一路说 granted 就按已允许处理；
// 真的没允许，pushManager.subscribe 会自己失败，由 nbqPushSub 报「没连上」，不会误报成功
// 单路读数最多等 PN_TMO 毫秒：某一路永不返回（iOS 上这几个接口偶发挂起）就按「没读到」继续下一路，最坏 3 路共约 4.5 秒内必有结果。返回 {v:值} / {err:1} / {to:1}
let PN_TMO=1500;
const pnWithin=p=>new Promise(res=>{let done=0;const fin=r=>{if(!done){done=1;clearTimeout(t);res(r)}},t=setTimeout(()=>fin({to:1}),PN_TMO);Promise.resolve(p).then(v=>fin({v}),()=>fin({err:1}))});
let PN_LAST=null;   // 最近一次权限核对的原始读数（只给埋点 / 排查用）：np=Notification.permission · pq=permissions.query · ps=pushManager.permissionState · sa=是否桌面 App 模式 · ios=系统版本
async function pnPermNow(){
  const d={np:'Notification'in window?Notification.permission:'none',pq:'-',ps:'-',sa:0,ios:''};PN_LAST=d;
  try{d.sa=(matchMedia('(display-mode: standalone)').matches||navigator.standalone)?1:0;const m=/OS (\d+)[_.](\d+)/.exec(navigator.userAgent||'');d.ios=m?m[1]+'.'+m[2]:''}catch(_){}
  if(d.np==='granted')return'granted';
  try{if(navigator.permissions&&navigator.permissions.query){const r=await pnWithin(navigator.permissions.query({name:'notifications'}));d.pq=r.to?'to':r.err?'err':r.v&&r.v.state||'?';if(d.pq==='granted')return'granted'}}catch(_){d.pq='err'}
  try{if('serviceWorker'in navigator){const g=await pnWithin(navigator.serviceWorker.getRegistration());if(g.to)d.ps='to';else if(g.err)d.ps='err';else if(!g.v)d.ps='noreg';else if(g.v.pushManager&&g.v.pushManager.permissionState){const r=await pnWithin(g.v.pushManager.permissionState({userVisibleOnly:true}));d.ps=r.to?'to':r.err?'err':r.v;if(r.v==='granted')return'granted'}}}catch(_){d.ps='err'}
  return d.np}
function pushRecheck(){
  if(typeof NBQ_NET==='undefined'||!NBQ_NET){PUSH.enabled=true;closeSheet();render();return}
  return pnRecheckReal()}
// 「只收自己的弹层」：核对完成时用户可能已切到别的弹层，只有还开着的是「我已打开」指引才关
function pnCloseOwnSheet(){const e=document.getElementById('sheet');if(e&&e.querySelector('[data-a="pushRecheck"]'))closeSheet()}
// 单飞：核对要等一会儿，期间重复点击 / 从设置回来的自动检测都直接忽略，不并发多次核对和订阅（开通知的 PN_ENABLING 同理）
let PN_RECHECKING=false,PN_ENABLING=false,PN_SUB_TMO=20000;   // PN_SUB_TMO：订阅（sw 注册 / subscribe 偶发挂起）最多等这么久，超时放锁并提示没连上，不能让「我已打开」永久失灵
async function pnRecheckReal(){
  if(PN_RECHECKING)return;PN_RECHECKING=true;
  try{if(await pnPermNow()!=='granted'){toast('还没检测到。请完全关闭南伴球，再重新打开');return}
    pnCloseOwnSheet();let tm;const r=await Promise.race([nbqPushSub(),new Promise(res=>{tm=setTimeout(()=>{NBQ_PUSH_WHY='timeout';res(false)},PN_SUB_TMO)})]);clearTimeout(tm);toast(r?'通知已开启':pnV2()?pnWhyText(NBQ_PUSH_WHY):'已允许通知，但推送没开成功（'+NBQ_PUSH_WHY+'）');render()}
  finally{PN_RECHECKING=false}}
{const _ep=enablePush;enablePush=function(){
  if(typeof AN_BUILD!=='undefined'&&AN_BUILD==='pwa'&&'Notification'in window&&Notification.permission==='denied'&&!(typeof ENV!=='undefined'&&(ENV==='wechat'||ENV==='safari'))){
    if(PN_ENABLING)return;PN_ENABLING=true;
    pnPermNow().then(p=>{if(p==='granted'){try{track('push_enable',{result:'denied_but_granted',env:AENV.env,from:window.PUSH_FROM||'card',d:PN_LAST})}catch(_){}pushRecheck();return}
      try{track('push_enable',{result:'denied',env:AENV.env,from:window.PUSH_FROM||'card',d:PN_LAST})}catch(_){}openPushDenied()}).finally(()=>{PN_ENABLING=false});return}
  return _ep.apply(this,arguments)}}
// 启动时静默补订阅：已允许通知，但服务器里没有这台设备（订阅丢了、被推送服务判为失效、重装过）→ 重新订阅一次。不弹窗，只做一次
let NBQ_HEAL_DONE=false;
async function nbqPushHeal(){
  if(NBQ_HEAL_DONE||typeof NBQ_NET==='undefined'||!NBQ_NET||!ME||typeof NR_PLAT==='undefined'||NR_PLAT!=='mobile')return;
  if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)||Notification.permission!=='granted')return;
  NBQ_HEAL_DONE=true;
  try{const r=await nbqPushDiag();if(!r||!Array.isArray(r.devices))return;   // 读不到就不动，不能把「读失败」当成「没订阅」
    if(r.devices.some(d=>d.this&&d.push)){if(!PUSH.enabled){PUSH.enabled=true;render()}return}
    const reg=await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager.getSubscription();
    if(sub)try{await sub.unsubscribe()}catch(_){}
    const ok=await nbqPushSub();try{track('push_enable',{result:ok?'heal_ok':'heal_fail:'+NBQ_PUSH_WHY,env:AENV.env,from:'startup'})}catch(_){}
    PUSH.enabled=!!ok;render()}catch(_){}}
/* ===================== iPhone Safari：先装后登录（11-04） =====================
 * iPhone 上，浏览器（Safari）和「添加到主屏幕」的 App 不共用登录和设置：在 Safari 里登录再添加到主屏幕，要重新登录一次。
 * 所以「要登录」的那一刻，先建议添加到主屏幕、从桌面图标打开后再登录——只登一次，也才能收到提醒。
 * 不强迫：可以选「先在浏览器里用」，同一次打开里不再问。只对真实环境的 iPhone Safari 生效（演示、安卓、已是主屏幕 App 的都不变）。 */
/* ===================== 登录交接：Safari 登录 → 添加到主屏幕 → 桌面图标不用再登录（11-14） =====================
 * iPhone 把安装配置（manifest）里的启动网址记进桌面图标。所以在 iPhone 的浏览器标签里登录后，向服务器要一个一次性交接码，
 * 把页面的安装配置换成带码的那份（/api/manifest?h=码）；桌面图标第一次打开时带着码，登录模块拿去换登录（0490 sbaHandoff）。
 * 码缓存在本机（nbq_ho），快过期才重新要（每人每天 5 个）；退出登录时清掉并把安装配置换回原样。服务器没启用（404）就什么都不做。 */
const hoHref=()=>{const l=document.querySelector('link[rel="manifest"]');return l&&l.getAttribute('href')||''};
const HO_AT_LOAD=hoHref();   // 页面打开那一刻安装配置指向哪一份：iOS 读到的多半就是它
let HO_CHECKED=false;   // 缓存的码这次打开已向服务器核对过
let HO_BUSY=false,HO_READY=/^\/api\/manifest\?h=/.test(hoHref()),HO_OFF=false;   // HO_READY：页面头部可能已经同步换好了（#299，本机缓存着没过期的码）   // HO_OFF：服务器没启用（要码回 404），这次打开不再试
function hoLink(code){let l=document.querySelector('link[rel="manifest"]');if(!l){l=document.createElement('link');l.rel='manifest';document.head.appendChild(l)}
  l.setAttribute('href',code?'/api/manifest?h='+encodeURIComponent(code):'/manifest.webmanifest');HO_READY=!!code}
// 退出登录：本机的码清掉、安装配置换回原样，并让服务器把这个人还没用掉的码作废（之前写进桌面图标的也跟着失效）。要在清掉登录之前调（请求带的是当前登录）
function hoClear(){HO_CLEARED=true;let had=false;try{had=localStorage.getItem('nbq_ho')!==null;localStorage.removeItem('nbq_ho')}catch(_){}if(HO_READY)hoLink(null);
  if(had&&typeof NBQ_NET!=='undefined'&&NBQ_NET&&ME)NBQ_NET.post('/api/session/handoff/revoke').catch(()=>{})}
let HO_CLEARED=false;   // 这个页面里退出过登录：加载时带的码已经撤了，之后再登录不算「码作废换新」，不走 hoStaleReload
let HO_P=null;   // 同一时刻只跑一份（启动时登录恢复和读入各触发一次，不能核对两次、要两个码）
function hoPrep(){return HO_P||(HO_P=hoPrep0().finally(()=>{HO_P=null}))}
async function hoPrep0(){
  if(typeof NBQ_NET==='undefined'||!NBQ_NET||!ME||typeof AN_BUILD==='undefined'||AN_BUILD!=='pwa'||typeof ENV==='undefined'||ENV!=='safari')return false;
  if(typeof a2hsKind!=='function'||!/^ios_/.test(a2hsKind()))return false;   // 安卓的浏览器和桌面图标本来就共用登录
  const me=ME.id;let c=null;try{c=JSON.parse(localStorage.getItem('nbq_ho')||'null')}catch(_){}
  let good=!!(c&&c.uid===me&&typeof c.code==='string'&&c.exp-Date.now()>3600e3);
  // 缓存的码每次打开页面向服务器核对一次：桌面图标把它用掉（或别处退出把它作废）之后，这里缓存的还是同一个码，再添加一次图标就登录不上。没连上就先照用
  if(good&&!HO_CHECKED){const k=await NBQ_NET.post('/api/session/handoff/check',{code:c.code});if(!ME||ME.id!==me)return false;
    if(k.ok){HO_CHECKED=true;if(k.data.ok!==true)good=false}}
  if(!good){
    try{localStorage.removeItem('nbq_ho')}catch(_){}if(HO_READY)hoLink(null);   // 作废的码先撤下来：换不到新码时也不能把坏的留在安装配置里
    if(HO_BUSY||HO_OFF)return false;HO_BUSY=true;let r;try{r=await NBQ_NET.post('/api/session/handoff')}finally{HO_BUSY=false}
    if(r.status===404)HO_OFF=true;
    if(!r.ok||!r.data.code||!ME||ME.id!==me)return false;
    c={code:r.data.code,exp:Date.parse(r.data.expires_at)||Date.now()+864e5,uid:me};HO_CHECKED=true;try{localStorage.setItem('nbq_ho',JSON.stringify(c))}catch(_){}}
  // 先确认带码的安装配置真的取得到、启动网址里确实带着码，再换；取不到（接口 404 / 抖动）就保持原样——换成坏的会把「添加到主屏幕」弄坏
  if(hoHref()==='/api/manifest?h='+encodeURIComponent(c.code)){HO_READY=true;return true}   // 页面一打开就同步写好了（或上次已换好）：不用再探测
  try{const r=await fetch('/api/manifest?h='+encodeURIComponent(c.code),{cache:'no-store'});if(!r.ok)return false;const m=await r.json();if(!m||typeof m.start_url!=='string'||m.start_url.indexOf('h='+c.code)<0)return false}catch(_){return false}
  if(!ME||ME.id!==me)return false;
  hoLink(c.code);return true}
// 用户打开「添加到主屏幕」步骤页的那一刻最要紧：iOS 用的是页面打开时读到的安装配置（HO_AT_LOAD）。它如果不是现在有效的这一份
//   （刚登录还没缓存过码、或缓存的码刚被核对出已作废换了新的），就刷新一次——刷新后页面头部会同步写好——并自动回到步骤页。同一个标签页只刷新一次，不会循环
function hoGuide(){hoPrep().then(ok=>{if(!ok||!HO_READY)return;
  if(hoHref()===HO_AT_LOAD){try{sessionStorage.removeItem('nbq_ho_rl')}catch(_){}return}
  try{if(sessionStorage.getItem('nbq_ho_rl')==='1')return;sessionStorage.setItem('nbq_ho_rl','1');sessionStorage.setItem('nbq_a2hs_go','1')}catch(_){return}
  hoReload('')}).catch(()=>{})}
// 刚登录完、还停在验证码页（用户没动手）：iPhone Safari 第一次登录，页面打开时的安装配置不带码，iOS 之后不会再读——所以趁这一下就刷新一次，
//   让用户不用「关标签页重开」也能直接添加到主屏幕。藏在「登录中」本来就有的等待里：要码最多等 1.5 秒（超时 / 要不到就不刷新，退回原来的行为）；
//   落点和登录态不变（hoReload），读完数据补一句「欢迎回来」（hoBack）。接着要做别的事（AUTH.next）的登录不刷新，那条路由 hoGuide 兜底。同一个标签页只刷新一次
async function hoLoginReload(msg){
  try{if(sessionStorage.getItem('nbq_ho_rl')==='1')return false}catch(_){return false}
  const ok=await Promise.race([hoPrep(),new Promise(r=>setTimeout(()=>r(false),1500))]).catch(()=>false);
  if(!ok||!HO_READY||hoHref()===HO_AT_LOAD)return false;
  try{sessionStorage.setItem('nbq_ho_rl','1')}catch(_){return false}
  hoReload(msg||'欢迎回来');return true}
// 打开页面时本机缓存的码已被核对出作废（桌面图标把它用掉了、或别处退出作废）→ 已换了新码，但 iOS 读的是页面打开那一刻写进安装配置的旧码：
//   这时直接用 Safari 自带分享添加，图标里是旧码，打开必然「没能自动登录」（11-15 真机）。所以刚打开就静默刷新一次，让加载时读到的就是新码。只在「加载时带的是码、现在换了」时刷新；同一个标签页只刷新一次
function hoStaleReload(){
  if(hoHref()===HO_AT_LOAD){try{sessionStorage.removeItem('nbq_ho_rl')}catch(_){}return false}   // 刷新后必然相等：清掉「已刷新」标记，这个标签页之后再有变化还能再刷（不会循环：刷新后加载时带的就是现在这份）
  if(!/^\/api\/manifest\?h=/.test(HO_AT_LOAD)||!HO_READY||HO_CLEARED)return false;
  if(typeof AUTH!=='undefined'&&AUTH&&AUTH.next)return false;   // 登录后还有事要接着做：刷新会丢
  if(document.querySelector('#sheet.show,.sheet.show')||(typeof UI!=='undefined'&&UI&&UI.detail))return false;   // 正在看别的 / 填别的：不打断（hoGuide 兜底）
  if(document.querySelector('.cxsheet,.cx-web .cx-r'))return false;   // 正在看聊天（#304）
  {const e=document.activeElement;if(e&&(/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)||e.isContentEditable))return false}   // 输入框有焦点：不打断打字（#304）
  try{if(sessionStorage.getItem('nbq_ho_rl')==='1')return false;sessionStorage.setItem('nbq_ho_rl','1')}catch(_){return false}
  hoReload('');return true}
// 自己发起的整页刷新要让人几乎看不出来（11-29 用户反馈「登录后乱跳」）：刷新前存好登录快照、记下停在哪个标签页和要补的话；
//   启动第一步就打开那一页（pwa 0290 调 hoReturnTab，只用一次）；读完数据后 hoBack 只补提示，**绝不换页**——这期间用户可能已经点到别处
//   location.reload() 到页面真正卸载还有一小段，启动时的第二次读取可能正好这时回来：它调的 hoBack / hoResume 不能把留给下一页的标记用掉（#1287，以前回到首页）
let HO_LEAVING=false;
function hoReload(msg){HO_LEAVING=true;try{sessionStorage.setItem('nbq_ho_back',JSON.stringify({at:Date.now(),tab:typeof UI!=='undefined'&&UI.tab||'',msg}))}catch(_){}
  if(typeof nbqSnapSave==='function')nbqSnapSave();location.reload()}
function hoMark(){let b=null;try{b=JSON.parse(sessionStorage.getItem('nbq_ho_back')||'null')}catch(_){}
  return b&&Date.now()-b.at<6e4?b:null}   // 刷新后没能进到已登录（新号码 / 出错）残留的标记：过一分钟就作废（#304）
function hoReturnTab(){const b=hoMark(),t=b&&['disc','mine','side','notif','me'].includes(b.tab)?b.tab:'';
  if(t)try{sessionStorage.setItem('nbq_ho_back',JSON.stringify(Object.assign({},b,{tab:''})))}catch(_){}return t}
function hoBack(){if(HO_LEAVING)return;const b=hoMark();try{sessionStorage.removeItem('nbq_ho_back')}catch(_){}if(b&&b.msg)toast(b.msg)}
function hoResume(){if(HO_LEAVING)return;try{if(sessionStorage.getItem('nbq_a2hs_go')!=='1')return;sessionStorage.removeItem('nbq_a2hs_go')}catch(_){return}if(typeof openA2HS==='function')openA2HS()}
let PN_AUTH=null;
{if(typeof AN_BUILD!=='undefined'&&AN_BUILD==='pwa'&&typeof openAuth==='function'){const _oa=openAuth;
  openAuth=function(next,why){
    let seen=false;try{seen=sessionStorage.getItem('nbq_a2hs_first')==='1'}catch(_){}
    if(!seen&&!(typeof a2hsAdded==='function'&&a2hsAdded())&&(typeof a2pGate!=='function'||!a2pOn()||a2pGate('gate'))&&typeof NBQ_NET!=='undefined'&&NBQ_NET&&typeof ENV!=='undefined'&&ENV==='safari'&&typeof a2hsKind==='function'&&a2hsKind()==='ios_safari'){
      PN_AUTH={next,why};
      if(typeof a2hsV2==='function'&&a2hsV2()){openA2HS(true);return}   // 新引导：演示屏没有按钮，下滑 / 点遮罩 = 先在浏览器里用（sheetBack 由 a2hsScreen 挂，别在这里覆盖）；hoGuide 和 a2hs_open 埋点都在 openA2HS 里
      openSheet(`<div class="center"><div class="sh-t">先添加到主屏幕，再登录</div><p class="sh-s">请从桌面图标打开后登录。</p></div>
      <button class="btn btn-p" data-a="a2hs">添加到主屏幕</button><div style="height:8px"></div><button class="btn btn-s" data-a="authAnyway">先在浏览器里用</button>`);UI.sheetBack=gateDismiss;return}
    return _oa.call(this,next,why)}}}
// 主屏幕 App 里登录完（没有接着要做的事）：一步开通知。只问一次；系统弹窗只在用户点了「开启通知」之后出现
// 问的节奏（新引导开关开时；11-27）：旧规则是「一辈子只问一次」，点了「以后再说」就再也看不到——但用户多半只是当时没空，不是不要。
//   改成：最多问 3 次、两次之间隔 3 天；被别的弹层 / 球局详情挡住时不算问过，稍后重试（旧版是直接丢掉这次机会，之后再没有入口）。已开启 / 被系统拒绝的人不会走到这里
const PN_ASK_KEY='nbq_push_ask';
function pnAskState(){let s=null;try{s=JSON.parse(localStorage.getItem(PN_ASK_KEY)||'null')}catch(_){}
  if(s&&typeof s.n==='number')return s;let old=null;try{old=localStorage.getItem('nbq_push_asked')}catch(_){}return{n:old==='1'?1:0,at:0}}
function pnAskDue(){if(!pnV2()){try{return localStorage.getItem('nbq_push_asked')!=='1'}catch(_){return false}}
  const s=pnAskState();return s.n===0||(s.n<3&&Date.now()-s.at>=3*864e5)}
function pnAskMark(){const n=pnAskState().n+1;try{localStorage.setItem('nbq_push_asked','1');localStorage.setItem(PN_ASK_KEY,JSON.stringify({n,at:Date.now()}))}catch(_){return false}return true}   // 先算好 n 再写：旧键一写，pnAskState 就会把它当成「已问过 1 次」，第一次问就记成 2
// N4（提示系统梳理 §12）：一次打开（冷启动）里，自动弹出的系统权限引导（定位 / 推送）最多 1 个；后到的当次放弃，下次启动再判。用户自己点的入口不受限。开关 NBQ_SYS_BUDGET_ON，关 = 与原来一字不差
//   默认开（12-13 所有者拍板上线，真机回执 prompt-n3n4-device-check）；本机 nbq_ff_sys_budget=1 / 0 强制开 / 关
const NBQ_SYS_BUDGET_ON=nbqFF('NBQ_SYS_BUDGET_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_sys_budget');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());
let NBQ_SYS_ASKED=false;
function nbqSysTake(){if(NBQ_PROMPT_COORD_ON){if(NBQ_PROMPT.held||NBQ_PROMPT.sysUsed)return false;NBQ_PROMPT.sysUsed=NBQ_SYS_ASKED=true;return true}   // T6 推送片：协调器开时 N4 名额并进协调器的 sysUsed（不看 N4 开关，系统权限一次打开最多 1 个）；有提示占着时也不给（#1534 复核）
  if(!NBQ_SYS_BUDGET_ON)return true;if(NBQ_SYS_ASKED)return false;NBQ_SYS_ASKED=true;return true}
let PN_RT=0,PN_RT_T=null;   // 被挡住后的重试：最多 6 次、每次隔 15 秒，同一时刻只挂一个定时器
// N3（提示系统梳理 §12）：被挡住就放弃当次、下次启动再判，不在挡住它的弹层（如定位）一关就补位——否则「定位 → 推送」两个系统权限会连发。开关 NBQ_PN_NORETRY_ON，关 = 与原来一字不差（15 秒重试）
//   默认开（12-13 所有者拍板上线，真机回执 prompt-n3n4-device-check）；本机 nbq_ff_pn_noretry=1 / 0 强制开 / 关
const NBQ_PN_NORETRY_ON=nbqFF('NBQ_PN_NORETRY_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_pn_noretry');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());
function pnRetry(){if(NBQ_PN_NORETRY_ON||PN_RT_T||PN_RT>=6)return;PN_RT++;PN_RT_T=setTimeout(()=>{PN_RT_T=null;pnAfterLogin()},15000)}
function pnAfterLogin(){if(typeof AN_BUILD==='undefined'||AN_BUILD!=='pwa'||!ME||typeof ENV==='undefined'||ENV!=='pwa'||pushState()!=='ask')return;
  if(!pnAskDue())return;
  if(pnV2()&&'Notification'in window&&Notification.permission==='granted')return;   // 已经允许过：订阅有没有连上交给启动时的静默补订阅（nbqPushHeal），不再弹询问（订阅状态还没读到时 pushState 会暂时说「还没开」）
  const typing=(()=>{const e=document.activeElement;return!!e&&(/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)||e.isContentEditable)})();   // 正在打字 / 看聊天：启动后 5 秒的自动询问不能打断（同 hoStaleReload 的判断，#304）
  if(document.querySelector('#sheet.show,.sheet.show')||(typeof UI!=='undefined'&&UI.detail)||(pnV2()&&(typing||document.querySelector('.cxsheet,.cx-web .cx-r')))){if(pnV2())pnRetry();return}   // 正在看别的：不打断（新引导：稍后再来）
  if(NBQ_PROMPT_COORD_ON){if(!nbqPromptTake({id:'push_auto',level:2}).ok)return}   // T6 推送片（#1430）：协调器开时问它：引导条 / 别的提示占着、这次已放过系统权限 → 放弃当次，不算问过、不补位；关弹层时让出名额（下面 closeSheet）
  else if(NBQ_SYS_BUDGET_ON&&NBQ_SYS_ASKED)return;   // N4：这次打开已经放过一个系统权限引导（如定位）：放弃当次，不算问过
  if(!pnAskMark()){nbqPromptRelease('push_auto');return}   // 本机存储写不进：让出 held，系统权限名额不退（协调器规则「预算不退」），这次打开不再问定位
  if(!NBQ_PROMPT_COORD_ON)nbqSysTake();
  window.PUSH_FROM='login';
  if(pnV2()){openSheet(`<div class="a2v"><h2 class="a2v-t sm">球友回复，马上知道</h2>${pnSampleHTML()}</div>
  <button class="btn btn-p" data-a="enablePush">开启通知</button><div style="height:8px"></div><button class="btn btn-s" data-a="close">以后再说</button>`);return}
  openSheet(`<div class="center"><div class="bigic" style="background:var(--gs);color:var(--g)"><svg><use href="#i-bell"/></svg></div><div class="sh-t">开启通知</div><p class="sh-s">有人申请、同意或回复你时，第一时间告诉你。</p></div>
  <button class="btn btn-p" data-a="enablePush">开启通知</button><div style="height:8px"></div><button class="btn btn-s" data-a="close">以后再说</button>`)}
if(typeof closeSheet==='function'){const _cs=closeSheet;closeSheet=function(){try{return _cs.apply(this,arguments)}finally{nbqPromptSheetGone()}}}   // 推送询问、定位询问关掉（以后再说 / 划掉 / 开完 / 点遮罩）让出协调器名额；没占着时什么也不做
// 弹层真的收起了才让出（T6 情境片，#1535 复核建议）：走 UI.sheetBack 返回上一层、或只关了盖在上面的登录整页时，底下的询问还开着，名额不让。直接摘 show 的两处（0261 资料页、下面 authAnyway）也调这里
function nbqPromptSheetGone(){const s=document.getElementById('sheet');if(s&&s.classList.contains('show'))return;nbqPromptRelease('push_auto');nbqPromptRelease('geo_auto');nbqPromptRelease('avail_nudge')}
// 新风格（开关 NBQ_A2HS2_ON，脚本在 pwa/0265；调用时才读，不在加载期碰后面才定义的 const）
function pnV2(){try{return typeof NBQ_A2HS2_ON!=='undefined'&&!!NBQ_A2HS2_ON}catch(_){return false}}
// 锁屏通知的样子（假的一条，叠一层暗示「还有更多」）：让用户看到「开了之后手机上会出现什么」，比一段解释更有说服力
function pnSampleHTML(){return `<div class="pn-ban" aria-hidden="true"><i></i><div class="pn-b1"><img src="/icons/icon-180.png" alt=""><div><p><b>南伴球</b><em>现在</em></p><span>Sam 同意了一起打球，周六 9:00 见</span></div></div></div>`}
let A2P_GATE_SKIP=false;   // 给埋点读（0400 的 login_open 带 gate:'skip'），读完清掉
// 拦截弹层被划掉 / 点遮罩 = 按「以后再说」记一次，同一次打开里不再弹（#829 第 2 项）；点按钮进下一屏会重置 sheetBack，不会走到这里
function gateDismiss(){PN_AUTH=null;try{sessionStorage.setItem('nbq_a2hs_first','1')}catch(_){}if(typeof a2pLater==='function')a2pLater();UI.sheetBack=null;closeSheet()}
function authAnyway(){A2P_GATE_SKIP=true;if(typeof a2pLater==='function')a2pLater();try{sessionStorage.setItem('nbq_a2hs_first','1')}catch(_){}const p=PN_AUTH||{};PN_AUTH=null;
  {const sh=document.getElementById('sheet'),bg=document.getElementById('sbg');if(sh&&sh.classList.contains('show')){UI.sheetBack=null;if(typeof sbaBlur==='function')sbaBlur();sh.classList.remove('show');if(bg)bg.classList.remove('show');nbqPromptSheetGone()}}   // 登录整页（NbqFlow）是盖在 #sheet 上面打开的、不会替换它：不先收起，登录完成整页一关，引导弹层又露出来盖住「我的」（11-27 真机）。直接收起，不走 closeSheet（它会记「放弃登录」）
  openAuth(p.next,p.why)}
// 已登录的人每次启动读入后，也看一眼「是不是该问」（5 秒后，让他先看到页面）：覆盖「登录早就完成、之后才有这个引导」「上次点了以后再说，隔了 3 天」的人。pnAfterLogin 自己判断条件，不满足直接返回
if(typeof nbqPushState==='function'){const _ps=nbqPushState;nbqPushState=function(){const r=_ps.apply(this,arguments);if(pnV2())setTimeout(()=>pnAfterLogin(),5000);return r}}
