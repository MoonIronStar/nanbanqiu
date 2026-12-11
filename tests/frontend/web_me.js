// 网页端「我的」标签（#134 P1）：资料 / 设置在「我的」，「我的球局」左栏只是摘要；每个原有入口都还在
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});let bad=0;const T=(n,ok,x)=>{if(!ok){bad++;console.log('FAIL '+n+(x!==undefined?' '+JSON.stringify(x):''))}};
const ctx=await b.newContext({viewport:{width:1360,height:860}});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',x=>errs.push(x.message));
await ctx.addInitScript(()=>{try{localStorage.setItem('nbq_ff_me2','0')}catch(_){}});   // 本测试查的是旧版「我的」页（新版默认开，见 pwa_me / web_me 的开关开段）
await pg.goto('file:///mnt/user-data/outputs/南伴球_Web.html');await pg.settle(800);
await pg.evaluate(()=>{closeModal();setWho('jason',true)});await pg.settle(200);
const E=f=>pg.evaluate(f),has=async s=>(await pg.locator(s).count())>0,vis=async s=>await pg.locator(s).first().isVisible().catch(()=>false);
T('页签：发现球局 / 我的球局 / 场边 / 手帐',JSON.stringify(await E(()=>[...document.querySelectorAll('#tabs [data-tab]')].map(x=>x.dataset.tab)))===JSON.stringify(['disc','mine','side','growth']),await E(()=>[...document.querySelectorAll('#tabs [data-tab]')].map(x=>x.dataset.tab)));
// 右上角：只有一个铃铛（消息 + 通知合一），头像菜单是账号中心（11-24 导航整理）
T('右上角没有单独的「消息」图标，只有一个铃铛',!(await has('.nav [data-cx="inbox"]'))&&(await pg.locator('.nav [data-a="notif"]').count())===1);
await pg.click('.nav [data-a="notif"]');await pg.settle(300);
T('铃铛弹层有「消息 / 通知」两个标签',await E(()=>[...document.querySelectorAll('#pop [data-poptab]')].map(x=>x.dataset.poptab).join()==='chat,ntf'));
await pg.click('#pop [data-poptab="chat"]');await pg.settle(200);
T('切到「消息」标签：显示会话列表或空状态',await E(()=>UI.popTab==='chat'&&!!document.querySelector('#pop .pop-chat')&&document.querySelector('#pop [data-poptab="chat"]').classList.contains('on')));
await pg.click('#pop [data-poptab="ntf"]');await pg.settle(200);
T('切回「通知」标签',await E(()=>UI.popTab==='ntf'&&document.querySelector('#pop [data-poptab="ntf"]').classList.contains('on')));
T('铃铛红点 = 通知未读 + 聊天未读',await E(()=>{const n=NOTIFS.filter(x=>x.user_id===ME.id&&!x.read).length+chatUnread(),b=document.querySelector('#nBadge');return n?(!b.hidden&&+b.textContent===n):b.hidden}));
await E(()=>togglePop(false));
// 头像菜单：身份 → 我的东西 → 设置 → 帮助 → 退出
await pg.click('.nav [data-a="umenu"]');await pg.settle(200);
T('头像菜单：顶部有头像 + 昵称 + 等级',await E(()=>!!document.querySelector('#umenu .um-hd .av')&&/Lv\d/.test(document.querySelector('#umenu .um-hd').innerText)));
for(const s of ['[data-a="myCard"]','[data-tab="me"]','[data-a="sbAlbum"]','[data-a="settings"]','[data-a="safety"]','[data-a="contact"]','[data-a="logout"]'])T('头像菜单有 '+s,await has('#umenu '+s));
T('头像菜单不再放「我的球局」（顶部标签里有）',!(await has('#umenu [data-tab="mine"]')));
await pg.click('#umenu [data-a="settings"]');await pg.settle(300);
T('头像菜单「设置」：打开设置弹层，原有入口都在',await E(()=>{const m=document.querySelector('#modal');return ['[data-a="nrSet"]','[data-em="settings"]','[data-sx="gender"]','[data-a="blocklist"]','[data-a="safety"]','[data-a="logout"]'].every(q=>m.querySelector(q))}));
await E(()=>closeModal());await pg.settle(200);
// 「我的球局」：时间轴 + 摘要，不放资料和设置
await pg.click('#tabs [data-tab="mine"]');await pg.settle(300);
T('我的球局：摘要卡在左栏，有「编辑资料」',await has('#colL .minesum [data-tab="me"]'));
for(const s of ['[data-a="logout"]','[data-a="nrSet"]','[data-a="editClubs"]','[data-sx="gender"]'])T('我的球局：左栏没有 '+s,!(await has('#colL '+s)));
T('我的球局：中栏还是时间轴',/我的球局/.test(await E(()=>document.querySelector('#colC').innerText)));
// 摘要上的「编辑资料」→ 我的
await pg.click('#colL .minesum [data-tab="me"]');await pg.settle(300);
T('点「编辑资料」进「资料与装备」页（不占顶部标签）',await E(()=>UI.tab==='me'&&![...document.querySelectorAll('#tabs .on')].length));
// 「我的」：资料栏居中；设置不再堆在这里，收进右上角齿轮（#134 P2）
T('资料与装备：不再重复放球员卡（球员卡在头像菜单里）',!(await has('#colL .pc')));
for(const s of ['.mycard','[data-a="editClubs"]'])T('资料与装备：有 '+s,await has('#colL '+s));
T('资料与装备：不再有齿轮（设置在头像菜单）',!(await has('#colL [data-a="settings"]')));
for(const s of ['[data-em="settings"]','[data-sx="gender"]','[data-a="blocklist"]','[data-a="safety"]','[data-a="logout"]'])T('我的：设置项已收进齿轮，这里没有 '+s,!(await has('#colL '+s)));
T('我的：球友 / 常一起打 这一块在（UTR、球拍有开关，演示环境关着，这里不测）',await E(()=>/球友|常一起打/.test(document.querySelector('#colL').innerText)));
T('我的：中栏不显示、资料栏可见',!(await vis('#colC'))&&await vis('#colL'));
await E(()=>openSettings());await pg.settle(300);
await pg.click('#modal [data-sx="gender"]');await pg.settle(300);
T('设置里点性别能打开原来的弹层',await E(()=>/性别/.test(document.querySelector('#modal').innerText)));
await E(()=>closeModal());await pg.settle(200);
// 回到其他页签：左栏恢复，中栏恢复
await pg.click('#tabs [data-tab="disc"]');await pg.settle(300);
T('回到发现球局：筛选在左栏、中栏可见',await has('#colL [data-flv]')&&await vis('#colC'));
// 通知 → 账号状态 → 我的页
await E(()=>{UI.tab='disc';render();acctGo()});await pg.settle(400);
T('账号状态通知落到「我的」',await E(()=>UI.tab==='me'));
// 没登录：我的也能看到登录入口
await E(()=>{closeModal();setWho(null);UI.tab='me';render()});await pg.settle(300);
T('没登录：「我的」里是登录入口',await has('#colL [data-a="login"]'));
// 重排开关开（ADR 0027 P3）：左边只有球员卡，右边一列行清单（和手机一致）；开关关 = 上面那些旧断言
const c2=await b.newContext({viewport:{width:1360,height:860}});await c2.addInitScript(()=>localStorage.setItem('nbq_ff_me2','1'));
const p2=await c2.newPage();p2.on('pageerror',x=>errs.push(x.message));await p2.goto('file:///mnt/user-data/outputs/南伴球_Web.html');await p2.settle(800);
await p2.evaluate(()=>{closeModal();setWho('jason',true);UI.tab='me';render()});await p2.settle(300);
const n2=s=>p2.locator(s).count(),back=async()=>{await p2.evaluate(()=>closeModal());await p2.settle(200)},open=()=>p2.evaluate(()=>{const m=document.querySelector('#mbg.show #modal');return m?m.innerText:''});
T('开：左边只有球员卡，没有按钮和链接',(await n2('.me2w-l .pc'))===1&&(await n2('.me2w-l button'))===0);
T('开：右边在球员卡右侧',await p2.evaluate(()=>document.querySelector('.me2w .me2').getBoundingClientRect().left>document.querySelector('.me2w-l').getBoundingClientRect().right-1));
const rows=await p2.evaluate(()=>[...document.querySelectorAll('.me2w .me2-row b')].map(x=>x.textContent));
T('开：行和手机一致（没有手帐行）',rows.join()==='球场,球拍,常一起打,我发布的场边,设置',rows);
for(const [a,re] of [['editClubs',/我的球场/],['rkSlot',/拍/],['mePartners',/常一起打/],['settings',/设置/]]){await p2.click(`.me2w [data-a="${a}"]`);await p2.settle(300);
  T('开：点行弹窗打开 '+a,re.test(await open()));await back()}
await p2.click('.me2w [data-a="settings"]');await p2.settle(300);
T('开：设置弹层里有原入口和「注销账号」，页面上没有',(await n2('#modal [data-sx="gender"]'))===1&&(await n2('#modal [data-ac="del"]'))===1&&(await n2('#colL [data-ac="del"]'))===0);await back();
await p2.click('.me2w-l .pc-name');await p2.settle(300);
T('开：点球员卡 = 打开完整球员卡（分享在里面）',(await n2('#modal [data-a="saveCard"]'))===1);await back();
await c2.close();
T('没有页面报错',errs.length===0,errs);
await ctx.close();console.log(bad?'FAIL':'PASS web_me');await b.close()})();
