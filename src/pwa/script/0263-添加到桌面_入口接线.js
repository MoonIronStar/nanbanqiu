/* ===== 添加到桌面：入口接线（#307 第 3 步）。规则在 0262（纯函数），本文件只接线，不加规则 =====
 * 开关 NBQ_A2HS_POLICY_ON：正式站默认关，关时所有入口与原来一字不差；测试环境开；任何设备可用 localStorage nbq_ff_a2hs_policy=1 单独打开。
 * 状态：本机 nbq_a2hs_v2（JSON）与服务器 ME.a2hs 每次读时合并（nbqA2hsMerge：取更多 / 更新，登录前后不回退）；旧键 nbq_a2hs_ok / nbq_a2hs_at 只读迁移（不删；开着时 ok 仍双写，关开关能回到旧行为）。
 * 事件：被动提示出现→shown · 以后再说 / 先在浏览器里用→dismiss · 好的 / 我已添加→claim。先写本机，登录用户再 POST /api/me/a2hs，用服务器返回覆盖 ME.a2hs。
 * 同一个页面会话里，入口画面会重画很多次：a2pAllow 对每个入口只判一次、只记一次 shown，之后重画沿用同一结果（点了「以后再说 / 好的」才清掉）。 */
// 2026-11-27 所有者决定正式站默认开（与 NBQ_A2HS2_ON 一起开：规则管各入口的频率）；要旧行为：localStorage nbq_ff_a2hs_policy=0；出事：关 off_a2hs_policy
const NBQ_A2HS_POLICY_ON=nbqFF('NBQ_A2HS_POLICY_ON',(()=>{try{return localStorage.getItem('nbq_ff_a2hs_policy')!=='0'}catch(_){return true}})());
const A2P={session:false,grant:{},sup:{}};
const a2pOn=()=>NBQ_A2HS_POLICY_ON;
function a2pLocal(){let r=null;try{r=JSON.parse(localStorage.getItem('nbq_a2hs_v2')||'null')}catch(_){}
  if(r&&typeof r==='object')return r;
  r={};const ok=+a2hsGet('nbq_a2hs_ok')||0,at=+a2hsGet('nbq_a2hs_at')||0;
  if(ok>0){r.claimed_at=ok;r.claim_ttl_days=NBQ_A2HS_CLAIM_DAYS}if(at>0)r.last_passive_at=at;return r}
const a2pState=()=>nbqA2hsMerge(a2pLocal(),typeof ME!=='undefined'&&ME?ME.a2hs:null,Date.now());
// N2（提示系统梳理 §12，症状 A「图标里还提示放到桌面」的 H1 / H2）：「已装」多路信号合一，A2HS 的判断只问 nbqIsInstalled。
//   ENV（detectEnv）只认 display-mode: standalone / navigator.standalone；这里另认 fullscreen / minimal-ui / window-controls-overlay、
//   清单 start_url 带的 ?source=pwa、本机「这个容器里见过图标窗口」标记 nbq_seen_app、服务器 ME.installed。只用来不再提示「放到桌面」，不改 ENV（推送能力仍按 ENV）。
//   开关 NBQ_INSTALLED_ON：测试库预览站默认开、正式站默认关；本机 nbq_ff_installed=1 / 0 强制开 / 关；关 = 与原来一字不差（只认 ENV==='pwa'）
const NBQ_INSTALLED_ON=nbqFF('NBQ_INSTALLED_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_installed');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
function nbqIsInstalled(){const pwa=typeof ENV!=='undefined'&&ENV==='pwa';if(!NBQ_INSTALLED_ON)return pwa;
  let app=pwa;try{app=app||['standalone','fullscreen','minimal-ui','window-controls-overlay'].some(m=>matchMedia('(display-mode: '+m+')').matches)||navigator.standalone===true||/[?&]source=pwa(&|$)/.test(location.search)}catch(_){}
  try{if(app)localStorage.setItem('nbq_seen_app','1');else if(localStorage.getItem('nbq_seen_app')==='1')app=true}catch(_){}
  return app||(typeof ME!=='undefined'&&!!ME&&ME.installed===true)}
function a2pDecide(entry){return nbqA2hsDecide({entry,env:ENV,kind:a2hsKind(),standalone:ENV==='pwa'||nbqIsInstalled(),hasInstallEvent:!!A2HS_EV,st:a2pState(),now:Date.now(),sessionShown:A2P.session})}
function a2pEvent(ev){const now=Date.now(),st=nbqA2hsApply(a2pState(),ev,now);
  try{localStorage.setItem('nbq_a2hs_v2',JSON.stringify(st))}catch(_){}
  if(ev!=='shown')A2P.grant={};
  if(typeof ME!=='undefined'&&ME){ME.a2hs=nbqA2hsApply(ME.a2hs,ev,now);   // 先乐观更新：否则「还没有」清掉的自述会被服务器旧值合并回来
    if(typeof NBQ_NET!=='undefined'&&NBQ_NET)NBQ_NET.post('/api/me/a2hs',{event:ev}).then(r=>{if(r&&r.ok&&r.data&&typeof ME!=='undefined'&&ME){ME.a2hs=r.data;a2pWxBar()}}).catch(()=>{})}
  if(ev!=='shown')a2pWxBar();   // 在乐观更新 ME 之后再判横条；服务器返回覆盖后再判一次
  return st}
// 可观测（#808 D）：被策略挡下记 a2hs_suppressed(entry,reason)，每页面会话每「入口 + 原因」一次；in_app / desktop / bad_entry 不是策略在起作用（图标里、电脑上、写错名），不记。只在开关开时调用；只记被动入口 + 微信横条，显式入口（设置页）不记。
const A2P_QUIET=['in_app','desktop','bad_entry','ok'];
function a2pSuppressed(entry,reason){const k=entry+'|'+reason;if(A2P.sup[k]||A2P_QUIET.includes(reason))return;A2P.sup[k]=1;try{track('a2hs_suppressed',{entry,reason})}catch(_){}}
function a2pAllow(entry){if(A2P.grant[entry])return A2P.grant[entry];
  const d=a2pDecide(entry);if(d.show){A2P.grant[entry]=d;A2P.session=true;a2pEvent('shown');if(d.screen==='ask')try{track('a2hs_ask',{entry})}catch(_){}}else a2pSuppressed(entry,d.reason);return d}
// 入口统一问法：开关关 = 照旧显示；开 = 问决策函数（被动入口各调一次，显式入口 settings 用 a2pDecide）
const a2pGate=entry=>!a2pOn()||a2pAllow(entry).show;
const a2pAdded=()=>{if(ENV!=='pwa'&&nbqIsInstalled())return true;const r=a2pDecide('card').reason;return r==='confirmed'||r==='claimed'};   // N2：浏览器标签里但另有已装信号 = 已添加（文案改成「从桌面图标打开」）
// 用户点了「以后再说」「先在浏览器里用」：记一次 dismiss（开关关时什么都不记）
const a2pLater=()=>{if(a2pOn())a2pEvent('dismiss')};
// 微信里页面顶部的横条是静态 HTML（样式 .env-wechat .wxtip）：它是常驻入口 wxbar，只看「已确认 / 已自述」，不记 shown、不占预算（否则启动就把「申请已发送」的名额用掉）。
// 启动判一次；读到最新数据（nbqApply）和状态变化（a2pEvent）后再判，来回切换 <html> 上的类：已装用户快照旧了先闪出来，读回后收掉。
function a2pWxBar(){if(!a2pOn()||ENV!=='wechat')return;const d=a2pDecide('wxbar');if(!d.show)a2pSuppressed('wxbar',d.reason);document.documentElement.classList.toggle('a2p-wx-off',!d.show)}
// 「桌面上已经有了」出口（引导「为什么」屏 / 「先用 Safari 打开」屏 / 微信遮罩）：记自述 180 天（ask_yes），关掉弹层与遮罩。
// 为什么需要：iPhone 上 Safari / 桌面图标 / 微信的存储互不相通，已装用户换环境会被当新人再教一遍，可能放出第二个图标。
function a2pHave(){if(a2pOn())a2pEvent('ask_yes');UI.sheetBack=null;closeSheet();   // 同 a2hsDone：确认不是「以后再说」
 const g=document.getElementById('wxg');if(g)g.hidden=true;toast('好的，从桌面图标打开，登录信息都在');if(typeof render==='function')render()}
const a2pHaveBtn=cls=>a2pOn()?`<button class="${cls}" data-a="a2hsHave">桌面上已经有了</button>`:'';

// 从桌面图标打开且已登录：告诉服务器「这台设备确实装好了」（confirm）。不依赖任何开关、不依赖埋点（关了使用数据的用户 /api/events 会整批丢掉，所以不能靠 sessions.standalone）。
// 每台设备每个账号只成功一次：成功才写本机标记 nbq_a2hs_cf（值 = 用户 id，同机换账号各发各的），失败 / 没网下次读到数据时再试；同一时刻只发一个请求；服务器已说 confirmed 就不发。
function a2pPost(u,b){return typeof NBQ_NET!=='undefined'&&NBQ_NET?NBQ_NET.post(u,b):null}   // 单独一个口，测试里可替换
function a2pConfirmInApp(){
  if(ENV!=='pwa'||typeof ME==='undefined'||!ME||A2P.cfBusy)return;
  if(typeof NBQ_STALE!=='undefined'&&NBQ_STALE)return;   // 还在用快照里的旧数据：等读回最新的再说
  if(ME.a2hs&&ME.a2hs.confirmed===true)return;
  try{if(localStorage.getItem('nbq_a2hs_cf')===String(ME.id))return}catch(_){}
  const pr=a2pPost('/api/me/a2hs',{event:'confirm'});if(!pr)return;   // 演示模式没有网络层：不发
  A2P.cfBusy=true;const uid=ME.id;
  pr.then(r=>{A2P.cfBusy=false;
    if(!r||!r.ok)return;
    try{localStorage.setItem('nbq_a2hs_cf',String(uid))}catch(_){}
    if(typeof ME!=='undefined'&&ME&&ME.id===uid)ME.a2hs=r.data&&typeof r.data==='object'?r.data:nbqA2hsApply(ME.a2hs,'confirm',Date.now())
  }).catch(()=>{A2P.cfBusy=false})}
// 安卓：用户点了系统「安装」或浏览器告诉我们装好了 → 记「自述已添加」（只在策略开关开时记，和其他自述入口一致）
function a2pAndroidInstalled(){if(a2pOn())a2pEvent('ask_yes')}
// 在 Safari 里打开设置：服务器可能刚在图标里记了 confirm，而本页数据是快照 / 几分钟前读的（真机 11-27：要等约 5 分钟才显示「已添加」）。
// 所以打开设置时、还没 confirmed 就强制重读一次（30 秒内最多一次），读到了就把设置面板重画。
function a2pRecheck(){
  if(ENV==='pwa'||typeof ME==='undefined'||!ME||(ME.a2hs&&ME.a2hs.confirmed===true))return;
  if(typeof nbqFresh!=='function'||Date.now()-(A2P.rc||0)<30000)return;
  A2P.rc=Date.now();
  nbqFresh(true).then(ok=>{if(!ok||typeof ME==='undefined'||!ME||!ME.a2hs||ME.a2hs.confirmed!==true)return;
    const h=document.querySelector('#sheet.show .sh-t');if(h&&h.textContent==='设置')openSheet(settingsHTML(),true)}).catch(()=>{})}
