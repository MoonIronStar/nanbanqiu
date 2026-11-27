/* ===== 添加到桌面：入口接线（#307 第 3 步）。规则在 0262（纯函数），本文件只接线，不加规则 =====
 * 开关 NBQ_A2HS_POLICY_ON：正式站默认关，关时所有入口与原来一字不差；测试环境开；任何设备可用 localStorage nbq_ff_a2hs_policy=1 单独打开。
 * 状态：本机 nbq_a2hs_v2（JSON）与服务器 ME.a2hs 每次读时合并（nbqA2hsMerge：取更多 / 更新，登录前后不回退）；旧键 nbq_a2hs_ok / nbq_a2hs_at 只读迁移（不删；开着时 ok 仍双写，关开关能回到旧行为）。
 * 事件：被动提示出现→shown · 以后再说 / 先在浏览器里用→dismiss · 好的 / 我已添加→claim。先写本机，登录用户再 POST /api/me/a2hs，用服务器返回覆盖 ME.a2hs。
 * 同一个页面会话里，入口画面会重画很多次：a2pAllow 对每个入口只判一次、只记一次 shown，之后重画沿用同一结果（点了「以后再说 / 好的」才清掉）。 */
const NBQ_A2HS_POLICY_ON=nbqFF('NBQ_A2HS_POLICY_ON',(()=>{if(typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging')return true;try{return localStorage.getItem('nbq_ff_a2hs_policy')==='1'}catch(_){return false}})());
const A2P={session:false,grant:{}};
const a2pOn=()=>NBQ_A2HS_POLICY_ON;
function a2pLocal(){let r=null;try{r=JSON.parse(localStorage.getItem('nbq_a2hs_v2')||'null')}catch(_){}
  if(r&&typeof r==='object')return r;
  r={};const ok=+a2hsGet('nbq_a2hs_ok')||0,at=+a2hsGet('nbq_a2hs_at')||0;
  if(ok>0){r.claimed_at=ok;r.claim_ttl_days=NBQ_A2HS_CLAIM_DAYS}if(at>0)r.last_passive_at=at;return r}
const a2pState=()=>nbqA2hsMerge(a2pLocal(),typeof ME!=='undefined'&&ME?ME.a2hs:null,Date.now());
function a2pDecide(entry){return nbqA2hsDecide({entry,env:ENV,kind:a2hsKind(),standalone:ENV==='pwa',hasInstallEvent:!!A2HS_EV,st:a2pState(),now:Date.now(),sessionShown:A2P.session})}
function a2pEvent(ev){const now=Date.now(),st=nbqA2hsApply(a2pState(),ev,now);
  try{localStorage.setItem('nbq_a2hs_v2',JSON.stringify(st))}catch(_){}
  if(ev!=='shown')A2P.grant={};
  if(typeof ME!=='undefined'&&ME){ME.a2hs=nbqA2hsApply(ME.a2hs,ev,now);   // 先乐观更新：否则「还没有」清掉的自述会被服务器旧值合并回来
    if(typeof NBQ_NET!=='undefined'&&NBQ_NET)NBQ_NET.post('/api/me/a2hs',{event:ev}).then(r=>{if(r&&r.ok&&r.data&&typeof ME!=='undefined'&&ME)ME.a2hs=r.data}).catch(()=>{})}
  return st}
function a2pAllow(entry){if(A2P.grant[entry])return A2P.grant[entry];
  const d=a2pDecide(entry);if(d.show){A2P.grant[entry]=d;A2P.session=true;a2pEvent('shown')}return d}
// 入口统一问法：开关关 = 照旧显示；开 = 问决策函数（被动入口各调一次，显式入口 settings 用 a2pDecide）
const a2pGate=entry=>!a2pOn()||a2pAllow(entry).show;
const a2pAdded=()=>{const r=a2pDecide('card').reason;return r==='confirmed'||r==='claimed'};
// 用户点了「以后再说」「先在浏览器里用」：记一次 dismiss（开关关时什么都不记）
const a2pLater=()=>{if(a2pOn())a2pEvent('dismiss')};
// 微信里页面顶部的横条是静态 HTML（样式 .env-wechat .wxtip）：开关开且决策说不出时，给 <html> 加类把它藏起来；启动时判一次
function a2pWxBar(){if(!a2pOn()||ENV!=='wechat')return;if(!a2pAllow('wx').show)document.documentElement.classList.add('a2p-wx-off')}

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
