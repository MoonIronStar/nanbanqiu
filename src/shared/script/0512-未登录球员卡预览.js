/* 未登录「我的」放一张淡淡的球员卡样子（Issue #1676 · 功能 5 · 开关 NBQ_MEPV_ON）：让人知道登录后有什么。
 * 示例卡：临时塞一个假用户画完立刻删掉，不读接口、不进任何列表；整张不可点、读屏忽略；下面一行写明是示例。 */
function mePvCardHTML(){
  if(typeof playerCard!=='function'||typeof USERS==='undefined')return '';
  const id='pv-me';let h='';
  USERS[id]={id,name:'你的名字',nickname:'你的名字',avatar_kind:'animal',animal:'koala',color:'paper',card_theme:'court',ntrp:3,no:1,home_club_ids:[]};
  try{h=playerCard(id)}catch(e){console.error(e)}finally{delete USERS[id]}
  return h?`<div class="me-pv" aria-hidden="true">${h}</div><p class="me-pv-t">示例 · 登录后生成你自己的球员卡</p>`:''}
