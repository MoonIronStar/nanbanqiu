/* ===================== 通知状态：唯一判断 + 环境×状态表（12-12，「打开通知」横幅分析报告第 2、3 步） =====================
 * 纯函数，不碰页面 / 存储 / 时钟（tests/unit/notif_state 在空沙盒里载入）。
 *  ① nbqNotifState(快照) 是「装没装、开没开通知」的唯一判断；页面上只经 pushState()（0496）取快照再问它。
 *  ② NBQ_NOTIF_UI 是各入口在每种状态下显示什么、写什么、点了去哪；入口只照表画，不自己判断（开关 NBQ_NR_ENV_ON 开时）。
 *  ③ NBQ_NOTIF_ENVS 是环境矩阵（Safari 标签、书签图标、桌面 App、微信内置浏览器……）：测试逐个跑，新环境先在这里加一行。
 *  新加通知入口：在表里加一列 → 入口里写 nrView('列名')；不要直接读 PUSH.enabled / a2hsAdded()（tests/static/notif_state_guard 拦）。 */
// 快照：env = ENV（pwa 桌面图标 / safari 任何浏览器标签，含安卓 Chrome / wechat 微信内置浏览器）· push = 这台设备订阅成功 ·
//       added = 浏览器标签里自述或服务器确认已放到桌面 · api = 有 Notification 和 PushManager · perm = Notification.permission
function nbqNotifState(s){s=s||{};
  if(s.env==='wechat')return'wechat';
  if(s.push)return'on';
  if(s.env==='safari')return s.added?'installed':'need_install';   // 浏览器标签里开不了推送：installed = 说已经放到桌面（也可能是 iOS 26 的书签图标，见环境矩阵）
  if(!s.api)return'unsupported';
  if(s.perm==='denied')return'denied';
  return'ask'}
const NBQ_NOTIF_STATES=['on','ask','need_install','installed','denied','wechat','unsupported'];
// 入口（列）：me = 「我的」页顶部细条 / 旧版底部通知行 · set = 设置页「提醒方式」行 · nrmob = 提醒方式浮层的「手机」行 ·
//             card = 通知页顶部卡片 · applied = 申请发出后的浮层
// 格子：null = 不显示；t 主文案 · s 副文案 · b 按钮字 · a 点了去哪（data-a）· ic 图标 · p 小字说明 · ok 显示「已开启」· old = iOS 16.4 以下（收不到推送）换的字段
//       help = 开关 NBQ_PUSH_HELP_ON 开时加的字段（12-30：收不到推送的手机给「查看原因」→ 分步说明 openPushHelp）
//       ios26 = iOS 26 Safari 换 / 加的字段：「添加到主屏幕」时关了「作为网页 App 打开」就只存成书签，点图标还是 Safari 标签，「从桌面图标打开」会绕回原地 → 给按钮去 a2hsBm 弹层（先说从桌面图标打开，再教书签怎么重新添加）
// 文案依赖开关 NBQ_A2HS2_ON 开（默认开）：表里固定用新说法「放到桌面」、old 只看 iosPushOk 不看 pnV2；本机关掉 A2HS2 而开着 NR_ENV 会和别处的「添加到主屏幕」混用（#1369 第 2 条），NR_ENV 转正式前确认 A2HS2 仍开
const NR_A2HS={t:'放到桌面，才收得到球友消息',a:'a2hs'},NR_DENY={t:'通知被关了，去系统设置打开',a:'pushDenied'};
const NBQ_NOTIF_UI={
  on:{me:null,set:{t:'已开启',ok:1},nrmob:{t:'已开启'},card:null,applied:null},
  ask:{me:{t:'打开通知，不错过球友消息',a:'enablePush'},set:{t:'未开启'},nrmob:{t:'未开启',b:'开启通知',a:'enablePush'},
    card:{t:'有人申请，马上知道',s:'申请、通过、开打前都会提醒你',b:'开启通知',a:'enablePush',ic:'i-bell'},applied:{b:'开启通知',a:'enablePush'}},
  need_install:{me:NR_A2HS,set:{t:'浏览器里收不到，放到桌面后可开启'},nrmob:{t:'浏览器里收不到，放到桌面后可开启',b:'放到桌面',a:'enablePush'},
    card:{t:'有人申请，马上知道',s:'放到桌面，球友回复马上知道',b:'放到桌面',a:'enablePush',ic:'i-plus',old:{t:'所有球局，一眼看到',s:'放到桌面，附近的球局一眼看到'}},
    applied:{b:'放到桌面，回复马上知道',a:'a2hs',old:{b:'放到桌面，所有球局一眼看到'}}},
  installed:{me:null,set:{t:'从桌面图标打开才收得到',ios26:{t:'浏览器里收不到'}},nrmob:{t:'浏览器里收不到，从桌面图标打开南伴球再开启',ios26:{b:'查看步骤',a:'a2hsBm'}},card:null,
    applied:{p:'从桌面图标打开后可接收回复提醒',ios26:{b:'查看步骤',a:'a2hsBm'}}},
  denied:{me:NR_DENY,set:{t:'系统设置里关了'},nrmob:{t:'系统设置里关了',b:'开启通知',a:'pushDenied'},
    card:{t:'通知被关了',s:'到系统设置里打开，才收得到申请和回复',b:'开启通知',a:'pushDenied',ic:'i-bell'},applied:{b:'开启通知',a:'pushDenied'}},
  wechat:{me:null,set:{t:'微信内不可用'},nrmob:{t:'微信里收不到，换到浏览器',b:'在浏览器打开',a:'wxguide'},
    card:{t:'换到浏览器，才收得到提醒',s:'微信里收不到申请和通过的通知',b:'在浏览器打开',a:'wxguide',ic:'i-share'},
    applied:{b:'在浏览器打开，接收通知',a:'wxguide',p:'微信内无法推送通知'}},
  unsupported:{me:null,set:{t:'系统太旧，收不到'},nrmob:{t:'这台手机系统太旧，收不到通知',help:{b:'查看原因',a:'pushHelp'}},card:null,applied:null}};   // 只在桌面 App 里出现（env=pwa 没有推送接口），用户不在浏览器里（#1369 第 3 条）
// 查表：返回 null（不显示）或格子副本（带上 st，入口按 st 走各自的频率闸门）；o.oldIos / o.ios26 / o.help 换上对应字段；不认识的状态 / 入口 → null（关闭失败）
function nbqNotifCell(st,entry,o){const row=NBQ_NOTIF_UI[st],c=row&&row[entry];if(!c)return null;
  const r={...c,st};delete r.old;delete r.ios26;delete r.help;if(o&&o.oldIos&&c.old)Object.assign(r,c.old);if(o&&o.ios26&&c.ios26)Object.assign(r,c.ios26);if(o&&o.help&&c.help)Object.assign(r,c.help);return r}
// 环境矩阵：每行一个真实环境的快照和期望状态（tests/unit/notif_state 逐行核对，并检查每个入口在这里的说法不自相矛盾）
const NBQ_NOTIF_ENVS=[
  {id:'ios_safari_tab',name:'iPhone Safari 标签（还没放到桌面）',snap:{env:'safari',api:false,perm:'none'},st:'need_install'},
  {id:'ios_bookmark',name:'iOS 26 书签图标（添加时没开「作为网页 App 打开」，点开还是带地址栏的 Safari 标签）',snap:{env:'safari',added:true,api:false,perm:'none'},st:'installed',ios26:true},
  {id:'ios_old_added_tab',name:'iOS 26 以前，已放到桌面却从 Safari 标签打开',snap:{env:'safari',added:true,api:false,perm:'none'},st:'installed'},
  {id:'ios_old_tab',name:'iOS 16.4 以下 Safari 标签',snap:{env:'safari',api:false,perm:'none'},st:'need_install',oldIos:true},
  {id:'android_chrome_tab',name:'安卓 Chrome 标签',snap:{env:'safari',api:true,perm:'default'},st:'need_install'},
  {id:'app_ask',name:'桌面 App，还没开通知',snap:{env:'pwa',api:true,perm:'default'},st:'ask'},
  {id:'app_on',name:'桌面 App，通知已开',snap:{env:'pwa',push:true,api:true,perm:'granted'},st:'on'},
  {id:'app_granted_nosub',name:'桌面 App，已允许但订阅掉了（等静默补订阅）',snap:{env:'pwa',api:true,perm:'granted'},st:'ask'},
  {id:'app_denied',name:'桌面 App，系统设置里关了',snap:{env:'pwa',api:true,perm:'denied'},st:'denied'},
  {id:'app_noapi',name:'桌面 App，系统太旧没有推送',snap:{env:'pwa',api:false,perm:'none'},st:'unsupported'},
  {id:'wechat',name:'微信内置浏览器',snap:{env:'wechat',api:false,perm:'none'},st:'wechat'},
  {id:'wechat_stale_push',name:'微信内置浏览器（本地还记着订阅）',snap:{env:'wechat',push:true,api:true,perm:'granted'},st:'wechat'}];
// 开不了通知时的说明（开关 NBQ_PUSH_HELP_ON，0496 openPushHelp 画）：12-30 iPhone SE 真机，桌面 App 里点「打开通知」只闪一句「可以在系统设置里打开」，
//   系统设置里却找不到南伴球——iOS 只有在网页 App 真正弹过系统授权窗口之后，才在「设置 → 通知」里列出它；没有推送接口时代码根本没弹，所以设置里没有。
//   why：noapi = 桌面 App 里没有推送接口（iOS 16.4 以下，或这个图标不是网页 App）· asked = 弹过系统窗口但没点「允许」也没点「不允许」
//   返回 {k 类别, t 标题, s 说明, steps 分步, b [按钮字, data-a] 或 null}；纯文字，不含用户数据（host 只留域名字符）
function nbqPushHelp(why,ua,host){ua=String(ua||'');host=String(host||'').replace(/[^a-z0-9.-]/gi,'')||'南伴球网站';
  const m=/(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(ua),ios=!!m||/iPhone|iPad|iPod/.test(ua),v=m?[+m[1],+m[2]]:null,old=!!v&&(v[0]<16||(v[0]===16&&v[1]<4));
  if(why==='noapi'){
    if(old)return{k:'old_ios',t:'这台 iPhone 的系统收不到通知',s:`南伴球的通知需要 iOS 16.4 或更新，这台手机现在是 iOS ${v[0]}.${v[1]}。不升级也能照常约球，只是收不到推送。`,
      steps:['打开 iPhone 的「设置」，点「通用」→「软件更新」','升级到 iOS 16.4 或更新的版本','升级后从桌面图标打开南伴球，再点「打开通知」，在弹出的窗口里点「允许」'],b:null};
    if(ios)return{k:'ios_not_webapp',t:'这个桌面图标收不到通知',s:'系统没有把它当成网页 App，所以没法申请通知。用 Safari 重新放一次桌面就好。',
      steps:['长按桌面上的南伴球图标，点「移除 App」→「从主屏幕移除」',`用 Safari 打开 ${host}，点「分享」→「添加到主屏幕」`,'看到「作为网页 App 打开」就保持打开，再点「添加」','从新的桌面图标打开，点「打开通知」，在弹出的窗口里点「允许」'],b:null};
    return{k:'noapi',t:'这个浏览器收不到通知',s:'把浏览器更新到最新版，再从桌面图标打开南伴球，点「打开通知」。',steps:[],b:null}}
  return{k:'not_allowed',t:'还没开启通知',s:'刚才的系统窗口没有点「允许」。再点一次下面的按钮，在弹出的窗口里点「允许」。',steps:[],b:['开启通知','enablePush']}}
