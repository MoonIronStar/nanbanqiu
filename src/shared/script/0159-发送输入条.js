/* ===== 发送输入条（ADR 0037 决定 3；方案 docs/design/前端统一模块_方案与复盘.md §三 M3）=====
 * 回复 / 聊天 / 留言这类「一个框 + 发送」的输入条只走这里，不再每处自己管回车、禁用、字数。
 *   nbqLen(s) / nbqCut(s,n)：按 Unicode 码点计数 / 截断，和数据库 char_length 一致（HTML maxlength 按 UTF-16 计，表情算 2，粘贴超长还会静默截断）。
 *   nbqComposer.bind(选择器,{max,hintAt,busy,send})：委托在 document 上，选择器指向 <form>（里面一个 input 或 textarea、一个提交按钮），重画后不用重绑。
 *     max    = 上限（码点；不传读输入框的 data-max）。超了：按钮禁用、「超出 N 字」标红，不截断，让人自己删。
 *     hintAt = 剩余 ≤ 它才显示「还能输入 N 字」（默认上限的 20%，至少 5）。
 *     busy() = 调用方的「发送中」：为真时按钮禁用（aria-busy），回车和点按都不发。
 *     send(text,form,input) = 去掉首尾空白后的内容；空、超长、发送中都不会调。失败留字 / 成功清空由调用方的状态决定（它本来就在管草稿）。
 *   回车：输入法确认拼音的那一下（nbqImeEnter，含 iOS「compositionend 后紧跟 isComposing=false 的回车」）一律 preventDefault 且不发——
 *     这一步挡住了 form 的隐式提交（方案 §2.2：看球回复 / 组聊天原来确认拼音就把半句话发出去）。
 *     单行框的普通回车 = 发送（自己 preventDefault，0155 的弹层回车规则看到 defaultPrevented 就不再处理）；多行框（textarea）回车换行，靠按钮发。 */
const nbqLen=s=>{let n=0;for(const _ of String(s??''))n++;return n};
const nbqCut=(s,n)=>Array.from(String(s??'')).slice(0,Math.max(0,n)).join('');
const nbqComposer=(()=>{const R=[];
  const of=el=>{if(!el||!el.closest)return [null,null];for(const r of R){const f=el.closest(r.sel);if(f)return [f,r]}return [null,null]};
  const parts=f=>({i:f.querySelector('textarea,input:not([type=hidden]):not([type=button]):not([type=submit])'),b:f.querySelector('button[type=submit],button:not([type])')});
  const lim=(o,i)=>+(o.max||(i&&i.dataset.max)||0);
  function state(f,o){const {i,b}=parts(f);if(!i)return null;const m=lim(o,i),len=nbqLen(i.value),busy=!!(o.busy&&o.busy(f));
    return {i,b,m,left:m?m-len:Infinity,empty:!nbqLen(i.value.trim()),busy}}
  function refresh(f,o){const s=state(f,o);if(!s)return s;f.setAttribute('data-nbqc','');
    if(s.b){s.b.disabled=s.empty||s.left<0||s.busy;if(s.busy)s.b.setAttribute('aria-busy','true');else s.b.removeAttribute('aria-busy')}
    const h=o.hintAt!=null?o.hintAt:Math.max(5,Math.round(s.m*.2));let c=f.querySelector('.nbq-cnt');
    if(s.m&&s.left<=h){if(!c){c=document.createElement('span');c.className='nbq-cnt';c.setAttribute('aria-live','polite');f.appendChild(c)}
      c.textContent=s.left>=0?`还能输入 ${s.left} 字`:`超出 ${-s.left} 字`;c.classList.toggle('over',s.left<0)}
    else if(c)c.remove();
    return s}
  const all=r=>document.querySelectorAll(r.sel).forEach(f=>refresh(f,r.o));
  /* 发出去：先刷一次（按钮马上显示发送中），结算后再刷（调用方可能重画了，按选择器找；失败留字时按钮要能再点） */
  function go(f,r){const s=refresh(f,r.o);if(!s||s.empty||s.left<0||s.busy)return false;let p;try{p=r.o.send(s.i.value.trim(),f,s.i)}finally{all(r)}
    Promise.resolve(p).catch(()=>{}).then(()=>setTimeout(()=>all(r),0));return true}
  if(typeof document!=='undefined'){
    document.addEventListener('keydown',e=>{if(e.key!=='Enter')return;const [f,r]=of(e.target);if(!f)return;
      if(e.isComposing||e.keyCode===229)return;   // 还在组字：回车交给输入法（不拦，拦了有的浏览器会吞掉上屏）
      if(window.nbqImeEnter&&nbqImeEnter(e)){e.preventDefault();return}   // 刚确认完拼音紧跟的那一下回车：挡住 form 隐式提交、不发
      if(e.target.tagName==='TEXTAREA'||e.shiftKey)return;
      e.preventDefault();go(f,r)},true);
    document.addEventListener('input',e=>{const [f,r]=of(e.target);if(f)refresh(f,r.o)});
    document.addEventListener('submit',e=>{const [f,r]=of(e.target);if(!f)return;e.preventDefault();go(f,r)},true)}
  return {bind(sel,o){const r={sel,o};R.push(r);return ()=>all(r)},
    refresh(el){const [f,r]=of(el);return f?refresh(f,r.o):null}}})();
