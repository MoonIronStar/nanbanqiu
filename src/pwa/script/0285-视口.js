/* ===== 手机端视口守卫 =====
   iOS Safari 弹键盘时不缩小布局视口（只缩小「可视视口」visualViewport），固定在底部的东西会被键盘盖住，或者整页被顶上去、收起后错位。
   这里让外壳始终等于「当前可见区域」：键盘弹出时缩高并跟着可视区平移，收起后一定回到 0。
   判断键盘不看单个数字，而是和「没有键盘时记下的高度」比：不管浏览器有没有同时缩小 innerHeight 都成立。
   诊断：网址后面加 ?dbg，左上角实时显示这些数值（真机出问题时截图给我）。 */
(function(){
  const vv=window.visualViewport,d=document.querySelector('.device'),mq=matchMedia('(max-width:560px)');
  if(!vv||!d)return;
  /* ?kbmode=native|lift（Issue #951 P1 实验，默认 js = 下面的老做法）：键盘交给 iOS 原生处理，外壳不缩高、不位移、不读 vv 数值；
     聚焦时只加 .kb .kbn 两个类（CSS 一次性切换，弹层贴顶，见 0160-Sheet.css），失焦 50ms 后摘掉，键盘收起稳定 600ms 后对账一次。
     网址带 ?dbg&kbmode=native（或在预览站）写入 localStorage（主屏图标 / 微信里改不了网址），不带 ?dbg 的 ?kbmode=native 只管这一次，?kbmode=<当前默认> 或 ?kbmode=default 清除（默认是 aria 时 ?dbg&kbmode=js 也会记住，ADR 0030 决定 3）；记住的模式 7 天后自动回到 js（nbq_kbmode_at 记写入时刻，旧记录先补时刻；12-03 实验模式残留在正式站致聊天弹层不见，R002）；浮层 ?dbg 显示当前模式。
     平台假设与失效降级见 PR / Issue #951：假设错了 = 切回 js，旧代码保留到 P4 观察期过。 */
  /* 默认模式开关（ADR 0030 决定 2，#951 K6）：开 = 默认 aria（四层），关 = 默认 js。12-16 起各环境都默认开（S4，所有者真机确认：「真机测试通过。可以立即推合并上线了」）；只对 iOS 生效（KBIOS），安卓 / 电脑仍 js；
     后台 off_kbaria 远程熄灭（下次打开回 js，不发版）；本机 nbq_ff_kbaria=1 / 0 强制开 / 关。网址 ?kbmode= 与记住的实验模式优先于它。 */
  const NBQ_KBARIA_ON=nbqFF('NBQ_KBARIA_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_kbaria');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());
  const KBIOS=(()=>{try{return CSS.supports('-webkit-touch-callout','none')}catch(_){return false}})();   // iOS / iPadOS 的 WebKit（Safari、主屏 App、微信、iOS 版 Chrome）才认这个属性：特性检测，不看 UA（ADR 0026 决定 2）
  const DEF=NBQ_KBARIA_ON&&KBIOS?'aria':'js';   // 非 iOS（安卓、电脑）默认仍是 js：安卓没有真机验过（ADR 0030 风险 R6，12-15 所有者借不到安卓机），网址 ?kbmode=aria 仍可手动试
  let KBM=DEF;const km=m=>m==='native'||m==='lift'||m==='aria'?m:'js';const kv=m=>/^aria[1-4]$/.test(m||'')?m:km(m);   // kv：aria1–4 是登记模式 aria 的累加档（ADR 0026 决定 4/7，不另占名额），其余值交给可枚举的 km
  try{const q=location.search.match(/[?&]kbmode=(\w+)/);if(q){KBM=q[1]==='default'?DEF:kv(q[1]);const keep=/[?&]dbg\b/.test(location.search)||typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging';KBM!==DEF?keep&&(localStorage.setItem('nbq_kbmode',KBM),localStorage.setItem('nbq_kbmode_at',Date.now())):(localStorage.removeItem('nbq_kbmode'),localStorage.removeItem('nbq_kbmode_at'))}else{const at=+localStorage.getItem('nbq_kbmode_at');if(localStorage.getItem('nbq_kbmode')&&(!at||Date.now()-at>6048e5)){at?(localStorage.removeItem('nbq_kbmode'),localStorage.removeItem('nbq_kbmode_at')):localStorage.setItem('nbq_kbmode_at',Date.now())}const sv=localStorage.getItem('nbq_kbmode');KBM=sv?kv(sv):DEF}}catch(_){const q=location.search.match(/[?&]kbmode=(native|lift|aria[1-4]?|js)(?:&|$)/);KBM=q?q[1]:DEF}   // 只有带 ?dbg 或预览站才写存储：别人发来的 ?kbmode=… 链接只管这一次，不会把正式用户永久切走
  window.NBQ_KBMODE=KBM;window.NBQ_KBDEF=DEF;window.NBQ_KBWHY=NBQ_KBARIA_ON?KBIOS?'开关开':'非 iOS':'开关关';   // 0286 用它判断「是不是非默认模式」（换回按钮、浮层「请求 → 实际」）；NBQ_KBWHY = 默认从哪来（开关关 / 开关开 / 开了但不是 iOS）
  /* ?kbmode=aria1|aria2|aria3|aria4|aria（Issue #951 二期，借鉴 Base UI / React Aria 的做法，分四步累加，每步可单独上真机；aria = aria4）：
     A1 touchend 里同步 focus（iOS 只认手势内同步聚焦）+ 输入框瞬间离屏 + preventScroll（Safari 在 focus 事件之前就决定要不要把输入框滚进视野，让它「看不见」）；CSS 沿用 lift，聚焦当刻仍加 .kbn。
     A2 聚焦当刻不动弹层（假设 H8：键盘出现过程中移动输入框，iOS 26 会放弃键盘，未验证）；vv resize 后实测 inset = innerHeight - vv 底边，写进 --kbest 一次到位，不再用静态 360。
     A3 打字时 window 滚动立刻归零、非滚动区域的拖动不放行（不给 iOS 自己 pan 的机会）；键盘自己收了仍聚焦后，再点该输入框 = blur + 同步 focus 叫回键盘（只在「见过键盘又收了」时，外接键盘点输入框仍是放光标）。
     A4 键盘收起（摘 .kb）时的滚动锚定：键盘开着时表单把上方的块折起来（.kbhide），收起后它们重新出现、把下面的内容推下去，Safari 没有 overflow-anchor，没人补偿 → 输入框 / 选中的球场掉到屏幕外（12-02 真机，js 同样复现）。
     摘类前记下几个「屏幕上看得见、摘类后还在」的元素的 top（焦点输入框优先），摘类后同步量差值补回 scrollTop；带 [data-reveal] 的元素（刚选中的项）在弹层高度动画结束后再滚进可视区（NbqKb.into，0157）。同步执行、不用定时器；js 模式不加载这段。 */
  const AL=KBM==='aria'?4:/^aria[1-4]$/.test(KBM)?+KBM[4]:0;
  let raf=0,kb=false,base=Math.max(innerHeight,vv.height+vv.offsetTop),dbg=null;
  const typing=()=>{let a=document.activeElement;while(a&&a.shadowRoot&&a.shadowRoot.activeElement)a=a.shadowRoot.activeElement;return !!a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||!!a&&a.isContentEditable};
  const reset=()=>{if(scrollX||scrollY)scrollTo(0,0)};
  const off=()=>{if(!kb&&!d.style.transform&&!d.style.getPropertyValue('--vvh'))return;kb=false;d.classList.remove('kb');d.style.removeProperty('--vvh');d.style.transform=''};
  const sync=()=>{raf=0;
    if(!mq.matches||vv.scale>1.02){off();paint();return}              // 电脑演示 / 用户双指放大：不动
    const h=vv.height,open=base-h>120&&typing()||base-h>200;           // 高度少了一大截（有输入框在打字 120，没有则要 200）= 键盘
    if(open){kb=true;d.classList.add('kb');d.style.setProperty('--vvh',h+'px');d.style.transform=vv.offsetTop?`translateY(${vv.offsetTop}px)`:''}
    else{off();reset();if(!typing())base=Math.max(innerHeight,h+vv.offsetTop)}   // 没键盘：更新「正常高度」（地址栏收放也会变）
    paint()};
  const paint=()=>{if(!dbg)return;dbg.textContent=`mode ${KBM}  innerH ${innerHeight}  vvH ${Math.round(vv.height)}  vvTop ${Math.round(vv.offsetTop)}  scale ${vv.scale.toFixed(2)}\nbase ${base}  kb ${d.classList.contains('kb')}  typing ${typing()}  scrollY ${Math.round(scrollY)}\ndevice ${Math.round(d.getBoundingClientRect().top)}→${Math.round(d.getBoundingClientRect().bottom)}`};
  const ask=()=>{if(!raf)raf=requestAnimationFrame(sync)};
  if(/[?&]dbg\b/.test(location.search)){dbg=document.createElement('pre');dbg.style.cssText='position:fixed;left:6px;top:calc(env(safe-area-inset-top) + 4px);z-index:99999;margin:0;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.72);color:#9f9;font:11px/1.35 ui-monospace,monospace;pointer-events:none;white-space:pre';document.body.appendChild(dbg);setInterval(paint,300)}
  if(KBM!=='js'){   // native / lift：同一套类切换，只有 CSS 摆法不同（lift = 保持贴底、把底边抬到预估键盘上沿并带过渡，native = 弹层贴顶）
    if(KBM==='lift'||AL)d.classList.add('kbl');
    if(AL>=4)d.classList.add('kba');
    let q=0,z=0;const rm0=()=>{d.classList.remove('kb','kbn');d.style.removeProperty('--kbest')};
    let pend=false;   // 有 [data-reveal] 在等弹层高度动画结束
    const sheetOf=()=>document.querySelector('.sheet.show');
    const scrollerOf=el=>{for(;el&&el!==document.body;el=el.parentElement){const c=getComputedStyle(el).overflowY;if((c==='auto'||c==='scroll')&&el.scrollHeight>el.clientHeight+1)return el}return null};
    const reveal=final=>{const sh=sheetOf(),rv=sh&&sh.querySelector('[data-reveal]');if(!rv){pend=false;return}
      if(Date.now()-(+rv.dataset.reveal||0)>4000){rv.removeAttribute('data-reveal');pend=false;return}   // 过期：别在以后某次无关的键盘收起时突然滚
      const sc=scrollerOf(rv);if(sc)NbqKb.into(sc,rv,{pad:12});   // 放不下保顶部（与 0157 fresh 一致；矮的芯片结果不变）   // 挪进可见区的算法只在公共层 0157 写一份（R005）
      if(final){rv.removeAttribute('data-reveal');pend=false}};
    /* 锚点：键盘收起 → 折起的块展开，会把输入框推到屏外。iOS 没有 overflow-anchor，所以自己补偿。
       关键：「之前」的位置必须在失焦前记下——失焦那一刻浏览器就已经重排并把 scrollTop 夹小了（实测 493→78），
       摘类时再记就是被夹之后的位置，补偿量是错的。所以打字期间在滚动 / 输入 / 触摸 / vv 变化时刷新记录，失焦后冻结。 */
    let rec=null;
    const grab=()=>{const sh=sheetOf(),a=document.activeElement,sc=sh&&(a&&sh.contains(a)&&scrollerOf(a)||scrollerOf(sh.firstElementChild)||(/^(auto|scroll)$/.test(getComputedStyle(sh).overflowY)?sh:null));   // 折起状态下内容可能还不够长、暂时不可滚——展开后才需要滚，所以认 overflow 不认当前是否溢出
      if(!sc)return null;
      const vr=sc.getBoundingClientRect(),cand=[],els=[...(a&&sc.contains(a)&&/^(INPUT|TEXTAREA)$/.test(a.tagName)?[a]:[]),...sc.querySelectorAll('input,textarea,button,.iv-l')];
      for(const e of els){if(cand.length>=16)break;const r=e.getBoundingClientRect();if(r.height&&r.bottom>vr.top&&r.top<vr.bottom)cand.push([e,r.top-vr.top])}   // 相对滚动容器顶：弹层自己会动（缝收掉 / 高度过渡），屏幕坐标不可靠
      return {sh,sc,cand}};
    const snap=()=>{if(AL>=4&&d.classList.contains('kb')&&typing())rec=grab()};
    if(AL>=4){for(const t of['scroll','input','touchstart'])addEventListener(t,snap,{capture:true,passive:true});addEventListener('focusin',()=>requestAnimationFrame(snap))}
    const anchored=fn=>{const g=rec&&rec.sh===sheetOf()&&rec.sh.contains(rec.sc)?rec:grab();rec=null;
      if(!g){fn();return}
      const {sh,sc,cand}=g;
      fn();
      for(const [e,t0] of cand){if(!e.isConnected||!e.getClientRects().length)continue;const dy=e.getBoundingClientRect().top-sc.getBoundingClientRect().top-t0;if(Math.abs(dy)>=1)sc.scrollTop+=dy;break}   // 第一个摘类后还在的元素；它被折起 / 移除就换下一个
      if(sc.querySelector('[data-reveal]')){const dur=parseFloat(getComputedStyle(sh).transitionDuration)||0;pend=dur>0;reveal(!pend)}};
    const rm=()=>{if(AL>=4&&(d.classList.contains('kb')||d.classList.contains('kbn')))anchored(rm0);else rm0()};
    /* 静默期对账：没在打字就摘类（覆盖元素被移除无 focusout）、清残留滚动。
       还有一种：iOS 点空白会把键盘收了、输入框却仍聚焦、不派发 focusout（真机第三轮：弹层停在抬高 360 处，下面一大片遮罩）。
       所以「见过键盘」（vv 缩过）之后又回到接近整屏 = 键盘已收，哪怕还聚焦也摘类；键盘在同一输入框上重新升起时（无新 focusin）再加回来。vv 只当「有没有键盘」的探测，不用它定尺寸。 */
    let seen=false,gone=false;const shown=()=>vv.height+vv.offsetTop<innerHeight-120;   // 120：与 js 模式「有输入框在打字」的判键盘阈值一致
    const calm=()=>{clearTimeout(z);z=setTimeout(()=>{if(typing()){if(seen&&!shown()){seen=false;gone=AL>=3;rm()}return}seen=false;rm();if(scrollX||scrollY)scrollTo(0,0)},600)};
    /* 页内输入框（不在弹层里，inputs.json「键盘 E」类，如手帐快记 / 回访体会）：js 模式靠外壳缩高 + 系统把框滚进来；aria 外壳不缩、A1 preventScroll、A3 锁窗口滚动，系统不再露出它（12-15 探测：手帐 szQkPlace / data-zrv 被盖住）。
       所以键盘升起后（已量到 --kbest）把框挪进它所在滚动容器「键盘上方」那一段；容器底部留出键盘高的空白（0030-Screens.css .device.kba.kb .scr）才有地方滚。只挪滚动容器，不动外壳（INV-2 / INV-7）。 */
    const pageReveal=()=>{if(AL<4||!d.classList.contains('kb'))return;const a=document.activeElement,k=parseFloat(d.style.getPropertyValue('--kbest'))||0;if(!k||!a||!/^(INPUT|TEXTAREA)$/.test(a.tagName)||a.closest('.sheet'))return;const sc=scrollerOf(a.parentElement);if(sc)NbqKb.into(sc,a,{pad:12,bottom:vv.height+vv.offsetTop})};   // 可视区下沿 = 键盘上沿；从父元素找滚动容器：多行框自己内容一溢出也算可滚（12-15 回访体会框 140>131），挪它没用
    const onvv=()=>{if(typing()&&shown()&&mq.matches&&vv.scale<=1.02){seen=true;gone=false;if(AL>=2)d.style.setProperty('--kbest',Math.round(innerHeight-vv.height-vv.offsetTop)+'px');if(!d.classList.contains('kbn'))d.classList.add('kb','kbn');pageReveal()}calm()};
    if(AL>=4)addEventListener('input',()=>requestAnimationFrame(pageReveal),{capture:true,passive:true});   // 多行框打字长高后仍在键盘上方
    addEventListener('focusin',()=>{clearTimeout(q);gone=false;if(AL<2&&typing()&&mq.matches&&vv.scale<=1.02)d.classList.add('kb','kbn')});
    addEventListener('focusout',()=>{clearTimeout(q);q=setTimeout(()=>{if(!typing())rm()},50);calm()});   // 50ms：输入框之间切换不算收起
    vv.addEventListener('resize',onvv);vv.addEventListener('scroll',onvv);
    if(AL>=4)document.addEventListener('transitionend',e=>{if(pend&&e.target===sheetOf()&&(e.propertyName==='max-height'||e.propertyName==='bottom'))reveal(true)},true);   // 弹层高度 / 位置动画结束，几何才是最终的
    if(AL){
      const TXT=/^(text|search|tel|email|url|password|number|)$/i;
      const pick=e=>{const el=e.target&&e.target.closest&&e.target.closest('input,textarea');return el&&!el.disabled&&!el.readOnly&&(el.tagName==='TEXTAREA'||TXT.test(el.getAttribute('type')||''))?el:null};
      const focusNow=el=>{const s=el.style,o=[s.transform,s.transition,s.opacity];s.transition='none';s.transform='translateY(-2000px)';s.opacity='0';try{el.focus({preventScroll:true})}finally{requestAnimationFrame(()=>{s.transform=o[0];s.transition=o[1];s.opacity=o[2]})}};   // 下一帧放回原样；要用 rAF，不用 setTimeout
      let t0=null;
      addEventListener('touchstart',e=>{const p=e.touches[0];t0=e.touches.length===1&&p?{x:p.clientX,y:p.clientY}:null},{capture:true,passive:true});
      addEventListener('touchend',e=>{
        const m=t0;t0=null;if(!m||!mq.matches||vv.scale>1.02||e.changedTouches.length!==1)return;
        const p=e.changedTouches[0];if(Math.abs(p.clientX-m.x)>10||Math.abs(p.clientY-m.y)>10)return;   // 滑动不算点击
        const el=pick(e);if(!el)return;
        if(el!==document.activeElement){e.preventDefault();focusNow(el);return}   // A1：同步聚焦（preventDefault 后不再补发 click，光标落在末尾）
        if(AL>=3&&gone){e.preventDefault();gone=false;el.blur();focusNow(el)}},   // A3：键盘已收、仍聚焦 → 再点叫回键盘
        {capture:true,passive:false});
      if(AL>=3){
        addEventListener('scroll',()=>{if((scrollX||scrollY)&&(d.classList.contains('kb')||typing()))scrollTo(0,0)},{passive:true});
        const scrollable=el=>{for(;el&&el!==document.body;el=el.parentElement){const c=getComputedStyle(el).overflowY;if((c==='auto'||c==='scroll')&&el.scrollHeight>el.clientHeight)return true}return false};
        const caret=el=>el===document.activeElement&&!!el.value;   // 正在打字的框里有字：手指拖是在挪光标 / 看后面的字，放行
        addEventListener('touchmove',e=>{if(e.cancelable&&typing()&&e.touches.length===1&&!caret(e.target)&&!scrollable(e.target))e.preventDefault()},{passive:false})}}
    return}
  vv.addEventListener('resize',ask);vv.addEventListener('scroll',ask);
  addEventListener('scroll',()=>{if(!kb)reset()},{passive:true});
  addEventListener('resize',ask);
  addEventListener('orientationchange',()=>{base=0;setTimeout(()=>{base=Math.max(innerHeight,vv.height+vv.offsetTop);ask()},400)});
  addEventListener('focusin',()=>{setTimeout(ask,60);setTimeout(ask,350)});
  addEventListener('focusout',()=>{setTimeout(()=>{ask();reset()},120);setTimeout(()=>{ask();reset()},420)});
  sync();
})();
