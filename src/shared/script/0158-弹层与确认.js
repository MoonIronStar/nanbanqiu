/* ===== 弹层与确认（ADR 0037 决定 1、2；方案 docs/design/前端统一模块_方案与复盘.md §三 M1 M2）=====
 * 共用代码打开弹层只走这里，不再自己写 typeof openSheet 分支（tests/unit/ui_kit_guard 守着，旧写法只许减）。
 *   nbqLayer.open(html,{cls,tall,top,size,pad,back})：手机端（有 openSheet）→ 底部弹层；网页端（有 openModal）→ 居中弹窗，默认包一层 m-b 外框、尺寸 sm。
 *     cls  = 给内容包一层这个 class；tall / top = 手机端高弹层 / 贴顶短弹层；size = 网页端 sm / md；pad:false = 网页端不包 m-b 外框
 *     back = 用户关闭（遮罩、Esc、下拉、×）时代替默认关闭调用的函数（写进 UI.sheetBack / UI.modalBack，函数自己负责关）
 *   nbqLayer.close()：和点遮罩一样（有 back 先走 back）；dismiss()：清掉 back 再关（收尾用）；shell() / root() / isOpen()
 *   nbqConfirm({title,body,ok,cancel,danger,cls,prev}) → Promise<boolean>：只结算一次。操作按钮 = true；取消、遮罩、Esc、下拉、被别的弹层顶掉 = false。
 *     prev = 点「取消」按钮时回到上一屏的函数（同步重开上一屏，不闪）；遮罩 / Esc / 下拉照旧直接关掉，被顶掉什么都不做。
 *     版式按端：手机端竖排「操作在上、取消在下」，网页端横排「取消在左、操作在右」（沿用两端多数写法）。ok 写动词，不写「确定 / 确认 / 是」。
 *     结算后调用方同步打开了别的弹层 → 不关（不闪一下）；没打开 → 下一个时刻自动关掉。焦点默认在取消。title / body 是纯文字，这里转义。
 *   nbqActions({title,items:[{id,label,danger}],cancel}) → Promise<id|null>：一列操作 + 取消，结算规则同上。 */
const nbqLayer=(()=>{
  const shell=()=>typeof openSheet==='function'?'sheet':typeof openModal==='function'?'modal':null;
  const ui=()=>typeof UI!=='undefined'&&UI?UI:null;
  function open(html,o){o=o||{};const s=shell(),h=o.cls?`<div class="${o.cls}">${html}</div>`:String(html);
    if(s==='sheet'){openSheet(h,!!o.tall,false,!!o.top);const u=ui();if(o.back&&u)u.sheetBack=o.back}
    else if(s==='modal'){openModal(o.pad===false?h:`<div class="m-b">${h}</div>`,o.size||'sm');const u=ui();if(o.back&&u)u.modalBack=o.back}
    return s}
  function close(){const s=shell();if(s==='sheet')closeSheet();else if(s==='modal')closeModal()}
  function dismiss(){const u=ui();if(u){u.sheetBack=null;u.modalBack=null}close()}
  const root=()=>{const s=shell();return s?document.getElementById(s==='sheet'?'sheet':'modal'):null};
  const isOpen=()=>{const s=shell(),e=s&&document.getElementById(s==='sheet'?'sheet':'mbg');return !!(e&&e.classList.contains('show'))};
  return {open,close,dismiss,shell,root,isOpen}})();

const nbqAsk=(()=>{let seq=0;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  /* 打开一个「问一句」的弹层：html(id) 画内容，pick(按钮) → 结果（undefined = 不是我的按钮）；返回 Promise，只结算一次 */
  function ask(html,pick,o,none){const id='nbqask'+(++seq);
    return new Promise(res=>{let done=false,mo=null;const node=()=>document.getElementById(id);
      const settle=(v,closeIt)=>{if(done)return;done=true;if(mo)mo.disconnect();res(v);
        if(closeIt)setTimeout(()=>{if(node())nbqLayer.dismiss()},0)};   // 先让调用方的 await 跑完：它同步开了别的弹层，这里就不关
      nbqLayer.open(html(id),{cls:o.cls,size:o.size||'sm',back:()=>settle(none,true)});
      const n=node();if(!n){settle(none,false);return}
      n.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button');if(!b||!n.contains(b))return;const v=pick(b);if(v===undefined)return;e.preventDefault();settle(v,true)});
      const r=nbqLayer.root();if(r&&typeof MutationObserver==='function'){mo=new MutationObserver(()=>{if(!node())settle(none,false)});mo.observe(r,{childList:true,subtree:true})}   // 被别的弹层顶掉 → 结算，不留挂起的 await
      const f=n.querySelector('[data-nbqfocus]');if(f)requestAnimationFrame(()=>{try{f.focus({preventScroll:true})}catch(e){}})})}
  function confirm(o){o=o||{};const web=nbqLayer.shell()==='modal',ok=o.ok||'继续',cancel=o.cancel||'取消';
    return ask(id=>{const okB=`<button class="btn ${o.danger?'btn-d':'btn-p'}" data-nbqcf="1">${esc(ok)}</button>`,noB=`<button class="btn btn-s" data-nbqcf="0" data-nbqfocus>${esc(cancel)}</button>`;
      return `<div class="nbq-cf${web?' nbq-cf-row':''}" id="${id}" role="alertdialog" aria-modal="true" aria-labelledby="${id}t"${o.body?` aria-describedby="${id}p"`:''}>`
        +`<b class="nbq-cf-t" id="${id}t">${esc(o.title)}</b>${o.body?`<p class="nbq-cf-p" id="${id}p">${esc(o.body)}</p>`:''}`
        +`<div class="nbq-cf-bt">${web?noB+okB:okB+noB}</div></div>`},
      b=>{if(b.dataset.nbqcf==null)return undefined;const v=b.dataset.nbqcf==='1';if(!v&&typeof o.prev==='function')o.prev();return v},o,false)}
  function actions(o){o=o||{};const items=(o.items||[]).filter(x=>x&&x.id!=null);
    return ask(id=>`<div class="nbq-ac" id="${id}" role="menu"${o.title?` aria-labelledby="${id}t"`:' aria-label="操作"'}>${o.title?`<p class="nbq-ac-t" id="${id}t">${esc(o.title)}</p>`:''}`
        +items.map(x=>`<button class="nbq-ac-i${x.danger?' d':''}" role="menuitem" data-nbqac="${esc(x.id)}">${esc(x.label)}</button>`).join('')
        +`<button class="nbq-ac-x" data-nbqac="" data-nbqfocus>${esc(o.cancel||'取消')}</button></div>`,
      b=>b.dataset.nbqac==null?undefined:b.dataset.nbqac===''?null:(items.find(x=>String(x.id)===b.dataset.nbqac)||{}).id??null,o,null)}
  return {confirm,actions}})();
const nbqConfirm=o=>nbqAsk.confirm(o),nbqActions=o=>nbqAsk.actions(o);
