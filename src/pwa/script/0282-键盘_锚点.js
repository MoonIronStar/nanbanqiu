/* ===== 键盘 L4 锚点层（Issue #951 · P2 纯重构，自 0285 拆出，行为不变）=====
   A4 键盘收起（摘 .kb）时的滚动锚定：键盘开着时表单把上方的块折起来（.kbhide），收起后它们重新出现、把下面的内容推下去，
   Safari 没有 overflow-anchor，没人补偿 → 输入框 / 选中的球场掉到屏幕外（12-02 真机，js 同样复现）。
   摘类前记下几个「屏幕上看得见、摘类后还在」的元素的 top（焦点输入框优先），摘类后同步量差值补回 scrollTop；同步执行、不用定时器；js 模式不加载这段。 */
window.NbqKbL=window.NbqKbL||{};
NbqKbL.anchor=function(c,R){
  const {d,AL,typing}=c,{sheetOf,scrollerOf}=R;
  const rm0=()=>{d.classList.remove('kb','kbn');d.style.removeProperty('--kbest')};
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
  const anchored=fn=>{const g=rec&&rec.sh===sheetOf()&&rec.sh.contains(rec.sc)?rec:grab();rec=null;
    if(!g){fn();return}
    const {sh,sc,cand}=g;
    fn();
    for(const [e,t0] of cand){if(!e.isConnected||!e.getClientRects().length)continue;const dy=e.getBoundingClientRect().top-sc.getBoundingClientRect().top-t0;if(Math.abs(dy)>=1)sc.scrollTop+=dy;break}   // 第一个摘类后还在的元素；它被折起 / 移除就换下一个
    R.after(sc,sh)};
  const rm=()=>{if(AL>=4&&(d.classList.contains('kb')||d.classList.contains('kbn')))anchored(rm0);else rm0()};
  const init=()=>{if(AL>=4){for(const t of['scroll','input','touchstart'])addEventListener(t,snap,{capture:true,passive:true});addEventListener('focusin',()=>requestAnimationFrame(snap))}};
  return {rm,init}};
