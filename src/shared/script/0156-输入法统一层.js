/* ===== 输入法统一层（ADR 0023，11-27）=====
   起因：球拍搜索框真机卡顿。查出全站同一类错误：①每个输入点自己判断「拼音是不是还没确认」，写错一个坏一个（q.isComposing 读的是 input 元素，恒 undefined，等于没判断）；
   ②只看 e.isComposing 会丢提交那一次 input（Chromium 实测：最后一次 input 仍是 isComposing=true，随后才来 compositionend；Safari 顺序相反，Android 有的输入法不发 composition 事件）；
   ③每次 input 整块 innerHTML 重画，没有「值没变就不画」。
   所以：输入法判断只在这里写一处，业务只声明「值变了我要做什么」。不依赖事件顺序，不改输入框的值，不 preventDefault，不碰候选条。
   与 0155 的关系：0155 管「回车」（nbqImeEnter，行为不变）；本文件管「输入过程」。本文件自己不依赖任何别的文件。后台 list 只许 admin/ 文件，所以后台不引用（后台三处搜索已另有 compositionend 兜底）。

   nbqIme.busy(el)                    这个输入框此刻在拼写吗（compositionstart..compositionend 之间，或最近一次 input 带 isComposing）
   nbqText.bind(el, fn, opt)          即时搜索 / 即时校验的唯一入口。返回 {off, flush, reset(v)}
   nbqText.onDoc(selector, fn, opt)   文档级委托版（输入框每次重画都会换新元素的写法）。返回 off
     fn(value, {why, el})：value 是清洗后的值；why = input | end | blur | flush。
     触发条件：不在拼写中 且 清洗后的值和上次发出的不同。拼写过程中不发；compositionend / blur 时补发一次（解决「提交那次 input 被当成拼写中丢掉」）。
     opt.clean 清洗函数（默认：去控制字符、折叠空白、trim）；opt.init 起始值（默认取当前值，所以刚绑上时不会白发一次）；
     opt.dedupe=false 不做「值没变就不发」（调用方自己幂等、或程序会改输入框的值而绕过 reset 时用：拼写中不发、compositionend 补发仍然有效）；
     opt.wait 毫秒，>0 时防抖（Android 无 composition 事件的兜底，默认 0 = 同步，和旧写法的时序一致）。
   nbqPaint(box, html, opt)           幂等重画：html 与上次相同什么都不做（返回 false）；opt.keep = [选择器…] 重画后恢复这些元素的横 / 纵滚动。box 只能经它写，否则缓存会过期；nbqPaint.reset(box) 清缓存。 */
(function(){
  if(window.nbqText)return;
  const st=new WeakMap(),isEl=t=>!!t&&t.nodeType===1;
  const S=el=>{let s=st.get(el);if(!s)st.set(el,s={comp:false,ic:false});return s};
  document.addEventListener('compositionstart',e=>{if(isEl(e.target)){const s=S(e.target);s.comp=true;s.ic=true}},true);
  document.addEventListener('compositionend',e=>{if(isEl(e.target)){const s=S(e.target);s.comp=false;s.ic=false}},true);
  document.addEventListener('input',e=>{if(isEl(e.target))S(e.target).ic=e.isComposing===true},true);
  document.addEventListener('focusout',e=>{if(isEl(e.target)){const s=S(e.target);if(s.comp||s.ic)s.lost=true;s.comp=false;s.ic=false}},true);   // 失焦 = 输入法一定已经收了（元素被换掉时 iOS 可能不发 compositionend）
  const busy=el=>{const s=isEl(el)&&st.get(el);return !!s&&(s.comp||s.ic)};
  const defClean=v=>String(v==null?'':v).replace(/[\u0000-\u001f\u007f-\u009f]/g,'').replace(/[\s　 ]+/g,' ').trim();
  function bind(el,fn,opt){const o=opt||{},clean=o.clean||defClean,wait=o.wait|0;
    let last=o.init===undefined?clean(el.value):clean(o.init),tm=0,dead=false;
    const run=why=>{tm=0;if(dead||busy(el))return;const v=clean(el.value);if(v===last&&o.dedupe!==false)return;last=v;fn(v,{why,el})};
    const ask=why=>{if(dead)return;if(wait){clearTimeout(tm);tm=setTimeout(()=>run(why),wait)}else run(why)};
    const onIn=()=>ask('input'),onEnd=()=>ask('end'),onBlur=()=>{const t=S(el),pend=tm||busy(el)||t.lost;clearTimeout(tm);t.comp=false;t.ic=false;t.lost=false;if(pend)run('blur')};   // blur 先于 focusout：这里自己把拼写状态清掉
    el.addEventListener('input',onIn);el.addEventListener('compositionend',onEnd);el.addEventListener('blur',onBlur);
    return{off(){dead=true;clearTimeout(tm);el.removeEventListener('input',onIn);el.removeEventListener('compositionend',onEnd);el.removeEventListener('blur',onBlur)},
      flush(){clearTimeout(tm);run('flush')},
      reset(v){clearTimeout(tm);last=clean(v)}}}   // 程序自己改了输入框的值（清空搜索等）：告诉它「现在就是这个值」，别再当成用户输入发一次
  function onDoc(sel,fn,opt){const o=opt||{},clean=o.clean||defClean,wait=o.wait|0,per=new WeakMap();
    const P=el=>{let p=per.get(el);if(!p)per.set(el,p={last:o.init===undefined?clean(el.defaultValue):clean(o.init),tm:0});return p};
    const hit=e=>{const t=e.target;return isEl(t)&&t.matches&&t.matches(sel)?t:null};
    const run=(el,why)=>{const p=P(el);p.tm=0;if(!el.isConnected||busy(el))return;const v=clean(el.value);if(v===p.last&&o.dedupe!==false)return;p.last=v;fn(v,{why,el})};
    const ask=(el,why)=>{if(wait){const p=P(el);clearTimeout(p.tm);p.tm=setTimeout(()=>run(el,why),wait)}else run(el,why)};
    const a=e=>{const el=hit(e);if(el)ask(el,'input')},b=e=>{const el=hit(e);if(el)ask(el,'end')},c=e=>{const el=hit(e);if(el){const p=P(el),t=S(el),pend=p.tm||busy(el)||t.lost;t.lost=false;clearTimeout(p.tm);if(pend)run(el,'blur')}};
    document.addEventListener('input',a);document.addEventListener('compositionend',b);document.addEventListener('focusout',c);
    return()=>{document.removeEventListener('input',a);document.removeEventListener('compositionend',b);document.removeEventListener('focusout',c)}}
  function paint(box,html,opt){if(!box)return false;if(box.__nbqH===html)return false;
    const keep=(opt&&opt.keep||[]).map(s=>{const n=box.querySelector(s);return n?[s,n.scrollLeft,n.scrollTop]:null}).filter(Boolean);
    box.innerHTML=html;box.__nbqH=html;
    keep.forEach(([s,l,t])=>{const n=box.querySelector(s);if(n){n.scrollLeft=l;n.scrollTop=t}});return true}
  paint.reset=box=>{if(box)box.__nbqH=null};
  window.nbqIme={busy};window.nbqText={bind,onDoc};window.nbqPaint=paint;
})();
