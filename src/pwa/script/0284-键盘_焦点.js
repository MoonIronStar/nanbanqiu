/* ===== 键盘 L2/L3 焦点与滚动锁（Issue #951 · P2 纯重构，自 0285 拆出，行为不变）=====
   A1 touchend 里同步 focus（iOS 只认手势内同步聚焦）+ 输入框瞬间离屏 + preventScroll（Safari 在 focus 事件之前就决定要不要把输入框滚进视野，让它「看不见」）。
   A3 打字时 window 滚动立刻归零、非滚动区域的拖动不放行（不给 iOS 自己 pan 的机会）；键盘自己收了仍聚焦后，再点该输入框 = blur + 同步 focus 叫回键盘
   （只在「见过键盘又收了」时，外接键盘点输入框仍是放光标）。仅 aria1+ 才装；c.gone 由探测层写。 */
window.NbqKbL=window.NbqKbL||{};
NbqKbL.focus=function(c){
  const {vv,d,mq,AL,typing}=c;
  const init=()=>{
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
        if(AL>=3&&c.gone){e.preventDefault();c.gone=false;el.blur();focusNow(el)}},   // A3：键盘已收、仍聚焦 → 再点叫回键盘
        {capture:true,passive:false});
      if(AL>=3){
        addEventListener('scroll',()=>{if((scrollX||scrollY)&&(d.classList.contains('kb')||typing()))scrollTo(0,0)},{passive:true});
        const scrollable=el=>{for(;el&&el!==document.body;el=el.parentElement){const c=getComputedStyle(el).overflowY;if((c==='auto'||c==='scroll')&&el.scrollHeight>el.clientHeight)return true}return false};
        addEventListener('touchmove',e=>{if(e.cancelable&&typing()&&e.touches.length===1&&!scrollable(e.target))e.preventDefault()},{passive:false})}}};
  return {init}};
