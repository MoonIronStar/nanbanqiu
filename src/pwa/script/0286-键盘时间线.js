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
   panMax = vvTop 最大值（iOS 平移量）；scrollJump = scrollY 相邻帧最大跳变；miss = 外壳暂时不在页面里的帧数。 */
function nbqKbAnalyze(F){
  const o={n:F.length,maxStep:0,reversals:0,grayVV:0,grayIdle:0,settleMs:0,endFull:false,endVvTop:0,endScrollY:0,maxKey:'',scrMax:0,scrRev:0,scrKey:'',panMax:0,scrollJump:0,blurMs:-1,vvBackMs:-1,kbOffMs:-1};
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
    /* 点选类（click:…）：三个「第一次」的时刻，量「选中 → 键盘收」的先后：输入框失焦（blurMs）、可视区回到近整屏即键盘真的下去了（vvBackMs）、外壳摘掉 .kb（kbOffMs） */
    const t=Math.round(f.t-F[0].t);if(o.blurMs<0&&p.typing&&!f.typing)o.blurMs=t;if(o.vvBackMs<0&&p.vvH+p.vvTop<p.innerH-120&&f.vvH+f.vvTop>=f.innerH-120)o.vvBackMs=t;if(o.kbOffMs<0&&p.kb&&!f.kb)o.kbOffMs=t;
    if(moved)o.settleMs=Math.round(f.t-F[0].t)});
  const L=F[F.length-1];
  o.endFull=Math.abs(L.dT)<=1&&Math.abs(L.dB-L.innerH)<=1;o.endVvTop=Math.round(L.vvTop);o.endScrollY=Math.round(L.y);
  return o}
(function(){
  const vv=window.visualViewport,dev=()=>{const x=document.querySelector('.device');return x&&x.isConnected?x:null};   // 每帧重取并先断言还在页面里：外壳被重渲染换掉后，旧节点读出来全是 0（M13）
  if(!vv||!dev())return;
  if(!(/[?&]dbg\b/.test(location.search)||typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'))return;
  const env=/MicroMessenger/i.test(navigator.userAgent)?'wechat':(navigator.standalone||matchMedia('(display-mode:standalone)').matches)?'standalone':'safari-tab';
  const mode=window.NBQ_KBMODE||'js',T0=performance.now(),log=[];
  const act=()=>{let a=document.activeElement;while(a&&a.shadowRoot&&a.shadowRoot.activeElement)a=a.shadowRoot.activeElement;return a&&a!==document.body?a.tagName+(a.id?'#'+a.id:''):''};
  const typing=a=>/^(INPUT|TEXTAREA|SELECT)/.test(a);
  const rec={n:0},pre=document.createElement('pre'),btn=document.createElement('button');
  pre.style.cssText='position:fixed;left:6px;top:calc(env(safe-area-inset-top) + 64px);z-index:99999;margin:0;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.72);color:#ff9;font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap;max-width:70vw';
  pre.textContent='键盘时间线：等待聚焦 / 失焦';
  btn.textContent='复制';btn.style.cssText='display:block;margin-top:4px;font:11px ui-monospace,monospace';
  btn.addEventListener('pointerdown',e=>e.preventDefault());   // 不抢焦点，免得点按钮自己就触发失焦
  btn.addEventListener('click',()=>{const r=log.filter(x=>x.sum).pop()||log[log.length-1];try{navigator.clipboard.writeText(JSON.stringify(r))}catch(_){}});   // 复制最近一条录完的（切换输入框时前一条会被截断）
  pre.appendChild(btn);document.body.appendChild(pre);
  /* 「键盘自己收了」：输入框聚焦着、vv 缩过、又回到接近整屏，但没有 focusout（真机第四轮：点备注框不到 2 秒键盘自己下去，输入框仍聚焦）。
     环形缓冲记最近事件（指针 / 点击 / 滚动 / 焦点 / vv），键盘一收就把「此前最近 7 条」连同距聚焦的毫秒数打在浮层上，看键盘收之前发生了什么。 */
  const GONE='kbgone';   // 调试记录的类型名，不是埋点事件（用常量写，免得被「前台事件名必须在字典里」的静态检查当成埋点）
  const trail=[],tg=e=>{const t=e&&e.target;return t&&t.tagName?t.tagName+(t.id?'#'+t.id:'')+(t.classList&&t.classList[0]?'.'+t.classList[0]:''):'-'};
  const note=(k,v)=>{trail.push({t:Math.round(performance.now()-T0),k,v:v||''});if(trail.length>12)trail.shift()};
  let kbUp=false,lastIn=0,extra='',lastTxt='键盘时间线：等待聚焦 / 失焦';
  const draw=()=>{pre.firstChild.textContent=lastTxt+extra},shownNow=()=>vv.height+vv.offsetTop<innerHeight-120;
  ['pointerdown','pointerup','click'].forEach(k=>addEventListener(k,e=>note(k,tg(e)),true));
  addEventListener('scroll',()=>note('scroll',Math.round(scrollY)),true);
  const onv=k=>()=>{note('vv'+k,Math.round(vv.height)+'+'+Math.round(vv.offsetTop));
    if(typing(act())){if(shownNow())kbUp=true;else if(kbUp){kbUp=false;const r={ev:GONE,act:act(),env,mode,at:Math.round(performance.now()-T0),since:Math.round(performance.now()-T0-lastIn),trail:trail.slice(-7),sum:null};log.push(r);
      extra=`\n键盘自己收了：聚焦后${r.since}ms，仍聚焦${r.act}\n此前：${r.trail.map(x=>`${x.t-Math.round(lastIn)}${x.k}${x.v?':'+x.v:''}`).join(' ')}`;draw()}}
    else kbUp=false};
  vv.addEventListener('resize',onv('R'));vv.addEventListener('scroll',onv('S'));
  let cur=null;   // 当前这条录像；click: 开头的 2 秒内不被随后的 focusin / focusout 截断（点选常常紧跟着失焦，截断就量不到「点选→键盘下去」）
  const busyClick=()=>cur&&/^click:/.test(cur.r.ev)&&performance.now()-cur.t0<2000;
  function start(ev){
    const S0=document.getElementById('sheet'),D0=dev(),r={ev,act:act(),env,mode,at:Math.round(performance.now()-T0),cls0:D0?D0.className:'',tr:S0?getComputedStyle(S0).transitionProperty:'',frames:[],sum:null};log.push(r);rec.n++;const t0=performance.now(),id=rec.n;cur={r,t0};
    (function tick(){
      if(id!==rec.n)return;                                   // 被新一次聚焦 / 失焦接替
      const t=performance.now()-t0,d=dev(),S=document.getElementById('sheet');
      if(!d){r.miss=(r.miss|0)+1;if(t<2000)return requestAnimationFrame(tick)}   // 外壳暂时不在：记缺帧，不记假数据
      else{const a=d.getBoundingClientRect(),s=S?S.getBoundingClientRect():{top:0,bottom:0};
      r.frames.push({t:Math.round(t*10)/10,vvH:vv.height,vvTop:vv.offsetTop,innerH:innerHeight,dT:a.top,dB:a.bottom,sT:s.top,sB:s.bottom,typing:typing(act()),y:scrollY,kb:d.classList.contains('kb')});
      if(t<2000)return requestAnimationFrame(tick)}
      r.sum=nbqKbAnalyze(r.frames);if(r.miss)r.sum.miss=r.miss;{const D1=dev();r.cls1=D1?D1.className:''}
      const L=r.frames[r.frames.length-1]||{};   // 终帧：弹层下沿与可视区底的差（页面坐标）=「缝」，截图就能读，不必复制 JSON
      lastTxt=`${ev}${r.act||'-'} [${env}/${mode}]\n帧${r.sum.n} 最大单帧${r.sum.maxStep.toFixed(1)}px 折返${r.sum.reversals}\n灰底vv ${r.sum.grayVV} / 空闲 ${r.sum.grayIdle}\n稳定${r.sum.settleMs}ms 终态${r.sum.endFull?'整屏':'未满'} vvTop${r.sum.endVvTop} scrollY${r.sum.endScrollY}\n屏幕最大单帧${r.sum.scrMax.toFixed(1)}(${r.sum.scrKey||'-'}) 折返${r.sum.scrRev} 页内最大层${r.sum.maxKey||'-'} 平移${Math.round(r.sum.panMax)} 滚动跳${Math.round(r.sum.scrollJump)}\n点选→失焦${r.sum.blurMs}ms 键盘下去${r.sum.vvBackMs}ms 摘.kb ${r.sum.kbOffMs}ms\n过渡${r.tr||'-'} 类${r.cls0||'-'}→${r.cls1||'-'}\n终帧 弹层下沿${Math.round(L.sB)} 可视区${Math.round(L.vvTop)}+${Math.round(L.vvH)} 缝${Math.round(L.vvTop+L.vvH-L.sB)}\n`;draw()}
    )()}
  addEventListener('focusin',()=>{lastIn=performance.now()-T0;extra='';note('focusin');if(!busyClick())start('focusin')},true);addEventListener('focusout',()=>{kbUp=false;note('focusout');if(!busyClick())start('focusout')},true);   // 捕获阶段：先于 0285 的类切换，第一帧 = 切换前的画面，才能量到聚焦那一帧的跳
  /* 点选类触发：打字时（输入框聚焦、键盘在）点了别的东西（点搜索结果 / 球场 / 球拍型号）才开始录，题头 click:元素。选中后键盘收得顺不顺只看这条。 */
  addEventListener('click',e=>{if(!typing(act())||(e.target.closest&&e.target.closest('input,textarea')))return;note('click',tg(e));start('click:'+tg(e)+' ')},true);
  window.NBQ_KBTL={log,analyze:nbqKbAnalyze};
})();
