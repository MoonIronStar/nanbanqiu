/* ===== 提醒系统 v2 接线（方案 docs/design/提醒系统v2_方案.md）：规则在 shared 0495-旅程决定（纯函数），本文件只取快照、弹、记 =====
 * 开关 NBQ_JOURNEY_ON 关时本文件什么都不改（pnAfterLogin / pushNudgeHTML 原样透传，定位照旧自动问，发现页没有那一行）。
 * 账号级次数：user_prompt_state（随 /api/me 的 ME.prompts 返回）与本机 nbq_jn_prompts 每次读时合并；读不到 = 用本机，仍读不到就少打扰。
 * 「放到桌面」出不出仍归 0262（a2pDecide / a2pAllow），这里不复制规则。 */
const JN={geo:'unknown',shown:false,nudge:false,asked:false,opens:0,tries:0};
function nbqJnOpens(){if(JN.opens)return JN.opens;let n=0;try{n=+localStorage.getItem('nbq_jn_opens')||0;
    if(!sessionStorage.getItem('nbq_jn_open')){n++;localStorage.setItem('nbq_jn_opens',String(n));sessionStorage.setItem('nbq_jn_open','1')}}catch(_){n=1}   // 同一个标签页里刷新不算第二次打开
  return JN.opens=n||1}
// 本机记录记着是哪个账号的：换账号不沿用（匿名时记的带给第一个登录的账号）
const nbqJnLocal=()=>{try{const v=JSON.parse(localStorage.getItem('nbq_jn_prompts')||'null');return v&&typeof v==='object'&&!(v.uid&&typeof ME!=='undefined'&&ME&&v.uid!==ME.id)?v:{}}catch(_){return{}}};
// 开关打开前本机问过几次通知（nbq_push_ask）并进来：问满的人不重新问
const nbqJnOld=id=>{if(id!=='push'||typeof pnAskState!=='function')return null;const s=pnAskState();return{shown_count:s.n,last_shown_at:s.at||null}};
const nbqJnHist=id=>nbqJnMerge(nbqJnMerge(nbqJnLocal()[id],nbqJnOld(id),Date.now()),typeof ME!=='undefined'&&ME&&ME.prompts?ME.prompts[id]:null,Date.now());
// 记一次：id = push / geo；先写本机和 ME（乐观），登录用户再报服务器，用返回值覆盖
function nbqJnEvent(id,ev){const now=Date.now(),next=nbqJnApply(nbqJnHist(id),ev,now);
  try{const l=nbqJnLocal();l[id]=next;if(typeof ME!=='undefined'&&ME)l.uid=ME.id;localStorage.setItem('nbq_jn_prompts',JSON.stringify(l))}catch(_){}
  if(typeof ME!=='undefined'&&ME){ME.prompts={...ME.prompts,[id]:next};const uid=ME.id;
    if(typeof NBQ_NET!=='undefined'&&NBQ_NET)NBQ_NET.post('/api/me/prompts',{prompt:id,event:ev}).then(r=>{if(r&&r.ok&&r.data&&typeof ME!=='undefined'&&ME&&ME.id===uid)ME.prompts=r.data}).catch(()=>{})}}
const nbqJnTrack=(id,action)=>{try{track('prompt_action',{id,action,open:NBQ_PROMPT_OPEN})}catch(_){}};
const nbqJnAutoAt=()=>{let t=0;try{t=+localStorage.getItem('nbq_jn_auto')||0}catch(_){}return Math.max(t,nbqJnHist('push').last_shown_at||0)};
function nbqJnBusy(){const e=document.activeElement;
  return !!((e&&(/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)||e.isContentEditable))||document.querySelector('#sheet.show,.sheet.show,.cxsheet,.cx-web .cx-r')||UI.detail||(typeof nbqIntroShowing==='function'&&nbqIntroShowing()))}
function nbqJnState(moment){const env=ENV,kind=typeof a2hsKind==='function'?a2hsKind():'';
  return{env,kind,installed:env==='pwa'||nbqIsInstalled(),loggedIn:!!ME,push:pushState(),geo:JN.geo,moment,opens:nbqJnOpens(),
    isDeepLink:!!(typeof NBQ_INTRO!=='undefined'&&NBQ_INTRO.deep)||!!(typeof NBQ_PUSH_N!=='undefined'&&(NBQ_PUSH_N||NBQ_PUSH_T)),
    busy:nbqJnBusy(),a2hsOk:!a2pOn()||a2pDecide('card').show,pushHist:nbqJnHist('push'),lastAutoAt:nbqJnAutoAt(),shownThisOpen:JN.shown}}
// 定位已授权但账号上没记完成（启动探测时账号还没读到）：读到后补记
function nbqJnGeoSync(){if(JN.geo==='granted'&&typeof ME!=='undefined'&&ME&&!(ME.prompts&&ME.prompts.geo&&ME.prompts.geo.done_at))nbqJnEvent('geo','done')}
// 自动弹出的「放到桌面」关掉：按钮、下滑、点遮罩在漏斗里只记一次
function nbqJnInstallDismiss(){if(!JN.inst)return;JN.inst=false;nbqJnTrack('install','dismiss')}
const nbqJnMarkAuto=()=>{JN.shown=true;try{localStorage.setItem('nbq_jn_auto',String(Date.now()))}catch(_){}};
function nbqJnPushSheet(){window.PUSH_FROM='login';
  openSheet(`<div class="a2v" data-jn="push"><h2 class="a2v-t sm">${NBQ_JN_COPY.push.soft.t}</h2>${pnSampleHTML()}</div>
  <button class="btn btn-p" data-a="enablePush">${NBQ_JN_COPY.push.soft.btn}</button><button class="a2v-l" data-a="jnLater">${NBQ_JN_COPY.push.soft.later}</button>`);
  UI.sheetBack=nbqJnLater}
// 「暂不」、下滑、点遮罩：记一次
function nbqJnLater(){nbqJnEvent('push','dismiss');nbqJnTrack('push','dismiss');UI.sheetBack=null;closeSheet()}
// 打开应用后（自动）最多做一件事
function nbqJnOpen(){
  if(!NBQ_JOURNEY_ON||typeof AN_BUILD==='undefined'||AN_BUILD!=='pwa')return;
  if(typeof NBQ_STALE!=='undefined'&&NBQ_STALE){if(JN.tries++<3)setTimeout(nbqJnOpen,3000);return}   // 还在用快照里的旧数据：等读回最新的
  if(navigator.onLine===false)return;   // 离线：账号级次数读写都不成，少打扰
  nbqJnGeoSync();if(JN.shown)return;
  const d=nbqJourney(nbqJnState('open'),Date.now());
  if(d.surface!=='sheet'||(d.step!=='install'&&d.step!=='push'))return;
  if(d.step==='push'&&nbqNotifSnap().perm==='granted')return;   // 已经允许过：订阅交给静默补订阅
  if(!(d.step==='push'?nbqPromptTake({id:'push_auto',level:2}):nbqPromptTake({id:'jn_install',level:3})).ok)return;
  if(d.step==='push'){nbqJnMarkAuto();nbqJnEvent('push','shown');nbqJnTrack('push','shown');nbqJnPushSheet();return}
  if(a2pOn()&&!a2pAllow('card').show){nbqPromptRelease('jn_install');return}
  nbqJnMarkAuto();nbqJnTrack('install','shown');JN.inst=true;openA2HS();if(!UI.sheetBack)UI.sheetBack=a2hsDismiss}
if(typeof pnAfterLogin==='function'){const _pn=pnAfterLogin;pnAfterLogin=function(){return NBQ_JOURNEY_ON?nbqJnOpen():_pn.apply(this,arguments)}}
// 申请 / 邀约 / 发布后嵌在页面里的那张卡：通知这一格按账号级次数出；被系统拒绝的不在这里催（通知页有常驻条）
if(typeof pushNudgeHTML==='function'){const _pn=pushNudgeHTML;pushNudgeHTML=function(why){
  if(!NBQ_JOURNEY_ON||!ME)return _pn.apply(this,arguments);
  const st=pushState();if(st==='denied')return'';
  if(st!=='ask')return _pn.apply(this,arguments);
  if(!JN.nudge&&!nbqJnPushDue(nbqJnHist('push'),Date.now()))return'';   // 同一次打开里同一张卡重画照放，不重复算
  const h=_pn.apply(this,arguments);if(h&&!JN.nudge){JN.nudge=true;nbqJnEvent('push','shown');nbqJnTrack('push','shown')}return h}}
// ---- 定位：不自动弹，发现页放一行，点「地图」时才问 ----
const nbqJnGeoRowHTML=()=>NBQ_JOURNEY_ON&&nbqGeoRow({geo:JN.geo,source:LOC.source})?'<button class="jn-geo" data-a="jnGeo"><svg><use href="#i-nav"/></svg>用我的位置排序</button>':'';
function nbqJnGeoAsk(){if(Date.now()-(JN.geoAt||0)<1500)return;JN.geoAt=Date.now();   // 连点不重复请求
  JN.geoWait=true;nbqJnEvent('geo','shown');nbqJnTrack('geo','shown');nbqJnTrack('geo','primary');toast('正在定位…');requestLocation()}
function nbqJnGeoProbe(){const set=s=>{if(s===JN.geo)return;JN.geo=s;if(s==='granted')nbqJnEvent('geo','done');if(UI.tab==='disc')render()};
  try{if(navigator.permissions&&navigator.permissions.query)navigator.permissions.query({name:'geolocation'}).then(p=>{set(p.state);p.onchange=()=>set(p.state)}).catch(()=>{})}catch(_){}}
// 点「地图」：按距离看球场的时候问一次（每次打开最多一次；被拒过只给指引）
function nbqJnNearTap(){if(!NBQ_JOURNEY_ON||JN.asked||LOC.source==='gps')return;
  const d=nbqJourney({...nbqJnState('near_tap')},Date.now());if(d.step!=='geo')return;JN.asked=true;
  if(d.reason==='geo_denied'){openGeoDenied();return}
  nbqJnEvent('geo','shown');nbqJnTrack('geo','shown');openLocSheet()}
document.addEventListener('click',e=>{if(!NBQ_JOURNEY_ON||!e.target.closest)return;
  if(e.target.closest('[data-mode="map"]')){setTimeout(nbqJnNearTap,0);return}
  if(e.target.closest('#sheet [data-a="enablePush"]')&&document.querySelector('#sheet [data-jn="push"]')){UI.sheetBack=null;nbqJnTrack('push','primary')}   // 开启通知不是「暂不」：收弹层时别走 nbqJnLater
  else if(e.target.closest('#sheet [data-a="locAllow"]')&&JN.asked){JN.geoWait=true;nbqJnTrack('geo','primary')}
  else if(e.target.closest('#sheet [data-a="a2hsGo"],#sheet [data-a="a2hsDone"]')){JN.inst=false;nbqJnTrack('install','primary')}
  else if(e.target.closest('#sheet [data-a="a2hsLater"]'))nbqJnInstallDismiss()},true);
if(typeof a2hsDismiss==='function'){const _ad=a2hsDismiss;a2hsDismiss=function(){nbqJnInstallDismiss();return _ad.apply(this,arguments)}}
// 用户点了才问、拿到定位：记完成
if(typeof setLoc==='function'){const _sl=setLoc;setLoc=function(lat,lng,label,source){const r=_sl.apply(this,arguments);
  if(NBQ_JOURNEY_ON&&source==='gps'&&JN.geoWait){JN.geoWait=false;nbqJnEvent('geo','done');nbqJnTrack('geo','done')}return r}}
// 文案：微信顶部黄条按系统说清去哪个浏览器（安卓没有 Safari），去掉装饰；图标预载，弹层出来时不闪
function nbqJnCopy(){document.documentElement.classList.add('jn-on');
  const and=/Android|HarmonyOS|OpenHarmony/i.test(navigator.userAgent||'');   // a2vAndroid 在后面的 0265 才定义，加载时不能取
  document.querySelectorAll('.wxtip').forEach(e=>{e.innerHTML=NBQ_JN_COPY.wxbar[and?'android':'ios']+'<b>怎么打开 ›</b>'});
  ['/icons/icon-180.png'].forEach(u=>{const i=new Image();i.src=u})}
if(NBQ_JOURNEY_ON){nbqJnCopy();nbqJnOpens();setTimeout(nbqJnGeoProbe,0);setTimeout(nbqJnOpen,5000)}
