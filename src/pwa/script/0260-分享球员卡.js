function doSaveCard(uid){const src=$('#sheet').querySelector('.shot');if(!src)return;
  const tmp=document.createElement('div');tmp.style.cssText='position:fixed;left:-9999px;top:0';tmp.innerHTML=shareShot(uid);document.body.appendChild(tmp);
  const el=tmp.firstElementChild;
  if(window.html2canvas)nbqShot(el,3).then(bl=>{tmp.remove();if(bl){imgSave(bl,`nanbanqiu-${fmtNo(U(uid).no)}.png`)}else toast('保存失败'+(window.SC_ERR?'（'+SC_ERR+'）':'')+'，请截图保存')});
  else{tmp.remove();toast('需要联网加载保存组件，也可以直接截图')}}
function openBlock(uid){const u=U(uid);openSheet(`<div class="sh-t">屏蔽 ${esc(u.name)}？</div><p class="sh-s" style="margin-bottom:12px">屏蔽后：</p>
  <ul class="tips"><li><i>🙈</i><div>TA 看不到你发起的球局<small>包括通过分享链接打开</small></div></li><li><i>✋</i><div>TA 无法申请加入你的球局<small>TA 当前的待确认申请会自动婉拒</small></div></li><li><i>👀</i><div>你也不会再看到 TA 发起的球局</div></li><li><i>🔕</i><div>对方不会收到任何通知</div></li></ul>
  <button class="btn btn-d" data-a="doBlock" data-u="${uid}">屏蔽</button><div style="height:8px"></div><button class="btn btn-s" data-a="close">取消</button><p class="fine">可以在「我的 → 屏蔽名单」中随时解除</p>`)}
function openBlocklist(){const l=[...ME.blocked].map(U);openSheet(`<div class="sh-t">屏蔽名单</div>
  ${l.length?l.map(u=>`<div class="cp">${av(u)}<span class="v"><b>${esc(u.name)}</b><small>UTR ${f1(u.ntrp)}</small></span><button class="sbtn" style="flex:none" data-a="unblock" data-u="${u.id}">解除</button></div>`).join(''):'<div class="empty" style="padding:24px"><div class="ic"><svg width="28" height="28"><use href="#i-ban"/></svg></div><b>名单是空的</b></div>'}`)}
const reportMail=uid=>{const u=uid?U(uid):null;return `mailto:safety@nanbanqiu.app?subject=${encodeURIComponent(u?`举报用户：${u.name}（${u.id}）`:'举报 / 安全问题')}&body=${encodeURIComponent('请描述发生了什么（时间、球局、经过），可附截图：\n\n')}`};
function openSafety(){openSheet(`<div class="center"><div class="bigic" style="background:var(--gss);color:var(--g)"><svg><use href="#i-shield"/></svg></div><div class="sh-t">安全约球</div></div>
  ${pactHTML(false)}<div class="pact-t2">见面安全</div><ul class="tips"><li><i>🏟</i><div>在公开球场见面<small>第一次约球选白天或灯光充足的时段，不去私人住所</small></div></li>
    <li><i>📍</i><div>把球局链接发给朋友或家人<small>让他们知道你在哪、和谁打球</small></div></li>
    <li><i>🔒</i><div>保护个人信息<small>不需要提前转账，不透露住址、证件等信息</small></div></li>
    <li><i>🚪</i><div>如感不适可随时离开<small>取消参加不需要理由，也不会被记录</small></div></li>
    <li><i>🚫</i><div>遇到骚扰或不当行为<small>点对方头像 → 屏蔽或举报，我们会在 24 小时内处理</small></div></li>
    <li><i>🆘</i><div>紧急情况请拨打 000<small>澳大利亚报警 / 救护 / 消防</small></div></li></ul>
  <a class="btn btn-s" href="${reportMail()}"><svg><use href="#i-mail"/></svg>举报邮箱 safety@nanbanqiu.app</a>`,true)}
function openContact(){openSheet(`<div class="sh-t">联系我们</div>
  <div class="contact"><a href="${reportMail()}"><span style="font-size:22px">🛡</span><span><b>举报与安全</b><small>违反球友约定、骚扰、虚假信息 · safety@nanbanqiu.app</small></span></a>
  <a href="mailto:hello@nanbanqiu.app?subject=${encodeURIComponent('南伴球反馈')}"><span style="font-size:22px">💬</span><span><b>建议与反馈</b><small>功能建议、Bug、球场信息更正 · hello@nanbanqiu.app</small></span></a>
  <a href="mailto:club@nanbanqiu.app?subject=${encodeURIComponent('Club 合作')}"><span style="font-size:22px">🏟</span><span><b>Club / 球场合作</b><small>场地优惠、活动合作 · club@nanbanqiu.app</small></span></a></div>
  <p class="fine">写明对方昵称、球局时间和经过</p>`)}
function openCommunity(){openSheet(`<div class="center"><div class="bigic" style="background:#E7F7EC;color:#07C160"><svg><use href="#i-wx"/></svg></div><div class="sh-t">加南伴球小助手，进球友群</div><p class="sh-s">长按识别二维码，备注「南伴球」，拉你进群</p><div class="qr" id="cqr"></div></div>`);qr($('#cqr'),shareURL('https://nanbanqiu.app/'+CITY.slug+'/community'))}
function qr(el,text){if(!el)return;el.innerHTML='';if(window.QRCode)new QRCode(el,{text,width:156,height:156,colorDark:'#1B2620',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});else el.innerHTML=`<div style="color:#1B2620;width:100%;height:100%">${qrSVG(text)}</div>`}

/* 位置 */
// 定位询问：和「放到桌面」「开启通知」同一套结构（标题 + 一句话 + 一块「能得到什么」的预览 + 一个主按钮）。预览是示意（aria-hidden），球场和局数都不是真实数据。
// 不放第二个大按钮：「手动选择」降为主按钮下方的一行文字，免得和主按钮抢视线；划掉弹层 = 暂不
function locPreviewHTML(){
  return `<div class="lc-map" aria-hidden="true"><svg viewBox="0 0 300 132"><g fill="none" stroke="#D5DDD8"><circle cx="150" cy="78" r="26"/><circle cx="150" cy="78" r="52"/><circle cx="150" cy="78" r="78"/></g><circle class="lc-rip" cx="150" cy="78" r="9" fill="none" stroke="#1F7A45" stroke-width="1.5"/><circle cx="150" cy="78" r="8" fill="#1F7A45" stroke="#fff" stroke-width="3"/>
    <g fill="#1F7A45" stroke="#fff" stroke-width="2"><circle class="lc-d" cx="203" cy="52" r="5"/><circle class="lc-d" cx="92" cy="104" r="5"/><circle class="lc-d" cx="226" cy="100" r="5"/></g></svg>
    <span style="left:66%;top:36%">Hawthorn TC · <b>2 局</b></span><span style="left:33%;top:76%">NTC · <b>1 局</b></span><span style="left:74%;top:73%">Glenvale TC · <b>3 局</b></span></div>`}
function openLocSheet(){LOC.asked=true;nbqLocSave();
  openSheet(`<div class="a2v"><h2 class="a2v-t sm">发现附近的球局</h2>${locPreviewHTML()}<p class="lc-priv">位置只用来排序，不会公开给任何人</p></div>
  <button class="btn btn-p" data-a="locAllow">使用我的位置</button><button class="lc-skip" data-a="locPick">手动选择</button>`)}
const nbqLocSave=()=>{try{localStorage.setItem('nbq_loc',JSON.stringify({city:CITY.slug,lat:nbqLocDp(LOC.lat),lng:nbqLocDp(LOC.lng),label:LOC.label,source:LOC.source,t:LOC.t||0,acc:LOC.acc==null?null:LOC.acc}))}catch(e){}};
function requestLocation(){closeSheet();nbqGeoFix((lat,lng,b,acc)=>{if(setLoc(lat,lng,b.name,'gps',acc)!==false)toast('已定位到 '+b.name+geoCoarse(acc))},r=>{r==='unavailable'?locNoFix(geoWhy(r)):fallbackLoc(geoWhy(r));if(r==='denied')openGeoDenied()})}
// 被拒绝后：页面不能再弹系统窗口，只能指引去设置（Issue #981，和通知的 openPushDenied 同一家族）；本次打开 App 只弹一次
let GEO_DENIED_SHOWN=false;
function openGeoDenied(){if(GEO_DENIED_SHOWN)return;GEO_DENIED_SHOWN=true;const ua=navigator.userAgent||'',ios=/iPhone|iPad|iPod/.test(ua)||(/Mac/.test(ua)&&navigator.maxTouchPoints>1);
  // 两步：序号 + 竖线串起；第一步一行字，第二步「路径标签 + 一行动作」（Issue #981，设计稿 A）
  const s1=ios?'打开「设置」':'长按南伴球图标，点「应用信息」',path=ios?['隐私与安全','定位服务']:['权限'],s2=ios?'找到「南伴球」':'找到「位置」';
  openSheet(`<div class="a2v"><h2 class="a2v-t sm">打开位置</h2><p class="a2v-s">两步开启定位，回来自动找附近球局</p></div>
  <ol class="pdsteps gd"><li><span class="gd-n">1</span><b class="gd-t1">${s1}</b></li>
  <li><span class="gd-n">2</span><div class="gd-x"><div class="gd-path">${path.map((t,k)=>(k?'<i>›</i>':'')+'<span>'+t+'</span>').join('')}</div><b class="gd-t2">${s2}</b></div></li></ol>
  <button class="btn btn-p" data-a="geoRecheck">我已打开</button><button class="lc-skip" data-a="locPick">手动选择</button>`)}
function geoPermNow(){try{return navigator.permissions&&navigator.permissions.query?navigator.permissions.query({name:'geolocation'}).then(r=>r.state,()=>'?'):Promise.resolve('?')}catch(e){return Promise.resolve('?')}}
// 点「我已打开」：已允许就直接定位；还是关着就留在弹层里提示；读不到状态（部分 iOS）就直接试一次定位
function geoRecheck(){geoPermNow().then(st=>{if(st==='denied'){toast('位置还没打开，到设置里再看看');return}GEO_DENIED_SHOWN=false;requestLocation()})}
// 用户从系统设置回到页面：权限变成「允许」就自动接着定位。只在「被拒指引」弹层开着时检查
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;
  const e=document.getElementById('sheet');if(!e||!e.classList.contains('show')||!e.querySelector('[data-a="geoRecheck"]'))return;
  geoPermNow().then(st=>{if(st==='granted')geoRecheck()})});
function openSuburbPicker(){SBS.q='';SBS.letter=null;openSheet(`<div class="sh-t">位置与距离</div>
  <button class="btn btn-s" data-a="locAllow" style="color:var(--blue);margin-bottom:6px"><svg><use href="#i-nav"/></svg>使用当前位置</button>
  <div class="lab">距离</div><div class="opt eq" style="--n:5">${RADII.map(r=>`<button class="${F.radius===r?'on':''}" data-radius="${r}">${r} km</button>`).join('')}</div>
  <div class="lab">区域</div><div class="sbq"><svg><use href="#i-pin"/></svg><input id="sbQ" placeholder="区名、邮编或中文名" autocomplete="off" spellcheck="false"></div>
  <div id="sbBody">${sbBody()}</div>`,true);const i=$('#sbQ');nbqText.bind(i,v=>{SBS.q=v;SBS.letter=null;$('#sbBody').innerHTML=sbBody()},{clean:v=>v,dedupe:false})}   // 输入法统一层（0156）
const sbRow=(s,q)=>`<button class="sbr${LOC.label===s.name?' on':''}" data-suburb="${esc(s.name)}"><span>${sbHL(s.name,q)}</span><em>${s.pc}</em></button>`;
const SB_AZ=[...new Set(SUBURBS.map(s=>s.name[0].toUpperCase()))].sort();
// 区域：搜索 + 最近 + 常用 + 按首字母。每一行右边统一是邮编
function sbBody(){const q=SBS.q.trim();
  if(q){const m=sbSearch(q,12);return m.length?`<div class="sbl">${m.map(s=>sbRow(s,q)).join('')}</div>`:`<div class="sbno">未找到「${esc(q)}」，可输入邮编搜索</div>`}
  if(SBS.letter){const list=SUBURBS.filter(s=>s.name[0].toUpperCase()===SBS.letter);return `<button class="sbback" data-sbl="">‹ ${SBS.letter}<span>${list.length} 个区</span></button><div class="sbl">${list.map(s=>sbRow(s)).join('')}</div>`}
  const chip=s=>`<button data-suburb="${esc(s.name)}" class="${LOC.label===s.name?'on':''}">${esc(s.name)}</button>`;
  const RL=sbRecentList(),rec=RL.map(n=>SUBURBS.find(s=>s.name===n)).filter(Boolean),hot=sbHot(6+RL.length).map(x=>x.s).filter(s=>!RL.includes(s.name)).slice(0,6);
  return (rec.length?`<div class="sbh">最近</div><div class="cchips">${rec.map(chip).join('')}</div>`:'')+(hot.length?`<div class="sbh">常用</div><div class="cchips">${hot.map(chip).join('')}</div>`:'')
    +`<div class="sbh">按首字母</div><div class="sbaz">${SB_AZ.map(l=>`<button data-sbl="${l}">${l}</button>`).join('')}</div>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-sbl]');if(!b)return;e.stopPropagation();SBS.letter=b.dataset.sbl||null;const x=$('#sbBody');if(x){x.innerHTML=sbBody();const sh=$('#sheet'),q=$('#sbQ');if(sh&&q)sh.scrollTop=Math.max(0,q.offsetTop-80)}},true);
function openFilter(){const draw=()=>openSheet(`<div class="sh-t">筛选</div>
  <div class="lab">UTR</div><div class="opt eq" style="--n:5">${UB.map((b,i)=>`<button class="${F.levels.has(i)?'on':''}" data-flv="${i}">${b[2]}</button>`).join('')}</div>
  <div class="lab">玩法</div><div class="opt eq">${Object.entries(TYPE).map(([k,v])=>`<button class="${F.types.has(k)?'on':''}" data-fty="${k}">${v}</button>`).join('')}</div>
  ${tagFilterHTML(t=>`<div class="lab">${t}</div>`)}
  <div class="row2" style="margin-top:22px"><button class="btn btn-s" data-a="fReset">重置</button>${(()=>{const L=api.list().filter(c=>!c.past),n=L.filter(c=>dOff(c.start)===UI.day).length;if(n)return `<button class="btn btn-p" data-a="close">显示 ${n} 个球局</button>`;const nx=[1,2,3,4,5,6].map(k=>UI.day+k).find(o=>o<7&&L.some(c=>dOff(c.start)===o));if(nx==null)return `<button class="btn btn-p" data-a="close">没有符合的球局</button>`;const d=cwOf(dayAt(nx)),m=L.filter(c=>dOff(c.start)===nx).length;return `<button class="btn btn-p" data-fday="${nx}">${nx===1?'明天':WD[d.getDay()]} ${d.getMonth()+1}/${d.getDate()} 有 ${m} 局</button>`})()}</div>`);UI.redrawFilter=draw;draw()}

/* 登录 */
let AUTH={next:null,phone:'',cc:'+61',t:0},NP={ntrp:3.0,clubs:[]};
function openAuth(next,why){AUTH.next=next;
  if(typeof NBQ_FLOW_LOGIN_ON!=='undefined'&&NBQ_FLOW_LOGIN_ON){nbqFlowLogin(why);return}   // #689：开关开 = 全屏分步流程；关 = 下面的旧弹层
  openSheet(`<div class="sh-t">用手机号继续</div>${why?`<p class="sh-s">${why}</p>`:''}
  <div class="phone"><select class="inp" id="cc">${COUNTRIES.map(k=>`<option>${k.dial}</option>`).join('')}</select><input class="inp" id="ph" inputmode="tel" autocomplete="tel" placeholder="0412 345 678"></div>
  <div style="height:12px"></div><button class="btn btn-p" data-a="sendCode">获取验证码</button><p class="fine">${typeof SBA!=='undefined'&&SBA.on()?'目前仅支持澳洲手机号（04 开头）<br>':'演示：任意手机号和 6 位验证码<br>'}继续即表示同意${legalLinks()}</p>`);$('#sheet').classList.add('top');setTimeout(()=>$('#ph')&&$('#ph').focus({preventScroll:true}),350)}
function openOtp(){if(NbqFlow.isOpen()){NbqFlow.go('otp','f');return}openSheet(`<button class="btn-link" data-a="login" style="height:auto;margin-bottom:6px">‹ 修改手机号</button><div class="sh-t">输入验证码</div><p class="sh-s">已发送至 ${esc(AUTH.cc)} ${esc(AUTH.phone)}</p>
  <input class="inp otp num" id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······"><div class="otp-st" id="otpSt" role="status" aria-live="polite"></div><div class="fine" id="resend">60 秒后可重新发送</div>`);$('#sheet').classList.add('top');
  let n=60;clearInterval(AUTH.t);AUTH.t=setInterval(()=>{n--;const r=$('#resend');if(!r){clearInterval(AUTH.t);return}r.innerHTML=n>0?n+' 秒后可重新发送':'<b style="color:var(--g)" data-a="sendCode">重新发送</b>';if(n<=0)clearInterval(AUTH.t)},1000);
  setTimeout(()=>{const o=$('#otp');if(!o)return;o.focus({preventScroll:true});o.oninput=()=>{o.value=o.value.replace(/\D/g,'');const st=$('#otpSt');if(st&&st.className==='otp-st err'){st.className='otp-st';st.textContent=''}if(o.value.length===6){sbaOtpDone(o.value)}}},350)}
function openNewProfile(){NbqFlow.close(true);if(typeof NBQ_FLOW_PROFILE_ON!=='undefined'&&NBQ_FLOW_PROFILE_ON){nbqFlowProfile();return}   // #778 步骤 3：开关开 = 整页 v3；关 = 下面的旧弹层
  const near=Object.values(VEN).filter(v=>!(NBQ_NET&&v.custom)).sort((a,b)=>km(LOC,a)-km(LOC,b)).slice(0,6);
  const draw=()=>openSheet(`<div class="sh-t">欢迎来到南伴球 👋</div>
  <div class="lab">昵称</div><input class="inp" id="npName" maxlength="20" placeholder="球友怎么称呼你" value="${esc(NP.name||'')}"><div class="lab">姓 <span>选填</span></div><input class="inp" id="npLast" data-keep maxlength="20" autocapitalize="words" placeholder="英文，如 Zhang" value="${esc(NP.last||'')}">
  <div class="lab">UTR</div><div class="utrin"><button data-nlv="${Math.max(UTR_MIN,NP.ntrp-.5)}">−</button><b>${f1(NP.ntrp)}</b><button data-nlv="${Math.min(UTR_MAX,NP.ntrp+.5)}">+</button></div>
  <div class="utre">${UTR_EST.map(([l,v])=>`<button data-nlv="${v}" class="${NP.ntrp===v?'on':''}">${l}</button>`).join('')}</div>
  <div class="lab">性别</div><div class="opt eq">${[['f','女生'],['m','男生'],['x','不透露']].map(([k,l])=>`<button data-sx="npg" data-v="${k}" class="${(NP.gender||'x')===k?'on':''}">${l}</button>`).join('')}</div>
  <div class="lab">Home Club</div><div class="cchips">${near.map(v=>`<button data-npc="${v.id}" class="${NP.clubs.includes(v.id)?'on':''}">${esc(v.short)}</button>`).join('')}</div>
  <label class="npadult"><input type="checkbox" id="npAdult"${NP.adult?' checked':''}><span>我已满 18 岁，并同意${legalLinks()}</span></label>
  <div id="npErr" style="color:var(--red);font-size:13px;margin-top:6px"></div><div style="height:14px"></div><button class="btn btn-p" data-a="npDone">${AUTH.next?'完成并继续':'完成'}</button>`,false,false,true);
  NP.redraw=()=>{NP.name=$('#npName').value;NP.adult=!!($('#npAdult')&&$('#npAdult').checked);draw()};draw()}
// 填完资料后的提交（旧弹层的 npDone 与整页 v3 共用）：真实模式 → 注册接口；演示模式 → 本地建号。o.pact：用户在小字里看过《球友约定》并点了按钮，一并记同意
function npFinish(n,o){if(NBQ_NET){nbqNpDone(n,o);return}
  api.login({name:n,last:npLastInitial($('#npLast')&&$('#npLast').value),ntrp:NP.ntrp,home_club_ids:[...NP.clubs],gender:NP.gender==='f'||NP.gender==='m'?NP.gender:null,adult_confirmed_at:new Date().toISOString(),terms_version:LEGAL_V.terms,privacy_version:LEGAL_V.privacy});/* = api_consent_accept(true) */if(o&&o.pact&&ME)ME.pact_at=Date.now();sbaSaveProf();toast('账号已创建 · 以后打开链接自动登录');const nx=AUTH.next;AUTH.next=null;NP={ntrp:3.0,clubs:[]};closeSheet();render();if(nx)setTimeout(nx,380)}

/* 申请 / 取消 */
function openApply(id){APPLY_ETA=0;const c=api.get(id),h=c.host,gap=ME.ntrp<c.ntrp_min-.5||ME.ntrp>c.ntrp_max+1;
  openSheet(`<div class="sh-t">申请加入</div>
  <div class="mini">${av(h)}<div style="flex:1;min-width:0"><b>${relDay(c.start)} ${hm(c.start)} · ${esc(c.v.short)}</b><span class="s">${TYPE[c.game_type]} · UTR ${lvl(c)} · 发起人 ${esc(h.name)}</span></div></div>
  <div class="lab">说一句 <span>选填</span></div><textarea class="inp" id="applyMsg" maxlength="140">你好，我 ${f1(ME.ntrp)} 左右，希望一起打！</textarea>
  <div class="qchips">${['可以带新球','时间可以灵活','住得很近'].map(q=>`<button data-q="${q}">+ ${q}</button>`).join('')}</div>
  ${etaChips(c)}
  ${gap?`<div class="warn">你的水平 ${f1(ME.ntrp)} 与要求 ${lvl(c)} 有差距，可能不会通过。</div>`:''}
  <div style="height:16px"></div><button class="btn btn-p" data-a="doApply" data-g="${id}">发送申请</button>`)}
function openApplied(id){const c=api.get(id),v=NBQ_PN_BAR_ON?null:nrView('applied'),gate=()=>nbqPromptCtx('a2hs_applied',()=>a2pGate('applied'));   // T6 情境片：「放到桌面」先问协调器（关开关 = 只问 a2pGate）   // 开关 NBQ_NR_ENV_ON 开：照 0494 的表（列 applied）；还要放到桌面 / 在微信里时照旧过 a2pGate('applied')
  const card=NBQ_PN_BAR_ON?pnLaterHTML('applied'):v!==undefined?(!v||(v.st==='need_install'||v.st==='wechat')&&!gate()?'':(v.b?`<button class="btn btn-p" data-a="${v.a}">${v.b}</button>`:'')+(v.p?`<p class="fine" style="margin:6px 0 4px">${v.p}</p>`:''))
    :ENV==='wechat'?(!gate()?'':`<button class="btn btn-p" data-a="wxguide">在浏览器打开，接收通知</button><p class="fine" style="margin:6px 0 4px">微信内无法推送通知</p>`)
    :ENV==='safari'?(a2hsAdded()?`<p class="fine" style="margin:6px 0 4px">从桌面图标打开后可接收回复提醒</p>`:!gate()?'':`<button class="btn btn-p" data-a="a2hs">${a2n('添加到主屏幕，接收通知',iosPushOk()?'放到桌面，回复马上知道':'放到桌面，所有球局一眼看到')}</button>`):PUSH.enabled?'':`<button class="btn btn-p" data-a="enablePush">开启通知</button>`;
  openSheet(`<div class="center"><div class="bigic" style="background:var(--gs);color:var(--g)"><svg><use href="#i-check"/></svg></div><div class="sh-t">申请已发送</div><p class="sh-s">${esc(c.host.name)} 确认后${NOTIFY_WHERE()}</p></div>${card}${emAskHTML(false)}<div style="height:8px"></div><button class="btn ${/btn-p/.test(card)?'btn-link w100':'btn-p'}" data-a="close">好的</button>`)}
function openLeave(id){const c=api.get(id),appr=c.mine==='approved';
  openSheet(`<div class="sh-t">${appr?'取消参加？':'撤回申请？'}</div><p class="sh-s">${appr?`${esc(c.host.name)} 会收到通知，名额会重新开放。${ugLeaveTxt(c)}`:'撤回后可以重新申请。'}</p>
  <button class="btn btn-d" data-a="doLeave" data-g="${id}">${appr?'取消参加':'撤回申请'}</button><div style="height:8px"></div><button class="btn btn-s" data-a="close">再想想</button>`)}
function openCancelGame(id){const c=api.get(id),n=c.appr.length-1+c.pend.length;
  openSheet(`<div class="sh-t">取消这个球局？</div><p class="sh-s">${n?`${n} 位球友会收到通知。`:'还没有球友加入。'}</p>
  <button class="btn btn-d" data-a="doCancelGame" data-g="${id}">取消球局</button><div style="height:8px"></div><button class="btn btn-s" data-a="close">保留</button>`)}
let CL=[],CLQ='';const CLUB_COLL=new Intl.Collator(['zh-Hans-u-co-pinyin','en'],{sensitivity:'base',numeric:true});
nbqText.onDoc('#clQ',v=>{CLQ=v;const l=document.getElementById('clList');if(l)l.innerHTML=clubRows()},{clean:v=>v,dedupe:false});   // 输入法统一层（0156）
function openClubs(){CL=[...myClubIds()];CLQ='';openSheet(`<div class="sh-t">${typeof NBQ_ME2_ON!=='undefined'&&NBQ_ME2_ON?'我的球场':'我的 Club'}</div>
  <div class="vp" style="margin:0 0 8px"><div class="vp-in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="clQ" placeholder="搜索 Club 名称或区域" autocomplete="off" spellcheck="false"></div></div>
  <div id="clList">${clubRows()}</div>
  <div style="position:sticky;bottom:calc(-18px - var(--hb));margin:12px -20px calc(-18px - var(--hb));padding:12px 20px calc(18px + var(--hb));background:linear-gradient(to top,#fff 78%,rgba(255,255,255,0))"><button class="btn btn-p" data-a="saveClubs">完成${CL.length?`（${CL.length}）`:''}</button></div>`,true)}

/* 分享 */
const shareText=c=>`🎾 南伴球｜${xhsDate(c.start)} ${hm(c.start)} ${c.v.short}\n${TYPE[c.game_type]} · UTR ${lvl(c)} · ${gClosed(c)||(c.spots>0?'缺 '+c.spots+' 位':'已满')}\n👉 ${shareURL('https://nanbanqiu.app/g/'+c.share_code,'text')}`;
// 链接卡片的标题 / 描述：和服务端 server/og/card.mjs 同一套文案（tests/frontend/og_parity 逐个核对）
const ogTitle=c=>`${xhsDate(c.start)} ${hm(c.start)} · ${c.v.short} · ${gClosed(c)||(c.spots>0?`缺${c.spots}位球友 · UTR ${lvl(c)}`:'已满员')}`;
const ogDesc=c=>`${TYPE[c.game_type]}｜发起人 ${c.host.name}${c.host.ntrp==null?'':' UTR '+f1(c.host.ntrp)}`;
// 缩略图 = 链接卡片上真实显示的那张（服务端 og:image = /icons/og-share.jpg（300×300、7KB：微信对缩略图有体积限制，原 512 图 190KB 加载不出）），预览和真实卡片一致
const thumbHTML=c=>`<div class="thumb"><svg viewBox="0 0 100 100"><use href="#logo"/></svg></div>`;
const wxPreviewHTML=c=>{const h=c.host;return `<div class="wxchat"><div class="wxmsg">${av(h)}<div class="wxcard"><b>${esc(ogTitle(c))}</b><div class="r"><p>${esc(ogDesc(c))}</p><div class="th">${thumbHTML(c)}</div></div><div class="src">南伴球</div></div></div></div>`};
const ogAHTML=c=>`<div class="ogW">${ticketHTML(c)}</div>`;
const ogLHTML=c=>`<div class="ogL"><div class="l"><svg viewBox="0 0 100 100"><use href="#ball"/></svg><b>南伴球<small>${esc(CITY.zh)}网球约球</small></b></div><div class="r"><div class="t">${xhsDate(c.start)} · ${hm(c.start)}</div><div class="p">${esc(c.v.short)}</div><div class="v">${esc(c.v.name)} · ${TYPE[c.game_type]} · UTR ${lvl(c)}</div><div class="n"><i></i>${gClosed(c)||(c.spots>0?`缺 ${c.spots} 位球友`:'已满员')}</div></div></div>`;
// 分享球局：打开渠道面板；选微信再发给朋友，对方收到的是链接卡片（标题 / 描述 / 缩略图来自服务端 og 标签，预览图就是它的样子）；
// 微信里打开时没有系统面板，改成提示点右上角 ···；没有系统分享（电脑等）才退回复制文案
function setOg(c){const m=(p,v)=>{let e=document.querySelector(`meta[property="${p}"]`);if(!e){e=document.createElement('meta');e.setAttribute('property',p);document.head.appendChild(e)}e.setAttribute('content',v)};
  m('og:title',ogTitle(c));m('og:description',ogDesc(c));m('og:url',nbqLinkFor('https://nanbanqiu.app/g/'+c.share_code,location.hostname))}
function wxShare(id){const c=api.get(id),np=nmPath(c);if(np){closeSheet();bdSend('names',true,np.slice(3),'',nmTitle());return}   // 群主发到微信群：带密码的链接，群友写名字就能加入（#2181）
  setOg(c);
  if(ENV==='wechat'){closeSheet();openWxShareGuide();return}
  const fb=()=>copy(shareText(c),'已复制，去微信群粘贴');
  // iOS 分享面板把「当前页面标题」交给微信（不认 share() 的 title 参数）：分享前临时换成球局标题，结束后还原
  const t0=window.__wxT0||(window.__wxT0=document.title),u0=window.__wxU0||(window.__wxU0=location.pathname+location.search+location.hash),
    back=()=>{document.title=t0;window.__wxT0=0;try{history.replaceState(history.state,'',u0)}catch(_){}window.__wxU0=0};document.title=ogTitle(c);
  // 微信分享扩展随后会再抓「当前页面网址」的标题（先抓到「南伴球」、再抓到通用标题，把上面换好的盖掉，11-29 真机）：分享期间把地址栏临时换成这个球局的分享页网址（只换路径，同源），结束后还原
  try{history.replaceState(history.state,'','/g/'+c.share_code+'?s=wx')}catch(_){}
  // 标签页标题要先生效（Safari 读的是它，不是 document.title 的瞬时值）：等 350ms 再弹面板，仍在点击后的有效时间内
  if(navigator.share)setTimeout(()=>navigator.share({title:ogTitle(c),url:shareURL('https://nanbanqiu.app/g/'+c.share_code,'wx')}).catch(e=>{if(!e||e.name!=='AbortError')fb()}).finally(back),350);else{back();fb()}}
function openWxShareGuide(){$('#wxg').hidden=false;$('#wxg').innerHTML=`<svg class="arrow" viewBox="0 0 100 100" fill="none" stroke="#C6EA3D" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 92 C 30 52, 55 32, 84 14"/><path d="M67 11 L85 13 L80 30"/></svg>
  <h3>发给微信好友或群</h3><p class="lead">点右上角 <em>···</em>，选「发送给朋友」或「分享到群聊」</p><button class="btn" data-a="wxclose">知道了</button>`}
function openShare(id){const c=api.get(id);
  openSheet(`<div class="sh-t">分享球局</div>${wxPreviewHTML(c)}
  <div class="sgrid"><button data-a="wxShare" data-g="${id}"><span class="si" style="background:#E7F7EC;color:#07C160"><svg><use href="#i-wx"/></svg></span>发到微信群</button>
  <button data-a="sysShare" data-g="${id}"><span class="si"><svg><use href="#i-share"/></svg></span>更多</button>
  <button data-a="poster" data-g="${id}"><span class="si" style="background:#FDECEE;color:#FF2442"><svg><use href="#i-img"/></svg></span>发到小红书</button></div>
  ${pushNudgeHTML('game')}`)}
// 发到小红书：浮层是统一组件 NbqShare（单渠道，不画标签）。点一下 = 复制文案 + 系统分享面板（图 + 文案）；海报图打开时就生成（iOS 要求分享发生在点击后很短时间内）
const POSTER_W=300;
function posterRatio(c){const t=document.createElement('div');t.style.cssText='position:fixed;left:-9999px;top:0';t.innerHTML=ogAHTML(c);document.body.appendChild(t);const r=t.firstElementChild.getBoundingClientRect();t.remove();return r.width&&r.height?r.width/r.height:1}
function posterBlob(c){const t=document.createElement('div');t.style.cssText='position:fixed;left:-9999px;top:0';t.innerHTML=ogAHTML(c);document.body.appendChild(t);
  return nbqShotAtLeast1080(t.firstElementChild).finally(()=>t.remove())}
function openPoster(id){const c=api.get(id);return NbqShare.open({key:'game',meta:{game_id:id},title:'发到小红书',ratio:posterRatio(c),
  back:`<button type="button" class="btn-link" data-a="share" data-g="${id}" style="height:auto;margin-bottom:8px">‹ 返回</button>`,
  channels:[{k:'xhs',label:'小红书',cta:'分享到小红书',app:'小红书'}],
  make:()=>posterBlob(c),preview:(k,M)=>M(POSTER_W),text:()=>xhsText(c),file:()=>`nanbanqiu-${id}.png`})}

/* 微信 / 主屏幕 / 推送 */
function openWxGuide(){$('#wxg').hidden=false;$('#wxg').innerHTML=`<svg class="arrow" viewBox="0 0 100 100" fill="none" stroke="#C6EA3D" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 92 C 30 52, 55 32, 84 14"/><path d="M67 11 L85 13 L80 30"/></svg>
  <h3>在浏览器打开</h3><p class="lead">${a2n('微信里收不到通知。换到 Safari，<em>不再弹提示</em>，有人申请时<em>第一时间</em>通知你','微信里收不到提醒。换到 Safari，把南伴球放到桌面，<em>所有球局</em>和<em>回复</em>都不错过')}</p>
  <div class="ntf"><svg class="ic"><use href="#logo"/></svg><div><b>南伴球<small>现在</small></b><span>Grace 申请加入你周六 9:00 的球局</span></div></div>
  <ol><li><i>1</i><div>点击右上角 <span class="kbd">···</span></div></li><li><i>2</i><div>选择「在 Safari 中打开」<small>Android 选「在浏览器打开」</small></div></li></ol><p class="lead" style="margin-top:10px">${a2n('打开后按提示添加到主屏幕，在桌面图标里登录一次即可','打开后按提示放到桌面，从图标打开会自动登录')}</p>
  <button class="btn" data-a="wxclose">知道了</button>${a2pHaveBtn('a2v-l')}`}
// 添加到主屏幕（10-29 重做）：按浏览器给最直白的步骤，每一步配和真实界面一致的图标；没有演示按钮
// iOS Safari：底部工具栏的分享（新版 Safari 工具栏收起时，在地址栏的 ≡ / ⋯ 菜单里）→ 添加到主屏幕 → 添加
// iOS 其他浏览器 / App 内置浏览器：先换到 Safari（复制链接）；安卓 Chrome：能一键就一键（beforeinstallprompt），否则 ⋮ 菜单
let A2HS_EV=null;
// 不反复提醒（11-14 真机反馈）：iPhone 上链接总是在 Safari 里打开，Safari 不知道桌面上已经有图标——只能记住用户自己说的「我已添加」（nbq_a2hs_ok），
//   之后在这个浏览器里不再出现「添加到主屏幕」的卡片和登录前的建议；看过步骤的 7 天内（nbq_a2hs_at），顺带出现的小卡片也不再出现，只留「申请已发送」后那一个按钮
const a2hsGet=k=>{try{return localStorage.getItem(k)}catch(_){return null}},a2hsPut=(k,v)=>{try{localStorage.setItem(k,v)}catch(_){}};
const A2HS_OK_DAYS=45;   // 「我已添加」是用户自己说的，点错了也不该永远不提醒：45 天后失效（新引导 14 天，见 a2hsAdded）
const a2hsAdded=()=>{if(typeof a2pOn==='function'&&a2pOn())return a2pAdded();   // 开关 NBQ_A2HS_POLICY_ON 开：只认 0262 的规则（服务器确认 + 自述有效期）
  if(typeof ME!=='undefined'&&ME&&ME.installed===true)return true;   // 服务器说这个人从桌面图标打开过（/api/me.installed）：永久算已添加，不用 14 天
  const t=+a2hsGet('nbq_a2hs_ok')||0,d=(typeof NBQ_A2HS2_ON!=='undefined'&&NBQ_A2HS2_ON)?14:A2HS_OK_DAYS;return t>0&&Date.now()-t<d*864e5},a2hsRecent=()=>!(typeof a2pOn==='function'&&a2pOn())&&Date.now()-(+a2hsGet('nbq_a2hs_at')||0)<7*864e5;
function a2hsKind(){return nbqA2hsKindOf(navigator.userAgent||'',navigator.maxTouchPoints||0)}   // 识别规则是纯函数，在 script/0262（tests/unit/a2hs_kind）
const A2G={
  share:'<svg viewBox="0 0 24 24"><path d="M12 15V3.5M8 7l4-4 4 4M7.5 10H6a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18 10h-1.5"/></svg>',
  plus:'<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
  menu:'<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
  dots:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg>',
  vdots:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="5.5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="18.5" r="1.7"/></svg>',
  add:'<b class="a2t">添加</b>'};
const a2s=(n,t,sub,g)=>`<div class="a2s"><i>${n}</i><div class="a2b"><b>${t}</b>${sub?`<p>${sub}</p>`:''}</div><span class="a2g">${A2G[g]}</span></div>`;
function a2hsSteps(k){
  if(k==='android')return a2s(1,'点浏览器右上角的「<u>⋮</u>」','','vdots')+a2s(2,'点「添加到主屏幕」','有的手机显示为「安装应用」','plus')+a2s(3,'点「添加」','桌面出现南伴球图标，之后从它打开','add');
  return a2s(1,'点屏幕底部的「分享」','看不到？点地址栏的 <span class="a2i">'+A2G.menu+'</span> 或 <span class="a2i">'+A2G.dots+'</span>，再选「分享」','share')
    +a2s(2,'向上滑，点「添加到主屏幕」','在分享菜单里往上滑一点就能看到','plus')
    +a2s(3,'点右上角「添加」','桌面出现南伴球图标，之后从它打开','add')}
function openA2HS(gate){a2hsPut('nbq_a2hs_at',String(Date.now()));if(typeof hoGuide==='function')hoGuide();
  if(typeof a2hsV2==='function'&&a2hsV2()){a2hsScreen(a2hsKind()==='ios_safari'?'how':'open',gate===true);return}   // 新引导（开关 NBQ_A2HS2_ON，script/0265）；安卓仍走下面
  const k=a2hsKind(),head=`<div class="center"><img src="/icons/icon-180.png" alt="" class="a2ic"><div class="sh-t">添加到主屏幕</div></div>`;
  let top='',main='';
  if(k==='inapp'||k==='ios_other'){
    top=`<div class="a2warn"><b>先用 Safari 打开</b><p>${k==='inapp'?'现在是在 App 里打开的，':'只有 Safari 能把网页添加到 iPhone 主屏幕，'}点下面复制链接，打开 Safari 粘贴到地址栏。</p><button class="btn btn-s" data-a="a2hsLink">复制链接</button></div>`;
    main=`<p class="a2h">然后在 Safari 里：</p><div class="a2steps">${a2hsSteps('ios_safari')}</div>`}
  else if(k==='android'&&A2HS_EV)main=`<button class="btn btn-p" data-a="a2hsGo">添加到主屏幕</button><p class="a2foot">点上面的按钮，再点「安装」/「添加」即可</p>`;
  else main=`<div class="a2steps">${a2hsSteps(k)}</div>`;
  openSheet(head+top+main+`<p class="a2foot">${k==='android'?'添加后从桌面图标打开，再按提示允许通知':(typeof HO_READY!=='undefined'&&HO_READY?'添加后从桌面图标打开，会自动登录，再允许通知即可（需要 iOS 16.4 或更新）':'添加后从桌面图标打开，登录一次、允许通知，之后都不用再登录（需要 iOS 16.4 或更新）')}</p><button class="btn btn-s" data-a="a2hsDone" style="margin-top:6px">我已添加</button><div style="height:8px"></div><button class="btn btn-s" data-a="close">稍后</button>`)}
function enablePush(){if(ENV==='wechat'){closeSheet();openWxGuide();return}if(ENV==='safari'){openA2HS();return}
  if(NBQ_NET&&NBQ_PUSH_HELP_ON&&pushState()==='unsupported'){openPushHelp('noapi');return}   // 没有推送接口：系统窗口弹不出来，设置里也不会有南伴球 → 直接说原因和怎么办（0496）
  const done=()=>{if(NBQ_NET){const ok='Notification'in window&&Notification.permission==='granted';closeSheet();if(ok)nbqPushSub().then(r=>{toast(r?'通知已开启':typeof pnV2==='function'&&pnV2()?pnWhyText(NBQ_PUSH_WHY):'已允许通知，但推送没开成功（'+NBQ_PUSH_WHY+'）');render()});
    else if(NBQ_PUSH_HELP_ON){render();if(pushState()==='denied')openPushDenied();else openPushHelp('asked')}   // 点了「不允许」→ 设置里已列出南伴球，给分步；没选 → 再试一次
    else{toast('没有开启通知，可以在系统设置里打开');render()}return}PUSH.enabled=true;closeSheet();toast('通知已开启');render()};
  if('Notification'in window&&Notification.permission!=='denied'){try{Notification.requestPermission().then(done,done)}catch(e){done()}}else done()}

// 开不了通知的说明弹层（开关 NBQ_PUSH_HELP_ON，只在手机端：网页端不推送）：和「放到桌面」同一套版式（a2v）：图标、一句标题、一行小字、路径胶囊，一个主按钮
function openPushHelp(why){const h=nbqPushHelp(why,navigator.userAgent||'');
  nbqLayer.open(`<div class="a2v" data-pushhelp="${h.k}"><img class="a2v-ic sm" src="/icons/icon-180.png" alt=""><h2 class="a2v-t sm">${h.t}</h2>${h.s?`<p class="a2v-s">${h.s}</p>`:''}${h.path.length?`<p class="ph-path">${h.path.map(t=>`<b>${t}</b>`).join('<i>›</i>')}</p>`:''}</div>
  <button class="btn btn-p" data-a="${h.b[1]}">${h.b[0]}</button>${h.later?'<button class="a2v-l" data-a="close">以后再说</button>':''}`)}
/* 发起球局 */
let NG={type:'singles',dur:90};
function openCreate(day){if(!ME){openAuth(()=>openCreate(day),'登录后即可发起球局');return}ngInit(day);drawCreate()}

