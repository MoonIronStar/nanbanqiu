/* ===================== 提醒系统 v2：旅程决定（纯函数，方案 docs/design/提醒系统v2_方案.md §1 §2）=====================
 * 一个人此刻该走哪一步（换浏览器 / 装到桌面 / 登录 / 开通知 / 给定位 / 什么都不出）只在这里判；「能不能现在弹」仍归协调器（0495），「放到桌面」出不出的频率仍归 0262（这里只收它的结论 a2hsOk，不复制规则）。
 * nbqJourney(s, now) → {step, surface, reason}
 *   step ∈ browser_switch | install | login | push | geo | none · surface ∈ sheet | full | card | chip | none
 *   s = {env:'pwa'|'safari'|'wechat', kind, installed, loggedIn, push:nbqNotifState, geo:'granted'|'denied'|'prompt'|'unknown', moment, isDeepLink, busy, opens, a2hsOk, pushHist, lastAutoAt, shownThisOpen}
 *   moment ∈ open（自动）| need_login（要登录的动作）| applied | invited | published（刚做完一件要等回复的事）| near_tap（点了附近 / 地图）| notif（通知页）| settings
 * 账号级历史（user_prompt_state，服务器）与本机缓存用 nbqJnMerge 合并（取更多 / 更新，登录前后不回退）。
 * 开关 NBQ_JOURNEY_ON：测试库预览站默认开、正式站默认关；本机 nbq_ff_journey=1 / 0 强制开 / 关；关 = 与原来一字不差。 */
const NBQ_JOURNEY_ON=nbqFF('NBQ_JOURNEY_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_journey');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_JN_PUSH_CAP=3,NBQ_JN_PUSH_GAPS=[3,14,45],NBQ_JN_AUTO_GAP_H=24;
const NBQ_JN_MOMENTS=['applied','invited','published'];
function nbqJnClean(r,now){const o={};if(!r||typeof r!=='object')return o;now=+now||0;
  ['shown_count','dismiss_count'].forEach(k=>{const v=r[k];if(typeof v==='number'&&v>0&&isFinite(v))o[k]=Math.min(Math.floor(v),99)});
  ['last_shown_at','last_dismissed_at','done_at'].forEach(k=>{const v=r[k];if(typeof v==='number'&&v>0&&isFinite(v))o[k]=Math.min(Math.floor(v),now)});   // 将来的时间按现在算：保守抑制
  return o}
function nbqJnMerge(a,b,now){a=nbqJnClean(a,now);b=nbqJnClean(b,now);const m={};
  ['shown_count','dismiss_count','last_shown_at','last_dismissed_at','done_at'].forEach(k=>{if(a[k]!==undefined||b[k]!==undefined)m[k]=Math.max(a[k]||0,b[k]||0)});return m}
function nbqJnApply(st,ev,now){const s=nbqJnClean(st,now),up=k=>Math.min((s[k]||0)+1,99);
  if(ev==='shown'){s.shown_count=up('shown_count');s.last_shown_at=now}else if(ev==='dismiss'){s.dismiss_count=up('dismiss_count');s.last_dismissed_at=now}else if(ev==='done')s.done_at=now;return s}
// 通知软提示还有没有名额：最多 3 次，两次之间按次数退避 3 / 14 / 45 天（出现和「以后再说」取更近的那个起算）
function nbqJnPushDue(hist,now){const h=nbqJnClean(hist,now),n=h.shown_count||0;if(n>=NBQ_JN_PUSH_CAP)return false;if(!n)return true;
  const last=Math.max(h.last_shown_at||0,h.last_dismissed_at||0);return now-last>=NBQ_JN_PUSH_GAPS[n-1]*864e5}
function nbqJourney(s,now){s=s||{};now=+now||0;
  const none=reason=>({step:'none',surface:'none',reason}),go=(step,surface,reason)=>({step,surface,reason:reason||'ok'});
  const m=s.moment||'open',auto=m==='open';
  if(m==='settings')return none('explicit');
  if(m==='near_tap'){if(s.geo==='granted')return none('geo_ok');return go('geo','sheet',s.geo==='denied'?'geo_denied':'ok')}   // 用户自己点的：不受「正忙 / 深链」限制
  if(auto){if(s.isDeepLink)return none('deeplink');if(s.busy)return none('busy');if(s.shownThisOpen)return none('session_budget')}
  const recent=auto&&s.lastAutoAt>0&&now-s.lastAutoAt<NBQ_JN_AUTO_GAP_H*36e5;   // 主动弹出的两个提示间隔 ≥ 24 小时
  if(s.env==='wechat'){if(m==='need_login'||NBQ_JN_MOMENTS.includes(m))return s.a2hsOk?go('browser_switch','full'):none('a2hs_blocked');return none('wechat_wait')}
  if(!s.installed&&s.env!=='pwa'){
    if(s.kind==='desktop')return none('desktop');
    if(m==='need_login')return s.a2hsOk?go('install','sheet'):go('login','full','a2hs_blocked');
    if(NBQ_JN_MOMENTS.includes(m))return s.a2hsOk?go('install','card'):none('a2hs_blocked');
    if(!auto)return none('moment_none');
    if((s.opens||0)<2)return none('first_visit');
    if(!s.a2hsOk)return none('a2hs_blocked');
    return recent?none('gap'):go('install','sheet')}
  if(!s.loggedIn)return m==='need_login'?go('login','full'):none('not_logged_in');   // 已装未登录：只走登录，不叠任何提示
  if(s.push==='on')return none('done');
  if(s.push==='denied')return m==='notif'?go('push','chip','push_denied'):none('push_denied');   // 被系统拒绝：只在通知页给常驻细条，不自动弹
  if(s.push!=='ask')return none('push_unavailable');
  if(m==='notif')return go('push','card');
  if(!auto&&!NBQ_JN_MOMENTS.includes(m))return none('moment_none');
  if(!nbqJnPushDue(s.pushHist,now))return none('push_budget');
  if(auto){if((s.opens||0)<2)return none('first_visit');if(recent)return none('gap');return go('push','sheet')}
  return go('push','card')}
// 发现页那一行「用我的位置排序」（常驻内容，不算打扰）：没被拒、现在也不是按真实定位排的；已授权但地点是自己手动选的，也不放
function nbqGeoRow(s){s=s||{};return s.geo!=='denied'&&s.source!=='gps'&&!(s.geo==='granted'&&s.source==='manual')}

const jnT=(o,n)=>NBQ_JOURNEY_ON?n:o;   // 界面文字按开关二选一：关 = 原样
/* 环境 × 步骤的统一文案表（方案 §5）：放到桌面、换浏览器（微信整屏 / 其他内置浏览器 / 顶部黄条）、分享引导、通知与定位的软提示和被拒指引，标题与按钮只在这里写。
 * 版式统一为两种：底部弹层、整屏指向右上角。ios / android = 系统；安卓没有 Safari。 */
const NBQ_JN_COPY={
  install:{t:'放到桌面',s:'球友回复，马上知道'},
  wx:{ios:{t:'请在 Safari 中打开',s:'添加到桌面后，可接收球局提醒',step2:'选择「在 Safari 中打开」'},android:{t:'请在浏览器中打开',s:'即可接收球局提醒',step2:'选择「在浏览器打开」'}},
  inapp:{ios:{t:'用 Safari 打开',s:'复制链接，到 Safari 粘贴'},android:{t:'用浏览器打开',s:'复制链接，到浏览器粘贴'}},
  wxbar:{ios:'用 Safari 打开，能收到提醒',android:'用浏览器打开，能收到提醒'},
  share:{t:'发给微信好友或群',s:'对方收到的是这场球局的卡片',steps:['点右上角 <b>···</b>','选「发送给朋友」或「分享到群聊」'],btn:'知道了'},
  push:{soft:{t:'球友回复，马上知道',btn:'开启通知',later:'暂不'},denied:{t:'通知被关掉了',btn:'我已打开',later:'稍后'}},
  geo:{soft:{t:'发现附近的球局',btn:'使用我的位置',later:'手动选择'},denied:{t:'打开位置'}}};
// 开关开：通知入口的短版文字（标题 + 按钮就说完了）。关着时状态表一字不动
if(NBQ_JOURNEY_ON&&typeof NBQ_NOTIF_UI!=='undefined'){const U=NBQ_NOTIF_UI;
  delete U.ask.card.s;delete U.need_install.card.s;delete U.need_install.card.old.s;delete U.denied.card.s;delete U.wechat.applied.p;
  U.wechat.card={t:'微信里收不到提醒',b:'怎么换',a:'wxguide',ic:'i-share'}}
