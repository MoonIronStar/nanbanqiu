/* ===================== 触达全链路监控（方案 docs/design/触达全链路监控_方案.md）=====================
 * 只观察，不改页面、不改任何提示的行为：每个浮层 / 条 / 卡「该出没出（原因）→ 真的出现在屏上 → 点了主按钮 / 暂不 → 目标状态变化」。
 *   事件 touch {t, s:shown|primary|dismiss|blocked, i, a, r, c} · touch_state {k:push_perm|geo_perm|installed, v}（只在变化时发）。达成、归因、流失在数据库里算。
 *   关了「使用数据」的人 track 自己不发，这里连状态缓存也不记。出错只吞掉：监控坏了不能影响任何功能。
 * 开关 NBQ_REACH_ON：测试库预览站默认开、正式站默认关；本机 nbq_ff_reach=1 / 0 强制开 / 关。
 * 新增浮层 / 条 / 卡：在 NBQ_REACH_SURFACES 加一行 + reach_touch_defs 加一行（tests/static/reach_registry 守着）。 */
const NBQ_REACH_ON=nbqFF('NBQ_REACH_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_reach');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
// sheet: 在底部弹层里（关掉且没点主按钮 = 暂不）；其余是页面里的条 / 卡（真的在屏上才算出现，每次打开记一次）
const NBQ_REACH_SHEET_A2HS='[class~="a2v"],[class~="a2d"],[class~="a2steps"],[data-a="a2hsGo"],[data-a="a2hsDone"]';   // iPhone 演示屏没有按钮，只认内容
const NBQ_REACH_SURFACES=[
  {id:'push_denied',sheet:1,find:s=>s.querySelector('[data-a="pushRecheck"]'),primary:'[data-a="pushRecheck"]',dismiss:'[data-a="close"]'},
  {id:'geo_denied',sheet:1,find:s=>s.querySelector('[data-a="geoRecheck"]'),primary:'[data-a="geoRecheck"]',dismiss:'[data-a="locPick"]'},
  {id:'geo_sheet',sheet:1,find:s=>s.querySelector('.lc-priv'),primary:'[data-a="locAllow"]',dismiss:'[data-a="locPick"]'},
  {id:'applied_cta',sheet:1,find:s=>NBQ_REACH.applied&&s.querySelector('.bigic')&&s.querySelector('[data-a="enablePush"],[data-a="a2hs"],[data-a="wxguide"]'),primary:'[data-a="enablePush"],[data-a="a2hs"],[data-a="wxguide"]',dismiss:'[data-a="close"],[data-a="closeModal"]'},
  {id:'push_sheet',sheet:1,find:s=>!NBQ_REACH.applied&&[...s.querySelectorAll('[data-a="enablePush"]')].find(b=>!b.closest('.pushcard')),primary:'[data-a="enablePush"]',dismiss:'[data-a="jnLater"],[data-a="close"]'},
  {id:'a2hs_gate',sheet:1,find:s=>NBQ_REACH.gate&&s.querySelector(NBQ_REACH_SHEET_A2HS),primary:'[data-a="a2hsGo"],[data-a="a2hsDone"],[data-a="a2hsLink"]',dismiss:'[data-a="a2hsLater"],[data-a="authAnyway"],[data-a="close"]'},
  {id:'a2hs_sheet',sheet:1,find:s=>!NBQ_REACH.gate&&s.querySelector(NBQ_REACH_SHEET_A2HS),primary:'[data-a="a2hsGo"],[data-a="a2hsDone"],[data-a="a2hsLink"]',dismiss:'[data-a="a2hsLater"],[data-a="close"]'},
  {id:'web_phone_card',sel:'.pushcard[class~="nrw"]'},
  {id:'push_nudge',sel:'.pushcard[class~="pnudge"],[id="pnbar"]',primary:'[class~="pc-go"]',dismiss:'[class~="pnbar-x"]'},   // 底部提示条（开关 NBQ_PN_BAR_ON）也算这一项
  {id:'avail_nudge',sel:'[class~="av-nudge"]',primary:'[class~="av-hit"]',dismiss:'[class~="av-x"]'},
  {id:'notif_card',sel:'#notifBody .pushcard:not([class~="pnudge"])',primary:'[class~="pc-go"]'},
  {id:'me_strip',sel:'.me2-strip',primary:'.me2-sb'},
  {id:'geo_row',sel:'.jn-geo,.locprompt',primary:'.jn-geo,.locprompt [data-a="locAllow"]',dismiss:'.locprompt [data-a="locDismiss"]'},
  {id:'a2hs_wxbar',sel:'.wxtip',primary:'.wxtip'},
  {id:'wx_guide',sel:'#wxg:not([hidden])',skip:()=>NBQ_REACH.share,primary:'[data-a="a2hsHave"]',dismiss:'[data-a="wxclose"]'},
  {id:'intro_bar',sel:'#nbqIntro',dismiss:'[data-a="introX"]'},
  {id:'acct_block',sel:'.acsh',dismiss:'[data-ac="close"]'}];
const NBQ_REACH={open:{},once:{},blocked:{},applied:false,gate:false,share:false,cause:'',geo:'',t:0};
const nbqReachId=()=>'i_'+Math.random().toString(36).slice(2,12);
function nbqReachSend(props){try{track('touch',props)}catch(_){}}
function nbqReachBlocked(t,r){if(!NBQ_REACH_ON||!t||!r)return;const k=t+'|'+r;if(NBQ_REACH.blocked[k]||NBQ_REACH.once[t]||NBQ_REACH.open[t])return;NBQ_REACH.blocked[k]=1;nbqReachSend({t,s:'blocked',r:String(r).slice(0,32)})}
const nbqReachSeen=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<document.documentElement.clientHeight&&r.left<document.documentElement.clientWidth&&(!el.checkVisibility||el.checkVisibility({visibilityProperty:true,opacityProperty:true}))&&r.top+r.height/2<document.documentElement.clientHeight};
// 当前打开的弹层：手机端底部弹层 #sheet；电脑端居中弹窗 #modal
function nbqReachLayer(){const s=document.getElementById('sheet');if(s&&s.classList.contains('show'))return s;
  const b=document.getElementById('mbg');return b&&b.classList.contains('show')?document.getElementById('modal'):null}
// 这一刻屏上有哪些：{id: 根元素}
function nbqReachPresent(){const out={},sheet=nbqReachLayer();
  for(const d of NBQ_REACH_SURFACES){
    if(d.sheet){if(sheet&&!Object.keys(out).some(k=>out[k]===sheet)&&d.find(sheet))out[d.id]=sheet;continue}
    const el=!(d.skip&&d.skip())&&[...document.querySelectorAll(d.sel)].find(nbqReachSeen);if(el)out[d.id]=el}
  return out}
const nbqReachAct=el=>{const b=el.querySelector&&el.querySelector('[class~="pc-go"],[data-a="enablePush"],[data-a="a2hs"],[data-a="wxguide"]');return b?b.dataset.a:undefined};
function nbqReachScan(){NBQ_REACH.t=0;if(!NBQ_REACH_ON)return;try{
    nbqReachState();
    const now=nbqReachPresent();
    for(const d of NBQ_REACH_SURFACES){const id=d.id,o=NBQ_REACH.open[id];
      if(now[id]&&!o){const once=!d.sheet&&NBQ_REACH.once[id];
        NBQ_REACH.open[id]={i:once||nbqReachId(),acted:false};
        if(!once){NBQ_REACH.once[id]=NBQ_REACH.open[id].i;
          nbqReachSend({t:id,s:'shown',i:NBQ_REACH.open[id].i,a:nbqReachAct(now[id]),c:NBQ_REACH.cause||undefined})}}
      else if(!now[id]&&o){delete NBQ_REACH.open[id];
        if(d.sheet&&!o.acted)nbqReachSend({t:id,s:'dismiss',i:o.i})}}
    if(!nbqReachLayer()){NBQ_REACH.applied=false;NBQ_REACH.gate=false}
  }catch(_){}}
const nbqReachSoon=()=>{if(!NBQ_REACH.t)NBQ_REACH.t=setTimeout(nbqReachScan,200)};
function nbqReachClick(e){if(!NBQ_REACH_ON||!e.target.closest)return;try{
    nbqReachScan();   // 先把刚出现、还没来得及记的记上，点击才有对应的出现
    for(const d of NBQ_REACH_SURFACES){const o=NBQ_REACH.open[d.id];if(!o||o.acted)continue;
      const root=d.sheet?nbqReachLayer():[...document.querySelectorAll(d.sel)].find(x=>x.contains(e.target));
      if(!root||!root.contains(e.target))continue;
      const hit=d.primary&&e.target.closest(d.primary),no=!hit&&d.dismiss&&e.target.closest(d.dismiss);
      if(hit){o.acted=true;nbqReachSend({t:d.id,s:'primary',i:o.i,a:hit.dataset.a||undefined})}
      else if(no){o.acted=true;nbqReachSend({t:d.id,s:'dismiss',i:o.i,a:no.dataset.a||undefined})}}
  }catch(_){}}
// ---- 目标状态（只在变化时发，按账号分开记）----
function nbqReachPut(k,v){if(!NBQ_REACH_ON||typeof AN==='undefined'||AN.off||!v)return;try{
    const uid=typeof ME!=='undefined'&&ME?ME.id:'-',all=JSON.parse(localStorage.getItem('nbq_reach_state')||'{}'),m=all[uid]||{};
    if(m[k]===v)return;
    if(m[k]===undefined&&(v==='default'||v==='prompt'))return;   // 从没授权过的默认值不用报
    m[k]=v;all[uid]=m;localStorage.setItem('nbq_reach_state',JSON.stringify(all));track('touch_state',{k,v})}catch(_){}}
function nbqReachState(){const snap=typeof nbqNotifSnap==='function'?nbqNotifSnap():{};
  if(snap.perm)nbqReachPut('push_perm',snap.perm);
  if(NBQ_REACH.geo)nbqReachPut('geo_perm',NBQ_REACH.geo);
  if(snap.env==='pwa'||(typeof nbqIsInstalled==='function'&&nbqIsInstalled()))nbqReachPut('installed','on')}
function nbqReachGeoProbe(){try{navigator.permissions.query({name:'geolocation'}).then(p=>{const f=()=>{NBQ_REACH.geo=p.state;nbqReachSoon()};f();p.onchange=f}).catch(()=>{})}catch(_){}}
// ---- 挂钩：只读参数和结果，行为原样透传 ----
function nbqReachHook(){
  const wrap=(name,f)=>{const o=window[name];if(typeof o==='function')window[name]=f(o)};
  wrap('openSheet',o=>function(){NBQ_REACH.applied=false;NBQ_REACH.gate=false;const r=o.apply(this,arguments);nbqReachSoon();return r});
  wrap('openModal',o=>function(){NBQ_REACH.applied=false;NBQ_REACH.gate=false;const r=o.apply(this,arguments);nbqReachSoon();return r});
  wrap('openApplied',o=>function(){const r=o.apply(this,arguments);NBQ_REACH.applied=true;return r});
  wrap('openA2HS',o=>function(gate){const r=o.apply(this,arguments);if(gate==='gate'||gate===true)NBQ_REACH.gate=true;return r});
  wrap('setLoc',o=>function(a,b,c,src){const r=o.apply(this,arguments);if(src==='gps'){NBQ_REACH.geo='granted';nbqReachSoon()}return r});
  wrap('openGeoDenied',o=>function(){NBQ_REACH.geo='denied';return o.apply(this,arguments)});
  wrap('nbqJnOpen',o=>function(){NBQ_REACH.cause='auto';try{return o.apply(this,arguments)}finally{NBQ_REACH.cause=''}});
  // 「该出没出」的原因：旅程决定、协调器、放到桌面的频率规则、老的通知询问次数
  wrap('openWxShareGuide',o=>function(){NBQ_REACH.share=true;return o.apply(this,arguments)});
  // 叫它打开了、1.5 秒后屏上还没有（被别的层盖住 / 没画出来）= 该出没出。「被拒指引」这类是点出来的，没有频率规则，只会这样漏
  const due=t=>setTimeout(()=>{nbqReachScan();nbqReachBlocked(t,'not_visible')},1500);
  for(const[name,t]of[['openGeoDenied','geo_denied'],['openPushDenied','push_denied'],['openLocSheet','geo_sheet']])wrap(name,o=>function(){const r=o.apply(this,arguments);due(t);return r});
  wrap('openWxGuide',o=>function(){NBQ_REACH.share=false;const r=o.apply(this,arguments);due('wx_guide');return r});
  // 页面里的行 / 卡：画的时候决定不放，记原因（目标已经达成的不算「该出没出」）
  wrap('nbqGeoRow',o=>function(s){const v=o.apply(this,arguments);if(!v&&s&&s.source!=='gps')nbqReachBlocked('geo_row',s.geo==='denied'?'geo_denied':'manual_place');return v});
  wrap('me2Strip',o=>function(){const h=o.apply(this,arguments);if(!h){const why=typeof me2NrHidden==='function'&&me2NrHidden()?'closed_7d':typeof nbqNotifSnap==='function'&&nbqNotifSnap().env==='wechat'?'wechat':'';if(why&&!(typeof pushState==='function'&&pushState()==='on'))nbqReachBlocked('me_strip',why)}return h});
  wrap('pushNudgeHTML',o=>function(){const h=o.apply(this,arguments);if(!h){const st=typeof pushState==='function'?pushState():'';if(st==='denied')nbqReachBlocked('push_nudge','push_denied');else if(st==='ask')nbqReachBlocked('push_nudge','push_budget')}return h});
  const PROMPT={geo_auto:'geo_sheet',push_auto:'push_sheet',a2hs_gate:'a2hs_gate',intro_bar:'intro_bar',notif_card:'notif_card',push_nudge:'push_nudge',a2hs_applied:'applied_cta',a2hs_wxbar:'a2hs_wxbar',acct_block:'acct_block',jn_install:'a2hs_sheet',avail_nudge:'avail_nudge'};
  wrap('nbqPromptEv',o=>function(shown,id,x){if(!shown)nbqReachBlocked(PROMPT[id],x);return o.apply(this,arguments)});
  const ENTRY={gate:'a2hs_gate',card:'push_nudge',invite:'push_nudge',notif:'notif_card',applied:'applied_cta',wx:'push_nudge',wxbar:'a2hs_wxbar'};
  wrap('a2pSuppressed',o=>function(entry,reason){if(!['in_app','desktop','bad_entry','ok'].includes(reason))nbqReachBlocked(ENTRY[entry],reason);return o.apply(this,arguments)});
  wrap('nbqJourney',o=>function(s,now){const d=o.apply(this,arguments);
    if(d.step==='none'&&s&&s.moment==='near_tap'&&d.reason!=='geo_ok'&&d.reason!=='explicit')nbqReachBlocked('geo_sheet',d.reason);
    if(d.step==='none'&&s&&(!s.moment||s.moment==='open')&&!['done','not_logged_in','desktop','explicit','wechat_wait','ok'].includes(d.reason)){
      const install=!s.installed,t=d.reason==='a2hs_blocked'?'a2hs_sheet':/^push_/.test(d.reason)?'push_sheet':install?'a2hs_sheet':'push_sheet';nbqReachBlocked(t,d.reason)}
    return d});
  wrap('pnAskDue',o=>function(){const v=o.apply(this,arguments);if(!v)nbqReachBlocked('push_sheet','budget');return v})}
if(NBQ_REACH_ON){nbqReachHook();
  new MutationObserver(nbqReachSoon).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden','style']});
  addEventListener('scroll',nbqReachSoon,{capture:true,passive:true});
  document.addEventListener('click',nbqReachClick,true);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){nbqReachGeoProbe();nbqReachSoon()}});
  setTimeout(()=>{nbqReachGeoProbe();nbqReachSoon()},0)}
