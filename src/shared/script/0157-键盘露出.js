/* ===== 键盘露出（台账 R005，ADR 0026 L5）：「打字时框留在眼前、收起后回到原处」的唯一公共实现 =====
   起因：同一件事在手帐（0507，#1223）、选球场（0180，#1319 / #1326）和 0285 aria 的 data-reveal 各写了一份，第三份是照抄前两份（复盘 2026-12-13 §6）。
   所以：页面不再自己写 focusin / ResizeObserver / scrollTop，只登记一条规则：
     NbqKb.reveal({match, group, tail, hold})
       match  聚焦哪些框时生效（CSS 选择器，el.matches）
       group  另外盯哪块的高度（el.closest；回车成条、输入框长高只改它，不改弹层）
       tail   露出时尽量连 group 里这一块一起露出（放不下就只保输入框）
       hold   收起键盘后 1.5 秒内把框放回失焦时离弹层顶的位置；有 4 秒内的 [data-reveal]（刚选中的项、刚展开的表单）就改为露出它
     NbqKb.fresh(x)  不等键盘：把 4 秒内的 [data-reveal]（默认弹层里第一个）挪进可见区，放不下保顶部（12-14 #1380 真机：点「添加球场」后表单在下方）
     NbqKb.into(sc, el, {pad, tail, clamp, bottom})  把 el 挪进滚动容器 sc 的可见区；只改 sc.scrollTop。bottom = 可见区下沿（屏幕坐标，默认容器底边）。0285 aria 的 data-reveal、页内输入框露出也用它。
   边界：只改弹层自己的滚动，不读可视视口、不动外壳（INV-2 / INV-7：视口只归 0285）；露出只在键盘开着（.device.kb）时动（INV-6）；收起保位沿用原 0180 的写法，不判 .device.kb（失焦后 .kb 很快就摘了）；
     fresh 是例外：不判键盘，只在页面刚点开新内容（4 秒内的 [data-reveal]）时挪一次弹层，属于点击的直接结果，不是键盘带来的版面变化（INV-6 管的是后者）。
   R005 改造时行为与前三份逐条一致（旧测试一行不改：growth_kb、kb_anchor、input_visible）；12-14 加 fresh 与「放不下保顶部」，矮的芯片结果不变。 */
(function(){
  const into=(sc,el,o)=>{o=o||{};const pad=o.pad==null?8:o.pad,r=sc.getBoundingClientRect(),v={top:r.top,bottom:o.bottom==null?r.bottom:Math.min(r.bottom,o.bottom)},a=el.getBoundingClientRect();let top=a.top,bot=a.bottom;   // o.bottom：可见区下沿（屏幕坐标），容器被键盘盖住一截时由 0285 传入（容器自己不缩）
    if(o.tail){const b=o.tail.getBoundingClientRect().bottom;if(b-top<=v.bottom-v.top-2*pad)bot=b}
    if(top<v.top+pad)sc.scrollTop+=top-v.top-pad;else if(bot>v.bottom-pad)sc.scrollTop+=o.clamp===false?bot-v.bottom+pad:Math.min(bot-v.bottom+pad,top-v.top-pad)};
  const rules=[];const reveal=r=>{rules.push(r)};
  const fresh=x=>{x=x||document.querySelector('.sheet [data-reveal]');const sh=x&&x.closest('.sheet');if(!sh||Date.now()-(+x.dataset.reveal||0)>4000||!x.getClientRects().length)return false;into(sh,x,{pad:12});return true};   // 4 秒内刚出现的项（[data-reveal]）挪进弹层可见区；放不下时保顶部（表单比可见区高时先看到标题和第一栏）
  if(typeof window==='undefined')return;window.NbqKb={into,reveal,fresh};   // 以后加键盘事件等在这个对象上扩展，别整体覆盖；ADR 0026 INV-7 的所有者含本文件（只挪弹层滚动）
  if(typeof document==='undefined'||typeof ResizeObserver==='undefined')return;
  let ro=null,fn=null,cur=null,tm=0;const stop=()=>{clearTimeout(tm);if(ro)ro.disconnect();ro=fn=cur=null};
  const show=(el,r)=>{const sh=el.closest('.sheet');if(!sh||document.activeElement!==el||!el.closest('.device.kb'))return;
    const {group:gs,tail:ts}=r,g=ts&&gs&&el.closest(gs);into(sh,el,{tail:g&&g.querySelector(ts)})};   // 解构取：写成「点 + group」会被 class_css 当成类名钩子
  document.addEventListener('focusin',e=>{const el=e.target;stop();const own=el.closest&&el.closest('[data-reveal]');if(own)own.removeAttribute('data-reveal');   // 已经在里面打字了，就不再算「刚出现」（别在收起时把它整块重新对顶）
    const r=el.matches&&rules.find(x=>el.matches(x.match));if(!r)return;
    cur=r;fn=()=>show(el,r);ro=new ResizeObserver(()=>fn&&fn());ro.observe(el.closest('.sheet')||el);const {group:gs}=r,g=gs&&el.closest(gs);if(g)ro.observe(g)});
  document.addEventListener('focusout',e=>{const t=e.target,sh=cur&&cur.hold&&ro&&t.closest&&t.closest('.sheet');if(!sh||!t.getClientRects().length){stop();return}
    const off=t.getBoundingClientRect().top-sh.getBoundingClientRect().top;
    const rv=()=>{const x=sh.querySelector('[data-reveal]');return !!x&&fresh(x)};
    fn=()=>{if(rv())return;const a=document.activeElement;if(a&&a!==document.body&&a!==t||!t.isConnected||!t.getClientRects().length)return;const dy=t.getBoundingClientRect().top-sh.getBoundingClientRect().top-off;if(Math.abs(dy)>=1)sh.scrollTop+=dy};
    clearTimeout(tm);tm=setTimeout(()=>{if(fn)fn();stop()},1500)});
})();
