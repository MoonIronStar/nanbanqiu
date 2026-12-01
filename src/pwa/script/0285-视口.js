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
     网址带 ?dbg&kbmode=native（或在预览站）写入 localStorage（主屏图标 / 微信里改不了网址），不带 ?dbg 的 ?kbmode=native 只管这一次，?kbmode=js 清除；浮层 ?dbg 显示当前模式。
     平台假设与失效降级见 PR / Issue #951：假设错了 = 切回 js，旧代码保留到 P4 观察期过。 */
  let KBM='js';const km=m=>/^(native|lift|aria[1-4]?)$/.test(m)?m:'js';try{const q=location.search.match(/[?&]kbmode=(\w+)/);if(q){KBM=km(q[1]);const keep=/[?&]dbg\b/.test(location.search)||typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging';KBM!=='js'?keep&&localStorage.setItem('nbq_kbmode',KBM):localStorage.removeItem('nbq_kbmode')}else KBM=km(localStorage.getItem('nbq_kbmode'))}catch(_){const q=location.search.match(/[?&]kbmode=(native|lift|aria[1-4]?)(?:&|$)/);KBM=q?q[1]:'js'}   // 只有带 ?dbg 或预览站才写存储：别人发来的 ?kbmode=… 链接只管这一次，不会把正式用户永久切走
  window.NBQ_KBMODE=KBM;
  /* ?kbmode=aria1|aria2|aria3|aria4|aria（Issue #951 二期，借鉴 Base UI / React Aria 的做法，分四步累加，每步可单独上真机；aria = aria4）：
     A1 touchend 里同步 focus（iOS 只认手势内同步聚焦）+ 输入框瞬间离屏 + preventScroll（Safari 在 focus 事件之前就决定要不要把输入框滚进视野，让它「看不见」）；CSS 沿用 lift，聚焦当刻仍加 .kbn。
     A2 聚焦当刻不动弹层（假设 H8：键盘出现过程中移动输入框，iOS 26 会放弃键盘，未验证）；vv resize 后实测 inset = innerHeight - vv 底边，写进 --kbest 一次到位，不再用静态 360。
     A3 打字时 window 滚动立刻归零、非滚动区域的拖动不放行（不给 iOS 自己 pan 的机会）；键盘自己收了仍聚焦后，再点该输入框 = blur + 同步 focus 叫回键盘（只在「见过键盘又收了」时，外接键盘点输入框仍是放光标）。
     A4 键盘收起（摘 .kb）时的滚动锚定：键盘开着时表单把上方的块折起来（.kbhide），收起后它们重新出现、把下面的内容推下去，Safari 没有 overflow-anchor，没人补偿 → 输入框 / 选中的球场掉到屏幕外（12-02 真机，js 同样复现）。
     摘类前记下几个「屏幕上看得见、摘类后还在」的元素的 top（焦点输入框优先），摘类后同步量差值补回 scrollTop；带 [data-reveal] 的元素（刚选中的项）在弹层高度动画结束后再滚进可视区。同步执行、不用定时器；js 模式不加载这段。 */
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
  if(KBM!=='js'){   // native / lift / aria：同一套类切换，只有 CSS 摆法不同（lift = 保持贴底、把底边抬到预估键盘上沿并带过渡，native = 弹层贴顶）
    if(KBM==='lift'||AL)d.classList.add('kbl');
    if(AL>=4)d.classList.add('kba');
    /* P2（Issue #951）：下面各层拆在 0281～0284，构造顺序 露出 → 锚点 → 探测 → 焦点；init 顺序 锚点 → 探测 → 露出 → 焦点 = 原来监听器的注册顺序，行为不变 */
    const c={vv,d,mq,KBM,AL,typing,gone:false},L=NbqKbL,R=L.reveal(c),A=L.anchor(c,R),D=L.detect(c,A),F=L.focus(c);
    A.init();D.init();R.init();F.init();
    return}
  vv.addEventListener('resize',ask);vv.addEventListener('scroll',ask);
  addEventListener('scroll',()=>{if(!kb)reset()},{passive:true});
  addEventListener('resize',ask);
  addEventListener('orientationchange',()=>{base=0;setTimeout(()=>{base=Math.max(innerHeight,vv.height+vv.offsetTop);ask()},400)});
  addEventListener('focusin',()=>{setTimeout(ask,60);setTimeout(ask,350)});
  addEventListener('focusout',()=>{setTimeout(()=>{ask();reset()},120);setTimeout(()=>{ask();reset()},420)});
  sync();
})();
