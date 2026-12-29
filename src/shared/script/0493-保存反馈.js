/* 保存反馈 nbqPend（ADR 0024）：写入要等服务器时，在 toast 同一个槽里浮一个小状态胶囊（转圈 + 「xx中…」）。
 * 用法：const end=nbqPend.begin(key,{verb:'添加中…',done:null,host:弹层元素});…;end(ok)。nbqWrite(key,call,opt) 已接好，业务代码不直接调。
 * 时间表（所有者 12-02 定位置 A，其余按最佳实践）：250ms 内不出（快操作不闪）→ 出现后至少停 600ms → 4s 起换「网络有点慢，还在保存…」
 *   → 成功且调用方没有别的确认（done !== null）时变 ✓ 停 900ms 再收；失败 / 无 ✓ 直接收（失败提示走 toast，同一个槽）。
 * now:true（只和 done:null 一起用）：成功后马上有结果页 / 提示条的写入，成功当刻收、不凑 600ms、不淡出。
 * 同时只显示一个（取最后开始的），全部结束才收。按钮上不写字：这里只管胶囊。关着开关（NBQ_PEND_ON）= 全部不显示。 */
// 公共动词表：页面和接口层只引用这里，不各自写「xx中…」（N2b，Issue #951）
const NBQ_PEND_V={apply:'发送中…',join:'加入中…',leave:'退出中…',cancel:'取消中…',publish:'发布中…',save:'保存中…',del:'删除中…',acctDel:'注销中…',acctRestore:'恢复中…'};
const NBQ_PEND_T={show:250,min:600,slow:4000,ok:900,fade:200};
const nbqPend=(()=>{
  const T=NBQ_PEND_T,act=[],SLOW='网络有点慢，还在保存…';
  let el=null,tTail=0,tFade=0,shownAt=0,vis=false;
  const on=()=>typeof NBQ_PEND_ON==='undefined'||!!NBQ_PEND_ON;
  const ensure=()=>{if(el)return el;if(typeof document==='undefined')return null;
    el=document.createElement('div');el.className='nbq-st';el.setAttribute('role','status');
    el.innerHTML='<i class="otp-spin" aria-hidden="true"></i><svg class="nbq-ck" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.4l3 3 6-6.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>';
    return el};
  const label=t=>{const e=ensure();if(!e)return;const sp=e.querySelector('span');if(sp&&sp.textContent!==t)sp.textContent=t};
  const mount=host=>{const e=ensure();if(!e)return;
    const to=(host&&host.isConnected!==false?host:null)||(typeof $==='function'&&$('#toast')&&$('#toast').parentNode)||document.body;
    if(e.parentNode!==to)to.appendChild(e)};
  const hide=cut=>{clearTimeout(tTail);tTail=0;if(!el||!vis)return;vis=false;if(cut)el.classList.add('cut');el.classList.remove('show','ok');
    clearTimeout(tFade);tFade=setTimeout(()=>{tFade=0;if(!vis)label('')},T.fade)};
  const cur=()=>{for(let i=act.length-1;i>=0;i--)if(act[i].ready)return act[i];return null};
  function paint(){const s=cur();if(!s)return;
    clearTimeout(tTail);tTail=0;clearTimeout(tFade);tFade=0;mount(s.host);label(s.slow?SLOW:s.verb);
    el.classList.remove('ok','cut');if(!vis){vis=true;shownAt=Date.now()}
    el.setAttribute('aria-busy','true');el.classList.add('show');s.shown=true}
  function finish(s,ok){clearTimeout(s.tS);clearTimeout(s.tL);const i=act.indexOf(s);if(i>=0)act.splice(i,1);
    if(!s.shown)return;
    if(cur()){paint();return}
    if(ok&&s.now){el.removeAttribute('aria-busy');hide(true);return}   // 紧接着就是结果页 / 提示条：当刻收，免得盖在上面
    const wait=Math.max(0,shownAt+T.min-Date.now());
    clearTimeout(tTail);tTail=setTimeout(()=>{tTail=0;if(!el)return;el.removeAttribute('aria-busy');
      if(ok&&s.done!==null){el.classList.add('ok');label(s.done||'已保存');tTail=setTimeout(hide,T.ok)}else hide()},wait)}
  function begin(key,o){o=o||{};if(!on()||o.silent||typeof document==='undefined')return()=>{};
    const s={key,verb:o.verb||'保存中…',done:o.done,now:!!o.now&&o.done===null,host:o.host||null,ready:false,slow:false,shown:false,tS:0,tL:0};
    act.push(s);s.tS=setTimeout(()=>{s.ready=true;paint()},T.show);s.tL=setTimeout(()=>{s.slow=true;if(s.shown&&cur()===s)paint()},T.slow);
    let ended=false;return ok=>{if(ended)return;ended=true;finish(s,ok!==false)}}
  return{begin,_el:()=>el}})();
