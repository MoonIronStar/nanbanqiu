/* ===== 键盘露出（台账 R005，ADR 0026 L5）：「打字时框留在眼前、收起后回到原处」的唯一公共实现 =====
   起因：同一件事在手帐（0507，#1223）、选球场（0180，#1319 / #1326）和 0285 aria 的 data-reveal 各写了一份，第三份是照抄前两份（复盘 2026-12-13 §6）。
   所以：页面不再自己写 focusin / ResizeObserver / scrollTop，只登记一条规则：
     NbqKb.reveal({match, group, tail, hold})
       match  聚焦哪些框时生效（CSS 选择器，el.matches）
       group  另外盯哪块的高度（el.closest；回车成条、输入框长高只改它，不改弹层）
       tail   露出时尽量连 group 里这一块一起露出（放不下就只保输入框）
       hold   收起键盘后 1.5 秒内把框放回失焦时离弹层顶的位置；有 4 秒内的 [data-reveal]（刚选中的项）就改为露出它
     NbqKb.into(sc, el, {pad, tail, clamp})  把 el 挪进滚动容器 sc 的可见区；只改 sc.scrollTop。0285 aria 的 data-reveal 也用它。
   边界：只改弹层自己的滚动，不读可视视口、不动外壳（INV-2 / INV-7：视口只归 0285）；露出只在键盘开着（.device.kb）时动（INV-6）；收起保位沿用原 0180 的写法，不判 .device.kb（失焦后 .kb 很快就摘了）。
   行为与改造前三份逐条一致（旧测试一行不改：growth_kb、kb_anchor、input_visible）。 */
(function(){
  const into=(sc,el,o)=>{o=o||{};const pad=o.pad==null?8:o.pad,v=sc.getBoundingClientRect(),a=el.getBoundingClientRect();let top=a.top,bot=a.bottom;
    if(o.tail){const b=o.tail.getBoundingClientRect().bottom;if(b-top<=v.height-2*pad)bot=b}
    if(top<v.top+pad)sc.scrollTop+=top-v.top-pad;else if(bot>v.bottom-pad)sc.scrollTop+=o.clamp===false?bot-v.bottom+pad:Math.min(bot-v.bottom+pad,top-v.top-pad)};
  const rules=[];const reveal=r=>{rules.push(r)};
  if(typeof window==='undefined')return;window.NbqKb={into,reveal};   // 以后加键盘事件等在这个对象上扩展，别整体覆盖；ADR 0026 INV-7 的所有者含本文件（只挪弹层滚动）
  if(typeof document==='undefined'||typeof ResizeObserver==='undefined')return;
  let ro=null,fn=null,cur=null,tm=0;const stop=()=>{clearTimeout(tm);if(ro)ro.disconnect();ro=fn=cur=null};
  const show=(el,r)=>{const sh=el.closest('.sheet');if(!sh||document.activeElement!==el||!el.closest('.device.kb'))return;
    const {group:gs,tail:ts}=r,g=ts&&gs&&el.closest(gs);into(sh,el,{tail:g&&g.querySelector(ts)})};   // 解构取：写成「点 + group」会被 class_css 当成类名钩子
  document.addEventListener('focusin',e=>{const el=e.target;stop();const r=el.matches&&rules.find(x=>el.matches(x.match));if(!r)return;
    cur=r;fn=()=>show(el,r);ro=new ResizeObserver(()=>fn&&fn());ro.observe(el.closest('.sheet')||el);const {group:gs}=r,g=gs&&el.closest(gs);if(g)ro.observe(g)});
  document.addEventListener('focusout',e=>{const t=e.target,sh=cur&&cur.hold&&ro&&t.closest&&t.closest('.sheet');if(!sh||!t.getClientRects().length){stop();return}
    const off=t.getBoundingClientRect().top-sh.getBoundingClientRect().top;
    const rv=()=>{const x=sh.querySelector('[data-reveal]');if(!x||Date.now()-(+x.dataset.reveal||0)>4000||!x.getClientRects().length)return false;into(sh,x,{pad:12,clamp:false});return true};
    fn=()=>{if(rv())return;const a=document.activeElement;if(a&&a!==document.body&&a!==t||!t.isConnected||!t.getClientRects().length)return;const dy=t.getBoundingClientRect().top-sh.getBoundingClientRect().top-off;if(Math.abs(dy)>=1)sh.scrollTop+=dy};
    clearTimeout(tm);tm=setTimeout(()=>{if(fn)fn();stop()},1500)});
})();
