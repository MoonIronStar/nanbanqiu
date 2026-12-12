const {open,ok,lab,W,done}=require('./lib.cjs');
(async()=>{const {b,pg,errs,MS}=await open('pwa',{real:true});console.log('T7 话题墙、相册与其他（真实模式）');await lab(pg,3);const E='#d3';const ev=(f,a)=>pg.evaluate(f,a);
// 正式页面今天的推荐话题（周三 = 本周最热）是配置里的新话题，演示数据里还没有它的照片；放三张进去，再走「推荐卡片 → 照片墙」
// 真实模式：同一份三条也放进假接口的 feed（同一个 id），不然下一次轮询会把 feed 里没有的帖子当「已删」拿走
const T=await ev(()=>SB.today()),add=MS.posts.filter(p=>p.photos.length&&p.topic_id&&p.topic_id!==T).slice(0,3).map((p,i)=>({...p,id:`00000000-0000-4000-8000-0000000070${i}0`,topic_id:T,floor:900+i}));MS.posts.push(...add);
await ev(async ids=>{const T=SB.today(),src=SBV.L.filter(x=>(x.pic||(x.pics||[]).length)&&x.topic&&x.topic!==T).slice(0,3);src.forEach((x,i)=>SBV.L.push({...x,id:ids[i],topic:T,floor:900+i,t:Date.now()-60000*i,r:[],b:3,my:false}));document.querySelector('#d3').querySelector('[data-fx]')?.click();},add.map(p=>p.id));
// 今日推荐卡片 → 话题照片墙 → 点一张 → 详情 → 话题条 / 我也发一张
let r=await ev(async E=>{const el=document.querySelector(E);if(el.querySelector('[data-fx]')){el.querySelector('[data-fx]').click();await new Promise(r=>setTimeout(r,600))}el.querySelector('.tpc').click();await new Promise(r=>setTimeout(r,700));const a={grid:!!el.querySelector('.wg'),chip:(el.querySelector('.fchip')||{}).textContent};
 el.querySelector('.wg .wt').click();await new Promise(r=>setTimeout(r,800));a.sheet=el.classList.contains('sheeting');a.fb=!!el.querySelector('.sheet .floorbar');
 a.jie=!!el.querySelector('.sheet [data-jie]');a.backToSheet=el.classList.contains('sheeting');
 if(a.backToSheet){el.querySelector('.sheet .fb1').click();await new Promise(r=>setTimeout(r,800));a.fb1=!el.classList.contains('sheeting')&&!!el.querySelector('.fchip')}return a},E);
ok(r.grid&&r.chip,'今日推荐卡片 → 话题照片墙',r.chip);ok(r.sheet&&r.fb,'照片墙点一张 → 详情，有话题条');ok(!r.jie,'真实模式详情里没有「我也发一张」（演示模式有，点了进发布页带上话题）');ok(r.fb1,'点话题条 → 回到这个话题的筛选');
// 分享这个话题（照片墙）有入口吗
r=await ev(async E=>{const el=document.querySelector(E);if(el.querySelector('[data-fx]')){el.querySelector('[data-fx]').click();await new Promise(r=>setTimeout(r,600))}el.querySelector('.tpc').click();await new Promise(r=>setTimeout(r,700));const b=el.querySelector('[data-tshare]');if(!b)return {none:true};b.click();await new Promise(r=>setTimeout(r,600));const a={on:el.classList.contains('sharing'),card:!!el.querySelector('.share .wtt'),title:(el.querySelector('.share .wtt b')||{}).textContent};el.querySelector('[data-sx]').click();await new Promise(r=>setTimeout(r,600));a.off=!el.classList.contains('sharing')&&!el.classList.contains('inwall');a.still=!!el.querySelector('.fchip');return a},E);
ok(!r.none&&r.on&&r.card,'话题筛选里有「分享这个话题」，打开是这个话题的照片墙卡片',r.title);ok(r.off&&r.still,'关掉分享，回到话题筛选');
// 相册
r=await ev(async E=>{const el=document.querySelector(E);el.querySelector('[data-fx]')&&el.querySelector('[data-fx]').click();await new Promise(r=>setTimeout(r,500));SBV.api.album();await new Promise(r=>setTimeout(r,700));const a={on:el.classList.contains('albuming')||!!el.querySelector('.album .ah'),n:el.querySelectorAll('.album [data-ln],.album .at,.album .tn').length};el.querySelector('[data-aback]').click();await new Promise(r=>setTimeout(r,600));a.off=!el.className.includes('album');return a},E);
ok(r.on&&r.off,'「我的」→ 相册，能返回',r.n);
// 电脑：我的球场有 / 没有
const web=await open('web',{real:true});errs.push(...web.errs);
r=await web.pg.evaluate(async()=>{const bs=[()=>SBV.api.setHome('Kooyong,Glen Iris'),()=>SBV.api.setHome('')];const el=document.querySelector('#desk');bs[1]();await new Promise(r=>setTimeout(r,600));const a={mineBtn:getComputedStyle(el.querySelector('[data-mine]')).display,rail:el.querySelectorAll('.rail .mdot').length};bs[0]();await new Promise(r=>setTimeout(r,600));a.mineBtn2=getComputedStyle(el.querySelector('[data-mine]')).display;a.rail2=el.querySelectorAll('.rail .mdot').length;return a});
ok(r.mineBtn==='none'&&r.mineBtn2!=='none','电脑：没设我的球场时隐藏「只看我的球场」',`${r.mineBtn}/${r.mineBtn2}`);ok(r.rail===0&&r.rail2>0,'电脑：右栏的我的球场标记跟着变');
// 死代码：球场页、话题墙页还有入口吗
r=await ev(E=>({court:!!document.querySelector('[data-home2]'),wall:typeof S==='undefined'}),E);
await web.b.close();await done(b,errs,'T7')})();
