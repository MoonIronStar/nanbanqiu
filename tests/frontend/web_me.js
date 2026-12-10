// 网页端「我的」标签（#134 P1）：资料 / 设置在「我的」，「我的球局」左栏只是摘要；每个原有入口都还在
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});let bad=0;const T=(n,ok,x)=>{if(!ok){bad++;console.log('FAIL '+n+(x!==undefined?' '+JSON.stringify(x):''))}};
const ctx=await b.newContext({viewport:{width:1360,height:860}});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',x=>errs.push(x.message));
await pg.goto('file:///mnt/user-data/outputs/南伴球_Web.html');await pg.settle(800);
await pg.evaluate(()=>{closeModal();setWho('jason',true)});await pg.settle(200);
const E=f=>pg.evaluate(f),has=async s=>(await pg.locator(s).count())>0,vis=async s=>await pg.locator(s).first().isVisible().catch(()=>false);
T('页签只剩：发现球局 / 我的球局 / 场边',JSON.stringify(await E(()=>[...document.querySelectorAll('#tabs [data-tab]')].map(x=>x.dataset.tab)))===JSON.stringify(['disc','mine','side']));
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
// 重排开关开（ADR 0027 P3）：左名片、中清单（不含手帐）、右侧就地展开；开关关 = 上面那些旧断言
const c2=await b.newContext({viewport:{width:1360,height:860}});await c2.addInitScript(()=>localStorage.setItem('nbq_ff_me2','1'));
const p2=await c2.newPage();p2.on('pageerror',x=>errs.push(x.message));await p2.goto('file:///mnt/user-data/outputs/南伴球_Web.html');await p2.settle(800);
await p2.evaluate(()=>{closeModal();setWho('jason',true);UI.tab='me';render()});await p2.settle(300);
const st=()=>p2.evaluate(()=>({rows:[...document.querySelectorAll('.me2w-nav [data-me2]')].map(x=>x.dataset.me2),pane:(document.querySelector('.me2w-pane')||{dataset:{}}).dataset.pane,on:[...document.querySelectorAll('.me2w-nav .on')].map(x=>x.dataset.me2).join(),tab:UI.tab,modal:!!document.querySelector('#mbg.show'),x:[...document.querySelectorAll('.me2w>*')].map(e=>Math.round(e.getBoundingClientRect().left))}));
let v=await st();
T('开：清单顺序，没有手帐行',v.rows[0]==='venues'&&!v.rows.includes('growth')&&v.rows.includes('buddies')&&v.rows.slice(-2).join()==='album,settings',v.rows);
T('开：三栏从左到右（名片 / 清单 / 详情），默认展开球场',v.x.length===3&&v.x[0]<v.x[1]&&v.x[1]<v.x[2]&&v.pane==='venues'&&v.on==='venues'&&(await p2.locator('.me2w-pane [data-a="editClubs"]').count())>0,v);
T('开：旧资料栏不再出现',(await p2.locator('#colL .mycard').count())===0);
for(const k of v.rows.filter(k=>k!=='album')){await p2.click(`.me2w-nav [data-me2="${k}"]`);await p2.settle(200);const n=await st();
  T('开：点「'+k+'」右侧就地展开，不跳页不弹窗',n.pane===k&&n.on===k&&n.tab==='me'&&!n.modal&&(await p2.locator('.me2w-pane').innerText()).trim().length>0,n)}
T('开：设置项在右侧',(await p2.locator('.me2w-pane [data-sx="gender"]').count())===1&&(await p2.locator('.me2w-pane [data-a="logout"]').count())===1);
await p2.click('.me2w-l .me2-nm');await p2.settle(300);
T('开：点名片 = 打开完整球员卡',await p2.evaluate(()=>!!document.querySelector('#mbg.show .pc')));
await c2.close();
T('没有页面报错',errs.length===0,errs);
await ctx.close();console.log(bad?'FAIL':'PASS web_me');await b.close()})();
