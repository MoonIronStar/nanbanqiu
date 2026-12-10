// 手机端「我的」设置子页（#134 P2）：设置收进「我的」页底部的「设置」行，顶部只留一个消息铃铛（11-24 去掉齿轮）；每个原有入口都在设置弹层里
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});let bad=0;const T=(n,ok,x)=>{if(!ok){bad++;console.log('FAIL '+n+(x!==undefined?' '+JSON.stringify(x):''))}};
const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',x=>errs.push(x.message));
await pg.goto('file:///mnt/user-data/outputs/南伴球_PWA.html');await pg.settle(800);
await pg.evaluate(()=>{closeSheet();setWho('jason',true);closeSheet();go('me')});await pg.settle(300);
const has=async s=>(await pg.locator(s).count())>0,vis=async s=>await pg.locator(s).first().isVisible().catch(()=>false);
for(const s of ['[data-em="settings"]','[data-sx="gender"]','[data-a="blocklist"]','[data-a="safety"]','[data-a="contact"]','[data-a="logout"]'])T('我的：设置项都在设置弹层里，这里没有 '+s,!(await has('#meBody '+s)));
T('我的：右上角只有消息铃、没有齿轮；「设置」行在页面里',await vis('#scr-me .tbell[data-tab="notif"]')&&!(await has('#scr-me .big-t [data-a="settings"]'))&&await has('#meBody [data-a="settings"]'));
T('我的：球员卡、Club 还在',await has('#meBody [data-a="myCard"]')&&await has('#meBody [data-a="editClubs"]'));
T('我的：个性化 / 分享两个按钮同一个样式（没有单独的主色按钮），没有徽章按钮',await pg.evaluate(()=>{const bs=[...document.querySelectorAll('#meBody .me-acts button')];if(bs.length!==2)return false;const c=bs.map(b=>getComputedStyle(b).backgroundColor);return c.every(x=>x===c[0])&&c[0]==='rgb(255, 255, 255)'&&!document.querySelector('#meBody [data-a="myBadges"]')}));
await pg.evaluate(()=>{PUSH.enabled=false;renderMe()});
T('我的：通知没开 → 首屏有一行提示',await has('#meBody [data-a="nrSet"]'));
await pg.evaluate(()=>{PUSH.enabled=true;renderMe()});
T('我的：通知已开 → 没有提示',!(await has('#meBody [data-a="nrSet"]')));
await pg.locator('#meBody [data-a="settings"]').scrollIntoViewIfNeeded();await pg.click('#meBody [data-a="settings"]');await pg.settle(300);
T('「设置」行：弹出设置，原有入口都在',await pg.evaluate(()=>{const s=document.querySelector('#sheet');return s.classList.contains('show')&&['[data-a="nrSet"]','[data-em="settings"]','[data-sx="gender"]','[data-a="blocklist"]','[data-a="community"]','[data-a="safety"]','[data-a="contact"]','[data-a="logout"]'].every(q=>s.querySelector(q))}));
await pg.click('#sheet [data-sx="gender"]');await pg.settle(300);
T('设置里点性别能打开原来的弹层',await pg.evaluate(()=>/性别/.test(document.querySelector('#sheet').innerText)));
await pg.evaluate(()=>{closeSheet();setWho(null);go('me')});await pg.settle(300);
await pg.evaluate(()=>openSettings());await pg.settle(200);
T('没登录：打开设置不弹',!(await pg.evaluate(()=>document.querySelector('#sheet').classList.contains('show')&&/退出登录/.test(document.querySelector('#sheet').innerText))));
// ---- ADR 0027 P1：NBQ_ME2_ON 开 = 一列行清单（旧布局由上面的断言守，开关关逐字不变）----
{const c2=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await c2.addInitScript(()=>{try{localStorage.setItem('nbq_ff_me2','1')}catch(_){}});
const p2=await c2.newPage();const e2=[];p2.on('pageerror',x=>e2.push(x.message));let nreq=0;
await p2.goto('file:///mnt/user-data/outputs/南伴球_PWA.html');await p2.settle(800);
await p2.evaluate(()=>{closeSheet();setWho('jason',true);closeSheet();go('me')});await p2.settle(300);
const rows=await p2.evaluate(()=>[...document.querySelectorAll('#meBody .me2-row')].map(r=>r.dataset.a||r.dataset.act));
T('开关开：名片在，旧分区（lvbox / me-acts / 更多）不出',await p2.evaluate(()=>!!document.querySelector('#meBody [data-a="myCard"]')&&!document.querySelector('#meBody .lvbox,#meBody .me-acts,#meBody .sec-t')),rows);
T('开关开：行顺序 = 球场 → … → 场边 → 设置（手帐 / 球拍随各自开关）',rows[rows.length-2]==='sbAlbum'&&rows[rows.length-1]==='settings'&&rows.includes('editClubs'),rows);
p2.on('request',()=>nreq++);const n0=nreq;await p2.evaluate(()=>renderMe());T('开关开：渲染「我的」不新增网络请求',nreq===n0);
await p2.click('#meBody [data-a="settings"]');await p2.settle(300);
T('开关开：点「设置」行弹出设置',await p2.evaluate(()=>document.querySelector('#sheet').classList.contains('show')&&/退出登录/.test(document.querySelector('#sheet').innerText)));
T('开关开：没有页面报错',e2.length===0,e2);await c2.close()}
T('没有页面报错',errs.length===0,errs);
await ctx.close();console.log(bad?'FAIL':'PASS pwa_me');await b.close()})();
