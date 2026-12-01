/* ===== 键盘 L1 探测层（Issue #951 · P2 纯重构，自 0285 拆出，行为不变）=====
   只把 visualViewport 当「有没有键盘」的探测，不用它定尺寸：聚焦 / vv 变化时给外壳加 .kb .kbn，失焦 50ms 后摘掉，静默 600ms 对账一次。
   还有一种：iOS 点空白会把键盘收了、输入框却仍聚焦、不派发 focusout（真机第三轮：弹层停在抬高 360 处，下面一大片遮罩）。
   所以「见过键盘」（vv 缩过）之后又回到接近整屏 = 键盘已收，哪怕还聚焦也摘类；键盘在同一输入框上重新升起时（无新 focusin）再加回来。
   c.gone 与焦点层共用（键盘已收、仍聚焦）。 */
window.NbqKbL=window.NbqKbL||{};
NbqKbL.detect=function(c,A){
  const {vv,d,mq,AL,typing}=c,{rm}=A;
  let q=0,z=0;
  /* 静默期对账：没在打字就摘类（覆盖元素被移除无 focusout）、清残留滚动。 */
  let seen=false;const shown=()=>vv.height+vv.offsetTop<innerHeight-120;   // 120：与 js 模式「有输入框在打字」的判键盘阈值一致
  const calm=()=>{clearTimeout(z);z=setTimeout(()=>{if(typing()){if(seen&&!shown()){seen=false;c.gone=AL>=3;rm()}return}seen=false;rm();if(scrollX||scrollY)scrollTo(0,0)},600)};
  const onvv=()=>{if(typing()&&shown()&&mq.matches&&vv.scale<=1.02){seen=true;c.gone=false;if(AL>=2)d.style.setProperty('--kbest',Math.round(innerHeight-vv.height-vv.offsetTop)+'px');if(!d.classList.contains('kbn'))d.classList.add('kb','kbn')}calm()};
  const init=()=>{
    addEventListener('focusin',()=>{clearTimeout(q);c.gone=false;if(AL<2&&typing()&&mq.matches&&vv.scale<=1.02)d.classList.add('kb','kbn')});
    addEventListener('focusout',()=>{clearTimeout(q);q=setTimeout(()=>{if(!typing())rm()},50);calm()});   // 50ms：输入框之间切换不算收起
    vv.addEventListener('resize',onvv);vv.addEventListener('scroll',onvv)};
  return {init}};
