/* ===== 添加到桌面：该不该提示（纯函数，不碰页面 / 存储 / 时钟；tests/unit/a2hs_decide.mjs 在空沙盒里测）=====
 * 为什么：iOS 不给网页任何接口判断「桌面有没有图标」，只能「推断 + 用户自述」；各入口各自判断，才会重复提醒、让人加出多个图标。
 *   所有被动提示（小卡片 / 通知页 / 申请已发送 / 邀约 / 微信遮罩 / 登录前拦截）以后只问这里；设置页是显式入口，永远能点，但内容随状态变。
 * 本文件（第 1 个 PR）只定规则，不接任何入口；接入在后续 PR（开关 NBQ_A2HS_POLICY_ON）。状态与发版无关：任何输入里都不含构建号 / 版本号。
 * 状态 st（缺字段 = 没发生过；读进来先过 nbqA2hsClean）：confirmed 服务器确认从桌面图标打开过（只增不减）· claimed_at 用户自述「已添加」· claim_ttl_days 自述有效天数（默认 60，「桌面已有」确认后 180）
 *   dismiss_count / last_dismissed_at 点「以后再说」· passive_count / last_passive_at 被动提示出现过几次、最近一次。
 * 输入 c：entry 入口 · env 'pwa'|'safari'|'wechat'（detectEnv）· kind 'ios_safari'|'ios_other'|'inapp'|'android'|'desktop'（a2hsKind）· standalone · hasInstallEvent（安卓 beforeinstallprompt）
 *   · st · now 毫秒 · sessionShown 这个页面会话里已出过被动提示。
 * 输出 {show, reason, screen}：screen 'guide' 演示 · 'ask'「桌面上已经有南伴球了吗？」· 'installed' 已放到桌面（只给显式入口）；reason 必在 NBQ_A2HS_REASONS 里，被抑制时拿去发 a2hs_suppressed 埋点。 */
const NBQ_A2HS_PASSIVE=['gate','card','notif','applied','invite','wx'],NBQ_A2HS_EXPLICIT=['settings'],NBQ_A2HS_PERSIST=['wxbar'];
/* 常驻入口 wxbar（微信顶部横条）：页面上一直挂着、没有「以后再说」，所以不计 shown、不占会话 / 间隔 / 终身预算，只在「已确认 / 已自述」时撤掉。
 * 微信里被动提示的终身上限（4 次）用完后：「申请 / 邀约已发送」这两个高意愿时刻每 30 天最多再出现 1 次（#808 D1），其余入口仍静音。 */
const NBQ_A2HS_WX_MOMENT=['applied','invite'],NBQ_A2HS_WX_ROLL_DAYS=30;
const NBQ_A2HS_CLAIM_DAYS=60,NBQ_A2HS_ASK_DAYS=180,NBQ_A2HS_BACKOFF=[3,7,30,90],NBQ_A2HS_LIFE_CAP=4,NBQ_A2HS_GAP_DAYS=3;
const NBQ_A2HS_REASONS=['in_app','confirmed','claimed','no_install_event','lifetime_cap','backoff','session_budget','budget','gate_seen','bad_entry','ok','desktop','ask_claimed','ask_expired','installed'];
/* 浏览器类型（纯函数，表驱动）：ua + 触点数 → 'ios_safari'|'ios_other'|'inapp'|'android'|'desktop'。顺序有意义，先中先得。
 *   inapp 微信 / 小红书 / IG / FB / Line / 安卓 WebView；iOS 里没有 Safari 标记的也是内置浏览器；国内 App 浏览器（QQ / 夸克 / UC / 百度 / 搜狗 / 小米 / 华为 / 支付宝 / 钉钉 / 抖音 / 微博）：iOS 当「其他浏览器」，安卓当 inapp。
 *   desktop 非移动端：不提示添加到桌面。 */
const NBQ_A2HS_UA_INAPP=/MicroMessenger|xhsdiscover|XiaoHongShu|Instagram|FBAN|FBAV|Line\/|; wv\)/i,
  NBQ_A2HS_UA_CN=/MQQBrowser|QQBrowser|UCBrowser|Quark|baiduboxapp|SogouMobile|MiuiBrowser|HuaweiBrowser|AlipayClient|DingTalk|aweme|Weibo/i,
  NBQ_A2HS_UA_IOS_OTHER=/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo/;
function nbqA2hsKindOf(ua,touch){ua=String(ua||'');touch=+touch||0;
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh|Mac OS X/.test(ua)&&touch>1);   // iPadOS 13+ 的桌面 UA 自称 Mac，靠触点数认出来
  if(NBQ_A2HS_UA_INAPP.test(ua))return'inapp';
  if(ios){if(NBQ_A2HS_UA_CN.test(ua)||NBQ_A2HS_UA_IOS_OTHER.test(ua))return'ios_other';
    return/Safari/.test(ua)?'ios_safari':'inapp'}
  if(/Android|HarmonyOS|OpenHarmony/i.test(ua))return NBQ_A2HS_UA_CN.test(ua)?'inapp':'android';
  return'desktop'}
const nbqA2hsD=d=>d*864e5;
function nbqA2hsClean(raw,now){const o={};if(!raw||typeof raw!=='object')return o;now=+now||0;
  const ts=k=>{const v=raw[k];if(typeof v==='number'&&isFinite(v)&&v>0)o[k]=Math.min(Math.floor(v),now)};   // 将来的时间（时钟回拨 / 脏数据）按「现在」算：保守抑制，不会因此多提示
  const n=k=>{const v=raw[k];if(typeof v==='number'&&isFinite(v)&&v>=0)o[k]=Math.min(Math.floor(v),99)};
  ts('claimed_at');ts('last_dismissed_at');ts('last_passive_at');n('dismiss_count');n('passive_count');
  if(raw.confirmed===true)o.confirmed=true;
  if(typeof raw.claim_ttl_days==='number'&&raw.claim_ttl_days>0&&raw.claim_ttl_days<=365)o.claim_ttl_days=Math.floor(raw.claim_ttl_days);
  return o}
function nbqA2hsApply(st,ev,now){const s=Object.assign({},nbqA2hsClean(st,now)),b=k=>Math.min((s[k]||0)+1,99);   // 状态迁移：confirmed 只增不减，任何事件都不会清掉它
  if(ev==='shown'){s.passive_count=b('passive_count');s.last_passive_at=now}
  else if(ev==='dismiss'){s.dismiss_count=b('dismiss_count');s.last_dismissed_at=now}
  else if(ev==='claim'){s.claimed_at=now;s.claim_ttl_days=NBQ_A2HS_CLAIM_DAYS}
  else if(ev==='ask_yes'){s.claimed_at=now;s.claim_ttl_days=NBQ_A2HS_ASK_DAYS}
  else if(ev==='ask_no'){delete s.claimed_at;delete s.claim_ttl_days}
  else if(ev==='confirm')s.confirmed=true;
  return s}
function nbqA2hsMerge(a,b,now){a=nbqA2hsClean(a,now);b=nbqA2hsClean(b,now);const m={},mx=k=>{if(a[k]!==undefined||b[k]!==undefined)m[k]=Math.max(a[k]||0,b[k]||0)};   // 本机与服务器合并：取「更多 / 更新」，不会因为谁后读而回退
  ['dismiss_count','passive_count','last_dismissed_at','last_passive_at'].forEach(mx);
  if(a.confirmed||b.confirmed)m.confirmed=true;
  const w=(a.claimed_at||0)>=(b.claimed_at||0)?a:b;if(w.claimed_at){m.claimed_at=w.claimed_at;if(w.claim_ttl_days)m.claim_ttl_days=w.claim_ttl_days}
  return m}
function nbqA2hsDecide(c){c=c||{};const now=+c.now||0,st=nbqA2hsClean(c.st,now),no=r=>({show:false,reason:r,screen:''});
  const explicit=NBQ_A2HS_EXPLICIT.includes(c.entry);
  const persist=NBQ_A2HS_PERSIST.includes(c.entry);
  if(!explicit&&!persist&&!NBQ_A2HS_PASSIVE.includes(c.entry))return no('bad_entry');
  if(c.standalone||c.env==='pwa')return no('in_app');
  if(c.kind==='desktop'&&!explicit)return no('desktop');   // 非移动端：被动入口不提示（设置页仍可看步骤）
  const claimOk=!!st.claimed_at&&now-st.claimed_at<nbqA2hsD(st.claim_ttl_days||NBQ_A2HS_CLAIM_DAYS);
  if(explicit){if(st.confirmed)return{show:true,reason:'installed',screen:'installed'};
    return{show:true,reason:claimOk?'ask_claimed':'ok',screen:claimOk?'ask':'guide'}}
  if(st.confirmed)return no('confirmed');
  if(claimOk)return no('claimed');
  if(persist)return{show:true,reason:'ok',screen:''};   // 常驻入口到此为止：不看预算
  if(c.kind==='android'&&!c.hasInstallEvent)return no('no_install_event');   // 安卓没有安装事件 = 已装或浏览器不支持：不主动提示（显式入口仍给菜单步骤）
  const roll=c.env==='wechat'&&NBQ_A2HS_WX_MOMENT.includes(c.entry)&&(!st.last_passive_at||now-st.last_passive_at>=nbqA2hsD(NBQ_A2HS_WX_ROLL_DAYS));   // 微信「申请 / 邀约已发送」：封顶后每 30 天放行 1 次
  if((st.passive_count||0)>=NBQ_A2HS_LIFE_CAP&&!roll)return no('lifetime_cap');
  if(c.entry==='gate'&&(st.passive_count||0)>0)return no('gate_seen');   // 登录前拦截：本机只出一次
  const dn=st.dismiss_count||0;if(dn>0&&st.last_dismissed_at&&now-st.last_dismissed_at<nbqA2hsD(NBQ_A2HS_BACKOFF[Math.min(dn,NBQ_A2HS_BACKOFF.length)-1]))return no('backoff');
  if(c.sessionShown)return no('session_budget');
  if(st.last_passive_at&&now-st.last_passive_at<nbqA2hsD(NBQ_A2HS_GAP_DAYS))return no('budget');
  const expired=!!st.claimed_at;   // 自述过但已过期：先问一句「桌面上已经有了吗」，不直接再教一遍怎么加
  return{show:true,reason:expired?'ask_expired':'ok',screen:expired?'ask':'guide'}}
