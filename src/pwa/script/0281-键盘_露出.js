/* ===== 键盘 L5 露出层（Issue #951 · P2 纯重构，自 0285 拆出，行为不变）=====
   带 [data-reveal="<时间戳>"] 的元素（刚选中的项）在键盘收起、弹层高度动画结束后一次性滚进可视区；超过 4 秒视为过期，不动。
   也放两个公共小工具：当前弹层 sheetOf、最近的可滚动祖先 scrollerOf（锚点层共用）。
   装配与 init 顺序见 0285-视口.js（保持原监听器注册顺序）。 */
window.NbqKbL=window.NbqKbL||{};
NbqKbL.reveal=function(c){
  let pend=false;   // 有 [data-reveal] 在等弹层高度动画结束
  const sheetOf=()=>document.querySelector('.sheet.show');
  const scrollerOf=el=>{for(;el&&el!==document.body;el=el.parentElement){const c=getComputedStyle(el).overflowY;if((c==='auto'||c==='scroll')&&el.scrollHeight>el.clientHeight+1)return el}return null};
  const reveal=final=>{const sh=sheetOf(),rv=sh&&sh.querySelector('[data-reveal]');if(!rv){pend=false;return}
    if(Date.now()-(+rv.dataset.reveal||0)>4000){rv.removeAttribute('data-reveal');pend=false;return}   // 过期：别在以后某次无关的键盘收起时突然滚
    const sc=scrollerOf(rv);if(sc){const vr=sc.getBoundingClientRect(),r=rv.getBoundingClientRect(),pad=12;
      if(r.top<vr.top+pad)sc.scrollTop+=r.top-(vr.top+pad);else if(r.bottom>vr.bottom-pad)sc.scrollTop+=r.bottom-(vr.bottom-pad)}
    if(final){rv.removeAttribute('data-reveal');pend=false}};
  /* 锚点补偿完之后调用：容器里有 [data-reveal] 就露出；弹层有高度过渡则等过渡结束再露 */
  const after=(sc,sh)=>{if(sc.querySelector('[data-reveal]')){const dur=parseFloat(getComputedStyle(sh).transitionDuration)||0;pend=dur>0;reveal(!pend)}};
  const init=()=>{if(c.AL>=4)document.addEventListener('transitionend',e=>{if(pend&&e.target===sheetOf()&&(e.propertyName==='max-height'||e.propertyName==='bottom'))reveal(true)},true)};   // 弹层高度 / 位置动画结束，几何才是最终的
  return {sheetOf,scrollerOf,reveal,after,init}};
