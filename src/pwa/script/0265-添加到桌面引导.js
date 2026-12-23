/* ===================== 添加到桌面引导 v2（11-15 起；11-27 改一屏版） =====================
 * 为什么：iPhone 上浏览器和桌面图标不共用登录；推送也只有从桌面图标打开才收得到。旧引导把「添加到主屏幕」写成三行文字，用户要自己把文字对到屏幕上。
 * 做法（11-27 起一屏）：图标 + 一句话好处 + 循环演示（Safari 最下面那一排）+ 分段步骤条；让用户「看」而不是「读」。原来的「为什么」屏（三条好处、一个「放到桌面」按钮）删了：它只是在演示前多挡一下。
 *   没有「我已添加」按钮：用户一点「添加」，系统就把他带回桌面，不会回来点它。用户从桌面回到这个页面时（页面重新可见），才显示「放好了吗？」（去桌面点南伴球）。
 * 开关 NBQ_A2HS2_ON：测试环境（分支预览，连测试库）开；正式站默认关；任何设备可用 localStorage nbq_ff_a2hs2=1 单独打开。
 * 范围：iPhone（Safari / 其他浏览器 / App 内置浏览器）和安卓（12-22 起同一套样式）；电脑仍是旧界面。入口仍是 openA2HS()（埋点 a2hs_open、hoGuide 刷新都在它那里），这里只换画面。 */
// 2026-11-27 所有者决定正式站默认开（#841 真机通过）；要旧界面：localStorage nbq_ff_a2hs2=0；出事：后台「开关」页「前台功能」栏关 off_a2hs2
const NBQ_A2HS2_ON=nbqFF('NBQ_A2HS2_ON',(()=>{try{return localStorage.getItem('nbq_ff_a2hs2')!=='0'}catch(_){return true}})());
const a2hsV2=()=>NBQ_A2HS2_ON&&/^ios_|^inapp$/.test(a2hsKind());
const A2V={k:'how',gate:false};
const A2V_STEPS=['点「≡」或「分享」','点「添加到主屏幕」'];   // 11-27 两步：演示也只有两屏（所有者：第三步「点添加」那一屏多余）
// iOS 26 第 2 步后补半句「作为网页 App 打开」保持开着：关了它只存成书签，点图标还是 Safari 标签（#1375 第 2 条、§13 T2）；只加字，不加第三屏 / 开关图
// iOS 26 的「添加到主屏幕」页多了「作为网页 App 打开」开关（默认开）：关掉就只是个书签（点开还在 Safari 里、有地址栏、收不到推送）。长按图标书签和网页 App 都写「删除书签」，分不出来，只能看点开有没有地址栏。iOS 26 的 Safari UA 里系统版本被冻结，只能看 Version/26+
const a2vIos26=()=>{const m=/Version\/(\d+)/.exec(navigator.userAgent||'');return /iPhone|iPad/.test(navigator.userAgent||'')&&!!m&&+m[1]>=26};
const a2vSvg=d=>`<svg viewBox="0 0 24 24">${d}</svg>`;
const A2V_SHARE=a2vSvg('<path d="M12 15V3.5M8 7l4-4 4 4"/><path d="M7 10H6a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18 10h-1"/>'),
  A2V_MARK=a2vSvg('<path d="M6 4h12v17l-6-4-6 4z"/>'),A2V_FIND=a2vSvg('<circle cx="11" cy="11" r="6"/><path d="m20 20-4.2-4.2"/>'),
  A2V_PLUS=a2vSvg('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/>');
function a2vHow(){return `<div class="a2v"><span class="a2v-app"><img class="a2v-ic sm" src="/icons/icon-180.png" alt=""><em aria-hidden="true">1</em></span><h2 class="a2v-t sm">${NBQ_JN_COPY.install.t}</h2><p class="a2v-s">${NBQ_JN_COPY.install.s}</p></div>
  <div class="a2d" data-step="0" data-a="a2hsFlip" aria-hidden="true"><div class="a2d-pg"><i></i><i></i><i></i><i></i></div>
    <div class="a2d-bar"><span class="a2d-lp gl">${a2vSvg('<path d="m14.5 5.5-6 6.5 6 6.5"/>')}${a2vSvg('<path d="m9.5 5.5 6 6.5-6 6.5"/>')}</span>
      <span class="a2d-url gl"><span class="a2d-mb">${a2vSvg('<path d="M5 7.5h14M5 12h14M5 16.5h14"/>')}</span><em>nanbanqiu.app</em></span>
      <span class="a2d-rp gl">${a2vSvg('<rect x="4" y="6" width="12" height="12" rx="2.5"/><path d="M8 3h10a2 2 0 0 1 2 2v10"/>')}</span></div>
    <div class="a2d-pop gl"><div class="a2d-r hit"><span>分享</span>${A2V_SHARE}</div><div class="a2d-r f"><span>添加书签</span>${A2V_MARK}</div><div class="a2d-r f"><span>查找页面</span>${A2V_FIND}</div></div>
    <div class="a2d-shs gl"><div class="a2d-r f"><span>添加书签</span>${A2V_MARK}</div><div class="a2d-r hit"><span>添加到主屏幕</span>${A2V_PLUS}</div><div class="a2d-r f"><span>查找页面</span>${A2V_FIND}</div></div>
    </div>
  <ol class="a2v-c auto">${A2V_STEPS.map((t,i)=>`<li class="${i?'':'cur'}" data-a="a2hsStep" data-i="${i}"><i>${i+1}</i><b>${t}</b></li>`).join('')}</ol>
  <p class="a2v-end">${a2vIos26()?'<small class="a2v-26">「作为网页 App 打开」保持开着</small>':''}</p>${A2V.gate?'<button class="a2v-l" data-a="authAnyway">先在浏览器里登录</button>':''}`}   // 第一屏不放「以后再说」「桌面上已经有了」：要关就下滑 / 点遮罩（见 a2hsScreen 的 sheetBack）。例外（11-27 所有者反馈）：登录前拦截时底部放一行淡色文字链「先在浏览器里登录」——点遮罩外才能出去太隐蔽，用户以为只能添加
// 序号 + 竖线的步骤（同「定位被拒绝」指引），给「不在 Safari 里」和「重新添加」两屏用
const a2vSteps=a=>`<ol class="pdsteps gd sm">${a.map((t,i)=>`<li><span class="gd-n">${i+1}</span><b class="gd-t1">${t}</b></li>`).join('')}</ol>`;
const a2vAndroid=()=>/Android|HarmonyOS|OpenHarmony/i.test(navigator.userAgent||'');
const a2vHome=()=>`<div class="a2v-home" aria-hidden="true"><i class="a"></i><i class="a"></i><i class="a"></i><i class="a"></i><i class="a"></i><span class="me"><img src="/icons/icon-180.png" alt=""></span><i class="a"></i><i class="a"></i><div class="a2v-dock"></div></div>`;
// 微信内置浏览器：整屏，细箭头指右上角 ···（12-22 所有者选「B1 留白」；底部弹层指不到右上角）。later = 「暂不」的动作名；extra = 底部附加链接
function wxFull(later,extra){const and=a2vAndroid(),C=NBQ_JN_COPY.wx[and?'android':'ios'];
  return `<div class="wxf"><svg class="wxf-ar" viewBox="0 0 24 56" aria-hidden="true"><path d="M12 54V3M4 11l8-8 8 8"/></svg>
  <img src="/icons/icon-180.png" alt=""><h3>${C.t}</h3><p>${C.s}</p>
  <ol><li><i>1</i>点右上角 <b>···</b></li><li><i>2</i>${C.step2}</li></ol>
  <div class="wxf-ft"><button class="btn btn-p" data-a="a2hsLink">复制链接</button><button class="a2v-l" data-a="${later}">暂不</button>${extra||''}</div></div>`}
function a2vHtml(k){
  if(!NBQ_JOURNEY_ON){const h=a2vHtmlOld(k);if(h!==null)return h}
  if(k==='open'){const C=NBQ_JN_COPY.inapp[a2vAndroid()?'android':'ios'];   // 安卓的 App 内置浏览器走这里（11-27 起误写成「打开 Safari」，安卓没有 Safari）
    // 微信不走这里（整屏指向右上角，见 wxFull）；别的浏览器只能复制链接：一句话
    return `<div class="a2v"><img class="a2v-ic sm" src="/icons/icon-180.png" alt=""><h2 class="a2v-t sm">${C.t}</h2>
      <p class="a2v-s">${C.s}</p></div>
      <button class="btn btn-p" data-a="a2hsLink">复制链接</button><button class="a2v-l" data-a="a2hsLater">以后再说</button>`}   // 只剩两个选项：「桌面上已经有了」不让用户自己选——有没有图标由系统判断（服务器确认从图标打开过就永久不再提示）
  if(k==='go'){const ho=typeof HO_READY!=='undefined'&&HO_READY;
    return `<div class="a2v"><h2 class="a2v-t sm">放好了吗？</h2><p class="a2v-s">${ho?'点桌面图标打开，自动登录':'点桌面图标打开，登录一次'}</p>${a2vHome()}</div>
      <button class="btn btn-p" data-a="a2hsDone">好的</button><button class="a2v-l" data-a="a2hsBack">没找到？再看一遍</button>${A2V.gate?'<button class="a2v-l" data-a="authAnyway">先在浏览器里登录</button>':''}`}
  if(k==='and')return a2vAndroidHtml();
  return a2vHow()}
// 安卓（12-22）：和 iPhone 同一套头部与说法。能一键装（beforeinstallprompt）就一个按钮；不能就三步菜单。浏览器和桌面图标共用登录，所以不讲登录
function a2vAndroidHtml(){const top=`<div class="a2v"><span class="a2v-app"><img class="a2v-ic sm" src="/icons/icon-180.png" alt=""><em aria-hidden="true">1</em></span><h2 class="a2v-t sm">${NBQ_JN_COPY.install.t}</h2><p class="a2v-s">${NBQ_JN_COPY.install.s}</p></div>`;
  if(A2HS_EV)return top+`<button class="btn btn-p" data-a="a2hsGo">放到桌面</button><button class="a2v-l" data-a="a2hsLater">以后再说</button>`;
  return top+a2vSteps(['点右上角「⋮」','点「添加到主屏幕」或「安装应用」','从桌面图标打开'])+`<button class="btn btn-p" data-a="a2hsDone">放好了</button><button class="a2v-l" data-a="a2hsLater">以后再说</button>`}
// 书签图标（12-13，「打开通知」横幅分析报告第 4 步）：已放到桌面却在 Safari 标签里（通知状态 installed）、iOS 26 时，通知入口给「怎么开」→ 这里先说从桌面图标打开，再教书签图标：删掉、重新添加并打开「作为网页 App 打开」。
//   iOS 26 以前没有这个开关，「已放到桌面却在 Safari 里」只是没从图标打开，入口不给这个按钮（0494 的 ios26 字段）
const A2V_BM_STEPS=['长按图标，点「删除书签」','点「≡」→「添加到主屏幕」','打开「作为网页 App 打开」'];
// 默认只说一件事（去点桌面图标）；「点开还是网页」的少数人点开才看重装步骤（原生 details，不用脚本；展开后桌面示意让位）
function a2hsBookmark(){if(!NBQ_JOURNEY_ON)return a2hsBookmarkOld();openSheet(`<div class="a2v bm"><h2 class="a2v-t sm">从桌面图标打开</h2><p class="a2v-s">浏览器里收不到提醒</p>${a2vHome()}
  <details class="a2v-more"><summary>点开还有地址栏？</summary>${a2vSteps(A2V_BM_STEPS)}</details></div>
  <button class="btn btn-p" data-a="close">好的</button>`)}
const A2V_BM_STEPS_OLD=['长按桌面上的南伴球图标，点「删除书签」','回到这里，点「≡」或「分享」，再点「添加到主屏幕」','打开「作为网页 App 打开」，再点「添加」'];
function a2hsBookmarkOld(){openSheet(`<div class="a2v"><h2 class="a2v-t sm">从桌面图标打开</h2><p class="a2v-s">浏览器里收不到提醒。回到桌面点南伴球，在那里开启</p></div>
  <div class="sh-t" style="font-size:15px;margin-top:6px">图标点开还是网页？</div><p class="fine" style="margin:4px 0 0">添加时没打开「作为网页 App 打开」，存的只是书签，点开还在 Safari 里。重新添加一次：</p>
  <ol class="pdsteps">${A2V_BM_STEPS_OLD.map(t=>`<li>${t}</li>`).join('')}</ol><p class="fine" style="margin:0 0 10px">新图标点开没有地址栏就对了，在那里登录、开启提醒</p>
  <button class="btn btn-p" data-a="close">好的</button>`)}
// 开关 NBQ_JOURNEY_ON 关时的「换浏览器」「放好了吗」两屏（原样保留，开关正式打开后删）
function a2vHtmlOld(k){
  if(k==='open'){const inapp=a2hsKind()==='inapp';
    return `<div class="a2v"><img class="a2v-ic" src="/icons/icon-180.png" alt=""><h2 class="a2v-t">先用 Safari 打开</h2>
      <p class="a2v-s">${inapp?'微信等 App 里不能放到桌面。':'只有 Safari 能把网页放到 iPhone 桌面。'}</p>
      <div class="a2v-card"><img src="/icons/icon-180.png" alt=""><div><b>南伴球</b><span>${esc(location.host)}</span></div></div></div>
      <div style="height:18px"></div><button class="btn btn-p" data-a="a2hsLink">复制链接</button><button class="a2v-l" data-a="a2hsLater">以后再说</button>`}   // 只剩两个选项：「桌面上已经有了」不让用户自己选——有没有图标由系统判断（服务器确认从图标打开过就永久不再提示）
  if(k==='go'){const ho=typeof HO_READY!=='undefined'&&HO_READY;
    return `<div class="a2v"><h2 class="a2v-t sm">放好了吗？</h2><p class="a2v-s">回到桌面，点南伴球。<br>${ho?'从图标打开，自动登录':'从图标打开，登录一次就好'}</p>
      <div class="a2v-home" aria-hidden="true"><i class="a"></i><i class="a"></i><i class="a"></i><i class="a"></i><i class="a"></i><span class="me"><img src="/icons/icon-180.png" alt=""></span><i class="a"></i><i class="a"></i><div class="a2v-dock"></div></div></div>
      <button class="btn btn-p" data-a="a2hsDone">好的</button><button class="a2v-l" data-a="a2hsBack">还没添加？再看一遍</button>${A2V.gate?'<button class="a2v-l" data-a="authAnyway">先在浏览器里登录</button>':''}`}
  return null}
function a2hsScreen(k,gate){A2V.k=k;if(gate!==undefined)A2V.gate=gate;
  if(NBQ_JOURNEY_ON&&k==='open'&&/MicroMessenger/i.test(navigator.userAgent||'')){closeSheet();$('#wxg').innerHTML=wxFull('a2hsLater');$('#wxg').hidden=false;return}
  openSheet(a2vHtml(k));
  if(k==='how')UI.sheetBack=A2V.gate&&typeof authAnyway==='function'?authAnyway:a2hsDismiss;   // 演示屏没有「以后再说」按钮：下滑 / 点遮罩就是「以后再说」。登录前拦截里等于「先在浏览器里用」——直接接着进登录，不用用户再点一次登录
  else if(k==='and')UI.sheetBack=a2hsDismiss;
  else if(A2V.gate&&typeof gateDismiss==='function')UI.sheetBack=gateDismiss;   // 登录前拦截：openSheet 每次都会清掉 sheetBack，所以每换一屏（回来后自动换成「放好了吗」、点「再看一遍」）都要重新挂，否则划掉弹层就不记「以后再说」，下一次点登录又弹一遍
  if(k==='go')try{track('a2hs_back',{via:A2V.gate?'gate':'other'})}catch(_){}}   // 「放好了吗」出现 = 用户添加完回到了页面（a2hs_back 埋点）。a2hs_go 11-27 起不再发：打开即演示，没有「点放到桌面」这一下，再发就等于 a2hs_open，漏斗是假的
// 演示、步骤条、补充说明只认 .a2d 上的 data-step（12-22）。自动轮播 = 当前步骤底下那条进度线走完换下一步；用户一点就停在他点的那步，不再自己跳。没有定时器：弹层收起 / 页面切走时动画暂停，轮播也跟着停
function a2hsStep(i,auto){const d=document.querySelector('.a2d'),c=document.querySelector('.a2v-c');if(!d||!c)return;d.dataset.step=i;if(!auto)c.classList.remove('auto');c.querySelectorAll('li').forEach((x,k)=>x.classList.toggle('cur',k===i))}
const a2hsFlip=()=>{const d=document.querySelector('.a2d');if(d)a2hsStep(1-d.dataset.step)};   // 点演示画面本身（很多人会去点画里的「≡」）：换到另一步
document.addEventListener('animationend',e=>{if(e.animationName!=='a2prog')return;const d=document.querySelector('.a2d');if(d)a2hsStep(1-d.dataset.step,true)});
// 下滑 / 点遮罩关掉演示屏 = 「以后再说」（记一次，策略据此退避）；不是登录前拦截时用
function a2hsDismiss(){if(typeof a2pLater==='function')a2pLater();UI.sheetBack=null;closeSheet()}
// 「放好了吗」的「再看一遍」回到演示
function a2hsNav(d){if(A2V.k==='go'&&d<0)a2hsScreen('how')}
// 用户在演示那一屏离开页面（去分享、添加、被带回桌面），再回来：显示「放好了吗？」。只在「演示屏正在显示」时触发（离开前后各查一次，中间被换成别的弹层 / 关掉都不触发）；全局只挂一个监听
// 「演示屏正在显示」：弹层开着、且里面确实是演示（.a2d）。只看 #sheet 开着不够——别的弹层共用 #sheet，A2V.k 在弹层关掉后也不会重置（复核：别的弹层会被误换成「放好了吗」）
const a2vShown=()=>{const e=document.getElementById('sheet');return !!e&&e.classList.contains('show')&&!!e.querySelector('.a2d')};
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'){A2V.away=A2V.k==='how'&&a2vShown();return}
  if(A2V.away){A2V.away=false;if(A2V.k==='how'&&a2vShown())a2hsScreen('go')}});
