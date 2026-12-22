/* ===== 扫码先看局，点「我去」再登录（NBQ_GUESTJOIN_ON，Issue #1676）=====
 * 「先看局、点了才登录、登录完接着申请」本来就是现在的流程；这里只做两件事：没登录时按钮说人话并给一句安心话；
 * 登录回来发现这局其实不用申请了（是自己发的 / 已经申请过 / 满了），就停在详情页，不再弹申请框。 */
function gjDecorate(){document.querySelectorAll('[data-a="apply"]').forEach(b=>{
  if(ME||b.dataset.gj||b.textContent.trim()!=='申请加入')return;
  b.dataset.gj='1';b.textContent='我去';b.insertAdjacentHTML('afterend','<p class="fine gj-note" style="margin:8px 0 0">看好了再点，点了才需要手机号</p>')})}
if(NBQ_GUESTJOIN_ON){
  new MutationObserver(()=>gjDecorate()).observe(document.documentElement,{childList:true,subtree:true});
  {const _a=openApply;openApply=function(id){const c=api.get(id);if(c&&stateOf(c)!=='open')return;return _a.apply(this,arguments)}}
}
