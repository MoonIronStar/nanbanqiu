const {open,ok,lab,W,done}=require('./lib.cjs');
(async()=>{const {b,pg,errs,MS}=await open('pwa',{real:true});console.log('T6 发布页（真实模式）');
const pick=async n=>{await pg.setInputFiles('#sbHost >> [data-cfile]',Array.from({length:n},(_,i)=>({name:`p${i}.jpg`,mimeType:'image/jpeg',buffer:MS.jpg})));await W(2500)};   // 真实模式选图 = 系统相册（文件框），不是演示的 5 张照片库
const E='#d2';const ev=(f,a)=>pg.evaluate(f,a);
await pg.evaluate(()=>{window.NBQ_SB_FILLS_ON=true;window.NBQ_SB_TONES_ON=true});   // 11-19：开头三行 / 色调默认关，这份设计稿测试要看它们，显式打开
// 设计稿里这台手机一开始就在 OOTD 的发布页；正式页面从话题进发布页（和「我也发一张」同一个入口 data-jie）
await ev(async()=>{setLoc(-37.845,145.01,'Malvern','manual');const el=document.querySelector('#d2');const b=document.createElement('button');b.dataset.jie='ootd';b.hidden=true;el.appendChild(b);b.click();b.remove();await new Promise(r=>setTimeout(r,900))});
let r=await ev(E=>{const el=document.querySelector(E);return {cmp:el.classList.contains('composing'),top:el.querySelector('.ctop').textContent,ph:el.querySelector('[data-ctext]').placeholder,st:[...el.querySelectorAll('.st')].map(s=>s.textContent)}},E);
ok(r.cmp&&r.top.includes('OOTD'),'从问题进来：话题已带上',r.top);ok(r.ph==='今天穿什么上场？','提示是话题的问题',r.ph);ok(r.st.length===3,'下面三行开头',r.st.join(' / '));
// 点开头 → 填进输入框，开头收起；清空后开头回来
r=await ev(async E=>{const el=document.querySelector(E);el.querySelectorAll('.st')[1].click();await new Promise(r=>setTimeout(r,200));const ct=el.querySelector('[data-ctext]');const a={v:ct.value,hidden:getComputedStyle(el.querySelector('.sts')).display==='none',focus:document.activeElement===ct};ct.value='';ct.dispatchEvent(new Event('input'));await new Promise(r=>setTimeout(r,100));a.back=getComputedStyle(el.querySelector('.sts')).display!=='none';return a},E);
ok(r.v.startsWith('第一次穿网球裙上场')&&r.focus,'点开头：填进输入框，光标在末尾',r.v);ok(r.hidden&&r.back,'有字时开头收起，清空后回来');
// 换话题单子
r=await ev(async E=>{const el=document.querySelector(E);el.querySelector('.ctop').click();await new Promise(r=>setTimeout(r,500));const tq=el.querySelector('[data-tq]');const ty=async v=>{tq.value=v;tq.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,60));return el.querySelector('.csh-p .tl').textContent.replace(/\s+/g,' ').trim()};
 const a={open:el.querySelector('.csh').classList.contains('on'),n:el.querySelectorAll('.csh-p [data-tp]').length,generic:await ty('网球'),sim:await ty('神仙球场')};
 a.newBtn=!!el.querySelector('[data-tnew]');await ty('周末夜场');el.querySelector('[data-tnew]').click();await new Promise(r=>setTimeout(r,700));a.top=el.querySelector('.ctop').textContent;a.ph=el.querySelector('[data-ctext]').placeholder;a.st=el.querySelectorAll('.st').length;a.closed=!el.querySelector('.csh').classList.contains('on');return a},E);
ok(r.open&&r.n>=10,'换话题：单子打开，列出话题',r.n);ok(r.generic.includes('过于宽泛')&&!r.generic.includes('新建 #网球'),'太宽的话题不能新建',r.generic.slice(0,30));ok(r.sim.includes('宝藏球场')&&!r.newBtn,'输入相似词（配置里的 alias）：直接列出已有的话题，不再新建',r.sim.slice(0,40));
ok(r.top.includes('周末夜场')&&r.closed,'新建话题后带上',r.top);ok(r.ph.includes('周末夜场')&&r.st===0,'新话题没有开头，提示是「说说 #…」',r.ph);
// 不加话题
r=await ev(async E=>{const el=document.querySelector(E);el.querySelector('.ctop').click();await new Promise(r=>setTimeout(r,500));el.querySelector('.csh-p [data-tp=""]').click();await new Promise(r=>setTimeout(r,700));return {top:el.querySelector('.ctop').textContent,sug:el.querySelectorAll('.tsg [data-tp]').length}},E);
ok(r.top.includes('加个话题')&&r.sug===3,'不加话题：下面给三个话题',r.sug);
r=await ev(async E=>{const el=document.querySelector(E);[...el.querySelectorAll('.tsg [data-tp]')].find(x=>(SB.topics()[x.dataset.tp].fills||[]).length).click();await new Promise(r=>setTimeout(r,400));return {top:el.querySelector('.ctop').textContent,st:el.querySelectorAll('.st').length}},E);ok(r.st===3,'从建议里点一个话题：马上带上，出现三行开头',r.top);
// 照片：一次选 4 张只收 3 张、第一张是封面、色调、× 去掉（真实模式：系统相册选图，上传到假接口；演示模式这里是 5 张照片库、点选序号）
await pick(4);
r=await ev(async E=>{const el=document.querySelector(E),ph=()=>[...el.querySelectorAll('.phs .ph1')];const a={sel:ph().length,toast:(el.querySelector('.toast')||{}).textContent||'',img:ph().filter(p=>p.querySelector('img')).length,cov:ph()[0]&&ph()[0].classList.contains('cov')};
 const tones=el.querySelectorAll('[data-tone]');a.tones=tones.length;if(tones[1]){tones[1].click();await new Promise(r=>setTimeout(r,200));a.toneOn=el.querySelectorAll('[data-tone]')[1].classList.contains('on')}
 el.querySelector('.phs .phx').click();await new Promise(r=>setTimeout(r,300));a.sel2=ph().length;a.cov2=ph()[0]&&ph()[0].classList.contains('cov');el.querySelector('.phs .phx').click();await new Promise(r=>setTimeout(r,300));a.sel3=ph().length;return a},E);
ok(r.sel===3&&r.img===3&&r.toast.includes('最多三张'),'一次选 4 张：只收 3 张，提示最多三张',JSON.stringify(r));ok(r.cov,'多张时第一张标成封面');ok(r.tones>=3&&r.toneOn,'选了照片出现色调，可切换');ok(r.sel2===2&&r.cov2&&r.sel3===1,'照片右上 × 去掉一张（剩 2 张时第一张仍是封面）',`${r.sel2}/${r.sel3}`);
// 球场（真实模式「附近」按位置排，位置在一开头进发布页之前就设好：发布页打开时球场单子已画好，点开只是显示）
r=await ev(async E=>{const el=document.querySelector(E);el.querySelector('[data-cpl2]').click();await new Promise(r=>setTimeout(r,600));const a={open:el.querySelector('.pick').classList.contains('on'),n:el.querySelectorAll('.pick [data-loc]').length,ls:[...el.querySelectorAll('.pick [data-loc]')].map(x=>x.dataset.loc+':'+((x.querySelector('small')||{}).textContent||'')),hd:[...el.querySelectorAll('.pick .pk-b > :not([data-loc])')].map(x=>x.textContent.slice(0,12)),loc:[LOC.source,LOC.lat]};const bt=el.querySelector('.pick [data-loc]:not([data-loc="none"])');a.nm=bt.querySelector('b').textContent;bt.click();await new Promise(r=>setTimeout(r,900));a.chip=el.querySelector('[data-cpl]').textContent;a.closed=!el.querySelector('.pick').classList.contains('on');return a},E);
ok(r.open&&r.n>=4,'发布页选球场：打开单子',JSON.stringify([r.n,r.ls,r.hd,r.loc]));global.__chosen=r.nm;ok(r.chip.includes(r.nm)&&r.closed,'选好后单子收起，按钮显示球场',r.chip);
// 发布设置
// 「2 小时后再公开」已砍（#1421，SMG562 2026-12-15）：旧开关就算还开着，也不能再出现；设置里只有「允许回复」
await pg.evaluate(()=>{window.NBQ_SB_LATER_ON=true});
r=await ev(async E=>{const el=document.querySelector(E),tg=async()=>{el.querySelector('[data-cset]').click();await new Promise(r=>setTimeout(r,500));const l=!!el.querySelector('[data-tg="later"]');el.querySelector('[data-tg="replyOn"]').click();el.querySelector('[data-cshx]').click();await new Promise(r=>setTimeout(r,600));return l};
 const a={later:await tg()};a.note=el.querySelector('.cnote').textContent;a.go=el.querySelector('[data-cgo]').textContent;await tg();a.note2=el.querySelector('.cnote').textContent;return a},E);
ok(!r.later,'发布设置里没有「2 小时后再公开」');ok(r.note.includes('不允许回复')&&!r.note2.includes('不允许回复')&&r.go==='发布','关掉「允许回复」说明跟着变，再打开恢复',`${r.note} / ${r.note2}`);
// 空内容不能发
r=await ev(async E=>{const el=document.querySelector(E);el.querySelectorAll('.phs .phx').forEach(x=>x.click());await new Promise(r=>setTimeout(r,200));const ct=el.querySelector('[data-ctext]');ct.value='';ct.dispatchEvent(new Event('input'));el.querySelector('[data-cgo]').click();await new Promise(r=>setTimeout(r,300));return {still:el.classList.contains('composing'),toast:(el.querySelector('.toast')||{}).textContent}},E);
ok(r.still&&r.toast.includes('写点什么'),'什么都没写不能发',r.toast);
// 发布：到信息流顶部，带话题编号，可以撤回
await pick(1);
r=await ev(async E=>{const el=document.querySelector(E);const ct=el.querySelector('[data-ctext]');ct.value='测试发布';ct.dispatchEvent(new Event('input'));const tp=el.querySelector('.ctop').textContent;el.querySelector('[data-cgo]').click();await new Promise(r=>setTimeout(r,1400));
 const ln=el.querySelector('[data-s="home"] .ln');return {closed:!el.classList.contains('composing'),txt:ln.querySelector('.tx').textContent,pc:ln.classList.contains('pc'),court:(ln.querySelector('.pl')||{}).textContent,undo:(el.querySelector('.undo')||{}).textContent,tp}},E);
ok(r.closed&&r.txt==='测试发布'&&r.pc,'发布：关闭发布页，带照片出现在最上面',JSON.stringify(r));ok((r.court||'').includes(global.__chosen),'带上了选的球场',r.court);ok(r.undo.includes('已发布')&&!r.undo.includes('撤回'),'提示「已发布」（真实模式没有撤回按钮，演示模式这里是「No.… 撤回」）',r.undo);
// 取消：再打开是干净的
r=await ev(async E=>{const el=document.querySelector(E);el.querySelector('[data-open]').click();await new Promise(r=>setTimeout(r,700));const ct=el.querySelector('[data-ctext]');ct.value='写一半';ct.dispatchEvent(new Event('input'));el.querySelector('[data-cx]').click();await new Promise(r=>setTimeout(r,600));el.querySelector('[data-open]').click();await new Promise(r=>setTimeout(r,700));const v=el.querySelector('[data-ctext]').value;el.querySelector('[data-cx]').click();await new Promise(r=>setTimeout(r,600));return {v,closed:!el.classList.contains('composing')}},E);
ok(r.v===''&&r.closed,'取消后再打开是空的',r.v);
await done(b,errs,'T6')})();
