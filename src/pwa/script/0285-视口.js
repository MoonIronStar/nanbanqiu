/* ===== 手机端视口守卫 =====
   iOS Safari 弹键盘时不缩小布局视口（只缩小「可视视口」visualViewport），固定在底部的东西会被键盘盖住，或者整页被顶上去、收起后错位。
   这里让外壳始终等于「当前可见区域」：键盘弹出时缩高并跟着可视区平移，收起后一定回到 0。
   判断键盘不看单个数字，而是和「没有键盘时记下的高度」比：不管浏览器有没有同时缩小 innerHeight 都成立。
   诊断：网址后面加 ?dbg，左上角实时显示这些数值（真机出问题时截图给我）。 */
(function(){
  const vv=window.visualViewport,d=document.querySelector('.device'),mq=matchMedia('(max-width:560px)');
  if(!vv||!d)return;
  let raf=0,kb=false,hold=0,blurAt=0,poll=0,ft=0,base=Math.max(innerHeight,vv.height+vv.offsetTop),dbg=null;
  const typing=()=>{let a=document.activeElement;while(a&&a.shadowRoot&&a.shadowRoot.activeElement)a=a.shadowRoot.activeElement;return !!a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||!!a&&a.isContentEditable};
  const reset=()=>{if(scrollX||scrollY)scrollTo(0,0)};
  const off=()=>{if(!kb&&!d.style.transform&&!d.style.getPropertyValue('--vvh'))return;
    // 收键盘：外壳要从「缩高 + 下移 offsetTop」回到「贴满」。原来 transform 瞬间清零、高度却从缩后的值滑起 → 弹层底边先瞬间上跳 offsetTop 再滑下 = 点空白时「上下抖一下」（12-01 真机四轮）。
    // 这里先把高度换成「当前底边」、同一帧清 transform（底边位置不变，iOS 此时的可视区已回到顶，顶边回 0 即上方不再露底），再让高度从那里滑到 100%。
    const r=d.getBoundingClientRect();
    if(r.top>1&&r.bottom>r.top){d.style.transition='none';d.style.setProperty('--vvh',Math.round(r.bottom)+'px');d.style.transform='';void d.offsetHeight;d.style.transition=''}
    kb=false;d.classList.remove('kb');d.style.removeProperty('--vvh');d.style.transform=''};
  // 选球场搜索框（发球局 ngQ / 约 TA ivQ）：结果列表在输入框下面，所以输入框要居中而不是贴键盘。每次视口变化都跟着居中一次，
  // 不再等 450ms 后单独 scrollIntoView（那一跳是「先往下再往上」的最后一段，见 tests/frontend/input_stable.js）。
  const follow=()=>{if(hold<Date.now())return;   // 只在聚焦后 900ms 的键盘升起窗口内居中，之后不抢用户手动滚动（独立复核建议）
    const a=document.activeElement,s=a&&a.id&&/^(ngQ|ivQ)$/.test(a.id)&&a.closest('#sheet');if(!s)return;
    const sr=s.getBoundingClientRect(),ar=a.getBoundingClientRect(),dy=ar.top-(sr.top+(sr.height-ar.height)/2);if(Math.abs(dy)>1)s.scrollTop+=dy};
  // 键盘布局存在期间每 400ms 复查一次：输入框被从页面移除（选完球场后搜索框消失）时浏览器不触发 focusout，最后一次视口事件也可能不来，
  // 只靠事件外壳会卡在键盘时的缩高 + 位移（卡片上方空白）。键盘布局一撤就停表。
  const tick=()=>{if(kb&&!poll)poll=setInterval(ask,400);else if(!kb&&poll){clearInterval(poll);poll=0}};
  const sync=()=>{raf=0;
    if(!mq.matches||vv.scale>1.02){off();paint();return}              // 电脑演示 / 用户双指放大：不动
    // 高度少了一大截（有输入框在打字 120，没有则要 200）= 键盘。没有任何输入框聚焦超过 0.7s 一定没有键盘：iOS 收键盘动画比 420ms 长、
    // 最后一次 resize 又可能不来，外壳会卡在「键盘时的缩高 + 位移」= 卡片上方一大块空白（12-01 真机），所以这时不再看高度，强制恢复
    const h=vv.height,open=typing()?base-h>120:base-h>200&&Date.now()-blurAt<100;   // 失焦后只留 100ms（给「输入框之间切换」用）：iOS 键盘 ~250ms 收完但 vv 数值要等动画结束才更新，旧的 700ms 里外壳停在缩高 + 下移 = 卡片上方 / 下方露灰底（12-01 真机四轮截图 kb true typing false vvTop 157 blur 0.4s）
    
    if(open){kb=true;d.classList.add('kb');d.style.setProperty('--vvh',h+'px');d.style.transform=vv.offsetTop?`translateY(${vv.offsetTop}px)`:''}
    else if(hold>Date.now()&&typing()){setTimeout(ask,hold-Date.now()+30)}   // 刚聚焦、键盘还没升起：保持预进入的键盘布局，别摘了又加（那是抖动）
    else{off();reset();if(!typing()){const nb=Math.max(innerHeight,h+vv.offsetTop);if(nb>=base-120)base=nb}}   // 只升不跌过一个键盘：iOS 26 键盘开着时 innerHeight 也可能缩小，不能把缩小后的值当成「正常高度」   // 没键盘：更新「正常高度」（地址栏收放也会变）
    tick();if(kb){follow();if(hold>Date.now()){clearTimeout(ft);ft=setTimeout(follow,270)}}   // 外壳 / 弹层高度有 .24s 过渡，过渡走完再居中一次
    paint()};
  const paint=()=>{if(!dbg)return;dbg.textContent=`innerH ${innerHeight}  vvH ${Math.round(vv.height)}  vvTop ${Math.round(vv.offsetTop)}  scale ${vv.scale.toFixed(2)}\nbase ${base}  kb ${kb}  typing ${typing()}  scrollY ${Math.round(scrollY)}\ndevice ${Math.round(d.getBoundingClientRect().top)}→${Math.round(d.getBoundingClientRect().bottom)}\nvvhVar '${d.style.getPropertyValue('--vvh')}'  tf '${d.style.transform}'  blur ${blurAt?Math.round((Date.now()-blurAt)/100)/10+'s':'-'}  act ${(document.activeElement||{}).tagName}#${(document.activeElement||{}).id||''}\nbuild ${(document.querySelector('meta[name="nbq-build"]')||{}).content||'?'}`};
  const ask=()=>{if(!raf)raf=requestAnimationFrame(sync)};
  const mkDbg=()=>{if(dbg||!document.body)return;dbg=document.createElement('pre');dbg.style.cssText='position:fixed;left:6px;top:calc(env(safe-area-inset-top) + 4px);z-index:99999;margin:0;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.72);color:#9f9;font:11px/1.35 ui-monospace,monospace;pointer-events:none;white-space:pre';document.body.appendChild(dbg);setInterval(paint,300)};
  if(/[?&]dbg\b/.test(location.search))mkDbg();
  // 自动诊断：没有任何输入框聚焦超过 1.2s，却仍像键盘状态（.kb / --vvh / 位移 / 外壳没贴满）= 卡片上方空白那类问题。自己把数值显示出来，截图即可，不用再手动加 ?dbg
  const suspect=()=>{if(typing()||Date.now()-blurAt<1200||!blurAt)return false;const r=d.getBoundingClientRect();return kb||!!d.style.transform||!!d.style.getPropertyValue('--vvh')||r.top>1||r.bottom<innerHeight-60||vv.offsetTop>1||scrollY>0};
  setInterval(()=>{if(!dbg&&mq.matches&&typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'&&suspect())mkDbg()},700);   // 只在测试环境（分支预览）自动出现，正式站用户永远看不到
  vv.addEventListener('resize',ask);vv.addEventListener('scroll',ask);
  addEventListener('scroll',()=>{if(!kb)reset()},{passive:true});
  addEventListener('resize',ask);
  addEventListener('orientationchange',()=>{base=0;setTimeout(()=>{base=Math.max(innerHeight,vv.height+vv.offsetTop);ask()},400)});
  // 聚焦的同一刻就进入键盘布局（折叠、弹层高度一次到位），不等键盘升起后才变：之前是 iOS 平移 → 60ms 才加 .kb 弹层重排 → 450ms 再滚一次，三段先后发生 = 点输入框时页面抖一下
  addEventListener('focusin',e=>{const t=e.target;if(mq.matches&&vv.scale<=1.02&&t&&t.id!=='cxIn'&&/^(INPUT|TEXTAREA)$/.test(t.tagName)&&!/^(checkbox|radio|range|file|button|submit|hidden)$/.test(t.type||'')){hold=Date.now()+900;if(!kb){kb=true;d.classList.add('kb')}tick();follow()}
    setTimeout(ask,60);setTimeout(ask,350)});
  addEventListener('focusout',()=>{blurAt=Date.now();setTimeout(()=>{ask();reset()},120);setTimeout(()=>{ask();reset()},420);setTimeout(ask,800);setTimeout(ask,1500)});
  sync();
})();
