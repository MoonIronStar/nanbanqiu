/* 手机端「我的」未登录：示例卡放在登录按钮上面（0512） */
if(NBQ_MEPV_ON){const _r=renderMe;renderMe=function(){const r=_r.apply(this,arguments);
  if(!ME){const b=$('#meBody'),c=b&&b.querySelector('.lgc');if(c&&!b.querySelector('.me-pv'))c.insertAdjacentHTML('beforebegin',mePvCardHTML())}return r}}
