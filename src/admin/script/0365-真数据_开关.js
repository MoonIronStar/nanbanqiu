/* =====================================================================
 * 真数据 · 运行时开关（#49 PR②）：暂停注册 / 维护页 / 停发短信。只有 owner（switch.set）能看、能改；改要写理由，记进操作日志。
 *   开关本身在库里（app_switches），接口见 /admin/api/switches；前台怎么读见 api_spec 运行时开关一节。
 * ===================================================================== */
const RSW={d:null,err:null,loading:false,busy:false};
const RSW_ITEMS=[
  ['register_paused','暂停注册','开：新号码注册被拒（已有账号照常登录、照常使用）。'],
  ['maintenance','维护页','开：除版本和开关查询外，所有前台接口返回「维护中」；后台不受影响（要靠它关）。'],
  ['sms_paused','停发短信','开：前台不再向手机发验证码，提示「短信验证码暂时停发」；已登录的人不受影响。'],
  ['photos_paused','停传照片','开：场边不再接收新照片（上传返回「照片上传暂时关闭」，前台隐藏相机入口）；已发的照片照常显示，文字照常发。'],
  ['off_release_hold','暂停发布（流程闸门）','开：回滚或出事后，合并和推 main 会被合并检查与推送钩子拦住（防止下一次合并盖掉回滚）；用户端、前台完全不受影响。修好后先在 #65「本周」块写一句原因，再关闭。']];
// 前台功能熄灭（ADR 0017，#514 T6 ③）：键 = off_<NBQ_*_ON 去前后缀小写>；清单与 tests/spec/release_contract.json 的 flags + server_switches 一一对应（release_safety ③ 守着）。开 = 对全体关掉该功能，用户下次打开 / 刷新生效
const RSW_FF=[['off_ao','一起看澳网'],['off_aorow','看澳网收成一行（关掉 = 回到大卡）'],['off_aodate','澳网倒计时写明日期'],['off_ao_login','看球：没登录点发帖 / 约看先写清登录要求'],['off_ao_cal','看球：场次加到手机日历'],['off_ao_play','看球：看完约一场（发起球局入口）'],['off_map','网球墙地图（同时关掉服务器地图接口）'],['off_social','Club Social（发现页的俱乐部场次和详情，同时关掉服务器 social 接口）'],['off_social_ask','Club Social 只停「问清再去」清单'],['off_social_write','Club Social 只停更正提交（浏览照常；详情页的入口一起隐藏）'],['off_social_watch','Club Social 停抓取（打开 = 这个库不再抓来源页；前台不受影响）'],['off_social_club','Club Social 停俱乐部资料建议（电话 / 邮箱 / 社交链接；场次照查）'],['off_social_thanks','Club Social 更正被采纳后不再给提交人发「已经改好了」消息'],['off_social_autopause','Club Social 自动暂停（默认开着 = 不自动暂停；关掉后，两位球友去过都说「没开」的场次每天夜里自动撤下待核）'],['off_ao_social','看球发帖回复'],['off_ao_meet','看球约看与组聊天'],['off_ao_wall','看球现场墙（读写一起关）'],['off_ao_ticket','我的澳网票根（澳网梳理 E6）'],['off_a2hs2','添加到桌面引导（二期）'],['off_a2hs_policy','添加到桌面：统一提示规则'],['off_installed','添加到桌面：已装多路判断'],['off_pn_noretry','推送引导：被挡住不补位'],['off_nr_env','通知入口：浏览器里说「放到桌面」'],['off_envdiag','设置页底部环境诊断一行'],['off_push_help','开不了通知时弹分步说明（不再只闪一句去系统设置）'],['off_cel48','徽章和升级庆祝等结束 48 小时'],['off_nsreport','爽约举报改走没来反馈'],['off_locfresh','定位过期后刷新与提示'],['off_sys_budget','系统权限引导：一次打开最多 1 个'],['off_prompt_coord','提示协调器：同一时刻只弹一个（未接入口）'],['off_intro','首页引导条（球场灯）'],['off_flow_login','登录整页流程（NbqFlow）'],['off_flow_profile','新用户资料页整页（NbqFlow）'],['off_rk_top','球拍弹层：贴屏幕上方'],['off_pend','保存中小提示（统一状态胶囊）'],['off_community','加入微信约球群入口（首页 / 页脚 / 设置）'],['off_utr','我的 UTR'],['off_appeal2','新版爽约申诉页'],['off_calloff','没打成 / 我没去'],['off_aftergame','打完编排：出事或问过就不问下周'],['off_recap1','赛后卡一步版'],['off_pref_v2','球友偏好 v2（赛后卡、不再碰面）'],['off_buddies','球友'],['off_citytz','球局时间按城市时区'],['off_sb_photos','场边：照片'],['off_sb_photo_post','场边：照片发布'],['off_sb_later','场边：稍后公开'],['off_sb_newtopic','场边：发起新话题'],['off_sb_fills','场边：话题开头三行'],['off_sb_tones','场边：照片色调'],['off_privwx','私人球局：互相展示微信号'],['off_growth','我的网球手帐（PWA「我的」入口 + 网页顶栏「手帐」）'],['off_grwrite','手帐整屏书写页'],['off_me2','「我的」页重排（ADR 0027）'],['off_loginsafe','登录保护（多标签刷新锁）'],['off_kbaria','键盘新模式 aria（iPhone 默认开；关 = 用户下次打开回旧模式）'],['off_moments','美好时刻：仪式弹层（数据照记）'],['off_avail','留个时间（选时间、撮合、相关提醒，服务器一起停）'],['off_avail_day','留个时间：空日卡点亮时段（关 = 回到旧空日卡）'],['off_avail_invite','留个时间：主动邀请（逛了一圈浮层；关 = 只剩空日卡和「我的」）'],['off_pn_bar','推送引导：业务浮层关掉后出底部条'],['off_board','本周球局单（清单页、清单加入、发起入口；同时关掉服务器清单接口）'],['off_quickjoin','一个「加入」（点一下就发申请；关 = 回到「申请加入」）']];
// 开放新功能（ADR 0017 修订 1）：键 = on_<功能>，只有登记过的（release_contract.json 的 remote_on，release_safety ③a 守着）。[开放键, 名字, 熄灭键, 开放前要满足什么]
const RSW_ON=[['on_social','Club Social','off_social','开放前先过上线条件（ClubSocial_数据与运营方案 §12）：30 场以上已核对、每场有保鲜通道、三项演练做过、两条自动更新准备好。「问清再去」清单不跟着开。']];
const rswIsOn=k=>!!(RSW.d||[]).find(x=>x.key===k&&x.is_on);
function rswOnCard([k,name,offk,desc],b){const on=rswIsOn(k),off=rswIsOn(offk),x=(RSW.d||[]).find(x=>x.key===k);
  return `<div class="card" data-rswon="${k}"><div class="ch"><b>${esc(name)}</b><span class="pill ${on?(off?'c':'g'):''}">${on?(off?'已开放，但被远程关闭':'已开放'):'未开放'}</span><small>${x&&x.updated_at?'上次改动 '+esc(admStamp(x.updated_at)):'还没改过'}</small></div>
    <p class="cap">${esc(desc)}</p>${off?`<p class="cap">下面的「远程关闭」开着，用户现在看不到；要先点「恢复」。</p>`:''}<div class="rowacts"><button class="btn sm ${on?'':'p'}" data-rsw="set" data-k="${k}" data-v="${on?0:1}"${b}>${on?'收回':'开放'}</button></div></div>`}
async function rswLoad(){if(RSW.loading)return;RSW.loading=true;const r=await admApi('GET','/switches');RSW.loading=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.switches)){RSW.d=r.body.switches;RSW.err=null}else RSW.err=realErr(r);if(RL.me&&S.page==='switches')render()}
function realSwitchesPage(){if(!realCan('switch.set'))return `<div class="card nodata"><h2>开关</h2><p>运行时开关只有超级管理员能看和改。</p></div>`;
  if(!RSW.d&&!RSW.err&&!RSW.loading)rswLoad();
  if(!RSW.d)return `<div class="card nodata"><h2>开关</h2><p>${RSW.err?esc(RSW.err)+' <button class="btn sm" data-rsw="reload">重试</button>':'读取中…'}</p></div>`;
  const by={},b=RSW.busy?' disabled':'';RSW.d.forEach(x=>{by[x.key]=x});
  return RSW_ITEMS.map(([k,name,desc])=>{const on=!!(by[k]&&by[k].is_on);
    return `<div class="card"><div class="ch"><b>${esc(name)}</b><span class="pill ${on?'w':'g'}">${on?'已开启':'关闭中'}</span><small>${by[k]&&by[k].updated_at?'上次改动 '+esc(admStamp(by[k].updated_at)):'还没改过'}</small></div>
    <p class="cap">${esc(desc)}</p><div class="rowacts"><button class="btn sm ${on?'':'p'}" data-rsw="set" data-k="${k}" data-v="${on?0:1}"${b}>${on?'关闭':'开启'}</button></div></div>`}).join('')
    +`<h3>开放新功能（正式站默认关着的）</h3><p class="cap">开放 = 对所有人显示。用户的页面要先读到开关，再下一次打开才出现，所以第一次来的人（含点分享链接的）当次看不到。收回 = 入口隐藏，同样下次打开生效；出了问题用下面的「远程关闭」，服务器接口会一起停。</p>`+RSW_ON.map(x=>rswOnCard(x,b)).join('')
    +`<h3>前台功能（出问题时对全体关掉）</h3><p class="cap">开启 = 这个功能对所有人关掉（入口隐藏、不读接口）；用户下次打开或刷新后生效，已开着的页面不动。关闭 = 恢复原样。</p>`
    +RSW_FF.map(([k,name])=>{const on=!!(by[k]&&by[k].is_on),rel=RSW_ON.find(x=>x[2]===k),idle=rel&&!rswIsOn(rel[0]);
      return `<div class="card"><div class="ch"><b>${esc(name)}</b><span class="pill ${on?'w':'g'}">${on?'已远程关闭':idle?'未开放':'正常'}</span><small>${by[k]&&by[k].updated_at?'上次改动 '+esc(admStamp(by[k].updated_at)):'还没改过'}</small></div>
      <div class="rowacts"><button class="btn sm ${on?'p':''}" data-rsw="set" data-k="${k}" data-v="${on?0:1}"${b}>${on?'恢复':'远程关闭'}</button></div></div>`}).join('')
    +`<p class="cap">每次开关都要写理由，和你的名字一起记进操作日志。前台最多约 5 秒内生效；开启「维护页」后别忘了关。</p>`}
if(NBQ_MODE==='real'){REAL_PAGES.switches=()=>realSwitchesPage();REAL_RESET.push(()=>Object.assign(RSW,{d:null,err:null,loading:false,busy:false}));
  document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-rsw]');if(!t||t.disabled)return;const k=t.dataset.rsw;
    if(k==='reload'){RSW.err=null;render();return rswLoad()}
    if(k==='set'){const rel=RSW_ON.find(x=>x[0]===t.dataset.k),ff=RSW_FF.find(x=>x[0]===t.dataset.k),it=rel||ff||RSW_ITEMS.find(x=>x[0]===t.dataset.k);if(!it)return;const on=t.dataset.v==='1';
      const act=rel?(on?'开放':'收回'):ff?(on?'远程关闭':'恢复'):on?'开启':'关闭';
      return admAskReason(`${act}「${it[1]}」`,async reason=>{if(RSW.busy)return;RSW.busy=true;render();
        const r=await admApi('POST','/switches/set',{key:it[0],on,reason});RSW.busy=false;
        if(r.status===401){toLogin('登录已过期，请重新登录');return}
        if(!r.ok){admToast(realErr(r));render();return}
        admToast(`已${act}「${it[1]}」`);RSW.d=null;rswLoad()})}})}
