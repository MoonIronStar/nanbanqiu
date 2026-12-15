/* ===== 键盘逐帧时间线（Issue #951 P0：只测量，不改任何行为）=====
   为什么：抖动是「过程」，截图只是一个瞬间；PR #940 五轮都在修瞬间。这里每次聚焦 / 失焦后用 rAF 录 2 秒：
   vv 高度 / 偏移、innerHeight、外壳与弹层的上下沿、活动元素，并算出摘要（最大单帧位移、折返次数、灰底帧、稳定用时）。
   触发：网址加 ?dbg，或预览站（NBQ_ENV==='staging'）。只读 DOM，不写样式、不加定时补丁。
   用法：真机操作一遍后点左上浮层的「复制」，把 JSON 贴回 Issue #951；控制台 NBQ_KBTL.log 是全部记录。
   摘要口径：maxStep = 外壳 / 弹层上下沿相邻帧最大位移；reversals = 上下沿运动方向折返次数（≥2px 的移动才算）；
   grayVV = 外壳没盖住 vv 可视区的帧；grayIdle = 没有输入框聚焦、外壳却不是整屏的帧（vv 晚到时 grayVV 看不见，靠它）；
   settleMs = 最后一次移动 >1px 的时刻；endFull = 最后一帧外壳 = 整屏。
   v2（真机第二轮后）：iOS 平移可视视口时，页面内坐标（getBoundingClientRect）不变、屏幕上却整体移动，所以 maxStep 看不见平移。
   scrMax / scrRev / scrKey = 同样的位移与折返，但按「屏幕坐标」= 页面内坐标 - vvTop 算；maxKey = 页面内坐标里跳得最大的是哪条边（dT/dB 外壳，sT/sB 弹层）；
   panMax = vvTop 最大值（iOS 平移量）；scrollJump = scrollY 相邻帧最大跳变；miss = 外壳暂时不在页面里的帧数。
   v3（K2a，Issue #951）：① flowJump / flowEnd = 整页流程（#nbqflow，它自己是滚动容器，window 的 scrollY 看不见）scrollTop 的相邻帧最大跳变 / 终值；
   ② ev 多了 'tap'：键盘开着（有输入框聚焦）时点了非输入框（点选球场 / 球拍等），点下当刻开录，记 tgt = 被点元素；③ 浮层第一行「请求→实际」：网址 / 存储里要的模式 vs 页面实际用的模式，不一致 = 静默回落，对照作废。
   v4（X1 的数字口径）：blurMs / kbOffMs / vvBackMs = 从录像开头起第一次「输入框失焦 / 外壳摘 .kb / 可视区回到近整屏（键盘真的下去了）」的毫秒数，没发生记 -1；
   点选记录的这三个数单独占浮层「点选」一行（随后的 focusout 录像会盖掉主体），「复制」时挂在 pick 字段。 */
function nbqKbAnalyze(F){
  const o={n:F.length,maxStep:0,reversals:0,grayVV:0,grayIdle:0,settleMs:0,endFull:false,endVvTop:0,endScrollY:0,maxKey:'',scrMax:0,scrRev:0,scrKey:'',panMax:0,scrollJump:0,flowJump:0,flowEnd:0,blurMs:-1,kbOffMs:-1,vvBackMs:-1};
  if(!F.length)return o;
  const K=['dT','dB','sT','sB'],dir={},sdir={};
  F.forEach((f,i)=>{
    if(f.dT>f.vvTop+1||f.dB<f.vvTop+f.vvH-1)o.grayVV++;
    if(!f.typing&&(Math.abs(f.dT)>1||Math.abs(f.dB-f.innerH)>1))o.grayIdle++;
    if(Math.abs(f.vvTop)>o.panMax)o.panMax=Math.abs(f.vvTop);
    const p=F[i-1];if(!p)return;let moved=false;
    K.forEach(k=>{const d=f[k]-p[k],a=Math.abs(d);if(a>o.maxStep){o.maxStep=a;o.maxKey=k}if(a>1)moved=true;
      if(a>=2){const s=d>0?1:-1;if(dir[k]&&dir[k]!==s)o.reversals++;dir[k]=s}
      const e=(f[k]-f.vvTop)-(p[k]-p.vvTop),b=Math.abs(e);if(b>o.scrMax){o.scrMax=b;o.scrKey=k}
      if(b>=2){const s=e>0?1:-1;if(sdir[k]&&sdir[k]!==s)o.scrRev++;sdir[k]=s}});
    const jy=Math.abs(f.y-p.y);if(jy>o.scrollJump)o.scrollJump=jy;
    const jf=Math.abs((f.fs||0)-(p.fs||0));if(jf>o.flowJump)o.flowJump=jf;
    const t=Math.round(f.t-F[0].t);
    if(o.blurMs<0&&p.typing&&!f.typing)o.blurMs=t;
    if(o.kbOffMs<0&&p.kb&&!f.kb)o.kbOffMs=t;
    if(o.vvBackMs<0&&p.vvH+p.vvTop<p.innerH-120&&f.vvH+f.vvTop>=f.innerH-120)o.vvBackMs=t;
    if(moved)o.settleMs=t});
  const L=F[F.length-1];
  o.endFull=Math.abs(L.dT)<=1&&Math.abs(L.dB-L.innerH)<=1;o.endVvTop=Math.round(L.vvTop);o.endScrollY=Math.round(L.y);o.flowEnd=Math.round(L.fs||0);
  return o}
(function(){
  const vv=window.visualViewport,dev=()=>{const x=document.querySelector('.device');return x&&x.isConnected?x:null};   // 每帧重取并先断言还在页面里：外壳被重渲染换掉后，旧节点读出来全是 0（M13）
  if(!vv||!dev())return;
  /* 实验模式常驻出口（R002，#951）：不看 ?dbg——模式记在手机上时（尤其正式站），用户不改网址也能一键换回；实际模式 = 开关给的默认（NBQ_KBDEF，ADR 0030）时不出现。走 ?kbmode=default，清记忆仍由 0285 做。 */
  if((window.NBQ_KBMODE||'js')!==(window.NBQ_KBDEF||'js')){const x=document.createElement('button');x.id='nbqKbExit';x.textContent='实验模式中 · 换回';
    x.style.cssText='position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 6px);z-index:99999;padding:6px 12px;border:0;border-radius:999px;background:rgba(0,0,0,.72);color:#ff9;font:12px/1.2 ui-monospace,monospace';
    x.addEventListener('click',()=>{const u=new URL(location.href);u.searchParams.set('kbmode','default');location.replace(u.href)});document.body.appendChild(x)}
  if(!(/[?&]dbg\b/.test(location.search)||typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'))return;
  const env=/MicroMessenger/i.test(navigator.userAgent)?'wechat':(navigator.standalone||matchMedia('(display-mode:standalone)').matches)?'standalone':'safari-tab';
  const mode=window.NBQ_KBMODE||'js',T0=performance.now(),log=[];
  const def=window.NBQ_KBDEF||'js',req=(()=>{try{const q=location.search.match(/[?&]kbmode=(\w+)/);return q?q[1]:localStorage.getItem('nbq_kbmode')||'default'}catch(_){return 'default'}})();   // 与 0285 同口径只读解析：「请求」= 网址或存储里要的，都没有 = 开关给的默认；不写任何东西
  const modeLine=`请求 ${req==='default'?`默认(${window.NBQ_KBIOS===false?'非 iOS':def==='js'?'开关关':'开关开'})`:req} → 实际 ${mode}${(req==='default'?def:req)===mode?'':'  ⚠回落：本构建没有该模式，对照作废'}`;
  const act=()=>{let a=document.activeElement;while(a&&a.shadowRoot&&a.shadowRoot.activeElement)a=a.shadowRoot.activeElement;return a&&a!==document.body?a.tagName+(a.id?'#'+a.id:''):''};
  const typing=a=>/^(INPUT|TEXTAREA|SELECT)/.test(a);
  const rec={n:0},pre=document.createElement('pre'),btn=document.createElement('button');
  pre.style.cssText='position:fixed;left:6px;top:calc(env(safe-area-inset-top) + 64px);z-index:99999;margin:0;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.72);color:#ff9;font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap;max-width:70vw';
  pre.textContent=modeLine+'\n键盘时间线：等待聚焦 / 失焦';
  btn.textContent='复制';btn.style.cssText='display:block;margin-top:4px;font:11px ui-monospace,monospace';
  btn.addEventListener('pointerdown',e=>e.preventDefault());   // 不抢焦点，免得点按钮自己就触发失焦
  btn.addEventListener('click',()=>{const r=log.filter(x=>x.sum).pop()||log[log.length-1];try{navigator.clipboard.writeText(JSON.stringify(pick&&pick!==r?{...r,pick:{tgt:pick.tgt,at:pick.at,sum:pick.sum}}:r))}catch(_){}});   // 复制最近一条录完的（切换输入框时前一条会被截断）
  pre.appendChild(btn);document.body.appendChild(pre);
  /* 「键盘自己收了」：输入框聚焦着、vv 缩过、又回到接近整屏，但没有 focusout（真机第四轮：点备注框不到 2 秒键盘自己下去，输入框仍聚焦）。
     环形缓冲记最近事件（指针 / 点击 / 滚动 / 焦点 / vv），键盘一收就把「此前最近 7 条」连同距聚焦的毫秒数打在浮层上，看键盘收之前发生了什么。 */
  const GONE='kbgone';   // 调试记录的类型名，不是埋点事件（用常量写，免得被「前台事件名必须在字典里」的静态检查当成埋点）
  const trail=[],tg=e=>{const t=e&&e.target;return t&&t.tagName?t.tagName+(t.id?'#'+t.id:'')+(t.classList&&t.classList[0]?'.'+t.classList[0]:''):'-'};
  const note=(k,v)=>{trail.push({t:Math.round(performance.now()-T0),k,v:v||''});if(trail.length>12)trail.shift()};
  let kbUp=false,lastIn=0,extra='',lastTxt=modeLine+'\n键盘时间线：等待聚焦 / 失焦';
  let pick=null,pickTxt='';const ms=v=>v<0?'无':v+'ms';
  const draw=()=>{pre.firstChild.textContent=lastTxt+pickTxt+extra},shownNow=()=>vv.height+vv.offsetTop<innerHeight-120;
  ['pointerdown','pointerup','click'].forEach(k=>addEventListener(k,e=>note(k,tg(e)),true));
  addEventListener('scroll',()=>note('scroll',Math.round(scrollY)),true);
  const onv=k=>()=>{note('vv'+k,Math.round(vv.height)+'+'+Math.round(vv.offsetTop));
    if(typing(act())){if(shownNow())kbUp=true;else if(kbUp){kbUp=false;const r={ev:GONE,act:act(),env,mode,req,at:Math.round(performance.now()-T0),since:Math.round(performance.now()-T0-lastIn),trail:trail.slice(-7),sum:null};log.push(r);
      extra=`\n键盘自己收了：聚焦后${r.since}ms，仍聚焦${r.act}\n此前：${r.trail.map(x=>`${x.t-Math.round(lastIn)}${x.k}${x.v?':'+x.v:''}`).join(' ')}`;draw()}}
    else kbUp=false};
  vv.addEventListener('resize',onv('R'));vv.addEventListener('scroll',onv('S'));
  function start(ev,tgt){
    const S0=document.getElementById('sheet'),D0=dev(),r={ev,act:act(),env,mode,req,tgt,at:Math.round(performance.now()-T0),cls0:D0?D0.className:'',tr:S0?getComputedStyle(S0).transitionProperty:'',frames:[],sum:null};log.push(r);if(ev!=='tap')rec.n++;const t0=performance.now(),id=rec.n;
    (function tick(){
      if(ev!=='tap'&&id!==rec.n)return;                                   // 被新一次聚焦 / 失焦接替
      const t=performance.now()-t0,d=dev(),S=document.getElementById('sheet');
      if(!d){r.miss=(r.miss|0)+1;if(t<2000)return requestAnimationFrame(tick)}   // 外壳暂时不在：记缺帧，不记假数据
      else{const a=d.getBoundingClientRect(),s=S?S.getBoundingClientRect():{top:0,bottom:0};
      r.frames.push({t:Math.round(t*10)/10,vvH:vv.height,vvTop:vv.offsetTop,innerH:innerHeight,dT:a.top,dB:a.bottom,sT:s.top,sB:s.bottom,typing:typing(act()),kb:d.classList.contains('kb'),y:scrollY,fs:(()=>{const n=document.getElementById('nbqflow');return n?n.scrollTop:0})()});
      if(t<2000)return requestAnimationFrame(tick)}
      r.sum=nbqKbAnalyze(r.frames);if(r.miss)r.sum.miss=r.miss;{const D1=dev();r.cls1=D1?D1.className:''}
      const L=r.frames[r.frames.length-1]||{};   // 终帧：弹层下沿与可视区底的差（页面坐标）=「缝」，截图就能读，不必复制 JSON
      lastTxt=`${modeLine}\n${ev}${r.act||'-'} [${env}/${mode}]\n帧${r.sum.n} 最大单帧${r.sum.maxStep.toFixed(1)}px 折返${r.sum.reversals}\n灰底vv ${r.sum.grayVV} / 空闲 ${r.sum.grayIdle}\n稳定${r.sum.settleMs}ms 终态${r.sum.endFull?'整屏':'未满'} vvTop${r.sum.endVvTop} scrollY${r.sum.endScrollY}\n屏幕最大单帧${r.sum.scrMax.toFixed(1)}(${r.sum.scrKey||'-'}) 折返${r.sum.scrRev} 页内最大层${r.sum.maxKey||'-'} 平移${Math.round(r.sum.panMax)} 滚动跳${Math.round(r.sum.scrollJump)}\n过渡${r.tr||'-'} 类${r.cls0||'-'}→${r.cls1||'-'}\n终帧 弹层下沿${Math.round(L.sB)} 可视区${Math.round(L.vvTop)}+${Math.round(L.vvH)} 缝${Math.round(L.vvTop+L.vvH-L.sB)}\n`;
      if(ev==='tap'){pick=r;pickTxt=`点选 ${r.tgt}：点下起 失焦${ms(r.sum.blurMs)} 摘kb${ms(r.sum.kbOffMs)} 键盘下去${ms(r.sum.vvBackMs)}\n`}draw()}
    )()}
  addEventListener('pointerdown',e=>{const t=e.target;if(!t||!t.closest||pre.contains(t)||typing(t.tagName)||!typing(act()))return;const n=t.closest('[id],[class]')||t;start('tap',n.tagName+(n.id?'#'+n.id:'')+(n.className&&typeof n.className==='string'?'.'+n.className.trim().split(/\s+/)[0]:''))},true);   // 点选类：键盘开着点非输入框（球场 / 球拍列表项），捕获阶段、点下当刻开录，第一帧 = 点之前的画面
  addEventListener('focusin',()=>{lastIn=performance.now()-T0;extra='';note('focusin');start('focusin')},true);addEventListener('focusout',()=>{kbUp=false;note('focusout');start('focusout')},true);   // 捕获阶段：先于 0285 的类切换，第一帧 = 切换前的画面，才能量到聚焦那一帧的跳
  window.NBQ_KBTL={log,analyze:nbqKbAnalyze};
})();
